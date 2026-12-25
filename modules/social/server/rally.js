// The Rally: one press brings a whole Row to your side. Owner: W10.3.
//
// createRally(s) returns
//   remind(userId)      tells somebody who just came online about a Rally that still stands
//   readyAt(rowId)      server time from which the Row may call again, 0 when it may right now
//
// While a Rally stands, its room carries the state social.rally.<rowId> = { x, y, z, until, by, row, came, last }.
// came counts arrivals and last is the place of the newest one, so that every browser in the room can greet it.
import { TIME } from '../shared/messages.js';

const STAFF = ['mod', 'admin'];          // the kernel lets them into full rooms
const DROP = 60;                         // metres down to the ground for somebody who calls or leads from the air
const TURN = 2.39996;                    // the golden angle spreads arrivals evenly, however many there are
const RINGS = 90;                        // places that are tried around a point
const ELBOW = 0.9;                       // metres between two people who arrive
const LEVELS = [0, 1, -1, 2, -2];        // steps up and down at which a place still counts as beside

export const hasSpace = (room, user) => room.players.has(user.id) || room.players.size < room.world.rules.maxPlayers || STAFF.includes(user.role);

/** Height of the ground, or the water, under a point. null over the void. */
export function groundUnder(room, { x, y, z }) {
  const hit = room.voxels.raycast([x, y + 0.2, z], [0, -1, 0], DROP, { liquids: true });
  return hit ? y + 0.2 - hit.t : null;
}

/** Whether somebody stands so close to this place that another one would be inside them. */
export const isTaken = (room, x, y, z) => room.list.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < ELBOW ** 2 && Math.abs(p.y - y) < 2.5);

/** A free place on the ground around a point, looking at it, where nobody stands yet. null when there is none. */
export function placeAround(room, { x, y, z }, from = 1.5) {
  const v = room.voxels;
  const solid = (a, b, c) => v.solid(Math.floor(a), Math.floor(b), Math.floor(c));
  for (let i = 0; i < RINGS; i++) {
    const r = from + 0.5 * Math.sqrt(i), dx = Math.cos(i * TURN) * r, dz = Math.sin(i * TURN) * r, px = x + dx, pz = z + dz;
    if (isTaken(room, px, y, pz)) continue;
    for (const step of LEVELS) {
      const py = Math.floor(y + 0.05) + step;
      if (solid(px, py, pz) || solid(px, py + 1, pz) || !solid(px, py - 1, pz)) continue;
      const wall = v.raycast([x, y + 1.4, z], [dx / r, (py - y) / r, dz / r], r);        // not in the house next door
      if (!wall) return [px, py + 0.05, pz, Math.atan2(dx, dz)];
      break;
    }
  }
  return null;
}

const minutes = ms => {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 60) return s === 1 ? 'one second' : `${s} seconds`;
  const m = Math.ceil(s / 60);
  return m === 1 ? 'a minute' : `${m} minutes`;
};

export function createRally(s) {
  const { k } = s, { fail } = k;
  const rallies = new Map();             // id -> Rally
  const rests = new Map();               // row id -> server time of the next possible call

  const keyOf = r => `social.rally.${r.row.id}`;
  const show = r => r.room.state.set(keyOf(r), { x: r.x, y: r.y, z: r.z, until: r.until, by: r.by, row: r.sign, came: r.came, last: r.last });
  const call = r => ({ id: r.id, row: { id: r.row.id, ...r.sign }, by: r.by, world: { id: r.room.world.id, name: r.room.world.name }, until: r.until });
  /** Members who can be told: there, not at odds with the caller, and welcome in that world, or brought in by a caller who may. */
  const mayCome = (r, id) => id !== r.userId && k.users.isOnline(id) && Boolean(s.person(id)) && !s.blocked(r.userId, id) && s.refusal(r.userId, id, r.room.world) === null;

  function end(r) {
    if (!rallies.delete(r.id)) return;
    r.stop();
    if (!r.room.closed) r.room.state.del(keyOf(r));
    s.tellMany(r.told, 'social.rally', { id: r.id, off: true });
  }

  s.on('social.rally', ctx => {
    const { user, player, room } = ctx, row = s.rows.of(user.id) ?? fail('You are not in a Row yet. A Rally calls the people of your Row.');
    if (!s.isOpen(room)) fail('You cannot call a Rally in a private round. Call it when the round is over.');
    s.mayTalk(user.id);
    const now = k.now(), rest = readyAt(row.id) - now;
    if (rest > 0) fail(`Your Row was called a moment ago. The next Rally can start in ${minutes(rest)}.`);
    const y = groundUnder(room, player);
    if (y === null && player.mode !== 'walk') fail('There is no ground below you. People need somewhere to land.');

    const others = s.rows.members(row.id).map(m => m.id).filter(id => id !== user.id && k.users.isOnline(id));
    if (!others.length) fail('Nobody else from your Row is online right now.');
    const r = {
      id: k.uid('r'), row, userId: user.id, by: user.name, room, x: player.x, y: y ?? player.y, z: player.z, until: now + TIME.rally, came: 0, last: null, stop: null,
      sign: { name: row.name, tag: row.tag, color: row.color, look: s.rows.look(row.id) }, told: new Set(),
    };
    for (const id of others) if (mayCome(r, id)) r.told.add(id);
    if (!r.told.size) fail('Nobody from your Row may come into this world. Call them from one that is open to them.');

    for (const [id, at] of rests) if (at <= now) rests.delete(id);
    rests.set(row.id, now + TIME.rallyRest);
    rallies.set(r.id, r);
    r.stop = k.after(TIME.rally, () => end(r));
    show(r);
    s.tellMany(r.told, 'social.rally', call(r));
    k.bus.emit('social:rally', { rowId: row.id, userId: user.id, worldId: room.world.id });
    return { told: r.told.size, until: r.until };
  });

  s.on('social.rally.go', async (ctx, { rally }) => {
    const { user } = ctx, r = rallies.get(rally) ?? fail('That Rally is over.');
    if (s.rows.of(user.id)?.id !== r.row.id) fail('That Rally calls another Row.');
    if (s.blocked(user.id, r.userId)) fail(`${r.by} cannot be reached.`);
    if (s.refusal(r.userId, user.id, r.room.world)) fail('That world is closed to you. Its owner can invite you.');
    if (!hasSpace(r.room, user)) fail('That world is full right now. Try again in a moment.');
    const at = placeAround(r.room, r, 2.4) ?? s.beside(r.room, { ...r, yaw: 0 }), { world, instance } = r.room;
    await k.rooms.send(user.id, world.id, { instance, at });
    if (rallies.get(r.id) === r && r.room.players.has(user.id)) {
      r.came++;
      r.last = at.slice(0, 3);
      show(r);
    }
    return { world: { id: world.id, name: world.name } };
  });

  k.bus.on('room:close', ({ room }) => { for (const r of [...rallies.values()]) if (r.room === room) end(r); });

  function readyAt(rowId) {
    const at = rests.get(rowId) ?? 0;
    return at > k.now() ? at : 0;
  }

  return {
    readyAt,
    remind(userId) {
      const rowId = rallies.size ? s.rows.of(userId)?.id : null;
      if (!rowId) return;
      for (const r of rallies.values()) {
        if (r.row.id !== rowId || !mayCome(r, userId) || k.rooms.ofUser(userId) === r.room) continue;
        r.told.add(userId);
        s.tell(userId, 'social.rally', call(r));
      }
    },
  };
}
