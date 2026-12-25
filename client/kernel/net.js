// The one socket to the server: requests, messages, binary frames, the shared clock, and quiet recovery when the line drops.
import { OP, decodeEdits, encodeEdits, opOf } from '../../shared/protocol.js';
import { LIMITS } from '../../shared/constants.js';

const RETRY = [150, 400, 900, 1500, 2500, 3500];           // ms before each new attempt, the last one repeats
const REQUEST_TIMEOUT = 12000;
const BEAT = 5000;                 // ms between clock samples once settled
const HELLO = 9000, HELLO_AGAIN = 5000;                      // ms until the greeting: the first time the server may still be busy starting
const PROBE = 1500, GIVE_UP = 4000;                          // ms without any frame until we ask whether somebody is there, and until the line counts as dead
const LOOK = 250;                  // ms between two looks at that
const SEND_AGE = 5000;             // an unanswered message older than this is no longer worth delivering
const QUEUE_MAX = 200;
const CLOSED = 1001, RESTART = 1012, UNSAVED = 1011;      // close codes: the server stops; it stops and is back at once; it could not save everything
export const SIGN_IN = 'ql.signin';                        // the name whose form the title opens by itself after "You are signed out"
// Block edits are kept until the server has answered them. After a break they are sent again and say what stood there when they were made, so that
// the server can leave alone what somebody else has built there since. What does not make it is counted and said.
const EDITS_MAX = 600, EDITS_BYTES = 16 * 1024 * 1024;       // more than this cannot wait
const EDITS_AT_ONCE = 100, EDITS_REST = 30, EDITS_WAIT = 1000;      // frames sent at once after a break, and then per wait in ms: the server takes 40 a second
const EDITS_ANSWER = 15000;        // ms after which an edit without an answer on a good line was overlooked, and is sent once more
const EDITS_LATER = 3000, EDITS_TRIES = 20;                  // ms until something the server was too busy for is sent again, and how often
const EDITS_NEAR = 140;            // metres within which a visitor may certainly build (room-edits.js says 240): what was refused as too far away waits until they are that close
const EDITS_KEEP = 10000;          // ms an answered edit is remembered: a server that is cut off loses what it had not written down yet (room-save.js: about a second).
                                   // While it says that it cannot save a world ('world.saving'), everything of mine in there is remembered until it can again
const AGAIN = 1, FRESH = 2;        // second byte of an EDITS frame that says what stood there before: sent after a break, or for the first time and then with the time
const BUSY = /slower|one minute/, FAR = /too far away/;      // refusals that only mean: later, and: come closer
const SHELF = 'ql.waiting';        // edits that wait while the page is loaded again
export const HOLD = { NONE: 0, MODULES: 1, ALL: 2 };

// Messages of the kernel itself. Everything else belongs to a module and waits until its world has been announced.
const ALWAYS = new Set(['hello', 'kicked', 'me', 'wallet', 'items', 'notice', 'world.saving']);
const KERNEL = new Set(['world.enter', 'world.back', 'world.ready', 'world.update', 'world.role', 'player.join', 'player.leave', 'player.update', 'prop.add', 'prop.update', 'prop.remove',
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
let bundleOp = Math.floor(Math.random() * 0xffffffff);       // the server takes a number it has met for the same edit once more, also after F5
/**
 * Many small edits as few large ones, or a long evening of building would go back in one block at a time. A cell that was changed more than once stands in as many of them,
 * one after the other: the server may have saved any step of the way, and each says what it builds on. Each keeps to a piece of the ground 64 m wide,
 * because the server takes an edit as a whole or not at all, and one block that is too far away would take all others with it.
 */
export function bundled(list, most = EDITS_AT_ONCE) {
  if (list.length <= most) return list;
  const times = new Map(), layers = [], out = [], step = LIMITS.editBatch * 4;
  for (const { buf, was } of list) {
    const { cells } = decodeEdits(buf);
    for (let i = 0; i < cells.length; i += 4) {
      const key = cells[i] + cells[i + 1] * 65536 + cells[i + 2] * 4294967296, n = times.get(key) ?? 0, pieces = layers[n] ??= new Map(), place = (cells[i] >> 6) * 1024 + (cells[i + 2] >> 6);
      let layer = pieces.get(place);
      if (!layer) pieces.set(place, layer = { cells: [], was: [] });
      times.set(key, n + 1);
      layer.cells.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]);
      layer.was.push(was[i / 4]);
    }
  }
  for (const pieces of layers) for (const layer of pieces.values()) for (let i = 0; i < layer.cells.length; i += step) {
    const op = bundleOp = (bundleOp + 1) >>> 0 || 1;
    out.push({ op, buf: encodeEdits(op, 0, layer.cells.slice(i, i + step)), was: Uint16Array.from(layer.was.slice(i / 4, (i + step) / 4)) });
  }
  return out;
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

export function createNet(app, { Socket = globalThis.WebSocket, url = null, reload = () => location.reload() } = {}) {
  const listeners = new Map(), binaries = new Map(), pending = new Map();
  const clock = new Clock(), meter = createMeter();
  const silence = new Silence();
  let ws = null, tries = 0, retryTimer = 0, beatTimer = 0, helloTimer = 0, lookTimer = 0, nextId = 1;
  let greeted = false, settled = false, stopped = false, resting = false;      // greeted: hello arrived; settled: our place in the world is back too; resting: another tab plays on, and this one could take over again
  let first = null;                                           // promise pieces of the first connection
  let queue = [], held = [], hold = HOLD.NONE;
  let edits = [], editBytes = 0, editTimer = 0;               // { op, buf, was, at, again, tries, far } in the order they were made; at: when it was sent, 0 while it waits; again: after a break; far: until we are close
  let done = [], doneBytes = 0;                               // { op, buf, was, t }: answered lately, for the case that the server is cut off
  let run = null, goodbye = false, cut = false;               // run: which start of the server we talk to; goodbye: it said that it stops, so everything was saved; cut: it did not
  const mends = new Set(), shelf = new Map();                 // operations sent after a break; world id -> { name, list, told }: edits of a world we are not in
  const unsaved = new Set(), parted = new Map();              // worlds the server cannot save right now; world id -> { name, list }: what it answered in such a world before we left it
  let full = false;                                           // it was said that the page cannot remember more of them
  let missed = 0, why = '';                                   // how many of their cells did not make it, and the reason of the server
  let heardAt = 0;                                            // when the server spoke last, on its own clock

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
    if (stopped || resting) return;
    const text = JSON.stringify({ t: type, d: data ?? {} });
    if (open() && settled) put(text, type); else push(text, SEND_AGE);
  }

  /** direct skips the wait for our place in the world; only travel and the clock need that. */
  function request(type, data, { timeout = REQUEST_TIMEOUT, direct = false } = {}) {
    if (stopped) return Promise.reject(new Error('This page is no longer connected. Reload it to continue.'));
    if (resting) return Promise.reject(Object.assign(new Error('The game goes on in another tab.'), { offline: true }));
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
      app.ui?.toast('That is as much as can wait for the connection. Go on building when it is back.', { kind: 'warn' });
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
  /** The server had too much to do for something from before the break: it is asked again, and nobody needs to hear of it. What is too far away waits until we are there. */
  function postpone({ op, reason } = {}) {
    const far = FAR.test(reason ?? ''), e = far || BUSY.test(reason ?? '') ? edits.find(o => o.op === op && o.at && o.again) : null;
    if (!e || (far ? near(e) : ++e.tries > EDITS_TRIES)) return false;
    e.at = 0;
    if (far) { e.far = true; return true; }
    editTimer ||= setTimeout(sendEdits, EDITS_LATER, EDITS_REST);
    return true;
  }
  /** By its first cell. */
  function near(e) {
    const d = new DataView(e.buf), p = app.player;
    return !!p && Math.hypot(d.getUint16(12, true) - p.x, d.getUint16(16, true) - p.z) < EDITS_NEAR;
  }
  const here = () => app.store.get('world')?.id;
  /** What the server said about saving. After { ok: true } everything it had answered in this world is written down. */
  function saving({ world, ok }) {
    if (!ok) { unsaved.add(world); return; }
    unsaved.delete(world);
    parted.delete(world);
    if (!unsaved.size) full = false;
  }
  /** Looks after the lists a few times a second. */
  function tend(now) {
    const keep = unsaved.has(here());
    while (done.length && ((!keep && now - done[0].t > EDITS_KEEP) || doneBytes > EDITS_BYTES)) {
      doneBytes -= done.shift().buf.byteLength;
      if (!keep || full) continue;
      full = true;
      app.ui?.toast('That is as much as this page can remember while the server cannot save. If it stops now, the first of your blocks are missing. Better wait until it saves again.', { kind: 'warn' });
    }
    if (!settled || !edits.length) return;
    const close = edits.find(o => o.far && !o.at && near(o));
    if (close) { close.far = false; sendEdit(close); return; }
    const e = edits.find(o => !o.far);
    if (!e?.at || now - e.at < EDITS_ANSWER) return;
    e.again = true;
    if (++e.tries <= 2) { sendEdit(e); return; }
    mends.add(e.op);
    forget(e, true);
    settleUp();
  }
  /** Once everything from before the break has been answered: what did not make it is said, in one sentence. */
  function settleUp() {
    if (!mends.size || edits.some(e => e.again && !e.far)) return;
    sum();
    const far = edits.filter(e => e.far && !e.told), n = cellsOf(far);
    for (const e of far) e.told = true;
    if (n) app.ui?.toast(`${blocks(n)} ${n === 1 ? 'waits' : 'wait'} at the other end of this world. Go there, and ${n === 1 ? 'it goes' : 'they go'} back in.`, { kind: 'warn' });
  }
  function sum() {
    const n = missed, reason = why;
    mends.clear();
    missed = 0;
    why = '';
    if (n) app.ui?.toast(`${blocks(n)} did not make it. ${reason || 'Something else had been built there meanwhile.'}`, { kind: 'warn' });
  }
  /** The server was cut off. What it had answered but may not have written down is asked for once more, in the other worlds as soon as we are there. */
  function revive() {
    for (const [id, { name, list }] of parted) shelf.set(id, { name, list: [...bundled(list), ...(shelf.get(id)?.list ?? [])], told: false });
    const list = (app.voxels?._revive?.(bundled(done)) ?? []).map(e => ({ ...e, at: 0, again: true, tries: 0 }));
    forgetDone();
    edits = [...list, ...edits];
    for (const e of list) editBytes += e.buf.byteLength;
  }
  function forgetDone() { done = []; doneBytes = 0; }
  /** Another world comes. What the last one has not answered waits until we are there again. */
  function leaveWorld(world) {
    if (world && unsaved.has(world.id) && done.length) parted.set(world.id, { name: world.name, list: done });
    if (world && edits.length) shelf.set(world.id, { name: world.name, list: [...(shelf.get(world.id)?.list ?? []), ...edits], told: false });
    sum();
    dropEdits();
  }
  /** A world stands on the page. Everything of mine that waits for its answer goes into it. */
  function enterWorld(id) {
    const mine = parted.get(id);
    parted.delete(id);
    if (mine) { done = [...mine.list, ...done]; doneBytes = done.reduce((sum, e) => sum + e.buf.byteLength, 0); }
    const waiting = shelf.get(id);
    shelf.delete(id);
    if (waiting) for (const e of waiting.list) { edits.push({ ...e, at: 0, again: true, tries: 0 }); editBytes += e.buf.byteLength; }
    app.voxels?._expect?.(edits);
    if (waiting) sendEdits();
    tellShelf();
  }
  function tellShelf() {
    for (const s of shelf.values()) if (!s.told) {
      s.told = true;
      const n = cellsOf(s.list);
      app.ui?.toast(`The connection was lost while you built ${blocks(n, 'one block')}. ${n === 1 ? 'It waits' : 'They wait'} in ${s.name} until you are back there.`, { kind: 'warn' });
    }
  }
  /** The page is about to be loaded again: what waits goes with it. */
  function pagehide() {
    const world = app.store.get('world'), all = new Map(shelf), safe = new Map(parted), mine = stopped ? [] : [...(net.online || goodbye || resting ? [] : app.voxels?._revive?.(bundled(done)) ?? []), ...edits];
    if (world && mine.length) all.set(world.id, { name: world.name, list: mine });
    if (world && net.online && unsaved.has(world.id) && done.length) safe.set(world.id, { name: world.name, list: done });
    if (!all.size && !safe.size) return;
    const flat = map => [...map].map(([id, s]) => [id, s.name, bundled(s.list.filter(e => e.was)).map(e => [e.op, pack(new Uint8Array(e.buf)), pack(new Uint8Array(e.was.buffer, e.was.byteOffset, e.was.byteLength))])]);
    const note = { me: app.store.get('me')?.id, run, list: flat(all) };
    for (const more of [{ parted: flat(safe) }, {}]) try { sessionStorage.setItem(SHELF, JSON.stringify({ ...note, ...more })); return; } catch { /* there is no room for it: what was never answered goes first */ }
  }
  function unshelve(me) {
    try {
      const kept = JSON.parse(sessionStorage.getItem(SHELF) ?? 'null');
      sessionStorage.removeItem(SHELF);
      if (!kept || kept.me !== me) return;
      const read = list => list.map(([op, buf, was]) => ({ op, buf: unpack(buf), was: new Uint16Array(unpack(was)), t: performance.now() }));
      for (const [id, name, list] of kept.list) if (list.length) shelf.set(id, { name, told: false, list: read(list) });
      // Answered, but not saved when the page was left. The same server has it still; another one may have been cut off in between.
      for (const [id, name, list] of kept.parted ?? []) {
        if (kept.run === run) { unsaved.add(id); parted.set(id, { name, list: read(list) }); } else shelf.set(id, { name, told: false, list: [...read(list), ...(shelf.get(id)?.list ?? [])] });
      }
    } catch { /* no storage, or not ours */ }
  }
  /** After a break: in order, and no faster than the server takes them. What is built meanwhile waits behind. */
  function sendEdits(most = EDITS_AT_ONCE) {
    clearTimeout(editTimer);
    editTimer = 0;
    if (!open() || !settled) return;
    for (const e of edits) if (!e.at && !e.far) { if (most-- <= 0) { editTimer = setTimeout(sendEdits, EDITS_WAIT, EDITS_REST); return; } sendEdit(e); }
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
    if (greeted) heardAt = net.now();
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
    if (stopped || resting || ws) return;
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
    if (was) goodbye = code === RESTART || code === CLOSED;
    const stays = code === UNSAVED && unsaved.has(here()) && done.length > 0;
    greeted = settled = false;
    held = [];
    for (const [id, p] of pending) if (p.sent) { pending.delete(id); clearTimeout(p.timer); p.reject(lost()); }
    if (was) {
      net.online = false;
      app.store.set('online', false);
      if (!stopped) app.bus.emit('net:lost', { restart: goodbye || code === UNSAVED, closed: code === CLOSED, unsaved: code === UNSAVED });
      if (!stopped && stays) app.ui?.toast('The server stopped before it could save. Leave this page open: it remembers your blocks and puts them back when the server runs again.', { kind: 'warn' });
    }
    if (!stopped) again();
  }

  function again() {
    if (resting) return;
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
      // As if the server had said it, so whoever listens for the end switches off too: the microphone. back: everything went back to an earlier copy since we last heard the server.
      if (!greeted && !stopped && !boot?.me) deliver({ t: 'kicked', d: { ended: true, ...(boot?.back?.at > heardAt && { back: boot.back }) } });
    } catch { /* the server itself is away: keep trying */ }
  }

  async function onHello(d) {
    greeted = true;
    clearTimeout(helloTimer);
    // Somebody else has signed in with this browser meanwhile. The world on the screen is not theirs.
    const known = app.store.get('me')?.id;
    if (!first && known && d.me && d.me.id !== known) { stop(); reload(); return; }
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
    const again = before && run !== before, risky = again && !goodbye && unsaved.has(here()), blocksToo = done.length > 0;
    if (again && !goodbye) { cut = true; revive(); }
    if (again) { unsaved.clear(); parted.clear(); full = false; }        // it said goodbye: everything is saved. It did not: all of it is on its way or on the shelf
    try { await app.travel?._resume(); } catch (err) { app.log.warn('Could not take our old place again', err); }
    if (line !== ws) return;                                   // lost again meanwhile
    settled = true;
    flush();
    sendEdits();
    app.bus.emit('net:back', {});
    cut = false;
    if (risky) app.ui?.toast(`The server stopped before it could save. ${blocksToo ? 'Your blocks go back in now, but things that were set up and what others built' : 'What was built here in the last minutes'} may be missing. Have a look around.`, { kind: 'warn' });
    tellShelf();
  }

  /**
   * Another tab plays on. This page lets go of the line but keeps everything it has, so that one press takes the game back as after a broken line: the same world, the same spot, no title.
   * _halted is set before app._halt sees it, because it would close the sound of the page for good.
   */
  function rest(reason) {
    resting = true;
    clearTimeout(retryTimer);
    retryTimer = 0;
    if (ws) down(ws);
    app._halted = true;
    app.audio?.ctx?.suspend?.().catch(() => {});
    app._halt('THE GAME GOES ON WITHOUT THIS PAGE', reason || 'The server closed this connection.', 'Continue here', () => {
      document.getElementById('ql-halt')?.remove();
      document.getElementById('ui')?.removeAttribute('inert');
      app._halted = resting = false;
      app.ui?._panels?.().find(p => p.id === 'menu')?.close();                    // it opened when this tab lost the mouse, and would lie over the game
      app.audio?.ctx?.resume?.().catch(() => {});
      tries = 0;
      dial();
    });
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
    /** True while the server cannot save the world we are in: what it takes from me now may be gone when it stops. */
    get _unsaved() { return unsaved.has(here()); },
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
  net.on('world.saving', saving);
  net.on('kicked', d => {
    const inside = !!here();
    if (inside && !first && !d.ended && !d.final) { rest(d.reason); return; }
    stop();
    // final: sent away or signed out, so there is nothing here to go on with. Otherwise another tab has taken over, and this one may take it back.
    // Whoever is turned back before they are in any world comes from the title: a way back to it would lead in a circle.
    if (d.ended) {
      const me = app.store.get('me');
      app._halt('YOU ARE SIGNED OUT', d.reason || 'Your session on this server has ended. Sign in again to go on.', 'Sign in', () => {
        try { if (me && !me.guest) sessionStorage.setItem(SIGN_IN, me.name); } catch { /* then PRESS START and the way from there */ }
        location.reload();
      });
    }
    else if (d.final && !inside) app._halt('THIS DOOR STAYS SHUT', `${d.reason || 'The server closed this connection.'}\nThere is no way on from this page. Whoever looks after this place can help.`, null);
    else if (d.final) app._halt('YOUR GAME ENDS HERE', d.reason || 'The server closed this connection.', 'Back to the title');
    else app._halt('THE GAME GOES ON WITHOUT THIS PAGE', d.reason || 'The server closed this connection.', 'Continue here');
  });
  return net;
}
