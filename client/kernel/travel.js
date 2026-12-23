// From one world to the next: cover the picture, take the old world down, build the new one from what the server sends,
// wait until there is ground under the feet, and only then show it.
import { OP, decodeChunk, decodeEdits, decodeSnap } from '../../shared/protocol.js';
import { ORDER } from '../../shared/constants.js';
import { HOLD } from './net.js';

const HOME = 'overglass';
const INK = '#0d1020';
const REQUEST_LIMIT = 45000;       // a world that nobody visited yet may have to be generated first
const GROUND_LIMIT = 15000;        // after this long we land anyway: a slow computer beats a locked door
const PROPS_LIMIT = 4000;
const SHADERS_LIMIT = 5000;          // ms a slow graphics driver may take before we go in anyway
const LEAVE_LIMIT = 5000;
const NEAR = 40;                   // metres around the arrival point that must be drawn
const VISITED = 'ql.visited';

const sleep = ms => new Promise(done => setTimeout(done, ms));
/** Resolves true when the promise is done in time, false when it is late or fails. */
const within = (promise, ms) => Promise.race([Promise.resolve(promise).then(() => true, () => false), sleep(ms).then(() => false)]);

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

export function createTravel(app) {
  const { net, bus, store } = app;
  let transition = null, room = null, trip = null, leaving = null;
  let runs = 0, ready = null, state = {}, landed = false;            // runs counts arrivals; an older one that is still waiting gives up
  let landing = 0;                                                    // the run that reached the ground last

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
  function uncover(info) {
    app.engine._curtain(false);
    leaving = null;
    travel.busy = false;
    app.player.hold('travel', false);
    app.ui.busy(false);
    store.set('mode', 'play');
    return play('arrive', info);
  }

  // ── going somewhere ───────────────────────────────────────────────────
  async function to(worldId, opts = {}) {
    if (trip || travel.busy) throw new Error('You are already on your way.');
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
        // The line dropped after the question was asked. Whatever world the server puts us in next tells whether it was heard.
        if (!err.offline || !(await within(mine.landing, REQUEST_LIMIT)) || !arrivedAt(worldId)) throw err;
      }
      if (!(await Promise.race([mine.landing.then(() => true), sleep(REQUEST_LIMIT).then(() => false)]))) throw new Error('That world did not open in time. Try again in a moment.');
    } catch (err) {
      await covered;
      if (trip === mine) trip = null;
      travel.busy = false;
      if (room && leaving) await uncover(info);                          // back to where we were; without a world the picture stays covered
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
    for (const part of ['props', 'ents', 'players']) safely(`${part} clear`, () => app[part]._clear());
    safely('player leave', () => app.player._leave());
    safely('voxels leave', () => app.voxels._leave());
  }

  function load(d, opts) {
    const { world, role } = d, you = { ...d.you };
    if (Number.isFinite(opts?.yaw)) you.yaw = opts.yaw;
    room = { key: d.room, world, role, you, instance: opts?.instance ?? null };
    state = { ...d.state };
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

  /** world.enter arrived, asked for or not: a door on the server may also move us. */
  async function enter(d) {
    const run = ++runs, info = trip?.info ?? { to: d.world.id, from: room?.world ?? null, world: null, instance: null }, opts = trip?.opts;
    info.world = d.world;
    net._hold(HOLD.ALL);
    await cover(info);
    if (run !== runs) return;
    const again = room?.key === d.room;                         // the same place after a lost connection
    unload();
    app.engine._curtain(true);
    load(d, opts);
    net._hold(HOLD.MODULES);
    const slow = setTimeout(() => { if (run === runs) app.ui.busy(true, `Opening ${d.world.name}`); }, 900);
    const { x, y, z } = d.you, t0 = performance.now();
    const shaders = () => app.engine._warm().catch(err => app._report('kernel', err, 'shaders')), early = setInterval(shaders, 250);       // the driver can begin while the rest is still on its way
    let solid = await within(ready.promise, GROUND_LIMIT);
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
    const shown = uncover(info);
    bus.emit('world:enter', { world, role, first: !again && firstVisit(localStorage, store.get('me')?.id ?? '', world.id) });
    if (run !== runs) return;                                   // a listener sent us on at once
    for (const key of Object.keys(state)) bus.emit('state', { key, value: state[key] });
    net._hold(HOLD.NONE);
    trip?.resolve();
    await shown;
    let frames = 0;
    const off = app.engine.onUpdate(() => {
      if (++frames < 3) return;
      off();
      if (run === runs) window.QL_READY = true;
    }, ORDER.LATE);
  }

  // ── frames from the server ────────────────────────────────────────────
  net.on('world.enter', d => { enter(d).catch(err => { app._report('kernel', err, 'world.enter'); trip?.reject(new Error('That world could not be opened.')); }); });
  net.on('world.ready', () => ready?.done());
  net.on('world.update', ({ patch }) => {
    if (!room || !patch) return;
    patchWorld(room.world, patch);
    if (patch.env) app.engine._env(room.world.env, false);
    store.set('world', room.world);
    bus.emit('world:update', { patch });
  });
  net.on('state', ({ key, value }) => {
    if (value === null || value === undefined) delete state[key]; else state[key] = value;
    store.set('state', state);
    if (landed) bus.emit('state', { key, value: value ?? null });     // before landing they are announced all at once
  });
  net.binary(OP.CHUNK, bytes => app.voxels._chunk(decodeChunk(bytes)));
  net.binary(OP.EDITS, bytes => app.voxels._edits(decodeEdits(bytes)));
  net.binary(OP.SNAP, bytes => {
    if (!room) return;
    const snap = decodeSnap(bytes);
    if (snap.players.length) app.players._snap(snap.players, snap.serverTime);
    if (snap.ents.length) app.ents._snap(snap.ents, snap.serverTime);
  });
  net.on('edit.reject', d => { app.voxels._reject(d.op, d.reason); if (d.reason) app.ui.toast(d.reason, { kind: 'warn' }); });
  net.on('you.warp', d => app.player._warp(d));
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

  bus.on('net:lost', () => { runs++; net._hold(HOLD.NONE); });         // what was still on its way will be sent anew

  const travel = {
    busy: false,
    to,
    home: () => to(HOME),
    transition(t) {
      if (typeof t?.leave !== 'function' || typeof t.arrive !== 'function') throw new Error('travel.transition needs leave and arrive.');
      transition = { leave: t.leave.bind(t), arrive: t.arrive.bind(t), owner: app.owner };
    },

    /** After a reconnect: the server usually puts us back by itself; if it forgot us, we ask for the same spot again. */
    async _resume() {
      if (!room && !trip) return;
      const run = runs, place = room, back = () => runs !== run;
      for (let i = 0; i < 15 && !back(); i++) await sleep(100);
      if (!back()) {
        const { x, y, z } = app.player;
        const ask = place ? { world: place.world.id, at: [x, y, z], ...(place.instance ? { instance: place.instance } : {}) } : { world: trip.info.to };
        try { await net.request('travel', ask, { direct: true, timeout: REQUEST_LIMIT }); } catch (err) {
          if (err.offline) throw err;
          await net.request('travel', { world: HOME }, { direct: true, timeout: REQUEST_LIMIT });    // that room is closed or gone
        }
      }
      const t0 = performance.now();
      while (landing <= run && net.online && performance.now() - t0 < GROUND_LIMIT * 2) await sleep(50);
    },
  };
  return travel;
}
