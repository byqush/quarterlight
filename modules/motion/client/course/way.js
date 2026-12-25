// Where the mark of a flight stands. Nearly always in the next gate; but where the way to it leads through a wind or through a gap in a floor, a mark in the gate itself would point
// at a place nobody can reach in a straight line. So it stands in the wind, then above in it until one is high enough, and in the gap until one is through. Owner: W03.5.
import { COLUMN } from '../../shared/defs/air.js';
import { FLIGHT } from '../../shared/defs/course.js';

const IN = 11;                           // metres above the grille: there the wind is as wide as it gets. Whoever dives at the grille itself shoots through its narrow foot and lies on the floor behind it
const OVER = 1.5, TOP = 5;               // metres over the sill of the gate: so high one has to be for it, and there the mark stands in the wind. Whoever turns to the gate sooner flies out below it
const HOLDS = 700;                       // ms after leaving the wind in which it still counts as carried: on the wing one circles, and the mark does not jump at every turn
const BELOW = 2, SINKS = 1200;           // metres under the sill of the gate, and ms down there, after which somebody needs the wind again
const THROUGH = 0.6;                     // metres behind a floor from which on one is through

/** Is this body (its feet) inside the column of an updraft? */
export function carried(wind, { x, y, z }) {
  const up = y + 0.9 - wind.y, half = (COLUMN.findLast(([from]) => up >= from)?.[1] ?? 0) * wind.scale;
  return up >= 0 && up <= wind.data.height && Math.abs(x - wind.x) < half && Math.abs(z - wind.z) < half;
}

/** winds(): all updrafts of the world. */
export function createWay(winds) {
  let key = '', wind = null, up = false, since = 0, held = -Infinity;          // up: high enough; since: when last not too low; held: when last in the wind
  const near = gate => { let best = null, least = Infinity; for (const w of winds()) { const d = Math.hypot(w.x - gate.x, w.z - gate.z); if (d < least) { least = d; best = w; } } return best; };
  return {
    /** What to look for first on the way from the last gate of this run to the next one: { x, y, z, label }, or null for the gate itself. body: where the feet are, now: ms. Called often. */
    first(run, next, body, now) {
      const flight = FLIGHT[run.course], of = `${run.course} ${run.startedAt} ${run.gate}`;
      if (of !== key) { key = of; up = false; since = now; held = -Infinity; wind = flight.wind?.includes(run.gate) ? near(next) : null; }
      if (wind) {
        if (body.y > next.y + OVER) up = true;
        if (body.y > next.y - BELOW) since = now; else if (now - since > SINKS) up = false;
        if (up) return null;
        if (carried(wind, body)) held = now;
        return now - held < HOLDS ? { x: wind.x, y: next.y + TOP, z: wind.z, label: 'Up' } : { x: wind.x, y: wind.y + IN, z: wind.z, label: 'Wind' };
      }
      const gap = flight.gaps?.[run.gate];
      if (!gap) return null;
      const [x, y, z] = gap, rises = next.y > y, middle = body.y + 0.9 - (y + 0.5);
      return (rises ? middle : -middle) > THROUGH ? null : { x, y: y + 0.5, z, label: rises ? 'Way up' : 'Way down' };
    },
  };
}
