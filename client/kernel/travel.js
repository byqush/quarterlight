// From one world to the next: cover the picture, take the old world down, build the new one from what the server sends,
// wait until there is ground under the feet, and only then show it.
//
// After a broken line the picture stays. The page tells the server what it holds of the room, gets what is different, and brings its people,
// things and blocks up to date (_resume). Only when that is not possible is the picture covered and everything built anew.
import { OP, decodeChunk, decodeEdits, decodeSnap, rleDecode, sumOf } from '../../shared/protocol.js';
import { CHUNK_CELLS, ORDER } from '../../shared/constants.js';
import { HOLD } from './net.js';

const HOME = 'overglass';
const INK = '#0d1020';
const REQUEST_LIMIT = 45000;       // a world that nobody visited yet may have to be generated first
const GROUND_LIMIT = 15000;        // after this long we land anyway: a slow computer beats a locked door
const PROPS_LIMIT = 4000;
const SHADERS_LIMIT = 5000;          // ms a slow graphics driver may take before we go in anyway
const REHEARSAL_LIMIT = 1500;        // ms the graphics card may take for the first pictures behind the curtain
const LEAVE_LIMIT = 5000;
const TICK = 250;                  // ms between two looks at the time that is left
const NEAR = 40;                   // metres around the arrival point that must be drawn
const VISITED = 'ql.visited';
const REST = 700;                  // ms without a line until the body stands still; a shorter break is nobody's business
const PIECE = 4;                   // ms per frame for the sums of the chunks
const FEW = 3000;                  // so many different cells of a chunk are exchanged one by one, with more of them it is built anew

const sleep = ms => new Promise(done => setTimeout(done, ms));
/** Resolves true when the promise is done in time, false when it is late or fails. */
const within = (promise, ms) => Promise.race([Promise.resolve(promise).then(() => true, () => false), sleep(ms).then(() => false)]);

/** True when the journey ends in time. Only time with a connection counts: without one the page goes on trying, and the sign at the top says so. */
export function arrives(landing, online, limit = REQUEST_LIMIT) {
  let timer = 0, left = limit;
  const late = new Promise(done => { timer = setInterval(() => { if (online() && (left -= TICK) <= 0) done(false); }, TICK); });
  return Promise.race([landing.then(() => true), late]).finally(() => clearInterval(timer));
}

/** True the first time this player sees this world in this browser. */
export function firstVisit(storage, userId, worldId) {
  try {
    const all = JSON.parse(storage.getItem(VISITED) ?? '{}'), mine = Array.isArray(all[userId]) ? all[userId] : [];
    if (mine.includes(worldId)) return false;
    all[userId] = [...mine, worldId].slice(-500);
    storage.setItem(VISITED, JSON.stringify(all));
    return true;
  } catch { return false; }
}

/** Applies a world.update patch to the world object everybody holds, so nobody keeps an old copy of its rules. */
export function patchWorld(world, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if ((key === 'env' || key === 'rules') && value && world[key]) Object.assign(world[key], value);
    else world[key] = value;
  }
  return world;
}

// ── what the page holds, in short ─────────────────────────────────────────
/** Four bytes for every sum, as letters. */
export function packSums(sums) {
  const bytes = new Uint8Array(sums.buffer, sums.byteOffset, sums.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
/** The sums of a world. Each is worked out once per version of its chunk, in pieces, so that no frame has to wait for all of them. */
export class Sums {
  constructor(world) { this.world = world; this.all = new Uint32Array(world.count); this.of = new Float64Array(world.count).fill(-1); }
  forget(i) { this.of[i] = -1; }
  /** Goes on until the given moment. True when every sum is right. */
  work(until) {
    const { world: { data, versions, count }, all, of } = this;
    for (let i = 0; i < count; i++) {
      if (of[i] === versions[i]) continue;
      all[i] = data[i] === null ? 0 : sumOf(data[i]);
      of[i] = versions[i];
      if (data[i] !== null && performance.now() > until) return false;
    }
    return true;
  }
}

/** Do two JSON values say the same? The order of keys does not matter. */
export function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => k in b && same(a[k], b[k]));
}
/** What has to be patched in `old` so that it says what `next` says, or null. */
export function changes(old, next, keys = Object.keys(next)) {
  let out = null;
  for (const k of keys) if (!same(old[k], next[k])) (out ??= {})[k] = next[k] ?? null;
  return out;
}

export function createTravel(app) {
  const { net, bus, store } = app;
  let transition = null, room = null, trip = null, leaving = null;
  let runs = 0, ready = null, state = {}, landed = false;            // runs counts arrivals; an older one that is still waiting gives up
  let landing = 0;                                                    // the run that reached the ground last
  let warp = 0;                                                       // number of the last teleport we obeyed
  let sums = null, mend = null, own = null, rest = 0, returning = false, gone = false;      // for the way back after a broken line, see below

  // ── covering and uncovering the picture ───────────────────────────────
  const plain = { leave: () => app.ui.fade(1, 320, INK), arrive: () => app.ui.fade(0, 520, INK) };

  async function play(step, info) {
    const own = transition;
    if (own) {
      try {
        const done = await Promise.race([Promise.resolve(own[step](info)).then(() => true), sleep(LEAVE_LIMIT).then(() => false)]);
        if (!done) app.log.warn(`The travel effect did not finish its "${step}" in time.`);
        return;
      } catch (err) { app._report(own.owner, err, `travel ${step}`); }
    }
    await plain[step]();
  }

  function cover(info) {
    if (leaving) return leaving;
    window.QL_READY = false;
    travel.busy = true;
    app.ui.closeAll();
    app.player.hold('travel', true);
    store.set('mode', 'travel');
    leaving = play('leave', info);
    return leaving;
  }
  /** The world is ours again, but still covered: what is told now may be built behind the curtain. */
  function stand() {
    leaving = null;
    travel.busy = false;
    app.ui.busy(false);
    store.set('mode', 'play');
  }
  function show(info) {
    app.engine._curtain(false);
    app.player.hold('travel', false);
    const shown = play('arrive', info);
    bus.emit('world:shown', {});
    return shown;
  }

  // ── going somewhere ───────────────────────────────────────────────────
  async function to(worldId, opts = {}) {
    if (trip || travel.busy) throw new Error('You are already on your way.');
    if (!net.online || returning) {
      const err = new Error('There is no connection right now. Your place here is kept, go on when it is back.');
      app.ui.toast(err.message, { kind: 'warn' });
      throw err;
    }
    if (typeof worldId !== 'string' || !worldId) throw new Error('This door leads nowhere yet.');
    const info = { to: worldId, from: store.get('world') ?? null, world: null, instance: opts.instance ?? null };
    const mine = trip = { info, opts };
    mine.landing = new Promise((resolve, reject) => { mine.resolve = resolve; mine.reject = reject; });
    mine.landing.catch(() => {});
    const covered = cover(info);
    try {
      const ask = { world: worldId };
      if (opts.instance) ask.instance = opts.instance;
      if (opts.at) ask.at = opts.at.slice(0, 3);
      try { await net.request('travel', ask, { timeout: REQUEST_LIMIT, direct: true }); } catch (err) {
        // The line dropped after the question was asked. _resume asks again, and tells us when that is refused.
        if (!err.offline) throw err;
        if (!(await arrives(mine.landing, () => net.online))) throw err;
        if (!arrivedAt(worldId)) throw mine.failed ?? err;
      }
      if (!(await arrives(mine.landing, () => net.online))) throw new Error('That world did not open in time. Try again in a moment.');
      if (mine.failed) throw mine.failed;                                // the line broke on the way, and that door is shut now
    } catch (err) {
      await covered;
      if (trip === mine) trip = null;
      travel.busy = false;
      if (room && leaving) { stand(); await show(info); }                          // back to where we were; without a world the picture stays covered
      app.ui.toast(err.message, { kind: 'bad' });
      throw err;
    } finally {
      if (trip === mine) trip = null;
    }
  }
  const arrivedAt = id => !!room && (room.world.id === id || room.world.slug === id);

  // ── one world down, the next one up ───────────────────────────────────
  function safely(part, fn) { try { fn(); } catch (err) { app._report('kernel', err, part); } }

  function unload() {
    if (!room) return;
    if (landed) bus.emit('world:leave', {});
    landed = false;
    room = null;
    state = {};
    sums = own = null;
    for (const part of ['props', 'ents', 'players']) safely(`${part} clear`, () => app[part]._clear());
    safely('player leave', () => app.player._leave());
    safely('voxels leave', () => app.voxels._leave());
  }

  function load(d, opts) {
    const { world, role } = d, you = { ...d.you };
    if (Number.isFinite(opts?.yaw)) you.yaw = opts.yaw;
    room = { key: d.room, world, role, you, instance: opts?.instance ?? null };
    state = { ...d.state };
    if (Number.isFinite(you.warp)) warp = you.warp;
    ready = {};
    ready.promise = new Promise(done => { ready.done = done; });
    if (!d.chunks) ready.done();
    store.set('world', world);
    store.set('role', role);
    store.set('state', state);
    safely('env', () => app.engine._env(world.env, true));
    safely('voxels enter', () => app.voxels._enter(world));
    safely('player enter', () => app.player._enter(you, world, role));
    if (Number.isFinite(opts?.pitch)) app.player.pitch = opts.pitch;
    app.player.hold('travel', true);
    safely('players enter', () => app.players._enter(d.players ?? []));
    safely('ents enter', () => app.ents._enter(d.ents ?? []));
    safely('props enter', () => app.props._enter(d.props ?? []));
  }

  let warming = 0;
  const shaders = async () => { warming++; try { await app.engine._warm(); } catch (err) { app._report('kernel', err, 'shaders'); } finally { warming--; } };

  /** world.enter arrived, asked for or not: a door on the server may also move us. */
  async function enter(d) {
    const run = ++runs, info = trip?.info ?? { to: d.world.id, from: room?.world ?? null, world: null, instance: null }, opts = trip?.opts;
    info.world = d.world;
    mend?.done(false);
    if (room && room.world.id !== d.world.id) net._leaveWorld(room.world);       // what still waits for an answer belongs to the world we come from
    net._hold(HOLD.ALL);
    await cover(info);
    if (run !== runs) return;
    const again = room?.key === d.room;                         // the same place after a lost connection
    if (room?.world.id === d.world.id) redo(d.props ?? []);
    unload();
    app.engine._curtain(true);
    load(d, opts);
    net._hold(HOLD.MODULES);
    const slow = setTimeout(() => { if (run === runs) app.ui.busy(true, `Opening ${d.world.name}`); }, 900);
    const { x, y, z } = d.you, t0 = performance.now();
    const early = setInterval(() => { if (!warming) shaders(); }, 250);                   // the driver can begin while the rest is still on its way
    let solid = await within(ready.promise, GROUND_LIMIT);
    if (run === runs) safely('edits again', () => net._enterWorld(d.world.id));
    if (run === runs && solid) solid = await within(app.voxels._settled(x, y, z, NEAR), Math.max(1000, GROUND_LIMIT - (performance.now() - t0)));
    if (run === runs) await within(app.props._settled(x, y, z, NEAR), PROPS_LIMIT);
    if (run === runs) await within(shaders(), SHADERS_LIMIT);
    clearInterval(early);
    clearTimeout(slow);
    if (run !== runs) return;
    if (!solid) app.log.warn('The ground was not finished in time, arriving anyway.');
    await announce(info, run, again);
  }

  async function announce(info, run, again) {
    const { world, role } = room;
    landed = true;
    landing = run;
    stand();
    bus.emit('world:enter', { world, role, first: !again && firstVisit(localStorage, store.get('me')?.id ?? '', world.id) });
    if (run !== runs) return;                                   // a listener sent us on at once
    for (const key of Object.keys(state)) bus.emit('state', { key, value: state[key] });
    net._hold(HOLD.NONE);
    trip?.resolve();
    // Modules put their own things into the world when they hear that somebody has arrived. Their shaders are built together before the curtain opens,
    // not one after the other in the first picture.
    await within(shaders(), SHADERS_LIMIT);
    if (landing !== run || travel.busy) return;                 // we were sent on meanwhile: the picture stays covered for the next arrival
    await within(app.engine._rehearse(), REHEARSAL_LIMIT);
    if (landing !== run || travel.busy) return;
    await show(info);
    let frames = 0;
    const off = app.engine.onUpdate(() => {
      if (++frames < 3) return;
      off();
      if (run === runs) window.QL_READY = true;
    }, ORDER.LATE);
  }

  // ── the same room again after a broken line ───────────────────────────
  /** The line is gone. A moment later the body stands still, because nobody would believe where it walks; looking around goes on. */
  function lineLost() {
    runs++;                                                     // what was still on its way will be sent anew
    mend?.done(false);
    net._hold(HOLD.NONE);
    clearTimeout(rest);
    rest = setTimeout(() => app.player.hold('line', true), REST);
    if (travel.busy) app.ui.busy(true, 'The connection was lost on the way. Trying again');
    prepare(runs);
  }
  function lineBack() {
    clearTimeout(rest);
    app.player.hold('line', false);
  }
  const sumsOf = world => (sums?.world === world ? sums : sums = new Sums(world));
  /** Most of the work is done while there is nothing to wait for. */
  async function prepare(run) {
    while (run === runs && landed && app.voxels.world && !sumsOf(app.voxels.world).work(performance.now() + PIECE)) await sleep(16);
  }

  /** What we know of the room, for the server to compare. */
  async function question() {
    const { world } = app.voxels, s = sumsOf(world), { player } = app;
    while (!s.work(performance.now() + PIECE * 2)) await sleep(0);
    const { x, y, z } = player.body ?? player;                  // the body, not the smoothed picture of it
    return { room: room.key, role: room.role, size: world.chunks, netId: app.players.get(store.get('me')?.id)?.netId ?? 0, warp, at: [x, y, z], yaw: player.yaw, mode: player.mode, sums: packSums(s.all) };
  }

  function renew(patch) {
    patchWorld(room.world, patch);
    if (patch.env) app.engine._env(room.world.env, false);
    store.set('world', room.world);
    bus.emit('world:update', { patch });
  }
  function people(list) {
    const here = new Set(list.map(P => P.id));
    app.players._settle();
    for (const p of app.players.all()) if (!here.has(p.id)) app.players._leaveOne(p.id, 'travel');
    for (const P of list) {
      const p = app.players.get(P.id);
      if (!p || p.netId !== P.netId) { app.players._join(P); continue; }
      const patch = changes(p, P, ['name', 'color', 'initials', 'role', 'equipped']) ?? {}, extra = {};
      for (const k of new Set([...Object.keys(p.extra), ...Object.keys(P.extra)])) if (!same(p.extra[k], P.extra[k])) extra[k] = P.extra[k] ?? null;
      if (!same(p.recipe, P.avatar)) patch.avatar = P.avatar;
      if (Object.keys(extra).length) patch.extra = extra;
      if (Object.keys(patch).length) app.players._patch(P.id, patch);
    }
    app.players._snap(list, net.now());                         // those who stand still would be told about only once a second
  }
  /** The server was cut off and may have lost the things I placed, moved or took away last. They are asked for once more. */
  function redo(list) {
    if (!net._cut) return;
    const jobs = app.props._redo(list);
    if (!jobs.length) return;
    const off = bus.on('net:back', async () => {
      off();
      const n = (await Promise.allSettled(jobs.map(job => job()))).filter(r => r.status === 'rejected').length;
      if (n) app.ui.toast(`${n === 1 ? 'One thing' : `${n} things`} you changed last did not make it. Have a look around.`, { kind: 'warn' });
    });
  }
  function things(list) {
    const there = new Set(list.map(p => p.id)), gone = app.props.all().filter(p => !there.has(p.id)).map(p => p.id);
    if (gone.length) app.props._remove(gone);
    for (const prop of list) {
      const old = app.props.get(prop.id);
      if (!old) { app.props._add(prop); continue; }
      const data = prop.data ?? {}, patch = changes(old, { x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw ?? 0, scale: prop.scale || 1 }) ?? {};
      if (old.type !== prop.type || Object.keys(old.data).some(k => !(k in data))) { app.props._remove([prop.id]); app.props._add(prop); continue; }
      if (!same(old.data, data)) patch.data = data;
      if (Object.keys(patch).length) app.props._patch(prop.id, patch);
    }
  }
  function beings(list) {
    const there = new Set(list.map(e => e.id));
    for (const ent of app.ents.all()) if (!there.has(ent.id)) app.ents._remove(ent.id);
    for (const E of list) {
      const ent = app.ents.get(E.id);
      if (!ent || ent.netId !== E.netId || ent.type !== E.type || ent.owner !== (E.owner ?? null) || ent.mine || !same(ent.state, E.state ?? {})) app.ents._add(E);
    }
    app.ents._snap(list, net.now());
  }
  function facts(next) {
    const old = state;
    state = { ...next };
    store.set('state', state);
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) if (!same(old[key], next[key])) bus.emit('state', { key, value: next[key] ?? null });
  }

  /** world.back: the server let us in again. Everything that is not a block is compared here, at once. */
  function back(d) {
    if (!mend || !landed || d.room !== room.key) { app.log.warn('The server sent a room again that nobody asked for.'); return; }
    own = guesses();
    safely('world again', () => { const patch = changes(room.world, d.world); if (patch) renew(patch); });
    safely('players again', () => people(d.players ?? []));
    safely('ents again', () => beings(d.ents ?? []));
    safely('props again', () => { redo(d.props ?? []); things(d.props ?? []); });
    safely('state again', () => facts(d.state ?? {}));
    if (d.you.warp === warp) return;
    warp = d.you.warp;                                          // it could not leave us where we are
    safely('player again', () => app.player._warp({ ...d.you, reason: 'back' }));
  }
  /** Cells that show edits the server has not answered: chunk -> cells in it. What the server says about them has to reach their bookkeeping. */
  function guesses() {
    const { world } = app.voxels, all = new Map();
    for (const buf of net._unanswered()) {
      const { cells } = decodeEdits(buf);
      for (let i = 0; i < cells.length; i += 4) {
        const x = cells[i], y = cells[i + 1], z = cells[i + 2], chunk = world.chunkIndex(x >> 5, y >> 5, z >> 5);
        let set = all.get(chunk);
        if (!set) all.set(chunk, set = new Set());
        set.add((x & 31) | ((z & 31) << 5) | ((y & 31) << 10));
      }
    }
    return all;
  }
  /** A chunk that was changed while we were away. Few cells go the way of edits: they appear at once, and my own unanswered ones stay in sight. */
  function again(c) {
    const { world } = app.voxels, cells = [];
    if (!world?.hasChunk(c.cx, c.cy, c.cz)) return;
    const i = world.chunkIndex(c.cx, c.cy, c.cz), now = world.data[i], next = rleDecode(c.pairs), mine = own?.get(i);
    for (let k = 0; k < CHUNK_CELLS && cells.length <= FEW * 4; k++) {
      if ((now === null ? 0 : now[k]) !== next[k] || mine?.has(k)) cells.push(c.cx * 32 + (k & 31), c.cy * 32 + (k >> 10), c.cz * 32 + (k >> 5 & 31), next[k]);
    }
    if (cells.length <= FEW * 4) app.voxels._edits({ by: 0, opId: 0, cells }); else app.voxels._chunk(c);
  }

  const here = () => ({ world: room.world.id, at: [app.player.x, app.player.y, app.player.z], ...(room.instance && { instance: room.instance }) });
  /** The old way: the picture is covered, and everything comes anew. */
  async function anew(ask, run) {
    if (!net.online) return;
    await net.request('travel', ask, { direct: true, timeout: REQUEST_LIMIT });
    await arrival(run);
  }
  const home = run => anew({ world: HOME }, run);
  /** Until the world the server puts us in has ground under our feet. */
  async function arrival(run) {
    const t0 = performance.now();
    while (landing <= run && net.online && performance.now() - t0 < GROUND_LIMIT * 2) await sleep(50);
  }
  /** The world on the screen was taken down while the line was gone. */
  function worldGone() { gone = true; net._dropEdits(); }
  /** Asks to go on in the room that is on the screen. False when the server cannot, or not in time. */
  async function goOn(run) {
    const q = await question();
    if (run !== runs) return true;                              // lost again: the next line does this again
    const m = mend = {};
    m.promise = new Promise(done => { m.done = done; });
    try {
      const { way, gone: taken } = await net.request('resume', q, { direct: true, timeout: REQUEST_LIMIT });
      if (taken) worldGone();
      if (way !== 'back') { await arrival(run); return true; }
      const done = await Promise.race([m.promise, sleep(GROUND_LIMIT).then(() => null)]);
      if (done === false && net.online) await arrival(run);     // another world came in between
      return done !== null;
    } finally { if (mend === m) mend = null; }
  }

  // ── frames from the server ────────────────────────────────────────────
  net.on('world.back', back);
  net.on('world.enter', d => { enter(d).catch(err => { app._report('kernel', err, 'world.enter'); trip?.reject(new Error('That world could not be opened.')); }); });
  net.on('world.ready', () => { ready?.done(); mend?.done(true); });
  net.on('world.update', ({ patch }) => { if (room && patch) renew(patch); });
  net.on('world.role', ({ role }) => { if (room) { room.role = role; store.set('role', role); } });
  net.on('state', ({ key, value }) => {
    if (value === null || value === undefined) delete state[key]; else state[key] = value;
    store.set('state', state);
    if (landed) bus.emit('state', { key, value: value ?? null });     // before landing they are announced all at once
  });
  net.binary(OP.CHUNK, bytes => {
    const c = decodeChunk(bytes), { world } = app.voxels;
    if (own) again(c); else app.voxels._chunk(c);
    if (sums && world?.hasChunk(c.cx, c.cy, c.cz)) sums.forget(world.chunkIndex(c.cx, c.cy, c.cz));
  });
  net.binary(OP.EDITS, bytes => app.voxels._edits(decodeEdits(bytes)));
  net.binary(OP.SNAP, bytes => {
    if (!room) return;
    const snap = decodeSnap(bytes);
    if (snap.players.length) app.players._snap(snap.players, snap.serverTime);
    if (snap.ents.length) app.ents._snap(snap.ents, snap.serverTime);
  });
  net.on('edit.reject', d => { app.voxels._reject(d.op, d.reason); if (d.reason && !net._mending(d.op)) app.ui.toast(d.reason, { kind: 'warn' }); });
  net.on('you.warp', d => { warp = d.warp ?? warp; app.player._warp(d); });
  net.on('you.impulse', d => app.player.impulse(d.x, d.y, d.z));
  net.on('player.join', d => app.players._join(d.player));
  net.on('player.leave', d => app.players._leaveOne(d.id, d.reason));
  net.on('player.update', d => app.players._patch(d.id, d.patch));
  net.on('prop.add', d => app.props._add(d.prop));
  net.on('prop.update', d => app.props._patch(d.id, d.patch));
  net.on('prop.remove', d => app.props._remove(d.ids));
  net.on('ent.add', d => app.ents._add(d.ent));
  net.on('ent.state', d => app.ents._state(d.id, d.patch));
  net.on('ent.owner', d => app.ents._owner(d.id, d.owner));
  net.on('ent.remove', d => app.ents._remove(d.id));

  bus.on('net:lost', lineLost);

  const travel = {
    busy: false,
    to,
    home: () => to(HOME),
    transition(t) {
      if (typeof t?.leave !== 'function' || typeof t.arrive !== 'function') throw new Error('travel.transition needs leave and arrive.');
      transition = { leave: t.leave.bind(t), arrive: t.arrive.bind(t), owner: app.owner };
    },

    /**
     * After a reconnect. On the way somewhere: we ask for that again. Otherwise the server compares the room on the screen with its own and the
     * picture stays. When a room is closed or gone, the way leads home.
     */
    async _resume() {
      if (!room && !trip) return;
      const run = runs;
      returning = true;
      gone = false;
      try {
        if (trip) {
          const mine = trip, { instance, at } = mine.opts;
          try { await anew({ world: mine.info.to, ...(instance && { instance }), ...(at && { at: at.slice(0, 3) }) }, run); return; } catch (err) {
            if (err.offline) throw err;
            mine.failed = err;
          }
          // That door stays shut. The world we come from may still be there, under the cover.
          if (landed && await goOn(run)) { if (run === runs) mine.reject(mine.failed); return; }
          await home(run);
          return;
        }
        if (landed) {
          let ok = false;
          try { ok = await goOn(run); } catch (err) { if (err.offline) throw err; }
          if (ok && run === runs && leaving) { stand(); await show({ to: room.world.id, from: room.world, world: room.world, instance: room.instance }); }      // the server had begun to move us, and thought better of it
          if (ok) return;
        }
        try { await anew(here(), run); } catch (err) {
          if (err.offline) throw err;
          if (/does not exist/.test(err.message)) worldGone();         // app.js reads it the same way
          await home(run);
          if (!gone) app.ui.toast(`${err.message} You are in the city.`, { kind: 'warn' });
        }
      } finally {
        returning = false;
        if (gone && net.online) app.ui.toast(`That world is gone.${arrivedAt(HOME) ? ' You are in the city.' : ''}`, { kind: 'warn' });
        if (net.online) lineBack();
        if (landed && !leaving) window.QL_READY = true;
      }
    },
  };
  return travel;
}
