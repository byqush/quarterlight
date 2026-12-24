// Where Ida's things lie in worlds that other squads build. Nothing of it is saved: whenever a room opens, each thing looks for a free place near where it
// belongs. A world that has changed since then gets the next best place, or none. Owner: W13.5.
import { CITY, MARK, PROP } from '../../shared/ids.js';

const WIDE = 0.62, HIGH = 1.35;        // metres that have to be free
const STEP = 1.1;                      // metres in front of it, where somebody stands to read
const DOWN = 1.3;                      // how far below a guess the ground may lie
const APART = 1.5, CLEAR = 0.7;        // metres to the next thing one can use, and to anything else

/** Points around a place: straight ahead of nothing, first close, then farther. yaw: the front looks back at the place. */
const around = (x, y, z, radii, from = 0) => radii.flatMap(r => Array.from({ length: 8 }, (_, i) => { const a = from + i * Math.PI / 4; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r, a + Math.PI]; }));
/** Points given relative to where people arrive: right, ahead, and how far the front is turned away from the visitor. */
function fromSpawn(world, list) {
  const [x, y, z, yaw] = world.spawn, s = Math.sin(yaw), c = Math.cos(yaw);
  return list.map(([right, ahead, turn = 0]) => [x + right * c - ahead * s, y, z - right * s - ahead * c, yaw + turn]);
}
const mark = (world, name) => world.marks[name]?.[0] ?? null;
const nearMark = (name, list, radii = [2.5, 3.5, 5]) => world => { const m = mark(world, name); return m ? [...list.map(([dx, dz, yaw, dy = 0]) => [m.x + dx, m.y + dy, m.z + dz, yaw]), ...around(m.x, m.y, m.z, radii)] : []; };

/** slug -> { trace, at(world) -> [[x, y, z, yaw]] }, the best place first. */
export const PLACES = {
  float: { trace: 'coat', at: w => fromSpawn(w, [[3.2, 1.5, -0.7], [-3.2, 1.5, 0.7], [2.4, 1, -0.6], [-2.4, 1, 0.6], [2, -1, -0.4]]) },
  'proving-stairs': { trace: 'climb', at: nearMark('landing', [[3.4, -1.6, -0.5], [-3.4, -1.6, 0.5], [3, 1, -0.7]]) },
  'first-light': { trace: 'moving', at: nearMark('clock', [[2.6, 1.6, -0.5], [-2.6, 1.6, 0.5]]) },
  'night-bus': { trace: 'stranger', at: w => fromSpawn(w, [[1.4, 3, -0.7], [-1.4, 3, 0.7], [0.9, 2, -0.8], [-0.9, 2, 0.8], [1.2, -1.5, -0.5], [-1.2, -1.5, 0.5]]) },
  'light-library': { trace: 'timber', at: w => fromSpawn(w, [[3, 3, -0.6], [-3, 3, 0.6], [2, 2, -0.6], [-2, 2, 0.6]]) },
  'picture-house': { trace: 'seat', at: w => fromSpawn(w, [[3, 3, -0.6], [-3, 3, 0.6], [2, 2, -0.6], [-2, 2, 0.6]]) },
  tuppenny: { trace: 'meter', at: w => fromSpawn(w, [[4, 2.5, -0.7], [-4, 2.5, 0.7], [3, 1, -0.7], [-3, 1, 0.7]]) },
  breakers: { trace: 'scrap', at: w => fromSpawn(w, [[4, 4, -0.6], [-4, 4, 0.6], [3, 2, -0.6], [-3, 2, 0.6]]) },
  chutes: { trace: 'framed', at: w => fromSpawn(w, [[4, 4, -0.6], [-4, 4, 0.6], [3, 2, -0.6], [-3, 2, 0.6]]) },
  underglass: { trace: 'pane', at: nearMark('lever', [[2.8, 1.6, 0.9], [-2.8, 1.6, -0.9]]) },
};

/** The answering machine on the terrace: its own mark, or beside the pad, close to the railing. */
export function machineAt(world) {
  const own = mark(world, MARK.first);
  if (own) return [own.x, own.y, own.z, own.data?.yaw ?? Math.PI / 2];
  const look = mark(world, 'lookout');
  return look ? [look.x - 1.8, look.y, look.z + 3.5, 2.15] : null;
}

/** null when something is in the way, otherwise the place on the ground. */
export function settle(room, reg, [x, y, z, yaw]) {
  const { space } = room, usable = p => !!reg.props.get(p.type)?.use;
  const start = [0.02, 0.6, 1.1].map(up => y + up).find(h => space.fits(x, h, z, WIDE, HIGH));
  if (start === undefined) return null;
  const down = space.drop({ x, y: start, z, width: 0.3, height: HIGH }, DOWN);
  if (down >= DOWN) return null;                                                     // over an edge
  const foot = start - down, rx = x + Math.sin(yaw) * STEP, rz = z + Math.cos(yaw) * STEP;
  if (!space.fits(rx, foot + 0.12, rz) || space.drop({ x: rx, y: foot + 0.12, z: rz, width: 0.4, height: 1.8 }, 0.8) >= 0.8) return null;       // nobody could stand before it
  for (const p of room.props.all()) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (Math.abs(p.y - foot) < 2 && d < (usable(p) ? APART : CLEAR)) return null;
  }
  return [x, foot, z, yaw];
}

/** What to put into a room that has just opened: { type, x, y, z, yaw, data } or null. */
export function thingFor(room, reg, book) {
  const { world } = room;
  if (!world.system) return null;
  if (world.slug === CITY) { const at = machineAt(world); return at && { type: PROP.machine, x: at[0], y: at[1], z: at[2], yaw: at[3], data: { trace: 'first' } }; }
  const place = Object.hasOwn(PLACES, world.slug) ? PLACES[world.slug] : null, trace = place && book.get(place.trace);
  if (!trace) return null;
  for (const guess of place.at(world)) {
    const at = settle(room, reg, guess);
    if (at) return { type: trace.kind === 'tape' ? PROP.machine : PROP.note, x: at[0], y: at[1], z: at[2], yaw: at[3], data: trace.kind === 'tape' ? { trace: trace.id, tag: trace.tag } : { trace: trace.id, kind: trace.kind, tag: trace.tag } };
  }
  return null;
}
