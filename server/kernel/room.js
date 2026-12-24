// One open world with people in it: 20 ticks a second, its blocks, props, entities, shared state and timers. rooms.js opens and closes them.
import { TICK_HZ, roleAtLeast } from '../../shared/constants.js';
import { Colliders, Space } from '../../shared/physics.js';
import { isWall } from './room-move.js';
import { cleanEnv, cleanRules } from './worlds-rules.js';
import { ChunkFrames, STREAM_MS } from './room-stream.js';
import { Overlay } from './room-save.js';
import { editByModule } from './room-edits.js';
import { sendSnapshots } from './room-snap.js';

const SLOW_TICK_MS = 25;                 // half of the time there is: a tick longer than this is worth a line in the log
const HEAVY_MS = 3;                      // average per tick that one module may use before it is named
const NAME_EVERY = 60000;                // ms between two such lines about the same module
const AVERAGE = 0.05;                    // weight of the newest tick in the running average
const SPREAD = [[0, 0]];                 // where people arrive around the spawn, so nobody stands inside somebody else: places for a hundred at once
for (const [r, n] of [[1.2, 6], [2.4, 10], [3.6, 14], [4.8, 18], [6, 22], [7.2, 30]]) for (let i = 0; i < n; i++) SPREAD.push([Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]);

export class Room {
  constructor(kernel, { world, voxels, props }, { instance, members, keep, keeper, warps }) {
    this.kernel = kernel;
    this.key = `${world.id}:${instance}`;
    this.instance = instance;
    this.members = members;              // Set of user ids, or null when everybody may come
    this.keep = keep;
    this.keeper = keeper;
    this.world = { ...world, env: { ...world.env }, rules: { ...world.rules } };      // a copy: weather and rules may differ here for a while
    this.voxels = voxels;
    this.colliders = new Colliders();
    this.space = new Space(voxels, this.colliders);
    this.overlay = new Overlay();
    this.frames = new ChunkFrames(voxels);
    this.players = new Map();
    this.list = [];                      // the same people as an array, for loops
    this.data = {};
    this.tick = 0;
    this.closed = false;
    this.emptySince = kernel.now();
    this._warps = warps;                 // user id -> number of the last teleport, shared by all rooms
    this._netId = 0;
    this._own = { env: {}, rules: {} };  // what was changed for this room only
    this._ticks = new Set();
    this._timers = new Set();
    this._load = new Map();              // module -> { tick, ms, avg, told }, how much time it takes
    this._zone = {};
    this._state = new Map();
    this.ents = kernel.ents._room(this);
    this.props = kernel.props._room(this);
    this.props.load(props);
    this.state = {
      get: (key, fallback) => (this._state.has(key) ? this._state.get(key) : fallback),
      set: (key, value) => {
        if (value === null || value === undefined) { this.state.del(key); return; }
        if (typeof value !== 'object' && this._state.get(key) === value) return;
        this._state.set(key, value);
        this.send('state', { key, value });
      },
      del: key => { if (this._state.delete(key)) this.send('state', { key, value: null }); },
      all: () => Object.fromEntries(this._state),
    };
  }

  get now() { return this.kernel.now(); }
  /** Changes are kept in worlds people made; a system world always starts as its template built it. */
  get saves() { return !this.world.system; }
  /** Whether everything that belongs to the saved world has been written, or at least what was changed up to a moment. */
  saved(until = Infinity) { const { since } = this.keeper; return !since || since > until; }
  /** An admin who builds in the open room of a system world means it. */
  savesFor(user) { return this.saves || (!this.members && this.kernel.worlds.can(user, this.world, 'manage')); }

  // ── callbacks that end with the room ────────────────────────────────────
  onTick(fn) {
    const rec = { fn, owner: ownerNow(this.kernel) };
    this._ticks.add(rec);
    return () => this._ticks.delete(rec);
  }
  every(ms, fn) { return this._timer(ms, fn, true); }
  after(ms, fn) { return this._timer(ms, fn, false); }
  _timer(ms, fn, repeat) {
    const owner = ownerNow(this.kernel), wait = Math.max(1, Math.min(2147483647, ms));
    const run = () => {
      if (!repeat) this._timers.delete(stop);
      if (this.kernel.modules._active(owner)) this.guarded(owner, 'a room timer', fn);
    };
    const handle = repeat ? setInterval(run, wait) : setTimeout(run, wait);
    const stop = () => { clearTimeout(handle); this._timers.delete(stop); };
    this._timers.add(stop);
    if (this.closed) stop();
    return stop;
  }
  guarded(owner, where, fn) {
    try {
      const r = fn();
      if (typeof r?.catch === 'function') r.catch(err => this.kernel.modules._fail(owner, err, where));
    } catch (err) { this.kernel.modules._fail(owner, err, where); }
  }

  // ── telling people ──────────────────────────────────────────────────────
  /** except: a user id. near: [x, y, z, radius]. */
  send(type, data, { except, near } = {}) {
    let bytes = null;
    for (const p of this.list) {
      if (!p._joined || p._lostAt || p.id === except) continue;
      if (near && (p.x - near[0]) ** 2 + (p.y - near[1]) ** 2 + (p.z - near[2]) ** 2 > near[3] ** 2) continue;
      this.kernel.net._sendText(p.id, bytes ??= this.kernel.net._encode(type, data));
    }
  }
  sendBinary(buffer, { except } = {}) { for (const p of this.list) if (p._joined && !p._lostAt && p.id !== except) this.kernel.net._sendRaw(p, buffer); }

  // ── the world ───────────────────────────────────────────────────────────
  edit(cells, opts) { return editByModule(this, cells, opts); }
  savedCells(i) { return this.overlay.apply(i, this.voxels.data[i]); }

  setEnv(patch, { save = false } = {}) { this._set('env', cleanEnv(patch), save); }
  setRules(patch, { save = false } = {}) { this._set('rules', cleanRules(patch), save); }
  _set(part, clean, save) {
    if (!Object.keys(clean).length) return;
    if (save) { this.kernel.worlds.update(this.world.id, { [part]: clean }); return; }      // comes back through worldChanged
    Object.assign(this._own[part], clean);
    Object.assign(this.world[part], clean);
    this.send('world.update', { patch: { [part]: this.world[part] } });
  }
  /** The saved world has new values. What was set for this room only stays, unless exactly that was changed now. */
  worldChanged(world, patch) {
    const out = {};
    for (const key of Object.keys(patch)) {
      if (key === 'env' || key === 'rules') {
        for (const k of Object.keys(patch[key])) delete this._own[key][k];
        this.world[key] = { ...world[key], ...this._own[key] };
        out[key] = this.world[key];
      } else out[key] = this.world[key] = world[key];
    }
    this.send('world.update', { patch: out });
  }

  // ── questions of the movement check ─────────────────────────────────────
  mayFly(user) {
    const { rules } = this.world;
    return rules.fly || roleAtLeast(user.role, 'mod') || this.kernel.worlds.can(user, this.world, 'build', { room: this });
  }
  walled(x, y, z) { return isWall(this.voxels.get(x, y, z), this.voxels.info.solid); }
  inLiquid(x, y, z) {
    const { liquid } = this.voxels.info;
    return liquid[this.voxels.get(x, y + 0.1, z) & 1023] === 1 || liquid[this.voxels.get(x, y + 1, z) & 1023] === 1 || liquid[this.voxels.get(x, y + 1.7, z) & 1023] === 1;
  }
  zoneAt(x, y, z) { return this.colliders.zoneAt(x, y, z, this._zone); }
  /** Pushing and bouncing blocks under or around the feet. */
  footing({ x, y, z }) {
    const { bounce, push } = this.voxels.info, out = { push: 0, bounce: false };
    for (let j = -1; j <= 1; j++) for (let i = 0; i < 4; i++) {
      const n = this.voxels.get(x + (i & 1 ? 0.3 : -0.3), y - 0.1 + j, z + (i & 2 ? 0.3 : -0.3)) & 1023;
      if (n === 0) continue;
      if (bounce[n] > 0) out.bounce = true;
      out.push = Math.max(out.push, Math.hypot(push[n * 3], push[n * 3 + 1], push[n * 3 + 2]));
    }
    return out;
  }
  /** Speed that platforms and wind around a body give it. */
  carrySpeed({ x, y, z }) {
    let speed = 0;
    const { movers, zones } = this.colliders;
    if (movers.length) {
      const t = this.now;
      this.colliders.seek(t);
      for (const { boxes: [b], pose } of movers) {
        if (Math.abs(b.x - x) > b.ex + 3 || Math.abs(b.z - z) > b.ez + 3 || Math.abs(b.y - y) > b.hy + 4) continue;
        const p = pose(t - 100), turn = Math.abs((p.yaw ?? 0) - b.yaw) * Math.hypot(b.hx, b.hz);
        speed = Math.max(speed, (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) + turn) * 10);
      }
    }
    if (zones.size) { const q = this.zoneAt(x, y + 0.9, z); speed += Math.hypot(q.x, q.z) * 1.5; }
    return Math.min(speed, 120);
  }

  // ── places ──────────────────────────────────────────────────────────────
  /** A free place to stand at or right above a point, or null when it is buried deeper than most metres. */
  roomAt(x, y, z, most = 24) {
    for (let up = 0; up <= most; up++) if (this.space.fits(x, y + up + 0.01, z)) return [x, y + up + (up ? 0.01 : 0), z];
    return null;
  }
  /** Where the next person arrives: at the spawn, or beside those who stand there. */
  arrival() {
    const [x, y, z, yaw] = this.world.spawn;
    for (const [dx, dz] of SPREAD) {
      if (this.list.some(p => (p.x - x - dx) ** 2 + (p.z - z - dz) ** 2 < 0.8 && Math.abs(p.y - y) < 2)) continue;
      const at = { x: x + dx, y, z: z + dz, width: 0.6, height: 1.8 };
      if (!this.space.fits(at.x, y + 0.01, at.z)) continue;
      if ((dx || dz) && (this.space.drop(at, 1.5) >= 1.5 || !this.sees(x, y, z, at))) continue;      // not over an edge and not behind a wall
      return [at.x, y, at.z, yaw];
    }
    return [...(this.roomAt(x, y, z, Math.max(24, this.voxels.size[1] - y + 1)) ?? [x, y, z]), yaw];      // under whatever was built over the spawn, up to the sky
  }
  sees(x, y, z, at) { return this.space.cast(x, y + 1, z, 0.1, at.x - x, 0, at.z - z) === 1; }

  nextNetId() {
    do this._netId = this._netId % 65535 + 1;
    while (this.ents.byNet.has(this._netId) || this.list.some(p => p.netId === this._netId));
    return this._netId;
  }
  nextWarp(userId) {
    const n = ((this._warps.get(userId) ?? 0) + 1) & 0xffff;
    this._warps.set(userId, n);
    return n;
  }

  // ── the tick ────────────────────────────────────────────────────────────
  step(dt) {
    const t0 = performance.now(), now = this.now;
    this.tick++;
    this.colliders.seek(now);
    // Everything one tick says to a person leaves in one piece: thirty small writes to a line cost many times as much as one.
    this.kernel.net._bundleAll(this.list, () => {
      for (const rec of this._ticks) this.timed(rec.owner, () => rec.fn(dt, now));
      this.props.step(dt);
      this.ents.step(now);
      sendSnapshots(this, this.now);
      this.stream();
    });
    const ms = performance.now() - t0;
    if (ms > SLOW_TICK_MS) this.slow(ms);
    return ms;
  }
  /** Runs code of a module and remembers how long it takes. */
  timed(owner, fn) {
    const { modules } = this.kernel;
    if (!modules._active(owner)) return;
    const t0 = performance.now();
    try { fn(); } catch (err) { modules._fail(owner, err, 'a room tick'); }
    let l = this._load.get(owner);
    if (!l) this._load.set(owner, l = { tick: this.tick, ms: 0, avg: 0, told: 0 });
    if (l.tick !== this.tick) {                               // a module may have several callbacks in one tick
      l.avg += (l.ms - l.avg) * AVERAGE;
      if (l.avg > HEAVY_MS) this.blame(owner, l);
      l.tick = this.tick;
      l.ms = 0;
    }
    l.ms += performance.now() - t0;
  }
  blame(owner, l) {
    if (l.told && this.now - l.told < NAME_EVERY) return;
    l.told = this.now;
    this.kernel.log.warn(`module "${owner ?? 'kernel'}" takes ${l.avg.toFixed(1)} ms of every tick in ${this.world.name} (${this.list.length} people)`);
  }
  slow(ms) {
    let worst = null, most = 0;
    for (const [owner, l] of this._load) if (l.tick === this.tick && l.ms > most) { worst = owner ?? 'kernel'; most = l.ms; }
    this.kernel.metrics.count('room.slowTicks');
    if (this._slowAt && this.now - this._slowAt < NAME_EVERY) return;
    this._slowAt = this.now;
    this.kernel.log.warn(`one tick in ${this.world.name} took ${ms.toFixed(0)} ms${worst ? `, ${most.toFixed(0)} ms of it in "${worst}"` : ''}`);
  }

  stream() {
    const until = performance.now() + STREAM_MS;
    for (const p of this.list) if (p._stream && this.kernel.net._bundle(p, () => p._stream.step(until))) p._stream = null;
    if (this.list.length > 1) this.list.push(this.list.shift());      // everybody is first in turn
  }

  /** What world.enter tells a person. */
  welcome(player, chunks) {
    const { kernel, world } = this;
    return {
      room: this.key, world: kernel.worlds._forClients(world), role: kernel.worlds.role(player.id, world.id),
      you: { netId: player.netId, x: player.x, y: player.y, z: player.z, yaw: player.yaw, warp: player._warp },
      players: this.list.map(p => p.wire()), props: this.props.all(), ents: this.ents.list.map(e => e.wire()), state: this.state.all(), chunks,
    };
  }

  close() { this.kernel.rooms._closeRoom(this); }
  /** Ends everything that was started for this room. */
  end() {
    this.closed = true;
    for (const stop of [...this._timers]) stop();
    this._ticks.clear();
    this.colliders.clear();
  }
}

/** The module that is registering something: known while it starts, otherwise read from the call stack. */
function ownerNow(kernel) {
  if (kernel.owner) return kernel.owner;
  const at = /[\\/]modules[\\/]([a-z0-9-]+)[\\/]/.exec((new Error().stack ?? '').replace(/node_modules/g, ''));
  return at ? at[1] : null;
}

export const TICK_MS = 1000 / TICK_HZ;
