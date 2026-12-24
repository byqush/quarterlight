// The coinway: brass chutes for coins, which carry people just as well. A chute is a smooth path; both sides lay it as a rail, and modules/motion does the riding.
// The paths travel as marks: w.mark('coinway', x, y, z, { id, points: [[x, y, z], ...], posts: [[x, y, z, bar], ...] }). points is where the feet of a rider are, the mark itself the belt in front of it. Owner: W12.5.
import { SHAPE } from '../../../../shared/cells.js';
import { C, G } from './ground.js';
import { scatter } from '../below/places.js';

export const VERSION = 3;

const STEP = 1.25;                         // metres between two points
const DEEP = 0.5;                          // the bottom of the chute below the feet
const POST_EVERY = 11, HEAD = 2.6;         // metres between two supports, and the room a passer-by needs below a chute that is not carried by the ground
const ROAD = [43.5, 58.5], LANE = 7;       // no support stands on the ring street or on the road of an avenue

const round = v => Math.round(v * 100) / 100;

/** A soft line through the given points, cut into even steps. */
export function smooth(knots) {
  const fine = [], at = i => knots[Math.max(0, Math.min(knots.length - 1, i))];
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      fine.push([0, 1, 2].map(n => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3)));
    }
  }
  fine.push(knots.at(-1));
  let total = 0;
  const far = fine.map((p, i) => (total += i ? Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1], p[2] - fine[i - 1][2]) : 0)), n = Math.round(total / STEP), out = [];
  for (let i = 0, j = 1; i <= n; i++) {
    const s = total * i / n;
    while (j < far.length - 1 && far[j] < s) j++;
    const k = Math.min(1, (s - far[j - 1]) / (far[j] - far[j - 1] || 1));
    out.push([0, 1, 2].map(m => round(fine[j - 1][m] + (fine[j][m] - fine[j - 1][m]) * k)));
  }
  return out;
}

/** Whether a post may stand here: on open ground, clear of roads, doors and the pane, with nothing in its way up to y. */
function standsAt(w, x, z, y) {
  const r = Math.hypot(x + 0.5 - C, z + 0.5 - C);
  if (r < 34 || (r > ROAD[0] && r < ROAD[1]) || Math.abs(x + 0.5 - C) < LANE || Math.abs(z + 0.5 - C) < 9) return false;
  if (w.top(x, z) !== G) return false;
  for (const m of Object.entries(w.marks)) if (!m[0].startsWith('_')) for (const p of m[1]) if (m[0] !== 'coinway' && Math.hypot(p.x - x, p.z - z) < 2.5 && Math.abs(p.y - G) < 3) return false;
  for (const p of w.props) if (p.y < y && Math.hypot(p.x - x - 0.5, p.z - z - 0.5) < 1.6) return false;
  return true;
}

/** Iron posts under a chute: one below it, or two beside it with a bar between them. */
function carry(w, points) {
  const post = w.block('core:iron', SHAPE.POST), foot = w.block('core:granite'), posts = [];
  let last = 0;
  for (let i = 3; i < points.length - 3; i++) {
    const s = i * STEP;
    if (s - last < POST_EVERY) continue;
    const [x, y, z] = points[i], [px, , pz] = points[i - 1], [qx, , qz] = points[i + 1], len = Math.hypot(qx - px, qz - pz) || 1, nx = -(qz - pz) / len, nz = (qx - px) / len, top = Math.floor(y - DEEP - 0.35);
    const put = (a, b) => { w.box(a, G, b, a, top - 1, b, post); w.set(a, G, b, foot); };
    const cx = Math.floor(x), cz = Math.floor(z);
    if (top - G < HEAD) continue;
    if (standsAt(w, cx, cz, top)) { put(cx, cz); posts.push([cx + 0.5, top, cz + 0.5, 0]); last = s; continue; }
    for (const side of [2, 3, 4.5, 6, 7.5, 9]) {
      const a = [Math.floor(x + nx * side), Math.floor(z + nz * side)], b = [Math.floor(x - nx * side), Math.floor(z - nz * side)], oa = standsAt(w, ...a, top), ob = standsAt(w, ...b, top);
      if (oa && ob) { put(...a); put(...b); posts.push([a[0] + 0.5, top, a[1] + 0.5, 1], [b[0] + 0.5, top, b[1] + 0.5, 1]); last = s; break; }
    }
  }
  return posts;
}

/** at: where one stands before stepping off into it. */
function chute(w, id, at, knots, name) {
  const points = smooth(knots), posts = carry(w, points);
  w.mark('coinway', ...at, { id, name, points, posts });
}

/** The step on the southern corner of the arrival terrace. The belt on top carries whoever stands still over the edge. */
function terraceStep(w) {
  const T = 56, tread = w.block('core:plank-oak', SHAPE.STAIRS, 0), brass = w.block('core:brass'), post = w.block('core:iron', SHAPE.POST);
  w.box(287, T, 207, 290, T, 207, tread); w.box(287, T, 208, 290, T, 208, w.block('core:plank-walnut')); w.box(287, T + 1, 208, 290, T + 1, 208, tread);
  w.box(287, T, 209, 290, T + 1, 210, brass);
  w.box(287, T + 1, 209, 290, T + 1, 210, w.block('core:conveyor', 0, 3));
  w.box(287, T, 211, 291, T + 1, 211, brass); w.box(291, T, 209, 291, T + 1, 211, brass);
  // glass that nobody runs across by accident: only the west side is open
  w.box(287, T + 2, 211, 290, T + 4, 211, w.block('core:glass', SHAPE.PANEL, 0)); w.box(291, T + 2, 209, 291, T + 4, 210, w.block('core:glass', SHAPE.PANEL, 1));
  for (const x of [286, 291]) { w.box(x, T, 208, x, T + 4, 208, post); w.set(x, T + 5, 208, w.block('core:lamp-paper', SHAPE.SLAB)); }
  w.box(287, T + 4, 208, 290, T + 4, 208, w.block('core:steel-dark', SHAPE.SLAB, 0, true));
  w.prop('hub:sign', 289, T + 4.75, 207.95, { yaw: Math.PI, data: { text: 'COINWAY', look: 'neon', color: '#ffd27a', back: '#1b1430', frame: '#ff7a3d' } });
}

/** Opens the parapet of the last roof over the avenue and lays a belt that leads out of it. Returns the row in which the chute begins. */
function roofGate(w, house) {
  const { x0, z0, z1, top } = house, mid = Math.floor((z0 + z1) / 2), brass = w.block('core:brass');
  let z = mid, least = 1e9;
  for (let s = z0 + 2; s + 3 <= z1; s++) { let n = Math.abs(s - mid) * 0.3; for (let x = x0; x < x0 + 6; x++) for (let k = 0; k < 2; k++) for (let y = top + 1; y < top + 4; y++) if (w.get(x, y, s + k)) n++; if (n < least) { least = n; z = s; } }
  w.box(x0 - 2, top, z - 1, x0 - 1, top, z + 2, 0); w.box(x0 - 2, top + 1, z - 1, x0 + 4, top + 5, z + 2, 0);
  w.box(x0, top, z, x0 + 3, top, z + 1, w.block('core:conveyor', 0, 3));
  for (const k of [z - 1, z + 2]) { w.box(x0, top + 1, k, x0 + 1, top + 1, k, brass); w.box(x0, top + 2, k, x0, top + 4, k, w.block('core:iron', SHAPE.POST)); w.set(x0, top + 5, k, w.block('core:lamp-paper', SHAPE.SLAB)); }
  w.prop('hub:sign', x0 + 1.05, top + 4.1, z + 1, { yaw: Math.PI / 2, data: { text: 'COINWAY', look: 'neon', color: '#ffd27a', back: '#1b1430', frame: '#ff7a3d' } });
  return z + 1;
}

/** Called after the houses and the roofs. */
export function coinway(w, plan) {
  terraceStep(w);
  // over the railing, over the striped roofs of the market, over the ring street at 35 degrees, down to the pane in front of the coin
  chute(w, 'terrace', [288.5, 58, 210], [[286.8, 57.82, 210], [281.5, 57.45, 210], [274, 56.4, 212], [262.5, 53.6, 219.5], [250, 50.6, 225.5], [239, 48.4, 225.6], [228.5, 47.6, 219.2], [219, 45.7, 213.5], [210, 42.4, 209], [204.5, 41, 203], [203.2, 40.9, 198.5]], 'The Terrace Chute');
  const south = plan.launch?.south;
  if (south) {
    const z = roofGate(w, south), x = south.x0, y = south.top + 1, end = 249 - z, at = k => z + end * k;      // k: how much of the way to the ring street is behind one
    const fall = k => y - 0.7 - (y - 0.7 - 48.8) * k;
    chute(w, 'avenue', [x + 1.5, y, z], [[x - 0.2, y - 0.18, z], [x - 4, y - 0.45, z - 1.2], [x - 10, y - 0.75, z - 7], [x - 13, fall(0.22), at(0.22)], [191.5, fall(0.5), at(0.5)], [193.5, fall(0.75), at(0.75)], [191.5, 48.8, 249], [188.5, 47.1, 234], [181.5, 44.8, 222], [175, 42.6, 212], [172.3, 41.1, 203], [172, 40.9, 198]], 'The Avenue Chute');
  }
  scatter(w);
}
