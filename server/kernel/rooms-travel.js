// From room to room: which copy of a world somebody gets into, where they may land, and moving people without asking them.
//
// createTravel(kernel, r) belongs to rooms.js; r holds what the files about rooms share.
//
// Places can be kept for people who are on their way: keep(room, ids) is all or nothing, and hasSpace counts a kept place as taken. One person has
// at most one, the last one. It ends with the arrival, with free(id), with the line of that person, or by itself after KEEP_MS.
// modules/net/server/copies.js moves whole groups with begin, holds, keep, place and free.
import { roleAtLeast } from '../../shared/constants.js';
import { reaches } from './room-reach.js';

const MOST_INSTANCES = 50;
const NEAR_MARK = 12, NEAR_SPAWN = 24;   // metres; see spotFor
const KEEP_MS = 20000;                   // a kept place nobody came to is given away: TIME.reserve of modules/net, a test compares the two
/** The same words for both: whoever guesses at addresses is not told what somebody calls a world they keep to themselves. Nobody guesses an id, so whoever asks for one hears which of the two it is. */
const HIDDEN = 'That world is not here, or it is private. Its owner can invite you.';
export const OPEN = /^main(-\d+)?$/;     // instances that fill up one after another

export function createTravel(kernel, r) {
  const { net, worlds, users, log, fail } = kernel, { rooms, places, open, online } = r;
  const trips = new Map();               // user id -> token of the journey that counts, the last one
  const kept = new Map();                // user id -> { room, until }

  const staff = user => roleAtLeast(user.role, 'mod');
  const hasSpace = (room, user) => room.players.has(user.id) || holdsPlace(room, user.id) || staff(user) || taken(room) < room.world.rules.maxPlayers;

  // ── places that are kept ────────────────────────────────────────────────
  const holdsPlace = (room, id) => { const e = kept.get(id); return e !== undefined && e.room === room && e.until > kernel.now(); };
  /** People in a room, and places kept for others. but: people whose own place does not count. */
  function taken(room, but = null) {
    let n = room.players.size;
    for (const [id, e] of kept) if (e.room === room && !room.players.has(id) && !but?.has(id) && e.until > kernel.now()) n++;
    return n;
  }
  /** Keeps a place in this room for every one of them, or for nobody when they do not all fit. */
  function keep(room, ids, ms = KEEP_MS) {
    if (room.closed) return false;
    const coming = [...ids].filter(id => !room.players.has(id)), guests = coming.filter(id => { const user = users.get(id); return !user || !staff(user); });
    if (guests.length && taken(room, new Set(coming)) + guests.length > room.world.rules.maxPlayers) return false;
    for (const id of coming) kept.set(id, { room, until: kernel.now() + ms });
    return true;
  }
  const free = id => kept.delete(id);
  const awaited = room => { for (const [id, e] of kept) if (e.room === room && holdsPlace(room, id)) return true; return false; };
  function sweep(t) { for (const [id, e] of kept) if (e.until <= t || e.room.closed) kept.delete(id); }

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

  /**
   * A browser may wish for a place, but only one it could have walked to. Whoever is in the room: from where they stand, or from the spawn, where everybody may go
   * at any time. Whoever arrives: also from where they left, and from the people and marks there. Those who may fly, fly.
   */
  function spotFor(room, user, at) {
    if (!at) return null;
    const [x, y, z] = at, { spawn, marks, rules } = room.world, p = room.players.get(user.id), last = places.get(user.id)?.get(room.world.id) ?? savedPlace(user.id, room.world.id);
    if (y < rules.voidY) return null;
    const other = p ? null : r.playerOf(user.id), twin = other?.room.world.id === room.world.id ? other : null;      // the same spot in another copy of this world
    const from = (q, metres) => q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) <= metres && reaches(room, q, at), place = q => q && [q.x, q.y, q.z];
    const known = kernel.config.dev || room.mayFly(user) || from(place(p ?? twin), NEAR_MARK) || from(spawn, NEAR_SPAWN) || (!p && (from(last, NEAR_MARK)
      || room.list.some(q => from(place(q), NEAR_MARK)) || Object.entries(marks).some(([name, list]) => name[0] !== '_' && list.some(m => from(place(m), NEAR_MARK)))));
    const free = known ? room.roomAt(x, y, z) : null;
    return free && [...free, p?.yaw ?? twin?.yaw ?? last?.[3] ?? spawn[3]];
  }
  function savedPlace(userId, worldId) {
    const saved = kernel.store.get(`user:${userId}`, 'place', null);
    return saved?.world === worldId ? saved.at : null;
  }

  const begin = userId => { const token = {}; trips.set(userId, token); return token; };
  const holds = (userId, token) => trips.get(userId) === token;
  function drop(userId, token) { if (holds(userId, token)) trips.delete(userId); }
  function forget(userId) { trips.delete(userId); free(userId); }
  function finish(userId, token) {
    if (trips.get(userId) !== token) fail('You are already on your way somewhere else.');
    trips.delete(userId);
    if (r.closing || !online(userId)) fail('That person is not online right now.');
  }

  /** The room of a world somebody asked for, by id or by name in the address, after every check. Whoever asks twice gets only the last one. */
  async function route(user, ref, instance) {
    const known = String(ref).startsWith('w_'), world = worlds.get(ref) ?? worlds.bySlug(ref) ?? fail(known ? 'That world does not exist.' : HIDDEN);
    const invited = instance && rooms.get(`${world.id}:${instance}`)?.members?.has(user.id);
    if (!invited && !worlds.can(user, world, 'visit', { instance })) {
      fail(worlds._why() || (worlds.role(user.id, world.id) === 'banned' ? 'You are not welcome in this world any more.' : known ? 'This world is private. Its owner can invite you.' : HIDDEN));
    }
    // Whoever is in one copy and wishes for another one that is full stays, instead of arriving anew where they are.
    const here = r.where.get(user.id), wished = instance && OPEN.test(instance) ? rooms.get(`${world.id}:${instance}`) : null;
    if (wished && here && here !== wished && here.world.id === world.id && !hasSpace(wished, user)) fail('That room is full by now. You stay where you are.');
    const token = begin(user.id);
    let room;
    try { room = await pick(world, user, instance); } catch (err) { drop(user.id, token); throw err; }
    finish(user.id, token);
    // A world opens for a moment, and somebody may have been banned or shut out in it.
    if (!invited && !worlds.can(user, world, 'visit', { instance })) fail(worlds._why() || HIDDEN);
    keep(room, [user.id]);                                   // the answer goes out first, and nobody may slip in before the arrival
    return room;
  }

  net.on('travel', { schema: { world: 'string:1..64', instance: 'string:1..40?', at: 'vec3?' }, rate: [12, 10] }, async ({ user }, { world, instance, at }) => {
    const room = await route(user, world, instance);
    return net._answerThen({}, () => {
      if (room.closed) { r.goHome(user.id); return; }
      const p = room.players.get(user.id), spot = spotFor(room, user, at);
      if (p) r.line.readmit(p, spot ?? (p._lostAt ? null : room.arrival()));
      else r.join(room, user, spot);
    });
  });

  /** For modules: moves somebody without asking whether they may. In the same room it is a teleport. */
  async function send(userId, worldId, { instance, at, mark } = {}) {
    const world = r.needWorld(worldId), user = users.get(userId);
    if (!user || !online(userId)) fail('That person is not online right now.');
    const token = begin(userId);
    let room;
    try { room = instance && !OPEN.test(instance) ? await open(worldId, { instance }) : await pick(world, user, instance); } catch (err) { drop(userId, token); throw err; }
    const list = mark ? room.world.marks[mark] : null, m = list?.[Math.floor(Math.random() * list.length)];
    if (mark && !m) log.warn(`${world.name} has no mark "${mark}", the spawn is used`);
    place(room, userId, at ?? (m ? [m.x, m.y, m.z, m.data?.yaw] : null), token);
  }

  /** The last step of a journey that began with begin(): the body stands in the room. Without a spot it arrives at the spawn. */
  function place(room, userId, spot, token) {
    finish(userId, token);
    if (room.closed) fail('That place has just closed.');
    room.members?.add(userId);
    const user = users.get(userId), p = room.players.get(userId);
    const [x, y, z, yaw] = spot ? [spot[0], spot[1], spot[2], spot[3] ?? p?.yaw ?? room.world.spawn[3]] : room.arrival();
    if (p && !p._lostAt) p.teleport(x, y, z, yaw, 'travel');
    else if (p) r.line.readmit(p, [x, y, z, yaw]);
    else r.join(room, user, [x, y, z, yaw]);
  }

  return { staff, hasSpace, pick, route, spotFor, send, forget, begin, holds, drop, place, keep, free, awaited, sweep, MOST_INSTANCES };
}
