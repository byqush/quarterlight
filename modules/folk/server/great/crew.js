// The people of the city on the great evening: Odile Wick and Fitch are always at the coin, and whoever knows a player by name comes out of the house to help.
// They hold the look of a Collector by talking to him, and later they are hands at the Great Meter. While they are here their day (street/day.js) lets go of them. Owner: L19.
import { PEOPLE } from '../../shared/people.js';
import { STATE } from '../../shared/ids.js';
import { bodyYaw, lasts, poseAt, stand, walk, yawTo } from '../../shared/walk.js';
import { manAt } from '../../shared/raid.js';
import { FITCH, LANTERN, ODILE, PERSONS } from '../../shared/great.js';

const KNOWS = 10, MOST = 4;                   // friendship from which somebody comes out, and how many
const PACE = 3.1;                             // m/s: they hurry
const BEFORE = 2.1;                           // metres before a Collector
const CIRCLE = 14.5;                          // metres from the coin where they stand when the cables are down
const round = v => Math.round(v * 100) / 100;

export function createCrew(folk, room, glass) {
  const { k } = folk, people = new Map(), pose = {};      // id -> { id, leg, order, slot }
  const where = one => (one.leg ? poseAt(one.leg, room.now, pose) : null);

  function set(one, leg) { one.leg = leg; room.state.set(STATE.person(one.id), leg); }
  /** Walks there, and looks at `to` ([x, z]) on arrival. */
  function go(one, x, z, to, act = '') {
    const order = ++one.order, at = folk.street.where(room, one.id) ?? { x, y: glass.y, z }, from = [round(at.x), round(at.y), round(at.z)], end = [round(x), glass.y, round(z)];
    Promise.resolve(folk.street.route(room, from, end)).catch(() => null).then(way => {
      if (one.order !== order || !people.has(one.id) || room.closed) return;
      const points = way?.length > 1 ? way : [from, end], last = points.at(-1);
      set(one, walk(points, room.now, { v: PACE, yaw: round(yawTo(last[0], last[2], to[0], to[1])), act }));
    });
  }
  function take(id) {
    const day = folk.street.day.person(room, id), leg = room.state.get(STATE.person(id));
    if (!leg) return null;
    if (day) { day.mode = 'great'; folk.street.day.leave(room, id); }        // two who are in the middle of a sentence finish it, and nobody turns them round afterwards
    const one = { id, leg, order: 0, slot: null };
    people.set(id, one);
    return one;
  }
  const helpers = () => [...people.values()].filter(p => !PERSONS.includes(p.id));
  const place = ({ x, z }) => [glass.x + x, glass.z + z];

  return {
    /** The lamps are out: who comes? slots: where Collectors will stand, those that matter first. */
    come(slots) {
      const near = id => Math.max(0, ...[...room.players.keys()].map(user => folk.talk?.friendship?.(user, id) ?? 0));
      const known = PEOPLE.filter(p => !PERSONS.includes(p.id)).map(p => [near(p.id), p.id]).filter(([n]) => n >= KNOWS).sort((a, b) => b[0] - a[0]).slice(0, MOST);
      for (const [id, at] of [['odile', ODILE], ['fitch', FITCH]]) { const one = take(id); if (one) go(one, ...place(at), id === 'fitch' ? place(LANTERN) : [glass.x, glass.z]); }
      for (const [, id] of known) take(id);
      this.post(slots);
    },
    /** Everybody who helps gets a Collector to talk to; whoever is left over waits at the coin. */
    post(slots) {
      const open = slots.filter(s => !helpers().some(p => p.slot === s));
      for (const one of helpers()) {
        if (one.slot && slots.includes(one.slot)) continue;
        one.slot = open.shift() ?? null;
        if (!one.slot) continue;
        const [x, , z] = manAt(one.slot), s = Math.sin(one.slot.yaw), c = Math.cos(one.slot.yaw);
        go(one, x + s * BEFORE, z + c * BEFORE, [x, z]);
      }
    },
    /** Who talks to the Collector of this place right now: { id, x, z } or null. */
    eyes(slot) {
      for (const one of people.values()) if (one.slot === slot) { const at = where(one); return at?.there ? { id: one.id, x: at.x, z: at.z } : null; }
      return null;
    },
    /** All together: in a half circle before the coin. */
    gather() {
      helpers().forEach((one, i, all) => { const a = (i - (all.length - 1) / 2) * 0.34 - 0.5; one.slot = null; go(one, glass.x + Math.cos(a) * CIRCLE, glass.z + Math.sin(a) * CIRCLE, [glass.x, glass.z]); });
    },
    /** Everybody who stands does this and looks there; nobody is made to run. */
    all(act, to = null, but = '') {
      for (const one of people.values()) { const at = where(one); if (one.id !== but && at?.there) set(one, stand(at.x, at.y, at.z, to ? round(yawTo(at.x, at.z, ...place(to))) : one.leg.yaw, act)); }
    },
    who: () => helpers().map(p => p.id),
    /** Somebody was on the point of leaving the house when they were taken out of their day: this evening comes first. */
    tick() { for (const one of people.values()) if (room.state.get(STATE.person(one.id)) !== one.leg) room.state.set(STATE.person(one.id), one.leg); },
    /** They walk home, and there their day has them again. */
    home() {
      for (const one of [...people.values()]) {
        const def = PEOPLE.find(p => p.id === one.id), m = folk.mark(room.world, `folk-${def.mark}`), at = { ...where(one) }, order = ++one.order;
        people.delete(one.id);
        if (!m) continue;
        const back = () => { if (!room.closed && !folk.street.day.person(room, one.id)) folk.street.day.live(room, one.id, { x: m.x, y: m.y, z: m.z, yaw: bodyYaw(m.yaw) }); };
        Promise.resolve(folk.street.route(room, [at.x, at.y, at.z], [m.x, m.y, m.z])).catch(() => null).then(way => {
          if (room.closed || one.order !== order) return;
          if (!(way?.length > 1)) { back(); return; }
          const leg = walk(way, room.now, { yaw: bodyYaw(m.yaw) });
          room.state.set(STATE.person(one.id), leg);
          k.after(lasts(leg) + 500, back);
        });
      }
    },
  };
}
