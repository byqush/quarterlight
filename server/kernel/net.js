// The socket: one line per person, checked and limited before anything reaches a handler.
// Text frames are { t, d, r? }, answers { r, d } or { r, e }. Binary frames begin with their operation, see shared/protocol.js.
import { WebSocketServer } from 'ws';
import { LIMITS, ROLES, roleAtLeast } from '../../shared/constants.js';
import { OP } from '../../shared/protocol.js';
import { check } from '../../shared/schema.js';

const BEAT_MS = 4000;
const MISSED = 2;                        // beats without a word after which a line counts as dead: one alone may be a server that was busy
const DEFAULT_RATE = [40, 1];
const FLOOD = [900, 3];                  // frames of any kind per person: three seconds of a very busy client at once
const OVER = [1500, 10];                 // frames beyond that are thrown away unread; somebody who goes on regardless is sent away
const BYTES = [64 * 1024 * 1024, 60];    // per person: more than the largest brush of an owner needs, see VOLUME in room-edits.js
const TEXT_BYTES = [12 * 1024 * 1024, 30];       // JSON costs far more to read than blocks do
const CONNECTS = [20, 20];               // new lines per person: a broken line comes back a few times, a storm of them costs everybody
const FAULTS = [30, 60];                 // unexpected errors one person may cause in one module: fewer than switch a module off, see modules.js
const STRIKES = [60, 20];                // broken or unwanted frames before the line is cut
const DROP_ABOVE = 512 * 1024;           // positions are skipped for a client that is this many bytes behind
const CUT_ABOVE = 48 * 1024 * 1024;      // a client that is this far behind will never catch up
const STUCK_BEATS = 3;                   // beats in which not one waiting byte was taken: nobody reads at the other end
const GOODBYE_MS = 1500;                 // whoever does not answer the end of the line within this time is cut off
const NOTICE_EVERY = 2500;               // ms between two complaints of the same kind
const FORGET_MS = 60000;                 // limits outlive a reconnect by this long
const TAKEN_OVER = 'You opened Quarterlight in another tab, and there is only one of you.';
const NEUTRAL = 'That did not work. Try again in a moment.';

export const CLOSE = { REPLACED: 4000, KICKED: 4001, GOING_AWAY: 1001, POLICY: 1008, UNSAVED: 1011, RESTARTING: 1012 };

/** Allows `count` uses at once and refills them over `seconds`. */
export class Bucket {
  constructor([count, seconds], now) { this.max = count; this.perMs = count / (seconds * 1000); this.left = count; this.at = now; }
  take(now, n = 1) {
    this.left = Math.min(this.max, this.left + (now - this.at) * this.perMs);
    this.at = now;
    if (this.left < n) return false;
    this.left -= n;
    return true;
  }
}

/** What a handler returns when something must happen right after its answer has been sent. */
class Answer { constructor(value, after) { this.value = value; this.after = after; } }

/** kind: what the traffic counters call these bytes. */
const encode = (type, data) => Object.assign(Buffer.from(JSON.stringify({ t: type, d: data ?? {} })), { kind: type });
const BINARY = Object.fromEntries(Object.entries(OP).map(([name, op]) => [op, name.toLowerCase()]));

export function createNet(kernel) {
  const { log, metrics, now, users } = kernel;
  const handlers = new Map(), binaries = new Map(), hooks = new Set();
  const lines = new Map();               // user id -> Line, exactly one
  const limits = new Map();              // user id -> { buckets, complained, gone }
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: LIMITS.binaryBytes, clientTracking: false, autoPong: false });
  const run = Math.random().toString(36).slice(2, 12);       // which start of the server this is: a page that finds another one knows that something may be missing
  const traffic = { in: new Map(), out: new Map() };         // what -> [frames, bytes] since the start, read by the module "net"
  let corked = [], closing = false, over = false;          // over: every line has ended, the database may be closed

  function weigh(way, kind, bytes) {
    const t = traffic[way].get(kind);
    if (t) { t[0]++; t[1] += bytes; } else traffic[way].set(kind, [1, bytes]);
  }
  /**
   * What is written to a line in one turn of the event loop leaves together. Thirty people who build at the same time make hundreds of small frames,
   * and handing one to the system costs more than everything else about it. Nothing waits for a timer: the turn is over as soon as the server has nothing else to do.
   */
  function gather(socket) {
    if (!socket || socket._gathered) return;
    socket._gathered = true;
    socket.cork();
    if (corked.push(socket) === 1) setImmediate(letGo);
  }
  function letGo() {
    const list = corked;
    corked = [];
    for (const socket of list) { socket._gathered = false; socket.uncork(); }
  }

  const limitsOf = id => {
    let l = limits.get(id);
    if (!l) limits.set(id, l = { buckets: new Map(), complained: new Map(), barred: new Map(), gone: now() });
    return l;
  };

  function allow(l, key, rate, n = 1) {
    let b = l.buckets.get(key);
    if (!b) l.buckets.set(key, b = new Bucket(rate, now()));
    return b.take(now(), n);
  }

  // ── one connection ──────────────────────────────────────────────────────
  class Line {
    constructor(ws, user, sessionId, ip, query) {
      this.ws = ws; this.id = user.id; this.sessionId = sessionId; this.ip = ip;
      this.known = user;                 // still answers for the person when the account is gone from the table
      this.room = null;                  // set by rooms.js through _setRoom
      this.limits = limitsOf(user.id);
      this.silent = 0;                   // beats since it was last heard
      this.written = 0; this.taken = 0; this.stuck = 0;        // bytes given to the line, bytes the other end has taken at the last beat, beats without any
      this.asks = query.get('asks') === '1';       // this page says itself what it still knows of its world, see rooms-line.js
    }
    get user() { return users.get(this.id) ?? this.known; }
    get player() { return this.room?.players.get(this.id) ?? null; }
    send(type, data) { this.write(encode(type, data)); }

    write(bytes, binary = false) {
      const { ws } = this;
      if (ws.readyState !== 1) return false;
      if (ws.bufferedAmount > CUT_ABOVE) { ws.terminate(); return false; }
      gather(ws._socket);
      ws.send(bytes, { binary });
      this.written += bytes.byteLength;
      metrics.count('net.bytesOut', bytes.byteLength);
      weigh('out', binary ? BINARY[bytes[0]] ?? bytes[0] : bytes.kind ?? 'answer', bytes.byteLength);
      return true;
    }
    allowed(key, rate, n = 1) { return allow(this.limits, key, rate, n); }
    /** Broken frames are ignored; somebody who sends nothing else is sent away. */
    strike(why) {
      metrics.count('net.strikes');
      kernel.bus.emit('net:strike', { user: this.user, why });
      if (!this.allowed('strikes', STRIKES)) this.cut(why, 'too many broken messages');
    }
    /** Whether a frame is worth looking at. What comes too fast is thrown away, and whoever never stops is sent away. */
    hears(bytes, isText) {
      if (this.allowed('flood', FLOOD) && this.allowed('bytes', BYTES, bytes) && (!isText || this.allowed('text', TEXT_BYTES, bytes))) return true;
      metrics.count('net.dropped');
      if (!this.allowed('over', OVER)) {
        kernel.bus.emit('net:strike', { user: this.user, why: 'a flood of messages' });
        this.cut('a flood of messages', 'too many messages');
      }
      return false;
    }
    cut(why, reason) {
      log.warn(`${this.user.name} was disconnected: ${why}`);
      this.ws.close(CLOSE.POLICY, reason);
      setTimeout(() => this.ws.terminate(), GOODBYE_MS).unref();
    }
    /** Called at every beat: true when a lot is waiting and nobody has taken a single byte of it for a while. */
    isStuck() {
      const waiting = this.ws.bufferedAmount, taken = this.written - waiting;
      this.stuck = waiting > DROP_ABOVE && taken <= this.taken ? this.stuck + 1 : 0;
      this.taken = taken;
      return waiting > CUT_ABOVE || this.stuck >= STUCK_BEATS;
    }
    /** An answer when one was asked for, otherwise a toast, but never a rain of them. */
    refuse(type, r, message) {
      if (r !== undefined) { this.write(Buffer.from(JSON.stringify({ r, e: message }))); return; }
      const { complained } = this.limits, t = now();
      if (t - (complained.get(type) ?? 0) < NOTICE_EVERY) return;
      complained.set(type, t);
      this.send('notice', { text: message, kind: 'warn' });
    }
  }

  /**
   * An unexpected error is a mistake of the module. But one person who has found it must not be able to repeat it until the module is switched off
   * for everybody: after a handful of them this module does not listen to that person for a minute.
   */
  function blame(line, owner, err, where) {
    kernel.modules._fail(owner, err, where);
    if (owner && !line.allowed(`faults ${owner}`, FAULTS)) line.limits.barred.set(owner, now() + FAULTS[1] * 1000);
  }

  // ── frames that arrive ──────────────────────────────────────────────────
  function onText(line, raw) {
    if (raw.length > LIMITS.jsonBytes) {
      // It is not read, but whoever waits for an answer gets one: the number stands at the end or behind the type.
      const asked = /,"r":(\d{1,15})\}$/.exec(raw.toString('latin1', raw.length - 24)) ?? /^\{"t":"[^"\\]{1,64}","r":(\d{1,15}),/.exec(raw.toString('latin1', 0, 100));
      line.refuse('size', asked ? Number(asked[1]) : undefined, 'That was too much at once and was not sent.');
      line.strike('huge text frames');
      return;
    }
    let m;
    try { m = JSON.parse(raw.toString('utf8')); } catch { line.strike('text that is not JSON'); return; }
    if (m === null || typeof m !== 'object' || typeof m.t !== 'string') { line.strike('messages without a type'); return; }
    const { t, d } = m, r = Number.isInteger(m.r) || (typeof m.r === 'string' && m.r.length <= 40) ? m.r : undefined;
    const h = handlers.get(t);
    if (h) weigh('in', t, raw.length);
    if (!h) { line.strike(`unknown messages such as "${t.slice(0, 40)}"`); if (r !== undefined) line.refuse(t, r, 'The server does not know that request.'); return; }
    if (!kernel.modules._active(h.owner)) { line.refuse(t, r, 'This part of Quarterlight is switched off right now.'); return; }
    if (!line.allowed(t, h.rate)) { line.refuse(t, r, 'A little slower, please.'); return; }
    if (!roleAtLeast(line.user.role, h.role)) { line.refuse(t, r, h.role === 'user' ? 'Add a password to your name first, then this is open to you.' : 'You are not allowed to do that.'); return; }
    if (h.room && !line.player) { line.refuse(t, r, 'You have to be in a world for that.'); return; }
    if (line.limits.barred.get(h.owner) > now()) { line.refuse(t, r, NEUTRAL); return; }
    let input;
    try { input = check(h.schema, d); } catch (err) { blame(line, h.owner, err, `schema of "${t}"`); line.refuse(t, r, NEUTRAL); return; }      // whatever a stranger sends, the server goes on
    if (!input.ok) { line.refuse(t, r, `${input.error[0].toUpperCase()}${input.error.slice(1)}.`); return; }

    const failed = err => {
      if (err?.expose) { line.refuse(t, r, err.message); return; }
      blame(line, h.owner, err, `message "${t}"`);
      line.refuse(t, r, NEUTRAL);
    };
    const answer = result => {
      const more = result instanceof Answer, value = more ? result.value : result;
      if (r !== undefined) {
        let text;
        try { text = JSON.stringify({ r, d: value ?? {} }); } catch (err) { failed(err); return; }
        line.write(Buffer.from(text));
      }
      if (more) { try { result.after(); } catch (err) { blame(line, h.owner, err, `message "${t}"`); } }
    };
    let result;
    try {
      for (const hook of hooks) if (kernel.modules._active(hook.owner)) hook.fn(line, t, input.value);
      result = metrics.time(`net.${t}`, () => h.fn(line, input.value));
    } catch (err) { failed(err); return; }
    if (typeof result?.then === 'function') result.then(answer, failed);
    else answer(result);
  }

  function onBinary(line, bytes) {
    if (!bytes.length) { line.strike('empty frames'); return; }
    const h = binaries.get(bytes[0]);
    if (h) weigh('in', BINARY[bytes[0]] ?? bytes[0], bytes.length);
    if (!h) { line.strike(`unknown binary operation ${bytes[0]}`); return; }
    if (!kernel.modules._active(h.owner) || (h.room && !line.player) || line.limits.barred.get(h.owner) > now()) return;
    if (!line.allowed(bytes[0], h.rate)) { metrics.count('net.dropped'); return; }
    try { h.fn(line, bytes); } catch (err) {
      if (err?.expose || /^short |outside the bounds/.test(err?.message)) line.strike(`broken binary frames (${err.message})`);
      else blame(line, h.owner, err, `binary message ${bytes[0]}`);
    }
  }

  // ── coming and going ────────────────────────────────────────────────────
  function connect(ws, { user, sessionId }, ip, query) {
    const line = new Line(ws, user, sessionId, ip, query), before = lines.get(user.id);
    line.limits.gone = 0;
    lines.set(user.id, line);
    ws.on('message', (data, isBinary) => {
      line.silent = 0;
      if (lines.get(line.id) !== line || ws.readyState !== 1) return;      // a replaced tab, or somebody being sent away, has nothing to say any more
      metrics.count('net.bytesIn', data.length);
      if (!line.hears(data.length, !isBinary)) return;
      if (isBinary) onBinary(line, data); else onText(line, data);
    });
    // Pings are answered here and not by the library, which would go on answering somebody who sends millions of them and reads nothing.
    ws.on('ping', data => { if (ws.readyState === 1 && line.hears(data.length, false) && ws.bufferedAmount < DROP_ABOVE) ws.pong(data); });
    ws.on('pong', data => { line.silent = 0; if (ws.readyState === 1) line.hears(data.length, false); });
    ws.on('error', err => { log.debug(`socket of ${user.name}:`, err.message); });      // 'close' follows and cleans up
    ws.on('close', code => {
      try { gone(line, code); } catch (err) { log.error(`the line of ${user.name} ended:`, err); }      // a listener of ws has nobody above it: what it throws would stop the server
    });

    users._online(user.id, 1);
    if (before) {
      before.send('kicked', { reason: TAKEN_OVER });
      before.ws.close(CLOSE.REPLACED, 'replaced');
    }
    line.send('hello', { now: now(), run, me: users._me(user), coins: kernel.wallet.balance(user.id), items: kernel.inventory.list(user.id) });
    metrics.gauge('net.lines', lines.size);
    kernel.rooms._reconnected(user.id);
  }

  function gone(line, code) {
    if (over) return;                                        // the last echo of a tab that was replaced long ago
    if (lines.get(line.id) === line) {
      lines.delete(line.id);
      line.limits.gone = now();
      metrics.gauge('net.lines', lines.size);
      if (!closing) kernel.rooms._disconnected(line.id, code);
    }
    users._online(line.id, -1);
  }

  const refuseUpgrade = (socket, status, text) => {
    socket.on('error', () => {});
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(text)}\r\n\r\n${text}`);
  };
  kernel.http._server.on('upgrade', (req, socket, head) => {
    let who;
    try {
      if (req.url.split('?')[0] !== '/ws') return refuseUpgrade(socket, '404 Not Found', 'There is no socket at this address.');
      if (closing) return refuseUpgrade(socket, '503 Service Unavailable', 'The server is stopping.');
      if (!kernel.http._allowed(req)) return refuseUpgrade(socket, '403 Forbidden', 'This request came from another site and was refused.');
      who = users._fromRequest(req);
      if (!who) return refuseUpgrade(socket, '401 Unauthorized', 'Please sign in first.');
      if (!allow(limitsOf(who.user.id), 'connects', CONNECTS)) return refuseUpgrade(socket, '429 Too Many Requests', 'That was a new connection too many. Wait a moment.');
      wss.handleUpgrade(req, socket, head, ws => connect(ws, who, req.socket.remoteAddress ?? '', new URLSearchParams(req.url.split('?')[1] ?? '')));
    } catch (err) {
      log.error('socket upgrade:', err);
      socket.destroy();
    }
  });

  const beat = setInterval(() => {
    const t = now();
    for (const line of lines.values()) {
      if (line.silent++ >= MISSED || line.isStuck()) { line.ws.terminate(); continue; }
      line.ws.ping();
    }
    for (const [id, l] of limits) if (l.gone && t - l.gone > FORGET_MS) limits.delete(id);
  }, BEAT_MS);
  beat.unref();

  // ── registering ─────────────────────────────────────────────────────────
  const checkRate = (what, rate) => {
    if (!Array.isArray(rate) || rate.length !== 2 || !(rate[0] > 0 && rate[1] > 0)) throw new Error(`${what}: rate is [count, seconds]`);
    return rate;
  };
  function on(type, opts, fn) {
    if (handlers.has(type)) throw new Error(`the message "${type}" already has a handler`);
    const { schema = {}, role = 'guest', rate = DEFAULT_RATE, room = false } = opts ?? {};
    if (typeof fn !== 'function') throw new Error(`net.on("${type}") needs a function`);
    if (!ROLES.includes(role)) throw new Error(`net.on("${type}"): there is no role "${role}"`);
    handlers.set(type, { schema, role, rate: checkRate(`net.on("${type}")`, rate), room, fn, owner: kernel.owner });
  }
  function binary(op, opts, fn) {
    const { owner } = kernel, { rate = DEFAULT_RATE, room = false } = opts ?? {};
    if (!Number.isInteger(op) || op > 255 || op < (owner ? OP.MODULE : 1)) throw new Error(`binary operations of modules are numbered ${OP.MODULE} to 255, got ${op}`);
    if (binaries.has(op)) throw new Error(`the binary operation ${op} is already used by ${binaries.get(op).owner ?? 'the kernel'}`);
    if (typeof fn !== 'function') throw new Error(`net.binary(${op}) needs a function`);
    binaries.set(op, { rate: checkRate(`net.binary(${op})`, rate), room, fn, owner });
  }

  on('clock', { schema: { c: 'num' }, rate: [60, 10] }, (ctx, { c }) => ({ c, s: now() }));

  return {
    on, binary,
    use(fn) {
      const hook = { fn, owner: kernel.owner };
      hooks.add(hook);
      return () => hooks.delete(hook);
    },
    toUser(userId, type, data) { return lines.get(userId)?.write(encode(type, data)) ?? false; },
    toUsers(ids, type, data) {
      let bytes = null;
      for (const id of ids) lines.get(id)?.write(bytes ??= encode(type, data));
    },
    toAll(type, data) {
      const bytes = encode(type, data);
      for (const line of lines.values()) line.write(bytes);
    },

    _traffic: traffic,
    /** True when the page of this person will ask with 'resume' after a broken line, instead of being told everything again. */
    _asks: userId => lines.get(userId)?.asks ?? false,
    _userSockets(userId) { const line = lines.get(userId); return line ? [line.ws] : []; },
    /** Everything a browser may send, for the tests that try to break it: [{ type, schema, role, rate, room, owner }], type is a number for binary operations. */
    _listens: () => [...handlers, ...binaries].map(([type, { schema, role, rate, room, owner }]) => ({ type, schema, role, rate, room, owner })),
    /** Forgets how much this person has sent, so that a test can go on at once. */
    _forgive(userId) { const l = limits.get(userId); if (l) { l.buckets.clear(); l.complained.clear(); l.barred.clear(); } },
    /** Bytes that wait to be sent to this person; Infinity when nobody is there. */
    _backlog: userId => lines.get(userId)?.ws.bufferedAmount ?? Infinity,
    _sendRaw(player, buffer, { drop = false } = {}) {
      const line = lines.get(player.id);
      if (!line) return false;
      if (drop && line.ws.bufferedAmount > DROP_ABOVE) { metrics.count('net.skipped'); return false; }
      return line.write(buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer, true);
    },
    /** Everything fn sends to this person leaves in one go. A write to the system costs more than everything else about a frame. */
    _bundle(player, fn) {
      const socket = lines.get(player.id)?.ws._socket;
      if (!socket) return fn();
      socket.cork();
      try { return fn(); } finally { socket.uncork(); }
    },
    /** The same for several people at once. */
    _bundleAll(players, fn) {
      const sockets = [];
      for (const p of players) { const socket = lines.get(p.id)?.ws._socket; if (socket) { socket.cork(); sockets.push(socket); } }
      try { fn(); } finally { for (const socket of sockets) socket.uncork(); }
    },
    _encode: encode,
    _sendText: (userId, bytes) => lines.get(userId)?.write(bytes) ?? false,
    _setRoom(userId, room) { const line = lines.get(userId); if (line) line.room = room; },
    /** A handler returns this to have fn run right after its answer was sent. */
    _answerThen: (value, fn) => new Answer(value, fn),
    /** back: somebody starts us again at once, so nobody has to go home. */
    async _close({ back = false } = {}) {
      closing = true;
      clearInterval(beat);
      // 1001 and 1012 tell a page that everything was saved. After any other code it sends its last blocks once more when the server is back.
      const code = kernel.rooms?._unsaved ? CLOSE.UNSAVED : back ? CLOSE.RESTARTING : CLOSE.GOING_AWAY;
      const open = [...lines.values()].map(({ ws }) => new Promise(done => {
        if (ws.readyState === 3) { done(); return; }
        ws.once('close', done);
        ws.close(code, 'the server is stopping');
        setTimeout(() => ws.terminate(), 1000).unref();
      }));
      await Promise.all(open);
      over = true;
      wss.close();
    },
  };
}
