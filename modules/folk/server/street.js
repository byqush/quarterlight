// Where the people of the city are. Owner: W19.1. The names below are used by the other parts and stay as they are.
// Ways on foot are found in street/ways.js, who goes where and when stands in street/day.js. Nothing here runs while nobody is in a room.
import { MSG, STATE } from '../shared/ids.js';
import { PEOPLE, personOf } from '../shared/people.js';
import { bodyYaw, poseAt, walk } from '../shared/walk.js';
import { createDay } from './street/day.js';
import { createWays } from './street/ways.js';

const HEARD = 26;                             // metres within which people get to read what somebody says aloud

export function create(folk) {
  const { k } = folk, guests = new Map(), ways = createWays(k);        // guests: id -> def of a person another squad has added

  const legOf = (room, id) => room.state.get(STATE.person(id)) ?? null;
  const setLeg = (room, id, leg) => { const g = guests.get(id); room.state.set(STATE.person(id), g ? { ...leg, who: { name: g.name, trade: g.trade ?? '', recipe: g.recipe ?? null } } : leg); };

  function say(room, id, text, ms = 4200, act = '') {
    const at = api.where(room, id);
    if (at) room.send(MSG.bubble, { id, text, ms, ...(act && { act }) }, { near: [at.x, at.y, at.z, HEARD] });
  }

  const day = createDay(folk, { leg: legOf, set: setLeg, say, route: ways.route, ground: ways.ground });

  function settle(room) {
    for (const p of PEOPLE) {
      const m = folk.mark(room.world, `folk-${p.mark}`);
      if (m) day.live(room, p.id, { x: m.x, y: m.y, z: m.z, yaw: bodyYaw(m.yaw) });
    }
  }
  const livesIn = (room, def) => room.world.system && room.world.slug === def.world;
  function arrive(room, def) {
    const m = def.at ? { x: def.at[0], y: def.at[1], z: def.at[2], yaw: def.at[3] ?? 0 } : folk.mark(room.world, def.mark);
    if (m) day.live(room, def.id, { x: m.x, y: m.y, z: m.z, yaw: bodyYaw(m.yaw) });
    if (room.players.size) day.wake(room);
  }

  k.bus.on('room:open', ({ room }) => {
    if (folk.isCity(room)) settle(room);
    for (const def of guests.values()) if (livesIn(room, def)) arrive(room, def);
  });
  k.bus.on('room:join', ({ room }) => { if (folk.isCity(room) || [...guests.values()].some(def => livesIn(room, def))) day.wake(room); });

  const api = {
    /** The pose of a person in this room right now, { x, y, z, yaw, speed, there }, or null. Pass an object to fill. */
    where(room, id, out = {}) { const leg = legOf(room, id); return leg ? poseAt(leg, room.now, out) : null; },
    /** Ids of everybody of the city within r metres of a place, nearest first. */
    near(room, at, r) {
      const found = [], here = {};
      for (const id of [...PEOPLE.map(p => p.id), ...guests.keys()]) if (api.where(room, id, here)) { const d = folk.dist(here, at); if (d <= r) found.push([d, id]); }
      return found.sort((a, b) => a[0] - b[0]).map(([, id]) => id);
    },
    /** Somebody is spoken to: they stop, turn to that player and stay for 12 s, longer when it is called again, or until release. In the ring street they first walk off the rails. */
    hold: (room, id, player) => day.hold(room, id, player),
    /** This player has finished. They go on when nobody else speaks to them. Without a user id: everybody has finished. */
    release: (room, id, userId) => day.release(room, id, userId),
    /** Says one line aloud: a bubble for everybody near. act: a gesture to go with it, such as 'wave' or 'shrug'. */
    say,
    /** A way on foot between two places as points [[x, y, z], ...], or null when there is none. Found in small pieces over several ticks, never more than 1 ms each. */
    route: (room, from, to) => ways.route(room, from, to),
    /** The leg of a walker who starts now. */
    leg: (room, points, opts) => walk(points, room.now, opts),
    /** Adds a person to a system world: { id, name, trade, recipe, world, mark or at }. Returns an Off. */
    add(def) {
      if (personOf(def.id) || guests.has(def.id)) throw new Error(`somebody called "${def.id}" lives here already`);
      guests.set(def.id, def);
      for (const room of k.rooms.all()) if (livesIn(room, def)) arrive(room, def);
      return () => { guests.delete(def.id); for (const room of k.rooms.all()) { day.leave(room, def.id); room.state.del(STATE.person(def.id)); } };
    },
    /** Name and trade of anybody, also of those other squads added. */
    named: id => personOf(id) ?? guests.get(id) ?? null,
    /** For tests: the round of the street and the search for ways. */
    day, ways,
  };
  return api;
}
