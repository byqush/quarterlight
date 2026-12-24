// Copies of a world, and moving a group so that it stays together. Owner: W08.4.
//
// createCopies(s) -> {
//   list(worldId) -> [{ instance, number, people, most }]                 the open copies, the first one first
//   gather(userIds, worldId, { instance, at, mark, private }) -> Promise<{ room, moved: [userId], left: [{ id, reason }] }>
//     instance  the copy to try first ('main-2'), or the name of a round. private: a round of its own that only these people may enter
//     at        [x, y, z, yaw?], mark: the name of a mark. Everybody gets a place of their own around it. Without both, whoever is there already stays put
//     room      null when nobody could be moved
//   friendsIn(userId, room) -> [{ id, name, color }]                      friends in there, as far as they let this person know
//   spotNear(room, [x, y, z, yaw], away?) -> [x, y, z, yaw]                a free place to stand around a point
//   showsPlace(viewerId, id) -> boolean                                    whether somebody may learn from us which world the other one is in
// }
// How a group stays whole: the kernel keeps a place for each of them in one room before the first one moves (rooms-travel.js, keep). Then they arrive
// one after another, so that thirty arrivals do not hold up the clock of the server. Of two calls for the same person the later one counts.
import { MOST, copyNumber } from '../shared/messages.js';

const ELBOWS = [0.9, 0.62];              // metres between two people who arrive: comfortable, and shoulder to shoulder
const GOLDEN = 2.39996;                  // the golden angle spreads places evenly, however many there are
const PLACES = 140;                      // tried around a point
const LEVELS = [0, 1, -1, 2, -2];        // steps up and down at which a place still counts as beside
const STEP = 1.2;                        // metres somebody may drop to the ground on arrival

const pause = () => new Promise(done => setImmediate(done));

export function createCopies(s) {
  const { k } = s, travel = () => k.rooms._travel;

  const list = worldId => k.rooms.byWorld(worldId).filter(s.isOpen)
    .map(room => ({ instance: room.instance, number: copyNumber(room.instance), people: room.players.size, most: room.world.rules.maxPlayers }))
    .sort((a, b) => a.number - b.number);

  // ── who may know where somebody is ──────────────────────────────────────
  /** modules/social decides that for every list of the platform. Without it the account answers, and without both nothing is shown. */
  const showsPlace = (viewerId, id) => k.tryUse('social')?.shows?.(viewerId, id) ?? k.tryUse('accounts')?.allows?.(id, 'where', viewerId) === true;

  function friendsIn(userId, room) {
    const out = [];
    for (const id of s.friends(userId)) {
      const user = room.players.has(id) ? k.users.get(id) : null;
      if (user && showsPlace(userId, id)) out.push({ id, name: user.name, color: user.color });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  s.on('net.copies', ({ user, room }) => ({
    here: room.instance,
    copies: list(room.world.id).map(c => {
      const there = k.rooms.get(`${room.world.id}:${c.instance}`);
      return { ...c, full: there !== room && !travel().hasSpace(there, user), friends: friendsIn(user.id, there) };
    }),
  }));

  // ── a place for everybody ───────────────────────────────────────────────
  /** A free place to stand around a point where nobody is closer than an arm. away: people who are about to be moved themselves. */
  function spotNear(room, [x, y, z, yaw], away = new Set()) {
    const people = room.list.filter(p => !away.has(p.id)), centre = room.roomAt(x, y, z) ?? [x, y, z], [, base] = centre;
    const ground = (px, py, pz) => room.space.drop({ x: px, y: py, z: pz, width: 0.6, height: 1.8 }, STEP) < STEP;
    const hangs = !ground(x, base, z);                       // a place in the air is meant like that
    for (const elbow of ELBOWS) for (let i = 0; i < PLACES; i++) {
      const r = i ? elbow * 0.62 * Math.sqrt(i) + 0.3 : 0, px = x + Math.cos(i * GOLDEN) * r, pz = z + Math.sin(i * GOLDEN) * r;
      if (people.some(p => (p.x - px) ** 2 + (p.z - pz) ** 2 < elbow * elbow && Math.abs(p.y - base) < 2.4)) continue;
      for (const up of hangs ? [0] : LEVELS) {
        const py = base + up;
        if (!room.space.fits(px, py + 0.01, pz) || (!hangs && !ground(px, py + 0.01, pz))) continue;
        if (r && room.space.cast(x, base + 1.2, z, 0.1, px - x, up, pz - z) < 1) continue;       // on the other side of a wall
        return [px, py, pz, yaw];
      }
    }
    return [...centre, yaw];
  }

  /** The points a group is spread over: one place, or every mark of that name in turn. null: whoever is there already stays where they are. */
  function pointsOf(room, at, mark) {
    const { spawn, marks } = room.world;
    if (at) return [[at[0], at[1], at[2], at[3] ?? spawn[3]]];
    const here = mark ? marks[mark] : null;
    if (mark && !here?.length) k.log.warn(`${room.world.name} has no mark "${mark}", the group arrives at the spawn`);
    return here?.length ? here.map(m => [m.x, m.y, m.z, m.data?.yaw ?? spawn[3]]) : null;
  }

  // ── one room for all ────────────────────────────────────────────────────
  /**
   * An open copy with a place for every one of them, which are kept from this moment on. First the wished one, then where most of them are, then the first.
   * still(): those who have not been called elsewhere while a copy opened. A place kept for somebody else would only stand empty.
   */
  async function choose(world, ids, instance, still) {
    const t = travel(), open = k.rooms.byWorld(world.id).filter(s.isOpen), of = room => ids.filter(id => room.players.has(id)).length;
    open.sort((a, b) => (b.instance === instance) - (a.instance === instance) || of(b) - of(a) || copyNumber(a.instance) - copyNumber(b.instance));
    for (const room of open) if (t.keep(room, still())) return room;
    for (let n = 1; n <= t.MOST_INSTANCES; n++) {
      const name = n === 1 ? 'main' : `main-${n}`;
      const room = await k.rooms.open(world.id, { instance: name });
      if (t.keep(room, still())) return room;
    }
    return k.fail(`${world.name} is completely full right now.`);
  }

  async function gather(userIds, worldId, { instance, at, mark, private: alone = false } = {}) {
    const world = k.worlds.get(worldId) ?? k.fail('That world is no longer here.'), t = travel(), moved = [], left = [], tokens = new Map();
    if (alone && instance && copyNumber(instance) !== null) throw new Error(`gather: "${instance}" is a copy anybody may enter. Give a private round another name, or none.`);
    const most = world.rules.maxPlayers, leave = (id, reason) => left.push({ id, reason });

    for (const id of new Set(userIds)) {
      if (!k.users.get(id) || !k.users.isOnline(id)) leave(id, `${s.nameOf(id)} is not online right now.`);
      else if (k.worlds.role(id, worldId) === 'banned') leave(id, `${s.nameOf(id)} is not welcome in ${world.name}.`);
      else if (tokens.size >= MOST.group) leave(id, `No more than ${MOST.group} people can go together.`);
      else if (tokens.size >= most) leave(id, `${world.name} holds ${most} people at most.`);
      else tokens.set(id, t.begin(id));                      // from here on this is where they are going, unless something later calls them away
    }
    if (!tokens.size) return { room: null, moved, left };

    const ids = [...tokens.keys()], still = () => ids.filter(id => t.holds(id, tokens.get(id)));
    let room = null;
    try {
      if (alone || (instance && copyNumber(instance) === null)) {
        room = await k.rooms.open(worldId, { instance: instance ?? k.uid('round'), members: alone ? ids : undefined });
        if (!t.keep(room, still())) k.fail('There is no space left in there for all of them.');
      } else room = await choose(world, ids, instance, still);
      const points = pointsOf(room, at, mark), waiting = new Set(ids);
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i], name = s.nameOf(id);
        waiting.delete(id);
        if (!k.users.isOnline(id)) leave(id, `${name} is not online right now.`);
        else if (!t.holds(id, tokens.get(id))) leave(id, `${name} went somewhere else.`);
        else if (!points && room.players.has(id)) { t.drop(id, tokens.get(id)); moved.push(id); }
        else {
          try {
            waiting.add(id);                                 // where they stand now does not count, they are about to leave it
            t.place(room, id, spotNear(room, points ? points[i % points.length] : room.world.spawn, waiting), tokens.get(id));
            moved.push(id);
          } catch (err) {
            leave(id, err.expose ? err.message : `${name} could not be moved.`);
            if (!err.expose) k.log.error(`moving ${name}:`, err);
          }
          waiting.delete(id);
        }
        if (i < ids.length - 1) await pause();
      }
    } catch (err) {
      if (!err.expose) k.log.error(`gathering in ${world.name}:`, err);
      const told = new Set([...moved, ...left.map(l => l.id)]);
      for (const id of ids) if (!told.has(id)) leave(id, err.expose ? err.message : `${world.name} could not be opened.`);
    } finally {
      for (const id of ids) if (t.holds(id, tokens.get(id))) { t.drop(id, tokens.get(id)); t.free(id); }        // whoever is on another way by now has a place there
    }
    // Somebody may have gone on while the last ones arrived.
    const stayed = moved.filter(id => room.players.has(id));
    for (const id of moved) if (!stayed.includes(id)) leave(id, `${s.nameOf(id)} went somewhere else.`);
    return { room: stayed.length ? room : null, moved: stayed, left };
  }

  return { list, gather, friendsIn, spotNear, showsPlace };
}
