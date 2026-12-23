// All open rooms: who is where, how one gets from room to room, what happens when a line breaks, and the clock that drives every tick.
import { roleAtLeast } from '../../shared/constants.js';
import { OP, decodeEState, decodePState } from '../../shared/protocol.js';
import { Room, TICK_MS } from './room.js';
import { RoomPlayer } from './room-player.js';
import { Keeper } from './room-save.js';
import { Stream } from './room-stream.js';
import { editByPlayer } from './room-edits.js';
import { CLOSE } from './net.js';

const HUB = 'overglass';
const HOLD_MS = 30000;                   // a lost player keeps the place for this long
const EMPTY_MS = 60000;                  // an empty room stays open for this long
const SWEEP_MS = 1000;
const LATE_MS = 250;                     // a clock further behind than this starts afresh instead of catching up
const MOST_INSTANCES = 50;
const PLACES = 12;                       // worlds per person whose last place is remembered
const NEAR_MARK = 12, NEAR_SPAWN = 24;   // metres; see spotFor
const OPEN = /^main(-\d+)?$/;            // instances that fill up one after another
const INSTANCE = /^[\w-]{1,40}$/;

export function createRooms(kernel) {
  const { net, bus, worlds, users, metrics, log, now, fail } = kernel;
  const rooms = new Map(), opening = new Map(), keepers = new Map();
  const where = new Map();               // user id -> Room
  const trips = new Map();               // user id -> token of the journey that counts, the last one
  const places = new Map();              // user id -> Map(world id -> [x, y, z, yaw])
  const warps = new Map();
  let closing = false;

  const byWorld = worldId => [...rooms.values()].filter(r => r.world.id === worldId);
  const playerOf = userId => where.get(userId)?.players.get(userId) ?? null;
  const needWorld = id => worlds.get(id) ?? fail('That world is no longer here.');
  const online = userId => net._userSockets(userId).length > 0;
  const gauges = () => { metrics.gauge('rooms', rooms.size); metrics.gauge('players', where.size); };

  // ── opening ─────────────────────────────────────────────────────────────
  function open(worldId, { instance = 'main', members, keep = false } = {}) {
    if (!INSTANCE.test(instance)) throw new Error(`a room instance is named with letters, digits, _ and -, got "${instance}"`);
    const key = `${worldId}:${instance}`, there = rooms.get(key);
    if (there) { there.keep ||= keep; return Promise.resolve(there); }
    if (!opening.has(key)) {
      const job = load(worldId, { instance, keep, members: members ? new Set(members) : null }).finally(() => opening.delete(key));
      opening.set(key, job);
    }
    return opening.get(key);
  }

  async function load(worldId, opts) {
    const t0 = performance.now();
    needWorld(worldId);
    let content = keepers.has(worldId) ? null : await worlds._load(worldId);
    if (closing) fail('The server is stopping.');
    const world = needWorld(worldId);                        // it may have been deleted meanwhile
    let keeper = keepers.get(worldId);
    if (keeper) content = contentOf(world, [...keeper.rooms][0]);       // an open room knows more than the disk
    else keepers.set(worldId, keeper = new Keeper(kernel, worldId));
    const room = new Room(kernel, { ...content, world }, { ...opts, keeper, warps });
    keeper.rooms.add(room);
    rooms.set(room.key, room);
    room.props.open();
    bus.emit('room:open', { room });
    gauges();
    log.debug(`opened ${world.name} (${opts.instance}) in ${Math.round(performance.now() - t0)} ms`);
    return room;
  }
  /** The saved world as another open room of it has it in memory. */
  function contentOf(world, from) {
    const voxels = new from.voxels.constructor(world.size, kernel.blockInfo);
    for (let i = 0; i < voxels.count; i++) {
      const cells = from.savedCells(i);
      if (cells) voxels.setChunk(...voxels.chunkCoords(i), cells === from.voxels.data[i] ? cells.slice() : cells, from.voxels.versions[i]);
    }
    return { voxels, props: structuredClone(from.props.saved()) };
  }

  // ── closing ─────────────────────────────────────────────────────────────
  function closeRoom(room, { home = true } = {}) {
    if (room.closed) return;
    room.closed = true;
    if (rooms.get(room.key) === room) rooms.delete(room.key);
    const people = room.list.slice();
    for (const p of people) leave(p, 'closed');
    bus.emit('room:close', { room });
    const { keeper } = room;
    if (keeper.rooms.size === 1) {                           // the last one out saves
      try { keeper.write(); } catch (err) { log.error(`${room.world.name} could not be saved:`, err); }
    }
    keeper.rooms.delete(room);
    if (!keeper.rooms.size && keepers.get(keeper.worldId) === keeper) keepers.delete(keeper.worldId);
    room.end();
    gauges();
    if (home) for (const p of people) goHome(p.id);
  }
  /** To the hub, when there is one. */
  function goHome(userId) {
    const hub = worlds.bySlug(HUB);
    if (hub && online(userId)) send(userId, hub.id).catch(err => { if (!err.expose) log.error('on the way to the hub:', err); });
  }

  // ── coming and going ────────────────────────────────────────────────────
  function remember(p) {
    let mine = places.get(p.id);
    if (!mine) places.set(p.id, mine = new Map());
    mine.delete(p.room.world.id);
    mine.set(p.room.world.id, [p.x, p.y, p.z, p.yaw]);
    if (mine.size > PLACES) mine.delete(mine.keys().next().value);
  }
  function leave(p, reason) {
    const { room } = p;
    if (room.players.get(p.id) !== p) return;
    remember(p);
    room.players.delete(p.id);
    room.list = room.list.filter(q => q !== p);
    if (where.get(p.id) === room) { where.delete(p.id); net._setRoom(p.id, null); }
    p._stream = null;
    if (!room.list.length) room.emptySince = now();
    room.send('player.leave', { id: p.id, reason });
    room.ents.release(p.id);
    bus.emit('room:leave', { room, player: p, reason });
    gauges();
  }

  function join(room, user, at) {
    const before = playerOf(user.id);
    if (before) leave(before, 'travel');
    const p = new RoomPlayer(kernel, room, user, room.nextNetId(), at ?? room.arrival());
    room.players.set(p.id, p);
    room.list.push(p);
    where.set(p.id, room);
    admit(p);
    p._joined = true;
    room.send('player.join', { player: p.wire() }, { except: p.id });
    gauges();
    bus.emit('room:join', { room, player: p });
    worlds._visit(room.world.id, p.id);
    return p;
  }
  /** Tells a person everything about the room, from scratch. */
  function admit(p) {
    const { room } = p;
    p._warp = room.nextWarp(p.id);
    p._seq = -1;
    p._move.reset();
    p._stream = new Stream(room, p);
    net._setRoom(p.id, room);
    p.send('world.enter', room.welcome(p, p._stream.count));
  }
  /** The same body again: after a lost connection, or because the rights in this world have changed. */
  function readmit(p, at) {
    if (at) [p.x, p.y, p.z, p.yaw] = at;
    p.vx = p.vy = p.vz = 0;
    p._lostAt = 0;
    p.flags = 0;
    p._remember();
    p._touch();
    admit(p);
  }

  // ── travelling ──────────────────────────────────────────────────────────
  const staff = user => roleAtLeast(user.role, 'mod');
  const hasSpace = (room, user) => room.players.has(user.id) || room.players.size < room.world.rules.maxPlayers || staff(user);

  /** The room of a world somebody gets into: the wished one, otherwise the first with space, opened when needed. */
  async function pick(world, user, instance = 'main') {
    const wished = rooms.get(`${world.id}:${instance}`);
    if (wished?.members && !wished.members.has(user.id) && !staff(user)) fail('That is a private round. Somebody in it has to invite you.');
    if (wished && hasSpace(wished, user)) return wished;
    if (wished && !OPEN.test(instance)) fail('There is no space left in there right now.');
    for (let n = 1; n <= MOST_INSTANCES; n++) {
      const room = await open(world.id, { instance: n === 1 ? 'main' : `main-${n}` });
      if (hasSpace(room, user)) return room;
    }
    return fail('This world is completely full right now. Try again in a moment.');
  }

  /** A browser may wish for a place, but only one it could have walked to: where it left, near people, marks and the spawn. Those who may fly, fly. */
  function spotFor(room, user, at) {
    if (!at) return null;
    const [x, y, z] = at, near = (p, r) => p && Math.hypot(p[0] - x, p[1] - y, p[2] - z) <= r;
    const { spawn, marks, rules } = room.world, p = room.players.get(user.id), last = places.get(user.id)?.get(room.world.id) ?? savedPlace(user.id, room.world.id);
    if (y < rules.voidY) return null;
    const known = kernel.config.dev || room.mayFly(user) || near(last, NEAR_MARK) || near(spawn, NEAR_SPAWN) || (p && near([p.x, p.y, p.z], NEAR_MARK))
      || room.list.some(q => near([q.x, q.y, q.z], NEAR_MARK)) || Object.entries(marks).some(([name, list]) => name[0] !== '_' && list.some(m => near([m.x, m.y, m.z], NEAR_MARK)));
    const free = known ? room.roomAt(x, y, z) : null;
    return free && [...free, p?.yaw ?? last?.[3] ?? spawn[3]];
  }
  function savedPlace(userId, worldId) {
    const saved = kernel.store.get(`user:${userId}`, 'place', null);
    return saved?.world === worldId ? saved.at : null;
  }

  const begin = userId => { const token = {}; trips.set(userId, token); return token; };
  function finish(userId, token) {
    if (trips.get(userId) !== token) fail('You are already on your way somewhere else.');
    trips.delete(userId);
    if (closing || !online(userId)) fail('That person is not here right now.');
  }

  net.on('travel', { schema: { world: 'string:1..64', instance: 'string:1..40?', at: 'vec3?' }, rate: [12, 10] }, async (ctx, { world: ref, instance, at }) => {
    const { user } = ctx, world = worlds.get(ref) ?? worlds.bySlug(ref) ?? fail('That world does not exist.');
    const invited = instance && rooms.get(`${world.id}:${instance}`)?.members?.has(user.id);
    if (!invited && !worlds.can(user, world, 'visit', { instance })) {
      fail(worlds.role(user.id, world.id) === 'banned' ? 'You are not welcome in this world any more.' : 'This world is private. Its owner can invite you.');
    }
    const token = begin(user.id);
    let room;
    try { room = await pick(world, user, instance); } catch (err) { if (trips.get(user.id) === token) trips.delete(user.id); throw err; }
    finish(user.id, token);
    return net._answerThen({}, () => {
      if (room.closed) { goHome(user.id); return; }
      const p = room.players.get(user.id), spot = spotFor(room, user, at);
      if (p) readmit(p, spot ?? (p._lostAt ? null : room.arrival()));
      else join(room, user, spot);
    });
  });

  /** For modules: moves somebody without asking whether they may. In the same room it is a teleport. */
  async function send(userId, worldId, { instance, at, mark } = {}) {
    const world = needWorld(worldId), user = users.get(userId);
    if (!user || !online(userId)) fail('That person is not here right now.');
    const token = begin(userId);
    let room;
    try {
      room = instance && !OPEN.test(instance) ? await open(worldId, { instance }) : await pick(world, user, instance);
      finish(userId, token);
    } catch (err) { if (trips.get(userId) === token) trips.delete(userId); throw err; }
    room.members?.add(userId);
    const list = mark ? room.world.marks[mark] : null, m = list?.[Math.floor(Math.random() * list.length)];
    if (mark && !m) log.warn(`${world.name} has no mark "${mark}", the spawn is used`);
    const spot = at ?? (m ? [m.x, m.y, m.z, m.data?.yaw] : null), p = room.players.get(userId);
    const [x, y, z, yaw] = spot ? [spot[0], spot[1], spot[2], spot[3] ?? p?.yaw ?? room.world.spawn[3]] : room.arrival();
    if (p && !p._lostAt) p.teleport(x, y, z, yaw, 'travel');
    else if (p) readmit(p, [x, y, z, yaw]);
    else join(room, user, [x, y, z, yaw]);
  }

  // ── lines that break ────────────────────────────────────────────────────
  function disconnected(userId, code) {
    trips.delete(userId);
    const p = playerOf(userId);
    if (!p) return;
    if (code === CLOSE.KICKED) leave(p, 'kicked');
    else if (code === 1000 || code === CLOSE.GOING_AWAY) leave(p, 'left');      // the page was closed on purpose
    else p._lose();
  }
  function reconnected(userId) {
    const p = playerOf(userId);
    if (!p) return;
    if (p._lostAt) { readmit(p); bus.emit('room:back', { room: p.room, player: p }); }
    else p._lose();                                          // a second tab took over: it has just started and will say itself where it wants to go
  }

  // ── messages about the own body and the world around it ─────────────────
  net.on('respawn', { rate: [8, 10], room: true }, ctx => { ctx.player.respawn('respawn'); return {}; });
  net.binary(OP.PSTATE, { rate: [240, 6], room: true }, (ctx, bytes) => ctx.player._report(decodePState(bytes)));
  net.binary(OP.EDITS, { rate: [600, 6], room: true }, (ctx, bytes) => editByPlayer(ctx.room, ctx.player, bytes));
  net.binary(OP.ESTATE, { rate: [480, 6], room: true }, (ctx, bytes) => ctx.room.ents.ownerMove(ctx.player, decodeEState(bytes)));

  // ── news that concern rooms ─────────────────────────────────────────────
  bus.on('world:update', ({ world, patch }) => { for (const room of byWorld(world.id)) room.worldChanged(world, patch); });
  bus.on('world:remove', ({ world }) => {
    const keeper = keepers.get(world.id);
    if (keeper) { keeper.gone = true; keeper.forget(); }
    for (const room of byWorld(world.id)) {
      room.send('notice', { text: `${world.name} was taken down by its owner.`, kind: 'warn' });
      closeRoom(room);
    }
  });
  bus.on('world:role', ({ world, userId, role }) => {
    const p = playerOf(userId);
    if (p?.room.world.id !== world.id) return;
    p._volume = null;                                        // how much one may build depends on the role
    if (role === 'banned' && !staff(p.user)) {
      p.send('notice', { text: `You cannot stay in ${world.name}.`, kind: 'bad' });
      leave(p, 'banned');
      goHome(userId);
    } else if (!p._lostAt) readmit(p);
  });
  const PUBLIC = ['name', 'color', 'initials', 'role', 'avatar'];
  bus.on('user:update', ({ user, patch }) => {
    const seen = Object.fromEntries(Object.entries(patch).filter(([key]) => PUBLIC.includes(key)));
    if (Object.keys(seen).length) where.get(user.id)?.send('player.update', { id: user.id, patch: seen });
  });
  bus.on('item:equip', ({ userId, equipped }) => where.get(userId)?.send('player.update', { id: userId, patch: { equipped } }));

  // ── the clock ───────────────────────────────────────────────────────────
  let due = performance.now() + TICK_MS, last = performance.now(), swept = now();
  function beat() {
    const t = performance.now(), dt = Math.min(LATE_MS, t - last) / 1000;
    last = t;
    if (t - due > LATE_MS) { metrics.count('server.lateTicks'); due = t; }
    metrics.time('server.tick', () => {
      for (const room of rooms.values()) {
        try { metrics.time('room.tick', () => room.step(dt)); } catch (err) { log.error(`tick of ${room.world.name}:`, err); }
      }
      for (const keeper of keepers.values()) keeper.step();
    });
    if (now() - swept >= SWEEP_MS) { swept = now(); sweep(swept); }
    due += TICK_MS;
    timer = setTimeout(beat, Math.max(0, due - performance.now()));
  }
  let timer = setTimeout(beat, TICK_MS);

  function sweep(t) {
    for (const room of [...rooms.values()]) {
      for (const p of room.list.slice()) if (p._lostAt && t - p._lostAt > HOLD_MS) leave(p, 'lost');
      if (!room.keep && !room.list.length && t - room.emptySince > EMPTY_MS) closeRoom(room);
    }
    if (places.size > 2000) for (const id of places.keys()) if (!where.has(id)) places.delete(id);
  }

  return {
    all: () => [...rooms.values()],
    get: key => rooms.get(key) ?? null,
    byWorld,
    ofUser: userId => where.get(userId) ?? null,
    playerOf, open, send,

    _closeRoom: closeRoom,
    _disconnected: disconnected,
    _reconnected: reconnected,
    _flush(worldId) { keepers.get(worldId)?.write(); },
    /** The saved world was exchanged under the feet of everybody in it: fresh rooms, same people, same places. */
    async _reload(worldId) {
      const discard = () => { const keeper = keepers.get(worldId); if (keeper) { keeper.gone = true; keeper.forget(); } };
      discard();
      await Promise.allSettled([...opening].filter(([key]) => key.startsWith(`${worldId}:`)).map(([, job]) => job));
      discard();                                             // a room that was just opening may still have read the old state
      keepers.delete(worldId);
      const old = byWorld(worldId);
      for (const room of old) rooms.delete(room.key);
      for (const room of old) {
        const fresh = await open(worldId, { instance: room.instance, members: room.members ?? undefined, keep: room.keep });
        for (const p of room.list.slice()) {
          if (!online(p.id)) { leave(p, 'lost'); continue; }
          const spot = fresh.roomAt(p.x, p.y, p.z);
          join(fresh, p.user, spot && [...spot, p.yaw]);
        }
        closeRoom(room, { home: false });
      }
    },
    /** Saves everything. Nobody is sent anywhere: their browsers come back to the same place when the server does. */
    async _close() {
      closing = true;
      clearTimeout(timer);
      await Promise.allSettled(opening.values());
      for (const room of [...rooms.values()]) {
        for (const p of room.list) {
          try { kernel.store.set(`user:${p.id}`, 'place', { world: room.world.id, at: [p.x, p.y, p.z, p.yaw] }); } catch (err) { log.error('last place:', err); }
        }
        try { closeRoom(room, { home: false }); } catch (err) { log.error(`closing ${room.world.name}:`, err); }
      }
    },
  };
}
