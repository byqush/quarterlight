// The one socket to the server: requests, messages, binary frames, the shared clock, and quiet recovery when the line drops.
import { OP, opOf } from '../../shared/protocol.js';

const RETRY = [150, 400, 900, 1800, 3500, 6000, 10000];   // ms before each new attempt, the last one repeats
const REQUEST_TIMEOUT = 12000;
const BEAT = 5000;                 // ms between clock samples once settled
const SILENCE = 9000;              // no frame at all for this long means the line is dead, even if the browser does not know yet
const SEND_AGE = 5000;             // an unanswered message older than this is no longer worth delivering
const QUEUE_MAX = 200;
export const HOLD = { NONE: 0, MODULES: 1, ALL: 2 };

// Messages of the kernel itself. Everything else belongs to a module and waits until its world has been announced.
const ALWAYS = new Set(['hello', 'kicked', 'me', 'wallet', 'items', 'notice']);
const KERNEL = new Set(['world.enter', 'world.ready', 'world.update', 'player.join', 'player.leave', 'player.update', 'prop.add', 'prop.update', 'prop.remove',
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

export function createNet(app, { Socket = globalThis.WebSocket, url = null } = {}) {
  const listeners = new Map(), binaries = new Map(), pending = new Map();
  const clock = new Clock();
  let ws = null, tries = 0, retryTimer = 0, beatTimer = 0, helloTimer = 0, lastFrame = 0, nextId = 1;
  let greeted = false, settled = false, stopped = false;      // greeted: hello arrived; settled: our place in the world is back too
  let first = null;                                           // promise pieces of the first connection
  let queue = [], held = [], hold = HOLD.NONE;

  const address = () => url ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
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
      ws.send(q.data);
    }
  }

  function send(type, data) {
    if (stopped) return;
    const text = JSON.stringify({ t: type, d: data ?? {} });
    if (open() && settled) ws.send(text); else push(text, SEND_AGE);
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
      if (now) ws.send(text); else push(text, timeout, id);
    });
  }

  function sendBinary(buf) {
    if (open() && settled) { ws.send(buf); return; }
    // Block edits carry final values and an id, so sending them late is harmless. Positions are worthless once they are old.
    if (opOf(buf) === OP.EDITS && !stopped) push(buf, SEND_AGE * 2);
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
    lastFrame = performance.now();
    if (typeof ev.data !== 'string') {
      const bytes = new DataView(ev.data);
      if (bytes.byteLength) arrive({ op: bytes.getUint8(0), bytes });
      return;
    }
    let m;
    try { m = JSON.parse(ev.data); } catch { app.log.warn('The server sent a message that is not JSON.'); return; }
    if (m.r !== undefined && m.t === undefined) {
      const p = pending.get(m.r);
      if (!p) return;
      pending.delete(m.r);
      clearTimeout(p.timer);
      if (m.e !== undefined) p.reject(new Error(typeof m.e === 'string' ? m.e : m.e?.message ?? 'The server refused that.'));
      else p.resolve(m.d);
      return;
    }
    if (typeof m.t === 'string') arrive({ t: m.t, d: m.d ?? {} });
  }

  // ── the clock ─────────────────────────────────────────────────────────
  async function beat() {
    const line = ws, sent = performance.now();
    try {
      const r = await request('clock', { c: sent }, { direct: true, timeout: SILENCE });
      if (line === ws && Number.isFinite(r?.s)) { clock.sample(sent, r.s); net.ping = Math.round(clock.ping); }
    } catch {
      if (line === ws && greeted && performance.now() - lastFrame > SILENCE - 500) down(line);
    }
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
    line.onclose = () => down(line);
    line.onerror = () => {};                                   // onclose always follows and does the work
    helloTimer = setTimeout(() => { if (!greeted) down(line); }, SILENCE);
  }

  function down(line) {
    if (line !== ws) return;
    ws = null;
    line.onmessage = line.onclose = null;
    try { line.close(); } catch { /* already closed */ }
    clearTimeout(beatTimer);
    clearTimeout(helloTimer);
    const was = greeted;
    greeted = settled = false;
    held = [];
    for (const [id, p] of pending) if (p.sent) { pending.delete(id); clearTimeout(p.timer); p.reject(lost()); }
    if (was) {
      net.online = false;
      app.store.set('online', false);
      if (!stopped) app.bus.emit('net:lost', {});
    }
    if (!stopped) again();
  }

  function again() {
    const wait = RETRY[Math.min(tries, RETRY.length - 1)];
    tries++;
    if (tries === 4) checkSession();
    if (first && tries > 5) {
      const { reject } = first;
      first = null;
      stop();
      reject(new Error('The server answers, but the live connection does not open. Restart Quarterlight and reload this page.'));
      return;
    }
    retryTimer = setTimeout(dial, wait * (0.8 + Math.random() * 0.4));
  }

  /** A socket that keeps failing while pages load means our session ended. The browser does not tell why it was refused, so ask. */
  async function checkSession() {
    try {
      const boot = await app.http.get('/api/boot');
      if (!greeted && !stopped && !boot?.me) {
        stop();
        app._halt('YOU ARE SIGNED OUT', 'Your session on this server has ended. Sign in again to go on, everything you made is still here.', 'Sign in');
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
    if (first) {
      settled = true;
      flush();
      first.resolve();
      first = null;
      return;
    }
    const line = ws;
    try { await app.travel?._resume(); } catch (err) { app.log.warn('Could not take our old place again', err); }
    if (line !== ws) return;                                   // lost again meanwhile
    settled = true;
    flush();
    app.bus.emit('net:back', {});
  }

  function stop() {
    stopped = true;
    clearTimeout(retryTimer);
    clearTimeout(beatTimer);
    if (ws) down(ws);
    for (const p of pending.values()) { clearTimeout(p.timer); p.reject(lost()); }
    pending.clear();
    queue = [];
  }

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
  };

  const hurry = () => { if (retryTimer && !stopped) { tries = 0; dial(); } };
  globalThis.addEventListener?.('online', hurry);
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
