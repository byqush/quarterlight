// The one socket to the server: requests, messages, binary frames, the shared clock, and quiet recovery when the line drops.
import { OP, opOf } from '../../shared/protocol.js';

const RETRY = [150, 400, 900, 1500, 2500, 3500];           // ms before each new attempt, the last one repeats
const REQUEST_TIMEOUT = 12000;
const BEAT = 5000;                 // ms between clock samples once settled
const HELLO = 9000, HELLO_AGAIN = 5000;                      // ms until the greeting: the first time the server may still be busy starting
const PROBE = 1500, GIVE_UP = 4000;                          // ms without any frame until we ask whether somebody is there, and until the line counts as dead
const LOOK = 250;                  // ms between two looks at that
const SEND_AGE = 5000;             // an unanswered message older than this is no longer worth delivering
const QUEUE_MAX = 200;
const RESTART = 1001;              // close code: the server stops and will be back
// Block edits are kept until the server has answered them. After a break they are sent again and say what stood there when they were made, so that
// the server can leave alone what somebody else has built there since. What does not make it is counted and said.
const EDITS_MAX = 600, EDITS_BYTES = 16 * 1024 * 1024;       // more than this cannot wait
const EDITS_AT_ONCE = 100, EDITS_REST = 30, EDITS_WAIT = 1000;      // frames sent at once after a break, and then per wait in ms: the server takes 40 a second
const EDITS_ANSWER = 15000;        // ms after which an edit without an answer on a good line was overlooked, and is sent once more
const EDITS_LATER = 3000, EDITS_TRIES = 20;                  // ms until something the server was too busy for is sent again, and how often
const EDITS_KEEP = 10000;          // ms an answered edit is remembered: a server that is cut off loses what it had not written down yet (room-save.js: about a second)
const AGAIN = 1, FRESH = 2;        // second byte of an EDITS frame that says what stood there before: sent after a break, or for the first time and then with the time
const BUSY = /slower|one minute/;  // refusals that only mean: later
const SHELF = 'ql.waiting';        // edits that wait while the page is loaded again
export const HOLD = { NONE: 0, MODULES: 1, ALL: 2 };

// Messages of the kernel itself. Everything else belongs to a module and waits until its world has been announced.
const ALWAYS = new Set(['hello', 'kicked', 'me', 'wallet', 'items', 'notice']);
const KERNEL = new Set(['world.enter', 'world.back', 'world.ready', 'world.update', 'player.join', 'player.leave', 'player.update', 'prop.add', 'prop.update', 'prop.remove',
  'ent.add', 'ent.state', 'ent.owner', 'ent.remove', 'state', 'edit.reject', 'you.warp', 'you.impulse']);

/** Follows the server clock from several samples. Small errors are corrected by running a little faster or slower, so time never jumps back. */
export class Clock {
  constructor(local = () => performance.now()) {
    this.local = local;
    this.samples = [];
    this.offset = this.target = this.wall = Date.now() - local();
    this.last = local();
    this.ping = 0;
    this.known = false;
  }
  now() {
    const t = this.local(), dt = t - this.last, gap = this.target - this.offset;
    this.last = t;
    if (Math.abs(gap) > 400) this.offset = this.target;
    else { const most = dt * 0.05; this.offset += Math.max(-most, Math.min(most, gap)); }
    return t + this.offset;
  }
  /** A first guess from the greeting, before any round trip was measured. */
  guess(server) { if (!this.known) this.offset = this.target = server - this.local(); }
  sample(sent, server, received = this.local()) {
    const rtt = Math.max(0, received - sent);
    this.samples.push({ rtt, offset: server + rtt / 2 - received });
    if (this.samples.length > 12) this.samples.shift();
    // Slow answers waited in some queue on one leg only, so only the quickest ones tell the time.
    const limit = Math.min(...this.samples.map(s => s.rtt)) * 1.4 + 1, good = this.samples.filter(s => s.rtt <= limit);
    this.target = good.reduce((sum, s) => sum + s.offset, 0) / good.length;
    this.ping = this.samples.map(s => s.rtt).sort((a, b) => a - b)[this.samples.length >> 1];      // the usual one: the first answers wait for a page that is still busy
    if (!this.known) { this.known = true; this.offset = this.target; }
  }
  forget() { this.samples.length = 0; }
}

/**
 * Is anybody there? A dead line looks like a quiet one, so after a short silence we ask, and give up when nothing at all comes back.
 * Only time in which the page was awake counts: a sleeping computer, a tab in the background and a slow frame are no silence of the server.
 * look(now) is called every few hundred ms and answers 'ask', 'dead' or null.
 */
export class Silence {
  constructor(probe = PROBE, giveUp = GIVE_UP, step = LOOK) { this.probe = probe; this.giveUp = giveUp; this.most = step * 1.5; this.begin(0); }
  begin(now) { this.last = now; this.quiet = 0; this.asked = false; }
  heard() { this.quiet = 0; this.asked = false; }
  look(now) {
    this.quiet += Math.min(this.most, Math.max(0, now - this.last));
    this.last = now;
    if (this.quiet >= this.giveUp && this.asked) return 'dead';
    if (this.quiet < this.probe || this.asked) return null;
    this.asked = true;
    return 'ask';
  }
}

const NAMES = Object.fromEntries(Object.entries(OP).map(([name, op]) => [op, name.toLowerCase()]));
/** What came and went, by kind: { in: Map(kind -> [frames, bytes]), out }. The network panel of the module "net" reads it. */
function createMeter() {
  const add = (map, kind, bytes) => { const t = map.get(kind); if (t) { t[0]++; t[1] += bytes; } else map.set(kind, [1, bytes]); };
  const meter = { in: new Map(), out: new Map(), add: (way, kind, bytes) => add(meter[way], kind, bytes), binary: (way, op, bytes) => add(meter[way], NAMES[op] ?? op, bytes) };
  return meter;
}

/**
 * An edit as it goes out: behind the usual frame stand two bytes per cell, the cell that was there before. room-edits.js looks at them when the edit comes late: after a break,
 * or because the line swallowed it for some seconds. now: the time of the server for an edit that is sent for the first time.
 */
export function editFrame(buf, was, now = null) {
  const out = new Uint8Array(buf.byteLength + was.byteLength);
  out.set(new Uint8Array(buf));
  out.set(new Uint8Array(was.buffer, was.byteOffset, was.byteLength), buf.byteLength);
  out[1] = now === null ? AGAIN : FRESH;
  if (now !== null) new DataView(out.buffer).setUint16(2, Math.round(now) & 0xffff, true);
  return out.buffer;
}
/** How many different cells these edits are about. */
function cellsOf(list) {
  const seen = new Set();
  for (const { buf } of list) { const d = new DataView(buf); for (let i = 12; i + 8 <= buf.byteLength; i += 8) seen.add(d.getUint16(i, true) + d.getUint16(i + 2, true) * 65536 + d.getUint16(i + 4, true) * 4294967296); }
  return seen.size;
}
const blocks = (n, one = 'One block') => (n === 1 ? one : `${n.toLocaleString('en-US')} blocks`);
const pack = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 4096) s += String.fromCharCode(...bytes.subarray(i, i + 4096)); return btoa(s); };
const unpack = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer;

export function createNet(app, { Socket = globalThis.WebSocket, url = null } = {}) {
  const listeners = new Map(), binaries = new Map(), pending = new Map();
  const clock = new Clock(), meter = createMeter();
  const silence = new Silence();
  let ws = null, tries = 0, retryTimer = 0, beatTimer = 0, helloTimer = 0, lookTimer = 0, nextId = 1;
  let greeted = false, settled = false, stopped = false;      // greeted: hello arrived; settled: our place in the world is back too
  let first = null;                                           // promise pieces of the first connection
  let queue = [], held = [], hold = HOLD.NONE;
  let edits = [], editBytes = 0, editTimer = 0;               // { op, buf, was, at, again, tries } in the order they were made; at: when it was sent, 0 while it waits; again: after a break
  let done = [], doneBytes = 0;                               // { op, buf, was, t }: answered lately, for the case that the server is cut off
  let run = null, goodbye = false, cut = false;               // run: which start of the server we talk to; goodbye: it said that it stops, so everything was saved; cut: it did not
  const mends = new Set(), shelf = new Map();                 // operations sent after a break; world id -> { name, list, told }: edits of a world we are not in
  let missed = 0, why = '';                                   // how many of their cells did not make it, and the reason of the server

  const address = () => url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?asks=1`;       // asks: travel._resume tells the server what we still know
  const lost = () => Object.assign(new Error('The connection was lost before the answer came. Try again.'), { offline: true });

  // ── sending ───────────────────────────────────────────────────────────
  const open = () => ws && ws.readyState === 1 && greeted;
  function push(data, maxAge, id = 0) {
    if (queue.length >= QUEUE_MAX) queue.shift();
    queue.push({ data, until: performance.now() + maxAge, id });
  }
  function flush() {
    const list = queue, now = performance.now();
    queue = [];
    for (const q of list) {
      const p = pending.get(q.id);
      if (q.until < now || (q.id && !p)) continue;
      if (p) p.sent = true;
      put(q.data);
    }
  }

  /** Everything that leaves goes through here. */
  function put(data, kind = 'kept') {
    if (typeof data === 'string') meter.add('out', kind, data.length); else meter.binary('out', opOf(data), data.byteLength);
    ws.send(data);
  }

  function send(type, data) {
    if (stopped) return;
    const text = JSON.stringify({ t: type, d: data ?? {} });
    if (open() && settled) put(text, type); else push(text, SEND_AGE);
  }

  /** direct skips the wait for our place in the world; only travel and the clock need that. */
  function request(type, data, { timeout = REQUEST_TIMEOUT, direct = false } = {}) {
    if (stopped) return Promise.reject(new Error('This page is no longer connected. Reload it to continue.'));
    return new Promise((resolve, reject) => {
      const id = nextId++, text = JSON.stringify({ t: type, d: data ?? {}, r: id });
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(net.online ? 'The server did not answer in time. Try again.' : 'You are offline right now. Try again when the connection is back.'));
      }, timeout);
      // A request that never left may still be sent after a reconnect; one that did may have been carried out already, so it must not be repeated.
      const now = open() && (settled || direct);
      pending.set(id, { resolve, reject, timer, sent: now });
      if (now) put(text, type); else push(text, timeout, id);
    });
  }

  /** was: for block edits, the cells that stood there before. */
  function sendBinary(buf, was = null) {
    if (stopped) return;
    if (opOf(buf) === OP.EDITS) { keepEdit(buf, was); return; }
    if (open() && settled) put(buf);                         // positions are worthless once they are old, so nothing else waits
  }

  // ── block edits ───────────────────────────────────────────────────────
  function keepEdit(buf, was) {
    const head = new DataView(buf.buffer ?? buf, buf.byteOffset ?? 0, buf.byteLength), op = head.getUint32(4, true);
    if (edits.length >= EDITS_MAX || editBytes + buf.byteLength > EDITS_BYTES) {
      if (open() && settled && !edits.some(e => !e.at)) { put(buf); return; }        // a very busy moment on a good line: it goes out as always
      queueMicrotask(() => app.voxels?._reject(op));                                // after the caller has noted it
      app.ui?.toast('That is as much as can wait for the line. Go on building when it is back.', { kind: 'warn' });
      return;
    }
    const e = { op, buf, was, at: 0, again: !open() || !settled, tries: 0 };
    edits.push(e);
    editBytes += buf.byteLength;
    if (open() && settled && !editTimer) sendEdit(e);
  }
  function sendEdit(e) {
    e.at = performance.now();
    if (e.again) mends.add(e.op);
    put(e.was ? editFrame(e.buf, e.was, e.again ? null : clock.now()) : e.buf);
  }
  /** back: it was never answered, so what it showed was only a guess. */
  function forget(e, back = false) {
    edits = edits.filter(o => o !== e);
    editBytes -= e.buf.byteLength;
    if (back) app.voxels?._reject(e.op);
  }
  function answered(op, taken) {
    for (const e of edits) if (e.op === op && e.at) {
      forget(e);
      if (taken && e.was) { done.push({ op, buf: e.buf, was: e.was, t: performance.now() }); doneBytes += e.buf.byteLength; }
      return;
    }
  }
  /** The server had too much to do for something from before the break: it is asked again, and nobody needs to hear of it. */
  function postpone({ op, reason } = {}) {
    const e = BUSY.test(reason ?? '') ? edits.find(o => o.op === op && o.at && o.again) : null;
    if (!e || ++e.tries > EDITS_TRIES) return false;
    e.at = 0;
    editTimer ||= setTimeout(sendEdits, EDITS_LATER, EDITS_REST);
    return true;
  }
  /** Looks after the lists a few times a second. */
  function tend(now) {
    while (done.length && (now - done[0].t > EDITS_KEEP || doneBytes > EDITS_BYTES)) doneBytes -= done.shift().buf.byteLength;
    const [e] = edits;
    if (!settled || !e?.at || now - e.at < EDITS_ANSWER) return;
    e.again = true;
    if (++e.tries <= 2) { sendEdit(e); return; }
    mends.add(e.op);
    forget(e, true);
    settleUp();
  }
  /** Once everything from before the break has been answered: what did not make it is said, in one sentence. */
  function settleUp() { if (mends.size && !edits.some(e => e.again)) sum(); }
  function sum() {
    const n = missed, reason = why;
    mends.clear();
    missed = 0;
    why = '';
    if (n) app.ui?.toast(`${blocks(n)} did not make it. ${reason || 'Something else had been built there meanwhile.'}`, { kind: 'warn' });
  }
  /** The server was cut off. What it had answered but may not have written down is asked for once more. */
  function revive() {
    const list = (app.voxels?._revive?.(done) ?? []).map(e => ({ ...e, at: 0, again: true, tries: 0 }));
    forgetDone();
    edits = [...list, ...edits];
    for (const e of list) editBytes += e.buf.byteLength;
  }
  function forgetDone() { done = []; doneBytes = 0; }
  /** Another world comes. What the last one has not answered waits until we are there again. */
  function leaveWorld(world) {
    if (world && edits.length) shelf.set(world.id, { name: world.name, list: [...(shelf.get(world.id)?.list ?? []), ...edits], told: false });
    sum();
    dropEdits();
  }
  /** A world stands on the page. Everything of mine that waits for its answer goes into it. */
  function enterWorld(id) {
    const waiting = shelf.get(id);
    shelf.delete(id);
    if (waiting) for (const e of waiting.list) { edits.push({ ...e, at: 0, again: true, tries: 0 }); editBytes += e.buf.byteLength; }
    app.voxels?._expect?.(edits);
    if (waiting) sendEdits();
    for (const s of shelf.values()) if (!s.told) {
      s.told = true;
      const n = cellsOf(s.list);
      app.ui?.toast(`The line broke over ${blocks(n, 'one block')}. ${n === 1 ? 'It waits' : 'They wait'} in ${s.name} until you are back there.`, { kind: 'warn' });
    }
  }
  /** The page is about to be loaded again: what waits goes with it. */
  function pagehide() {
    const world = app.store.get('world'), all = new Map(shelf), here = stopped ? [] : [...(net.online || goodbye ? [] : app.voxels?._revive?.(done) ?? []), ...edits];
    if (world && here.length) all.set(world.id, { name: world.name, list: here });
    if (!all.size) return;
    const list = [...all].map(([id, s]) => [id, s.name, s.list.filter(e => e.was).map(e => [e.op, pack(new Uint8Array(e.buf)), pack(new Uint8Array(e.was.buffer, e.was.byteOffset, e.was.byteLength))])]);
    try { sessionStorage.setItem(SHELF, JSON.stringify({ me: app.store.get('me')?.id, list })); } catch { /* there is no room for it */ }
  }
  function unshelve(me) {
    try {
      const kept = JSON.parse(sessionStorage.getItem(SHELF) ?? 'null');
      sessionStorage.removeItem(SHELF);
      if (!kept || kept.me !== me) return;
      for (const [id, name, list] of kept.list) if (list.length) shelf.set(id, { name, told: false, list: list.map(([op, buf, was]) => ({ op, buf: unpack(buf), was: new Uint16Array(unpack(was)) })) });
    } catch { /* no storage, or not ours */ }
  }
  /** After a break: in order, and no faster than the server takes them. What is built meanwhile waits behind. */
  function sendEdits(most = EDITS_AT_ONCE) {
    clearTimeout(editTimer);
    editTimer = 0;
    if (!open() || !settled) return;
    for (const e of edits) if (!e.at) { if (most-- <= 0) { editTimer = setTimeout(sendEdits, EDITS_WAIT, EDITS_REST); return; } sendEdit(e); }
  }

  // ── receiving ─────────────────────────────────────────────────────────
  function call(fn, arg, what) { try { fn(arg); } catch (err) { app._report(fn.owner ?? 'kernel', err, what); } }

  function deliver(m) {
    if (m.bytes) {
      const list = binaries.get(m.op);
      if (list) for (const fn of [...list]) call(fn, m.bytes, `binary message ${m.op}`);
      return;
    }
    const list = listeners.get(m.t);
    if (list) for (const fn of [...list]) call(fn, m.d, `message "${m.t}"`);
  }
  const passes = m => hold === HOLD.NONE || ALWAYS.has(m.t) || (hold === HOLD.MODULES && (m.bytes ? m.op < OP.MODULE : KERNEL.has(m.t)));
  function arrive(m) {
    if (passes(m)) deliver(m); else held.push(m);
  }
  /** While travelling, frames of the next world wait here in order until travel.js is ready for them. */
  function setHold(level) {
    hold = level;
    for (let i = 0; i < held.length;) {
      if (!passes(held[i])) { i++; continue; }
      const [m] = held.splice(i, 1);
      deliver(m);
      if (hold !== level) return;                              // the handler changed it: that call has already continued
    }
  }

  function onFrame(ev) {
    silence.heard();
    if (typeof ev.data !== 'string') {
      const bytes = new DataView(ev.data);
      if (bytes.byteLength) {
        if (edits.length && bytes.getUint8(0) === OP.EDITS && bytes.byteLength >= 12) answered(bytes.getUint32(4, true), true);
        meter.binary('in', bytes.getUint8(0), bytes.byteLength); arrive({ op: bytes.getUint8(0), bytes });
        if (mends.size) settleUp();
      }
      return;
    }
    let m;
    try { m = JSON.parse(ev.data); } catch { app.log.warn('The server sent a message that is not JSON.'); return; }
    meter.add('in', m.t ?? 'answer', ev.data.length);
    if (m.r !== undefined && m.t === undefined) {
      const p = pending.get(m.r);
      if (!p) return;
      pending.delete(m.r);
      clearTimeout(p.timer);
      if (m.e !== undefined) p.reject(new Error(typeof m.e === 'string' ? m.e : m.e?.message ?? 'The server refused that.'));
      else p.resolve(m.d);
      return;
    }
    if (m.t === 'edit.reject' && edits.length) {
      if (postpone(m.d)) return;
      if (mends.has(m.d?.op)) why = m.d.reason || why;
      answered(m.d?.op, false);
    }
    if (typeof m.t === 'string') arrive({ t: m.t, d: m.d ?? {} });
    if (mends.size) settleUp();
  }

  // ── the clock ─────────────────────────────────────────────────────────
  async function beat() {
    const line = ws, sent = performance.now();
    try {
      const r = await request('clock', { c: sent }, { direct: true, timeout: HELLO });
      if (line === ws && Number.isFinite(r?.s)) { clock.sample(sent, r.s); net.ping = Math.round(clock.ping); net._trip = { ms: performance.now() - sent, at: sent }; }
    } catch { /* the watch below decides whether anybody is there */ }
  }
  function watch() {
    clearInterval(lookTimer);
    const line = ws;
    silence.begin(performance.now());
    lookTimer = setInterval(() => {
      const say = line === ws && greeted ? silence.look(performance.now()) : null;
      if (say === 'ask') beat(); else if (say === 'dead') { down(line, 0); return; }
      tend(performance.now());
    }, LOOK);
  }
  function startClock() {
    clearTimeout(beatTimer);
    clock.forget();
    let n = 0;
    const line = ws, next = () => {
      if (line !== ws || !greeted) return;
      beat();
      if (++n === 7) tries = 0;                                // it has held for a while, so the next loss starts with quick attempts again
      beatTimer = setTimeout(next, n < 6 ? 120 : BEAT);
    };
    next();
  }

  // ── the line ──────────────────────────────────────────────────────────
  function dial() {
    clearTimeout(retryTimer);
    retryTimer = 0;
    if (stopped || ws) return;
    let line;
    try { line = new Socket(address()); } catch (err) { app.log.warn('The socket could not be opened', err); again(); return; }
    ws = line;
    line.binaryType = 'arraybuffer';
    line.onmessage = ev => { if (line === ws) onFrame(ev); };
    line.onclose = ev => down(line, ev?.code ?? 0);
    line.onerror = () => {};                                   // onclose always follows and does the work
    helloTimer = setTimeout(() => { if (!greeted) down(line); }, first ? HELLO : HELLO_AGAIN);
  }

  /** code: what the server said when it closed the line, 0 when it said nothing. */
  function down(line, code = 0) {
    if (line !== ws) return;
    ws = null;
    line.onmessage = line.onclose = null;
    try { line.close(); } catch { /* already closed */ }
    clearTimeout(beatTimer);
    clearTimeout(helloTimer);
    clearTimeout(editTimer);
    clearInterval(lookTimer);
    editTimer = 0;
    for (const e of edits) { e.at = 0; e.again = true; }
    const was = greeted;
    if (was) goodbye = code === RESTART;
    greeted = settled = false;
    held = [];
    for (const [id, p] of pending) if (p.sent) { pending.delete(id); clearTimeout(p.timer); p.reject(lost()); }
    if (was) {
      net.online = false;
      app.store.set('online', false);
      if (!stopped) app.bus.emit('net:lost', { restart: code === RESTART });
    }
    if (!stopped) again();
  }

  function again() {
    const wait = RETRY[Math.min(tries, RETRY.length - 1)];
    tries++;
    if (tries % 4 === 0) checkSession();
    if (first && tries > 5) {
      const { reject } = first;
      first = null;
      stop();
      reject(new Error('The server answers, but the live connection does not open. Restart Quarterlight and reload this page.'));
      return;
    }
    retryTimer = setTimeout(dial, wait * (0.8 + Math.random() * 0.4));
  }

  /** A socket that keeps failing while pages load means our session ended. The browser does not tell why it was refused, so ask, and ask again: the server itself may be away the first time. */
  async function checkSession() {
    try {
      const boot = await app.http.get('/api/boot');
      if (!greeted && !stopped && !boot?.me) {
        stop();
        app._halt('YOU ARE SIGNED OUT', 'Your session on this server has ended. Sign in again to go on.', 'Sign in');
      }
    } catch { /* the server itself is away: keep trying */ }
  }

  async function onHello(d) {
    greeted = true;
    clearTimeout(helloTimer);
    if (Number.isFinite(d.now)) clock.guess(d.now);
    if (d.me) app.store.set('me', d.me);
    if (d.coins !== undefined) app.store.set('coins', d.coins);
    if (d.items) app.store.set('items', d.items);
    net.online = true;
    app.store.set('online', true);
    startClock();
    watch();
    const before = run;
    run = d.run ?? null;
    if (first) {
      unshelve(d.me?.id);
      settled = true;
      flush();
      first.resolve();
      first = null;
      return;
    }
    const line = ws;
    if (before && run !== before && !goodbye) { cut = true; revive(); }
    try { await app.travel?._resume(); } catch (err) { app.log.warn('Could not take our old place again', err); }
    if (line !== ws) return;                                   // lost again meanwhile
    settled = true;
    flush();
    sendEdits();
    app.bus.emit('net:back', {});
    cut = false;
  }

  function stop() {
    stopped = true;
    clearTimeout(retryTimer);
    clearTimeout(beatTimer);
    if (ws) down(ws);
    for (const p of pending.values()) { clearTimeout(p.timer); p.reject(lost()); }
    pending.clear();
    queue = [];
    leaveWorld(app.store.get('world'));                      // whoever signs in again on this page finds them
  }
  function dropEdits() { edits = []; editBytes = 0; mends.clear(); missed = 0; why = ''; forgetDone(); }

  const add = (map, key, fn) => {
    let list = map.get(key);
    if (!list) map.set(key, list = new Set());
    const own = arg => fn(arg);
    own.owner = app.owner ?? undefined;
    list.add(own);
    return () => list.delete(own);
  };

  const net = {
    ping: 0, online: false,
    send, request, sendBinary,
    on: (type, fn) => add(listeners, type, fn),
    binary: (op, fn) => add(binaries, op, fn),
    now: () => clock.now(),
    _connect: () => new Promise((resolve, reject) => { first = { resolve, reject }; dial(); }),
    _hold: setHold,
    _stop: stop,
    _meter: meter,
    _trip: null,                                                // { ms, at } of the latest round trip; ping is the usual one and follows slowly
    /** Edits the server has not answered yet, as frames, and how many blocks that is. */
    _unanswered: () => edits.map(e => e.buf),
    _waiting: () => cellsOf(edits),
    _leaveWorld: leaveWorld, _enterWorld: enterWorld,
    /** Their world is gone, and nobody will ever answer. */
    _dropEdits: dropEdits,
    /** voxels.js took back so many cells of an operation. late: somebody had been quicker, also without a break that anybody noticed. */
    _missed(op, n, late) { if (late) mends.add(op); if (mends.has(op)) missed += n; },
    /** True for an operation from before a break: it is accounted for in one sentence at the end. */
    _mending: op => mends.has(op),
    /** True while we come back to a server that was cut off and may have lost its last second. */
    get _cut() { return cut; },
  };

  const hurry = () => { if (retryTimer && !stopped) { tries = Math.min(tries, 1); dial(); } };
  globalThis.addEventListener?.('online', hurry);
  globalThis.addEventListener?.('pagehide', pagehide);
  // Back and forward may bring this very page back, with everything it knew. What it had laid aside would be built a second time at some later F5.
  globalThis.addEventListener?.('pageshow', ev => { if (ev.persisted && run !== null) try { sessionStorage.removeItem(SHELF); } catch { /* no storage */ } });
  globalThis.document?.addEventListener('visibilitychange', () => { if (!document.hidden) hurry(); });

  net.on('hello', d => { onHello(d); });
  net.on('me', d => app.store.set('me', { ...app.store.get('me'), ...(d.patch ?? {}) }));
  net.on('wallet', d => app.store.set('coins', d.balance));
  net.on('items', d => app.store.set('items', d.items ?? []));
  net.on('notice', d => app.ui?.toast(String(d.text ?? ''), { kind: d.kind }));
  net.on('kicked', d => {
    stop();
    // final: sent away or signed out, so there is nothing here to go on with. Otherwise another tab has taken over, and this one may take it back.
    if (d.final) app._halt('YOUR GAME ENDS HERE', d.reason || 'The server closed this connection.', 'Back to the title');
    else app._halt('THE GAME GOES ON WITHOUT THIS PAGE', d.reason || 'The server closed this connection.', 'Continue here');
  });
  return net;
}
