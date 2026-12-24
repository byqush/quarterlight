// The Pit and its gallery. Owner: W15.3. Nine metres deep, corners cut. In the middle of each long side a shutter three metres up: machines jump down out of it, people do not get up there.
import { MARK, PROP } from '../../shared/ids.js';
import { SHUTTER } from '../../shared/defs/pit.js';
import { G, PIT, PIT_FLOOR } from '../../shared/plan.js';

export const VERSION = 3;

const SILL = PIT_FLOOR + 3, LINTEL = SILL + 3;             // the opening of a shutter: the first and the first closed cell
const HALF = 3, DEEP = 4;                                  // half its width, and how far it goes back
const LAMP = PIT_FLOOR + 4;
const TAU = Math.PI * 2;

/** Is a column inside the hole, whose corners are cut? */
export const inHole = (x, z, more = 0) => {
  const { x0, x1, z0, z1, cut } = PIT, dx = Math.min(x - x0, x1 - x) + more, dz = Math.min(z - z0, z1 - z) + more;
  return dx >= 0 && dz >= 0 && dx + dz >= cut + more;
};

function hole(w, b) {
  const { x0, x1, z0, z1, cx, cz } = PIT, bales = b('arena:bale-ink'), rust = b('arena:bale-rust'), rib = b('steel-dark'), foot = b('concrete-dark'), edge = b('hazard'), rail = b('iron', 'post');
  const oil = b('arena:floor-pit'), plate = b('steel-dark'), wet = b('hub:asphalt-wet'), drain = b('grate'), line = b('arena:line-bulb'), way = b('arena:line-ember');
  for (let z = z0 - 2; z <= z1 + 2; z++) for (let x = x0 - 2; x <= x1 + 2; x++) {
    const dx = x + 0.5 - cx, dz = z + 0.5 - cz, d = Math.hypot(dx, dz);
    if (inHole(x, z)) {
      w.box(x, PIT_FLOOR, z, x, G - 1, z, 0);
      let c = w.noise.fbm2(x / 9, z / 9, 2) > 0.22 ? wet : oil;
      if (d > 13.4 && d < 14.6) c = line;                                                       // a ring one can read distances from
      else if ((Math.abs(dx) < 1 || Math.abs(dz) < 1) && d > 14.6) c = way;                     // and four lines to the shutters
      else if (d > 17 && d < 18.2 && Math.floor(Math.atan2(dz, dx) / TAU * 24 + 24) % 6 === 3) c = drain;
      else if (d < 4.4) c = plate;
      w.set(x, PIT_FLOOR - 1, z, c);
      continue;
    }
    if (!inHole(x, z, 1)) continue;
    const post = (x + z * 3) % 7 === 0;
    w.box(x, PIT_FLOOR, z, x, PIT_FLOOR, z, foot);
    w.box(x, PIT_FLOOR + 1, z, x, G - 2, z, post ? rib : w.noise.noise3(x / 5, 3, z / 5) > 0.35 ? rust : bales);
    w.set(x, G - 1, z, edge);
    w.set(x, G, z, rail);
  }
}

/** Sodium lamps let into the wall, so that a grey machine stands out against it from anywhere. */
function lamps(w, b) {
  const { x0, x1, z0, z1 } = PIT, lamp = b('lamp-sodium'), cap = b('hazard');
  const spots = [];
  for (const s of [-10, 10]) { spots.push([PIT.cx + s - (s > 0 ? 1 : 0), z0 - 1], [PIT.cx + s - (s > 0 ? 1 : 0), z1 + 1], [x0 - 1, PIT.cz + s - (s > 0 ? 1 : 0)], [x1 + 1, PIT.cz + s - (s > 0 ? 1 : 0)]); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = PIT.cx + (sx > 0 ? 7 : -8), z = PIT.cz + (sz > 0 ? 7 : -8); w.set(x, PIT_FLOOR - 1, z, b('lamp-warm')); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) w.set(x + a, PIT_FLOOR - 1, z + c, cap); }      // and four in the floor, for the middle
  for (const [x, z] of spots) { w.set(x, LAMP, z, lamp); w.set(x, LAMP + 1, z, cap); w.set(x, LAMP - 1, z, cap); }
}

/** A chamber behind each shutter. Its lamp hangs outside over the opening; inside it stays dark until the shutter is up. */
function shutters(w, b) {
  const { x0, x1, z0, z1, cx, cz } = PIT, inside = b('machine-vent'), floor = b('tread'), frame = b('hazard'), dark = b('steel-dark');
  for (const [dx, dz, yaw] of [[0, -1, Math.PI], [1, 0, Math.PI / 2], [0, 1, 0], [-1, 0, -Math.PI / 2]]) {
    const wall = dx ? (dx > 0 ? x1 + 1 : x0 - 1) : dz > 0 ? z1 + 1 : z0 - 1, mid = dx ? cz : cx, out = dx + dz;
    /** A box in the terms of this wall: s along it, n into it, y up. */
    const box = (s0, s1, n0, n1, y0, y1, c) => {
      const a = wall + n0 * out, e = wall + n1 * out, lo = Math.min(a, e), hi = Math.max(a, e);
      if (dx) w.box(lo, y0, mid + s0, hi, y1, mid + s1, c); else w.box(mid + s0, y0, lo, mid + s1, y1, hi, c);
    };
    box(-HALF - 1, HALF, 0, 0, SILL - 1, LINTEL, frame);
    box(-HALF, HALF - 1, 0, DEEP - 1, SILL, LINTEL - 1, 0);
    box(-HALF, HALF - 1, DEEP, DEEP, SILL, LINTEL - 1, inside);
    box(-HALF, HALF - 1, 0, DEEP - 1, SILL - 1, SILL - 1, floor);
    box(-HALF, HALF - 1, 0, DEEP - 1, LINTEL, LINTEL, dark);
    const at = n => (dx ? [wall + 0.5 + n * out, mid] : [mid, wall + 0.5 + n * out]);
    const [mx, mz] = at(1.4), [px, pz] = at(-0.5);
    w.mark(MARK.pitDoor, mx, SILL, mz, { yaw });
    w.prop(SHUTTER, px, SILL, pz, { yaw: Math.PI + yaw });
  }
}

export function build(w, b) {
  const { cx, cz, z1 } = PIT;
  hole(w, b);
  lamps(w, b);
  shutters(w, b);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; w.mark(MARK.pitIn, cx + Math.sin(a) * 6.5, PIT_FLOOR, cz + Math.cos(a) * 6.5, { yaw: a }); }
  w.mark(MARK.pit, cx, PIT_FLOOR, cz);
  w.mark(MARK.plate, cx, PIT_FLOOR, cz);
  w.prop(PROP.plate, cx, PIT_FLOOR, cz);
  w.mark(MARK.pitOut, cx, G, z1 + 6, { yaw: 0 });
  w.mark(MARK.lever, cx, G, z1 + 3);
  w.prop(PROP.lever, cx, G, z1 + 3);
}
