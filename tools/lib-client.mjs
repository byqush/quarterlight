// A player without a browser: signs in over HTTP, talks over the socket, and remembers what the server told it.
// Used by the test kit and by the bots.
import http from 'node:http';
import { WebSocket } from 'ws';
import { CHUNK_BITS, CHUNK_MASK, CHUNK_CELLS, FLAGS } from '../shared/constants.js';
import { OP, opOf, encodePState, encodeEdits, encodeEState, decodeChunk, decodeEdits, decodeSnap, rleDecode } from '../shared/protocol.js';

const KEEP_MESSAGES = 5000, KEEP_SNAPS = 400;

/** One HTTP request without a connection pool, so nothing keeps the process alive afterwards. */
export function call(url, { method = 'GET', body, cookie } = {}) {
  return new Promise((done, fail) => {
    const { origin } = new URL(url), data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const headers = { origin, connection: 'close', ...(cookie && { cookie }), ...(data && { 'content-type': 'application/json', 'content-length': data.length }) };
    const req = http.request(url, { method, headers, agent: false }, res => {
      const parts = [];
      res.on('data', p => parts.push(p));
      res.on('error', fail);
      res.on('end', () => {
        const text = Buffer.concat(parts).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not every answer is JSON */ }
        const cookies = (res.headers['set-cookie'] ?? []).map(c => c.split(';')[0]).join('; ');
        done({ status: res.statusCode, headers: res.headers, text, json, cookie: cookies });
      });
    });
    req.on('error', fail);
    req.setTimeout(15000, () => req.destroy(new Error(`${method} ${url} gave no answer within 15 s`)));
    req.end(data);
  });
}

const chunkKey = (cx, cy, cz) => cx | cz << 5 | cy << 10;
const show = v => { const s = JSON.stringify(v); return s && s.length > 160 ? `${s.slice(0, 160)}...` : s; };

export class Client {
  /** opts: url, name, password (makes a real account, or signs in when it exists), cookie (reuse a session), keepChunks. */
  static async connect(opts) {
    const c = new Client(opts);
    await c._signIn(opts);
    try { await c._open(); } catch (err) { c.ws.terminate(); throw err; }
    return c;
  }

  constructor({ url, name = 'Tester', keepChunks = true }) {
    this.url = url.replace(/\/$/, '');
    this.name = name;
    this.keepChunks = keepChunks;
    this.me = null; this.cookie = ''; this.ws = null; this.open = false;
    this.room = null;               // the last world.enter message
    this.you = null;                // where the server believes this player stands
    this.warp = 0; this.seq = 0; this.opId = 0;
    this.kicked = null;
    this.bytesIn = 0; this.bytesOut = 0;
    this._inbox = []; this._snaps = []; this._waiting = new Set(); this._requests = new Map(); this._edits = new Map();
    this._nextRequest = 0; this._packed = new Map(); this._chunks = new Map(); this._closed = null;
  }

  async _signIn({ password, cookie }) {
    if (cookie) {
      this.cookie = cookie;
      this.me = (await this.http('GET', '/api/boot')).me;
      if (!this.me) throw new Error('This session cookie is not signed in any more');
      return;
    }
    // A tester is no person who could be asked "Is that you?": when the name has a password, the number behind it is right.
    const body = { name: this.name, ...(password ? { password } : { another: true }) };
    let res = await call(`${this.url}/api/${password ? 'signup' : 'guest'}`, { method: 'POST', body });
    if (password && res.status >= 400) {
      const login = await call(`${this.url}/api/login`, { method: 'POST', body });
      if (login.status < 400) res = login;
    }
    if (res.status >= 400) throw new Error(`${this.name} could not sign in: ${res.json?.error ?? `status ${res.status}`}`);
    if (!res.cookie) throw new Error('The server answered the sign-in without a session cookie');
    this.cookie = res.cookie;
    this.me = res.json.me;
  }

  /** HTTP request with this player's session. Throws the server's own sentence when it refuses. */
  async http(method, path, body) {
    const res = await call(this.url + path, { method, body, cookie: this.cookie });
    if (res.status >= 400) throw Object.assign(new Error(res.json?.error ?? `${method} ${path} answered ${res.status}`), { status: res.status });
    return res.json;
  }

  async _open() {
    const ws = this.ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/ws`, { origin: this.url, headers: { cookie: this.cookie }, handshakeTimeout: 10000 });
    ws.binaryType = 'nodebuffer';
    this._closed = new Promise(done => ws.once('close', (code, reason) => { this._lost(code, String(reason)); done(); }));
    ws.on('message', (data, isBinary) => { this.bytesIn += data.length; if (isBinary) this._binary(data); else this._json(JSON.parse(data.toString('utf8'))); });
    await new Promise((done, fail) => { ws.once('open', done); ws.on('error', fail); });
    this.open = true;
    this.hello = await this.next('hello', null, 10000);
  }

  _lost(code, reason) {
    this.open = false;
    const err = new Error(`${this.name} lost the connection (${code}${reason ? `, ${reason}` : ''}${this.kicked ? `, kicked: ${this.kicked}` : ''})`);
    for (const r of this._requests.values()) r.fail(err);
    for (const w of [...this._waiting]) w.fail(err);
    for (const e of this._edits.values()) e({ ok: false, reason: err.message });
    this._requests.clear(); this._edits.clear();
  }

  _json(m) {
    if (m.t === undefined) {
      const r = this._requests.get(m.r);
      if (!r) return;
      this._requests.delete(m.r);
      if (m.e !== undefined) r.fail(new Error(typeof m.e === 'string' ? m.e : m.e?.message ?? show(m.e)));
      else r.done(m.d);
      return;
    }
    const d = m.d ?? {};
    if (m.t === 'world.enter') { this.room = d; this._packed.clear(); this._chunks.clear(); this._snaps.length = 0; this._obey(d.you); }
    else if (m.t === 'you.warp') this._obey(d);
    else if (m.t === 'kicked') this.kicked = d.reason;
    else if (m.t === 'edit.reject') this._answerEdit(d.op, { ok: false, reason: d.reason });
    this._receive(m.t, d);
  }

  _binary(bytes) {
    const op = opOf(bytes);
    if (op === OP.CHUNK) { if (this.keepChunks) this._keep(bytes); return; }
    if (op === OP.SNAP) { this._snaps.push(decodeSnap(bytes)); if (this._snaps.length > KEEP_SNAPS) this._snaps.shift(); return; }
    if (op === OP.EDITS) {
      const e = decodeEdits(bytes);
      this._applyEdits(e.cells);
      if (e.by !== 0 && e.by === this.room?.you.netId) this._answerEdit(e.opId, { ok: true });
      this._receive('edits', e);
      return;
    }
    this._receive(op, bytes);
  }

  _obey(p) { this.you = { ...this.you, ...p }; if (p.warp !== undefined) this.warp = p.warp; }

  _receive(type, data) {
    for (const w of this._waiting) if (w.type === type && (!w.filter || w.filter(data))) { w.done(data); return; }
    this._inbox.push({ type, data });
    if (this._inbox.length > KEEP_MESSAGES) this._inbox.shift();
  }

  // ── talking ──────────────────────────────────────────────────────────────

  send(type, data = {}) { this._write(JSON.stringify({ t: type, d: data })); }
  sendBinary(buf) { this._write(buf); }
  _write(frame) {
    if (!this.open) throw new Error(`${this.name} is not connected`);
    this.bytesOut += frame.length ?? frame.byteLength;
    this.ws.send(frame);
  }

  /** Resolves with the answer, rejects with the sentence the server would show to the player. */
  request(type, data = {}, timeout = 10000) {
    const r = ++this._nextRequest;
    return new Promise((done, fail) => {
      const timer = setTimeout(() => { this._requests.delete(r); fail(new Error(`"${type}" got no answer within ${timeout} ms`)); }, timeout);
      this._requests.set(r, { done: v => { clearTimeout(timer); done(v); }, fail: e => { clearTimeout(timer); fail(e); } });
      try { this._write(JSON.stringify({ t: type, d: data, r })); } catch (err) { this._requests.delete(r); clearTimeout(timer); fail(err); }
    });
  }

  /**
   * The next message of a type that has not been taken yet, also when it arrived before this call.
   * type: a message name, 'edits' for block edits, or the number of a module's binary operation (gives the bytes).
   */
  next(type, filter = null, timeout = 5000) {
    const i = this._inbox.findIndex(m => m.type === type && (!filter || filter(m.data)));
    if (i >= 0) return Promise.resolve(this._inbox.splice(i, 1)[0].data);
    if (this._closed && this.ws.readyState > 1) return Promise.reject(new Error(`${this.name} is not connected, "${type}" cannot arrive`));
    return new Promise((done, fail) => {
      const w = { type, filter, done: v => { end(); done(v); }, fail: e => { end(); fail(e); } };
      const end = () => { clearTimeout(timer); this._waiting.delete(w); };
      const timer = setTimeout(() => {
        const same = this._inbox.filter(m => m.type === type), others = [...new Set(this._inbox.map(m => m.type))];
        w.fail(new Error(`${this.name} waited ${timeout} ms for "${type}". ` +
          (same.length ? `${same.length} came but did not match, the last one: ${show(same.at(-1).data)}` : `Not taken so far: ${others.join(', ') || 'nothing'}`)));
      }, timeout);
      this._waiting.add(w);
    });
  }

  /** Messages of a type that arrived and were not taken by next(). */
  got(type) { return this._inbox.filter(m => m.type === type).map(m => m.data); }
  /** Forgets everything that has arrived so far, so next() only sees what comes from now on. */
  clear() { this._inbox.length = 0; this._snaps.length = 0; }
  /** The latest body snapshots, oldest first: [{ serverTime, players, ents }]. */
  snaps() { return this._snaps.slice(); }

  // ── playing ──────────────────────────────────────────────────────────────

  /** Travels to a world (slug or id) and waits until the ground is there. Returns the world.enter message. */
  async enter(world, opts = {}) {
    const { timeout = 30000, ...rest } = opts;
    this._inbox = this._inbox.filter(m => m.type !== 'world.enter' && m.type !== 'world.ready');
    const before = new Set(this._waiting), arrived = Promise.all([this.next('world.enter', null, timeout), this.next('world.ready', null, timeout)]);
    const mine = [...this._waiting].filter(w => !before.has(w));
    arrived.catch(() => {});
    try { await this.request('travel', { world, ...rest }, timeout); } catch (err) { for (const w of mine) w.fail(err); throw err; }
    return (await arrived)[0];
  }

  /** Reports the own body, like a browser does 20 times a second. opts: yaw, pitch, vx, vy, vz, mode, flags, warp, seq. */
  move(x, y, z, opts = {}) {
    const { warp = this.warp, seq = ++this.seq, ...rest } = opts;
    const body = { yaw: this.you?.yaw ?? 0, pitch: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: FLAGS.GROUND, ...rest, x, y, z };
    this.sendBinary(encodePState(seq, warp, body));
    this.you = { ...this.you, x, y, z, yaw: body.yaw };
  }

  /** Reports an entity this player drives. */
  drive(ent) { this.sendBinary(encodeEState(ent)); }

  /** Sends block edits, a flat [x, y, z, cell, ...]. Resolves (never rejects) with { ok, op, reason } once the server has decided. */
  edit(cells, { timeout = 5000 } = {}) {
    const op = ++this.opId;
    return new Promise(done => {
      const timer = setTimeout(() => this._answerEdit(op, { ok: false, reason: `no answer within ${timeout} ms` }), timeout);
      this._edits.set(op, r => { clearTimeout(timer); done({ op, reason: null, ...r }); });
      try { this.sendBinary(encodeEdits(op, 0, cells)); } catch (err) { this._answerEdit(op, { ok: false, reason: err.message }); }
    });
  }
  _answerEdit(op, result) { const done = this._edits.get(op); if (done) { this._edits.delete(op); done(result); } }

  // ── the world as this client knows it ────────────────────────────────────

  _keep(bytes) { const c = decodeChunk(bytes); const key = chunkKey(c.cx, c.cy, c.cz); this._packed.set(key, c.pairs); this._chunks.delete(key); }
  _cells(key) {                                    // unpacked on first use: most tests never look
    let c = this._chunks.get(key);
    const pairs = this._packed.get(key);
    if (pairs) { this._chunks.set(key, c = rleDecode(pairs)); this._packed.delete(key); }
    return c;
  }
  _applyEdits(cells) {
    if (!this.keepChunks) return;
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], key = chunkKey(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS);
      let c = this._cells(key);
      if (!c) this._chunks.set(key, c = new Uint16Array(CHUNK_CELLS));
      c[(x & CHUNK_MASK) | (z & CHUNK_MASK) << 5 | (y & CHUNK_MASK) << 10] = cells[i + 3];
    }
  }
  /** The block cell this client has been told about; 0 where nothing arrived. */
  cell(x, y, z) {
    if (x < 0 || y < 0 || z < 0) return 0;
    const c = this._cells(chunkKey(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS));
    return c ? c[(x & CHUNK_MASK) | (z & CHUNK_MASK) << 5 | (y & CHUNK_MASK) << 10] : 0;
  }
  get chunkCount() { return this._packed.size + this._chunks.size; }

  /** Cuts the line without a goodbye, like a pulled network cable. */
  async drop() { this.ws.terminate(); await this._closed; }
  /** Opens a new socket with the same session. */
  async reconnect() { if (this.open) await this.close(); this._inbox.length = 0; await this._open(); }
  async close() {
    if (!this.ws || this.ws.readyState === 3) return;
    const timer = setTimeout(() => this.ws.terminate(), 1500);
    this.ws.close(1000);
    await this._closed;
    clearTimeout(timer);
  }
}
