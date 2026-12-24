// How the coin rolls. A pure function: the same blocks give the same way, in every test and for every browser, because only the server asks it. Owner: W13.4.
//
// The coin goes from column to column in one of four ways and rests on a height h, counted in half blocks. It is one block tall.
//   free, and a floor on its height   on
//   free, no floor                    it falls, up to three blocks, and rolls on the same way. Deeper: lost
//   half a block in the way           it climbs that once; only after it went down again it has the swing for another half
//   blocked                           it turns to the side that is free. Both: to the one with a floor, then the lower one, then the left one
//   no side is free                   it stands still
// It never climbs a full block. Outside the rails and the frames it is lost: it stands on nothing that would lead it.
import { DIRS } from './plan.js';

export const FALL = 6;                    // half blocks it survives
export const MOST = 400;                  // cells after which it gives up
const PACE = 5.9, HASTE = 7.4, GAIN = 0.35, REST = 0.12;      // m/s on the flat, at most, won by every half block down, lost with every cell on the flat
const GRAVITY = 22, TURN = 0.1;           // m/s2, seconds that a turn costs

const half = (code, k) => (code >= 4 ? (k & 1) === 0 : (code & (k & 1 ? 2 : 1)) !== 0);

/**
 * solidAt(x, y, z) -> true or false, or a code of plan.js codeOf(). start: [x, y, z] of the cell it stands in, dir: way 0..3.
 * opts: may(x, z, h, dir) -> is there anything that leads it (default: everywhere), home(x, z), resume: a step of an earlier result, limit.
 * -> { path: [[x, y, z, t]], steps, end: 'home' | 'lost' | 'stuck', why: '' | 'nothing' | 'off' | 'shut' | 'round', at: [x, y, z],
 *      touched: ['x,y,z'], under: 'x,y,z' }
 * path is where it stands, y the height of its floor in metres, t in seconds. steps has the same length and lets a run go on from there; its `on` are the blocks
 * that led the coin into that place.
 * at is where it went wrong, touched are the blocks that carried or turned it, under (after 'nothing') is the first block far below.
 */
export function roll(solidAt, start, dir, { may = () => true, home = () => false, resume = null, limit = MOST } = {}) {
  const code = (x, y, z) => { const c = solidAt(x, y, z); return c === true ? 3 : c || 0; };
  /** Is a half block at height k in a column in the way of something that comes along d? */
  const wall = (x, k, z, d) => { const c = code(x, k >> 1, z); return c >= 4 ? ((c - 4) === d ? (k & 1) === 0 : true) : half(c, k); };
  const floor = (x, k, z) => half(code(x, k >> 1, z), k);
  const free = (x, h, z, d) => !wall(x, h, z, d) && !wall(x, h + 1, z, d);
  const key = (x, k, z) => `${x},${k >> 1},${z}`;

  /** What happens to a coin at height h that rolls into this column: { h, swing, on: the block below, over } or null when it cannot. */
  function enter(x, z, h, d, swing) {
    if (free(x, h, z, d)) {
      let low = h;
      while (low > 0 && h - low <= FALL && !floor(x, low - 1, z)) low--;
      if (low <= 0 || h - low > FALL) {
        let k = low - 1;
        while (k > 0 && !floor(x, k, z)) k--;
        return { h: null, under: k > 0 ? key(x, k, z) : null };
      }
      return { h: low, swing: swing || low < h, on: key(x, low - 1, z) };
    }
    if (swing && wall(x, h, z, d) && !wall(x, h + 1, z, d) && !wall(x, h + 2, z, d)) return { h: h + 1, swing: false, on: key(x, h, z) };
    return null;
  }

  const first = resume ?? { x: start[0], z: start[2], h: start[1] * 2, dir, swing: true, v: PACE, t: 0, on: [`${start[0]},${start[1] - 1},${start[2]}`] };
  const steps = [first], been = new Set();
  const done = (end, why, x, y, z) => ({ path: steps.map(s => [s.x, s.h / 2, s.z, s.t]), steps, end, why, at: [x, y, z], touched: [...new Set(steps.flatMap(s => s.on))] });

  let now = first;
  for (let n = 0; n < limit; n++) {
    const { x, z, h, dir: d, swing } = now, y = h >> 1;
    if (home(x, z)) return done('home', '', x, y, z);
    const name = `${x},${z},${h},${d},${swing ? 1 : 0}`;
    if (been.has(name)) return done('stuck', 'round', x, y, z);
    been.add(name);

    const on = [];
    let way = d, [dx, dz] = DIRS[d], next = enter(x + dx, z + dz, h, d, swing);
    if (!next) {
      for (const k of [h, h + 1]) if (wall(x + dx, k, z + dz, d)) on.push(key(x + dx, k, z + dz));
      const sides = [(d + 1) % 4, (d + 3) % 4].map(w => ({ w, to: enter(x + DIRS[w][0], z + DIRS[w][1], h, w, swing) })).filter(s => s.to);
      if (!sides.length) return done('stuck', 'shut', x, y, z);
      sides.sort((a, b) => (a.to.h === null) - (b.to.h === null) || (a.to.h ?? 0) - (b.to.h ?? 0));        // stable: the left one stands first
      way = sides[0].w; next = sides[0].to; [dx, dz] = DIRS[way];
      const other = DIRS[(way + 2) % 4];                    // the wall that kept it from going the other way did its part
      if (sides.length < 2) for (const k of [h, h + 1]) if (wall(x + other[0], k, z + other[1], (way + 2) % 4)) on.push(key(x + other[0], k, z + other[1]));
    }
    const nx = x + dx, nz = z + dz;
    if (next.h === null) return { ...done('lost', 'nothing', nx, y, nz), under: next.under };
    if (!may(nx, nz, next.h, way)) return done('lost', 'off', nx, next.h >> 1, nz);
    on.push(next.on);

    const down = h - next.h, v = Math.min(HASTE, Math.max(PACE, now.v + (down > 0 ? Math.min(2, down) * GAIN : -REST)));
    const time = Math.max(1 / v, down > 1 ? Math.sqrt(down / GRAVITY) + 0.08 : 0) + (way !== d ? TURN : 0);
    now = { x: nx, z: nz, h: next.h, dir: way, swing: next.swing, v, t: Math.round((now.t + time) * 1000) / 1000, on };
    steps.push(now);
  }
  return done('stuck', 'round', now.x, now.h >> 1, now.z);
}
