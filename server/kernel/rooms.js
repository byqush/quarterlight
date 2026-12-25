// All open rooms: opening and closing, who is where, and the clock that drives every tick.
// How one gets from room to room is in rooms-travel.js, what happens when a line breaks in rooms-line.js.
import { OP, decodeEState, decodePState } from '../../shared/protocol.js';
import { Room, TICK_MS } from './room.js';
import { RoomPlayer } from './room-player.js';
import { Keeper, SaveWatch } from './room-save.js';
import { editByPlayer } from './room-edits.js';
import { createLines } from './rooms-line.js';
import { createTravel } from './rooms-travel.js';

const HUB = 'overglass';
const EMPTY_MS = 60000;                  // an empty room stays open for this long
const SWEEP_MS = 1000;
const LATE_MS = 250;                     // a clock further behind than this starts afresh instead of catching up
const PLACES = 12;                       // worlds per person whose last place is remembered
const INSTANCE = /^[\w-]{1,40}$/;

export function createRooms(kernel) {
  const { net, bus, worlds, users, metrics, log, now, fail } = kernel;
  const rooms = new Map(), opening = new Map(), keepers = new Map();
  const where = new Map();               // user id -> Room
  const places = new Map();              // user id -> Map(world id -> [x, y, z, yaw])
  const warps = new Map(), watch = new SaveWatch(kernel);
  let closing = false, unsaved = false;                      // unsaved: the last write of a world failed while the server stopped

  const byWorld = worldId => [...rooms.values()].filter(r => r.world.id === worldId);
  const playerOf = userId => where.get(userId)?.players.get(userId) ?? null;
  const needWorld = id => worlds.get(id) ?? fail('That world is no longer here.');
  const online = userId => net._userSockets(userId).length > 0;
  /** What the three files about rooms share. */
  const r = { rooms, where, places, open, join, leave, playerOf, needWorld, online, goHome, get closing() { return closing; } };
  const line = r.line = createLines(kernel, r), travel = r.travel = createTravel(kernel, r);
  const { send } = travel, { admit, readmit } = line;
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
    else keepers.set(worldId, keeper = new Keeper(kernel, worldId, watch));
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
  /** Writes what is left of a world whose last room this is. Returns the error when that fails: then the room is all there is of it. */
  function finish(room) {
    const { keeper } = room;
    if (keeper.rooms.size > 1) return null;
    try { keeper.write(); return null; } catch (err) { return err; }
  }
  function closeRoom(room, { home = true } = {}) {
    if (room.closed) return;
    const failed = closing ? null : finish(room);
    if (failed) {                                            // people go, the room stays until it is saved, see sweep
      room.keeper.fail(failed);
      const people = room.list.slice();
      for (const p of people) leave(p, 'closed');
      room.keep = false;
      room.emptySince = 0;
      if (home) for (const p of people) goHome(p.id);
      return;
    }
    room.closed = true;
    if (rooms.get(room.key) === room) rooms.delete(room.key);
    const people = room.list.slice();
    for (const p of people) leave(p, 'closed');
    bus.emit('room:close', { room });
    const { keeper } = room;
    const lost = finish(room);                               // the last one out saves: modules may have changed something just now
    if (lost) { unsaved = true; log.error(`${room.world.name} could not be saved before the end:`, lost); }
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
    travel.free(user.id);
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
    if (role === 'banned' && !travel.staff(p.user)) {
      p.send('notice', { text: `You cannot stay in ${world.name}.`, kind: 'bad' });
      leave(p, 'banned');
      goHome(userId);
    } else if (p._lostAt) return;                            // 'resume' brings the new role along
    else if (role === 'visitor') readmit(p);                 // what may not be open any more closes with the world
    else p.send('world.role', { role });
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
    if (now() - swept >= SWEEP_MS) {
      swept = now();
      try { sweep(swept); } catch (err) { log.error('looking after the rooms:', err); }      // the clock must go on whatever happens
    }
    due += TICK_MS;
    timer = setTimeout(beat, Math.max(0, due - performance.now()));
  }
  let timer = setTimeout(beat, TICK_MS);

  function sweep(t) {
    line.sweep(t);
    travel.sweep(t);
    watch.look();
    for (const room of [...rooms.values()]) {
      if (room.keep || room.list.length || t - room.emptySince <= EMPTY_MS || travel.awaited(room)) continue;
      if (room.keeper.rooms.size > 1 || room.saved()) closeRoom(room);      // what is not saved yet exists only here
    }
    if (places.size > 2000) for (const id of places.keys()) if (!where.has(id)) places.delete(id);
  }

  return {
    all: () => [...rooms.values()],
    get: key => rooms.get(key) ?? null,
    byWorld,
    ofUser: userId => where.get(userId) ?? null,
    playerOf, open, send,

    /** Worlds that cannot be saved right now, { why: 'full' | 'locked' | 'other', worlds: how many }, or null. */
    get _trouble() { return watch.trouble; },
    /** After _close(): something could not be written any more. */
    get _unsaved() { return unsaved; },
    _closeRoom: closeRoom,
    _disconnected: line.disconnected,
    _reconnected: line.reconnected,
    _travel: travel,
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
      const last = [];
      for (const room of [...rooms.values()]) {
        for (const p of room.list) last.push([p.id, { world: room.world.id, at: [p.x, p.y, p.z, p.yaw] }]);
        try { closeRoom(room, { home: false }); } catch (err) { unsaved = true; log.error(`closing ${room.world.name}:`, err); }
      }
      // The worlds first, and the places all at once: when another program holds the file, only one write waits for it.
      try { kernel.db.tx(() => { for (const [id, place] of last) kernel.store.set(`user:${id}`, 'place', place); }); } catch (err) { log.error('last places:', err); }
    },
  };
}
