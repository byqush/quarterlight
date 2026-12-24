// Moving without a browser: the real body of client/kernel/player.js in a small world, judged step by step by the real check of the server
// and by the claims of server/guard.js. Owner: L03, frozen.
//
//   const b = bench({ rules: { gravity: 24 }, build({ box, block, prop }) { box(0, 0, 0, 63, 3, 63, 'core:stone'); prop('motion:rail', 20, 4, 20, { data: { dz: -20 } }); },
//                     modes(app, motion) { motion.modes.set('grind', grindMode(app, motion)); }, claims(k, motion) { lines(k, motion); } });
//   b.at(20.5, 4, 40.5, 0);                            feet, yaw (0 looks to -Z), pitch
//   b.run(1.5, { forward: 1, sprint: true });          seconds, what is held. jump and crouch: true presses at the start of this run and holds
//   b.run(3, { jump: true }, p => { p.pitch = -0.4; }); called before every step
//   b.p                                                app.player: x, y, z, vx, vy, vz, mode, ...
//   b.trail                                            [{ t, x, y, z, vx, vy, vz, mode }], one entry per report, 20 a second
//   b.refused                                          [{ t, why, mode }]: has to stay empty for honest movement, and must not for a cheat
//   b.cheat([{ x, y, z, mode }, ...])                  reports without a body, one every 50 ms
//   b.heard, b.sent                                    sounds and bursts that were started; messages to the server
//
// The world is 128 x 96 x 128 cells of air. Time is simulated: a minute takes a fraction of a second.
import { Bus } from '../../../shared/bus.js';
import { DEFAULT_RULES, MODES, ORDER, PSTATE_HZ } from '../../../shared/constants.js';
import { Registries } from '../../../shared/registry.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { Colliders, Space } from '../../../shared/physics.js';
import { decodePState, opOf, OP } from '../../../shared/protocol.js';
import blocks from '../../../shared/blocks.js';
import register from '../shared/index.js';
import { layFields } from '../shared/fields.js';
import { createModes } from '../client/modes.js';
import { createGuard } from '../server/guard.js';
import { Room } from '../../../server/kernel/room.js';
import { MoveCheck } from '../../../server/kernel/room-move.js';
import { RoomPlayer } from '../../../server/kernel/room-player.js';

const reg = new Registries();
blocks(reg); register(reg);
const info = buildBlockInfo(reg), STEP = 1 / 60;
const noop = () => {};

globalThis.document ??= { addEventListener: noop, hidden: false };
globalThis.window ??= { addEventListener: noop };
const { createPlayer } = await import('../../../client/kernel/player.js');

export function bench({ rules: own = {}, build = noop, modes = noop, claims = noop } = {}) {
  let clock = 1e6, seq = 0;
  const rules = { ...DEFAULT_RULES, ...own }, voxels = new VoxelWorld([4, 3, 4], info), browser = new Colliders(), props = [], heard = [], sent = [], refused = [], trail = [];
  const world = { rules, spawn: [64, 10, 64, 0], system: false };

  // ── the server's side ─────────────────────────────────────────────────
  const listeners = new Bus(), ticks = new Set(), logs = { debug: noop, info: noop, warn: noop, error: noop };
  const kernel = { now: () => clock, log: logs, metrics: { count: noop }, bus: listeners, reg, worlds: { can: () => false }, provide: noop, tryUse: () => null, users: { get: () => null } };
  const room = Object.create(Room.prototype), solid = new Colliders();
  Object.assign(room, { kernel, world, voxels, colliders: solid, space: new Space(voxels, solid), list: [], players: new Map(), data: {}, tick: 0, ents: { list: [] }, _zone: {}, _ticks: ticks });
  room.onTick = fn => { ticks.add(fn); return () => ticks.delete(fn); };
  room.send = (type, data) => sent.push({ to: 'all', type, data });
  room.nextWarp = () => 0;
  let judging = false;                   // the check has just said no, so what follows is no claim that failed
  const them = {
    id: 'u1', name: 'Ann', user: { id: 'u1', role: 'user' }, room, x: 64, y: 10, z: 64, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 0, data: {}, shown: {},
    send(type, data) { sent.push({ to: 'me', type, data }); if (type === 'you.warp') player._warp(data); },
    _kernel: kernel, _touch: noop, _refuse: RoomPlayer.prototype._refuse, _letOut: RoomPlayer.prototype._letOut, _sendBack: RoomPlayer.prototype._sendBack, _remember: noop,
    respawn(reason = 'respawn') { this.teleport(...room.arrival(), reason); },
    extra(patch) { Object.assign(this.shown, patch); },
    warp: 0,
    allowSpeed(v, ms) { this._move.allowSpeed(v, ms); this._pushed('speed', ms + 600); },
    holds() { this._move.holds(); },
    _pushed(how, ms) { listeners.emit('player:pushed', { room, player: this, how, ms }); },
    impulse(x, y, z) { this._move.impulse(x, y, z); this._pushed('impulse', 1500); player.impulse(x, y, z); },
    teleport(x, y, z, yaw, reason) { put(x, y, z); if (reason === 'refused' && !judging) refused.push({ t: clock, why: 'claim', mode: them.mode }); them._move.reset(); them._pushed('teleport', 300); player._warp({ x, y, z, yaw, reason, warp: 0 }); },
  };
  const put = (x, y, z) => { them.x = x; them.y = y; them.z = z; them.vx = them.vy = them.vz = 0; };
  them._move = new MoveCheck(room, them);
  room.list.push(them); room.players.set(them.id, them);

  function report(s) {
    if (s.y < rules.voidY) return;
    const why = them._move.check(s, 1);
    if (why) { refused.push({ t: clock, why, mode: s.mode }); judging = true; them._refuse(why, s.yaw); judging = false; return; }
    Object.assign(them, { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, yaw: s.yaw, pitch: s.pitch, mode: s.mode, flags: s.flags });
  }
  function serverTick() { room.tick++; solid.seek(clock); for (const fn of ticks) fn(0.05, clock); }

  // ── the browser's side ────────────────────────────────────────────────
  const updates = [], fixed = [], state = new Map([['me', { id: 'u1', role: 'user' }], ['role', 'visitor'], ['mode', 'play'], ['state', {}]]);
  const held = new Set(), fresh = new Set(), space = new Space(voxels, browser), handlers = new Map();
  const sort = list => list.sort((a, b) => a.order - b.order);
  const near = { t: 0 };
  const app = {
    id: 'motion', owner: 'motion', reg, bus: new Bus(), log: logs, tryUse: () => null, provide: noop,
    store: { get: key => state.get(key), set: (key, v) => state.set(key, v), on: () => noop },
    settings: { get: () => undefined, set: noop, define: noop, on: () => noop },
    net: {
      online: true, now: () => clock, ping: 0, on: () => noop, binary: () => noop,
      send(type, data) { sent.push({ to: 'server', type, data }); handlers.get(type)?.({ user: them.user, room, player: them, send: them.send }, data); },
      request(type, data) { app.net.send(type, data); return new Promise(noop); },
      sendBinary(buf) {
        const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
        if (opOf(bytes) !== OP.PSTATE) return;
        const s = decodePState(bytes);
        if (typeof s.mode === 'number') s.mode = MODES[s.mode];
        trail.push({ t: clock, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, mode: s.mode });
        report({ ...s, seq: ++seq });
      },
    },
    engine: { alpha: 1, time: 0, onUpdate(fn, order = 0) { updates.push({ fn, order }); sort(updates); return noop; }, onFixed(fn, order = 0) { fixed.push({ fn, order }); sort(fixed); return noop; } },
    voxels: { world: voxels, get: (x, y, z) => voxels.get(x, y, z) },
    physics: {
      colliders: browser, _space: space,
      ray(o, d, max) {
        const a = voxels.raycast(o, d, max), c = browser.ray(o, d, a ? a.t : max), hit = c ?? a;
        if (!hit) return null;
        near.t = hit.t;
        return { t: hit.t, point: [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t], normal: [hit.nx, hit.ny, hit.nz], kind: c ? (c.tag?.kind ?? 'mover') : 'block', block: c ? undefined : [a.x, a.y, a.z], cell: a?.cell };
      },
    },
    input: {
      move: { x: 0, z: 0 }, look: { x: 0, y: 0 }, device: 'keys', held: id => held.has(id), pressed: id => fresh.has(id), action: () => noop, actions: () => [], glyph: () => '', rumble: noop, press: () => false,
      _typing: () => false, _stepped() { fresh.clear(); },
    },
    audio: { play: (id, o) => heard.push({ t: clock, id, ...o }), loop: id => { heard.push({ t: clock, id }); return { stop: noop, set: noop }; }, define: noop },
    fx: { burst: (id, at) => heard.push({ t: clock, id, at: [...at] }), define: noop, beam: noop, label: noop, names: () => [] },
    camera: { shake: noop, fov: noop, push: () => noop, mode: 'third' },
    props: { all: type => props.filter(p => type === undefined || p.type === type), get: id => props.find(p => p.id === id) ?? null, model: noop },
    ui: { fade: () => Promise.resolve(), toast: noop, hud: () => ({ show: noop, remove: noop }), root: null },
    players: { all: () => [], get: () => null },
    _report(owner, err, where) { throw Object.assign(err, { message: `${where}: ${err.message}` }); },
  };
  const player = app.player = createPlayer(app);
  const motion = { can: what => player.can(what), modes: createModes(app), calm: () => false, free: () => true, rumble: noop, hint: noop, later: fn => fn() };

  // ── building ──────────────────────────────────────────────────────────
  const cellOf = (id, shape = 0, rot = 0) => { if (!id) return 0; const def = reg.blocks.get(id); if (!def) throw new Error(`there is no block "${id}"`); return makeCell(def.num, typeof shape === 'string' ? SHAPE[shape.toUpperCase()] : shape, rot); };
  const tools = {
    block(x, y, z, id, shape, rot) { voxels.set(x, y, z, cellOf(id, shape, rot)); },
    box(x0, y0, z0, x1, y1, z1, id) { const c = cellOf(id); for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) voxels.set(x, y, z, c); },
    /** A thing with its fields on both sides. Things of other modules only have their plain colliders in the real world, so they are not solid here. */
    prop(type, x, y, z, { yaw = 0, scale = 1, data = {} } = {}) {
      const def = reg.props.get(type), p = { id: `p${props.length + 1}`, type, x, y, z, yaw, scale, data: { ...def.data, ...data }, by: null };
      props.push(p);
      layFields(browser, p); layFields(solid, p);
      if (Array.isArray(def.colliders)) for (const c of [browser, solid]) c.set(`prop:${p.id}`, def.colliders.map(b => ({ c: [x + b.c[0] * scale, y + b.c[1] * scale, z + b.c[2] * scale], h: b.h.map(v => v * scale), yaw })), { kind: 'prop', id: p.id });
      return p;
    },
  };
  handlers.set('respawn', () => them.respawn());
  build(tools);
  const k = { ...kernel, db: { tx: fn => fn() }, props: { handle: noop }, net: { on: (type, opts, fn) => handlers.set(type, fn), toUser: noop, toAll: noop }, scores: { define: noop, submit: () => ({ best: false, rank: 0 }), top: () => [], rank: () => 0 }, store: { get: (s, key, f) => f, set: noop }, after: () => noop, every: () => noop, fail: text => { throw new Error(text); } };
  const guard = createGuard(k);
  claims(k, { claim: guard.claim, may: guard.may, deny: guard.deny, handle: noop, props: (r, type) => props.filter(p => p.type === type) });
  modes(app, motion);
  listeners.emit('room:open', { room });
  player._enter({ x: 64, y: 10, z: 64, yaw: 0, warp: 0 }, world, 'visitor');

  let half = 0, beat = 0;
  function frame(each) {
    clock += STEP * 1000;
    for (const u of updates) if (u.order < ORDER.SIM) u.fn(STEP, clock / 1000);
    each?.(player);
    for (const f of fixed) f.fn(STEP, ++beat);
    for (const u of updates) if (u.order >= ORDER.SIM) u.fn(STEP, clock / 1000);
    if ((half += STEP) >= 1 / PSTATE_HZ) { half -= 1 / PSTATE_HZ; serverTick(); }
  }

  return {
    app, motion, room, them, rules, voxels, trail, refused, heard, sent, props, p: player, tools, MODES,
    get now() { return clock; },
    at(x, y, z, yaw = 0, pitch = 0) {
      put(x, y, z); them._move.reset(); them.data = {};
      player._warp({ x, y, z, yaw, reason: 'test', warp: 0 });
      player.yaw = yaw; player.pitch = pitch;
      held.clear(); fresh.clear();
    },
    run(seconds, keys = {}, each) {
      const { forward = 0, side = 0, ...rest } = keys;
      app.input.move.z = -forward; app.input.move.x = side;
      for (const id of ['jump', 'crouch', 'sprint', ...Object.keys(rest)]) { if (rest[id]) { fresh.add(id); held.add(id); } else held.delete(id); }
      for (let n = Math.round(seconds / STEP); n > 0; n--) frame(each);
      return player;
    },
    cheat(steps) { for (const s of steps) { clock += 50; report({ yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, flags: 0, ...s, seq: ++seq }); serverTick(); } },
  };
}
