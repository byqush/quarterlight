// The way over the roofs. It begins in the corner house at PLOTS.WAY_UP, a stair around an open well behind glass, and goes on from roof to roof over whatever
// houses stand there: plan.houses. Nobody knows here how high or how wide they are, so every link looks for its own place. Owner: W12.5.
import { Frame, SHAPE, windowOf } from './frame.js';
import { G } from './ground.js';
import { PLOTS } from './plots.js';
import { drop } from '../below/places.js';

export const VERSION = 3;

const TOP = G + 15;                       // the slab of the roof of THE WAY UP: one whole turn of the stair
const WIDE = 10, DEEP = 16;
const MOST = 14, GAP = 12, STEEP = 11;    // houses that are linked, metres a plank may span, metres a stair on a roof may rise
const ARROW = ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..', '..###..'];

// ── THE WAY UP ────────────────────────────────────────────────────────────
/**
 * Called before the ordinary houses. u runs from the inner side to the avenue, v from the street into the house. Four flights of four steps go around a well of
 * four by four, from the open corner at street level to the same corner on the roof.
 */
export function wayUp(w, plan, random) {
  const [x0, z0, x1] = PLOTS.WAY_UP, f = new Frame(w, x1, z0, 2), c = (...a) => f.cell(...a);
  const wall = c('brick-cream'), steel = c('steel-dark'), glass = c('glass'), oak = c('plank-oak'), under = c('steel-dark', SHAPE.SLAB, 0, true);
  f.box(0, G, 0, WIDE - 1, TOP - 1, DEEP - 1, wall);
  f.box(0, TOP, 0, WIDE - 1, TOP, DEEP - 1, c('concrete-warm'));
  f.box(1, G, 1, 8, TOP, 8, 0);
  f.box(1, G - 1, 1, 8, G - 1, 8, c('terrazzo'));

  // the two glass sides, where the street and the avenue see the stair
  f.box(1, G + 4, 0, 8, TOP - 1, 0, glass); f.box(9, G + 4, 1, 9, TOP - 1, 8, glass); f.box(9, G + 1, 4, 9, G + 3, 8, glass);
  for (const y of [G + 3, G + 7, G + 11, TOP]) { f.box(0, y, 0, 9, y, 0, steel); f.box(9, y, 0, 9, y, 9, steel); }
  for (const u of [0, 3, 6]) f.box(u, G + 4, 0, u, TOP, 0, steel);
  for (const v of [3, 6, 9]) f.box(9, G, v, 9, TOP, v, steel);
  f.box(9, G, 0, 9, TOP, 0, c('brass'));
  f.box(7, G, 0, 8, G + 2, 0, 0); f.box(9, G, 1, 9, G + 2, 2, 0);                      // open to the street and to the avenue, day and night

  // the stair
  const flights = [
    { u: 7, v: 3, du: 0, dv: 1, rot: 2 }, { u: 6, v: 7, du: -1, dv: 0, rot: 3 }, { u: 1, v: 6, du: 0, dv: -1, rot: 0 }, { u: 3, v: 1, du: 1, dv: 0, rot: 1 },
  ];
  flights.forEach(({ u, v, du, dv, rot }, n) => {
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      const a = u + du * i + (dv ? k : 0), b = v + dv * i + (du ? k : 0), y = G + n * 4 + i;
      f.set(a, y, b, c('plank-oak', SHAPE.STAIRS, rot));
      if (n === 0) { if (i) f.box(a, G, b, a, y - 1, b, c('plank-walnut')); } else f.set(a, y - 1, b, under);
    }
  });
  for (const [u, v, y] of [[7, 7, G + 3], [1, 7, G + 7], [1, 1, G + 11], [7, 1, TOP]]) { f.box(u, y, v, u + 1, y, v + 1, oak); if (y < TOP) f.set(u + 1 - (u > 1 ? 0 : 1), y - 1, v, under); }
  f.box(7, TOP, 3, 8, TOP, 8, c('concrete-warm'));
  // a sheet of glass on the open side of every step, and a column of bulbs in the middle that can be seen from the plaza
  const sheet = rot => c('glass', SHAPE.PANEL, rot);
  for (let i = 0; i < 4; i++) {
    f.set(6, G + 1 + i, 3 + i, sheet(3)); f.set(6 - i, G + 5 + i, 6, sheet(0)); f.set(3, G + 9 + i, 6 - i, sheet(1)); f.set(3 + i, G + 13 + i, 3, sheet(2));
  }
  for (let y = G; y <= TOP + 2; y++) f.box(4, y, 4, 5, y, 5, (y - G) % 4 === 2 ? c('bulbs-chase') : (y - G) % 4 === 0 ? c('lamp-warm') : c('brass'));

  // the roof: a crown over the well, a parapet, something to sit on
  for (let v = 3; v <= 8; v++) f.set(6, TOP + 1, v, sheet(3));
  for (let u = 1; u <= 6; u++) f.set(u, TOP + 1, 8, sheet(0));
  for (const [u, v] of [[0, 0], [9, 0], [0, 9], [9, 9]]) f.box(u, TOP + 1, v, u, TOP + 3, v, c('iron', SHAPE.POST));
  f.box(0, TOP + 4, 0, 9, TOP + 4, 9, steel); f.box(1, TOP + 4, 1, 8, TOP + 4, 8, c('glass-amber'));
  f.box(0, TOP + 5, 0, 9, TOP + 5, 0, c('bulbs-chase', SHAPE.SLAB)); f.box(9, TOP + 5, 0, 9, TOP + 5, 9, c('bulbs-chase', SHAPE.SLAB));
  f.box(0, TOP + 1, 0, 9, TOP + 1, 0, wall); f.box(0, TOP + 1, 0, 0, TOP + 1, DEEP - 1, wall); f.box(9, TOP + 1, 0, 9, TOP + 1, DEEP - 1, wall); f.box(0, TOP + 1, DEEP - 1, 9, TOP + 1, DEEP - 1, wall);
  f.prop('core:bench', 5, TOP + 1, 14, { yaw: 0 }); f.prop('core:planter', 2, TOP + 1, 14, { data: { color: '#ffd27a' } });
  f.prop('core:notice-board', 1.9, TOP + 1, 10.4, { yaw: Math.PI + 0.3, data: { title: 'LOOSE CHANGE', text: 'Twelve coins fell out of the machine.\nI know where every one of them lies.\nFinders keep them. I. A.' } });
  drop(w, 37, ...f.at(5, 11).flatMap((v, i) => (i ? [TOP + 1, v + 0.5] : [v + 0.5])));

  // the back of the house, the arrow and the names
  for (let y = G + 1; y < TOP - 1; y += 3) { for (const u of [1, 3, 5, 7]) f.box(u, y, DEEP - 1, u, y + 1, DEEP - 1, c(windowOf(random()))); for (const v of [11, 13]) f.box(0, y, v, 0, y + 1, v, c(windowOf(random()))); }
  f.box(10, G + 4, 9, 10, G + 13, 15, c('paint-ink')); f.box(10, G + 14, 9, 11, G + 14, 15, c('bulbs-chase')); f.box(10, G + 3, 9, 11, G + 3, 15, c('bulbs-chase', SHAPE.SLAB, 0, true));
  ARROW.forEach((row, i) => [...row].forEach((ch, k) => { if (ch === '#') f.set(11, G + 12 - i, 9 + k, c('neon-bulb')); }));
  f.box(9, G, 10, 9, G + 2, 14, c('brick-teal'));
  f.prop('hub:sign', 6.9, G + 3.1, -0.02, { data: { text: 'THE WAY UP', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b' } });
  w.prop('hub:sign', x0 - 0.02, G + 3.1, z0 + 2.6, { yaw: -Math.PI / 2, data: { text: 'THE WAY UP', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b' } });
  f.prop('hub:tally', 2.9, G + 0.7, -0.02);
  f.prop('core:lamp-wall', 0.8, G + 2.2, 0);
  plan.way = { x0, z0, x1, z1: z0 + DEEP - 1, top: TOP, depth: 0, way: true };
}

// ── from roof to roof ─────────────────────────────────────────────────────
const rectOf = h => { const f = new Frame(null, h.x, h.z, h.dir), [ax, az] = f.at(0, 0), [bx, bz] = f.at(h.width - 1, h.depth - 1); return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz), top: h.top, dir: h.dir, away: h.away, depth: 0 }; };

/** How two houses lie to each other: the way n from a to b, the metres between them, and the stretch along which they face. Null when they do not. */
function border(a, b) {
  for (const [n0, n1, s0, s1, along] of [['x0', 'x1', 'z0', 'z1', 'z'], ['z0', 'z1', 'x0', 'x1', 'x']]) {
    const lo = Math.max(a[s0], b[s0]), hi = Math.min(a[s1], b[s1]);
    if (hi - lo < 3) continue;
    if (b[n0] > a[n1]) return { along, n: 1, edge: a[n1], gap: b[n0] - a[n1] - 1, lo, hi };
    if (a[n0] > b[n1]) return { along, n: -1, edge: a[n0], gap: a[n0] - b[n1] - 1, lo, hi };
  }
  return null;
}

/** The neighbourhood of a border in its own measures: s runs along it, k across it, 0 is the last cell of the lower house, above 0 lies the way to the higher one. */
class Seam {
  constructor(w, b) { this.w = w; this.b = b; }
  at(s, k) { const { along, n, edge } = this.b, e = edge + n * k; return along === 'z' ? [e, s] : [s, e]; }
  get(s, y, k) { const [x, z] = this.at(s, k); return this.w.get(x, y, z); }
  set(s, y, k, c) { const [x, z] = this.at(s, k); this.w.set(x, y, z, c); }
  box(s0, y0, k0, s1, y1, k1, c) { const [ax, az] = this.at(s0, k0), [bx, bz] = this.at(s1, k1); this.w.box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), c); }
  count(s0, y0, k0, s1, y1, k1) { let n = 0; for (let s = Math.min(s0, s1); s <= Math.max(s0, s1); s++) for (let k = Math.min(k0, k1); k <= Math.max(k0, k1); k++) for (let y = y0; y <= y1; y++) if (this.get(s, y, k)) n++; return n; }
  /** Cells of the roof that are missing: nobody can walk there, and a stair would close whatever is open below. */
  holes(s0, y, k0, s1, k1) { let n = 0; for (let s = Math.min(s0, s1); s <= Math.max(s0, s1); s++) for (let k = Math.min(k0, k1); k <= Math.max(k0, k1); k++) if (!this.get(s, y, k)) n++; return n; }
  /** Rotation of a stair that rises along s (e = 1 or -1) or across the border towards the higher house. */
  rises(way, e = 1) { const { along, n } = this.b, axis = way === 's' ? along : along === 'z' ? 'x' : 'z', d = way === 's' ? e : n; return axis === 'z' ? (d > 0 ? 0 : 2) : d > 0 ? 1 : 3; }
  /** Rotation of a sheet that stands on the side e of its cell along s. */
  side(e) { return this.b.along === 'z' ? (e > 0 ? 2 : 0) : e > 0 ? 3 : 1; }
}

const lights = w => w.block('core:lamp-paper', SHAPE.SLAB);

/** Two houses wall to wall. Steps along the wall of the higher one, or rungs in it when the roof is too short for them. */
function lean(w, low, high, b) {
  const q = new Seam(w, b), y0 = low.top, d = high.top - low.top, steps = w.block('core:tread'), free = 0;
  if (d === 0) {
    let best = b.lo + 1, least = 1e9;
    for (let s = b.lo + 1; s + 1 < b.hi; s++) { const n = q.count(s, y0 + 1, -2, s + 1, y0 + 3, 3) + Math.abs(s - (b.lo + b.hi) / 2) * 0.2; if (n < least) { least = n; best = s; } }
    q.box(best, y0 + 1, -2, best + 1, y0 + 3, 3, free);
    q.set(best - 1, y0 + 2, 0, lights(w)); q.set(best + 2, y0 + 2, 0, lights(w));
    return true;
  }
  let best = null;
  if (d <= STEEP) for (const e of [1, -1]) for (let s = b.lo; s <= b.hi; s++) {
    const end = s + e * (d + 1), before = s - e;
    if (end < b.lo || end > b.hi || before < b.lo || before > b.hi) continue;
    if (q.holes(before, y0, -2, end, 0)) continue;
    const n = q.count(before, y0 + 1, -3, end, y0 + 3, 0) + q.count(s + e * d, high.top + 1, 1, end, high.top + 3, 4) + (q.count(before, y0 + 1, -4, s, y0 + 2, -2) ? 2 : 0);
    if (!best || n < best.n) best = { n, s, e, end, before };
  }
  if (best) {
    const { s, e, end, before } = best, tread = w.block('core:tread', SHAPE.STAIRS, q.rises('s', e)), under = w.block('core:steel-dark', SHAPE.SLAB, 0, true), post = w.block('core:iron', SHAPE.POST), rail = w.block('core:glass', SHAPE.PANEL, b.along === 'z' ? (b.n > 0 ? 3 : 1) : b.n > 0 ? 2 : 0);
    q.box(before, y0 + 1, -2, s, y0 + 3, 0, free);
    q.box(s, y0 + 1, -1, end, high.top + 3, 0, free);
    for (let i = 0; i < d; i++) {
      for (const k of [-1, 0]) { q.set(s + e * i, y0 + 1 + i, k, tread); if (i) q.set(s + e * i, y0 + i, k, under); }
      if (i > 1 && i % 3 === 2) q.box(s + e * i, y0 + 1, -1, s + e * i, y0 + i - 1, -1, post);
      if (i > 1) q.set(s + e * i, y0 + 2 + i, -2, q.get(s + e * i, y0 + 2 + i, -2) || rail);
    }
    q.box(s + e * d, high.top, -1, end, high.top, 0, steps);
    for (const k of [-1]) q.box(end, y0 + 1, k, end, high.top - 1, k, post);
    q.box(s + e * d, high.top + 1, 1, end, high.top + 3, 3, free);
    q.set(before, y0 + 1, 0, lights(w)); q.set(end, high.top + 1, 0, 0);
    return true;
  }
  if (d > 26) return false;
  let at = b.lo + 1, least = 1e9;
  for (let s = b.lo + 1; s + 1 < b.hi; s++) { const n = q.holes(s, y0, -3, s + 1, 0) * 9 + q.count(s, y0 + 1, -3, s + 1, y0 + 3, 0) + q.count(s, high.top + 1, 2, s + 1, high.top + 3, 4); if (n < least) { least = n; at = s; } }
  q.box(at, y0 + 1, -2, at + 1, y0 + 3, 0, free); q.box(at, y0 + 1, 0, at + 1, high.top + 3, 0, free);
  q.box(at, y0 + 1, 1, at + 1, high.top, 1, w.block('core:rungs'));
  q.box(at, high.top + 1, 1, at + 1, high.top + 3, 3, free);
  q.set(at - 1, y0 + 1, 0, lights(w)); q.set(at + 2, y0 + 1, 0, lights(w));
  return true;
}

/** A plank over an alley, with a rail on both sides, rising over its last metres when the other roof is higher. */
function plank(w, low, high, b) {
  const q = new Seam(w, b), y0 = low.top, d = high.top - low.top, { gap } = b;
  if (d > gap) return false;
  let best = null;
  for (let s = b.lo + 1; s + 2 <= b.hi; s++) {
    const air = q.count(s - 1, y0 - 5, 1, s + 2, high.top + 3, gap);
    if (air) continue;
    const n = q.count(s, y0 + 1, -3, s + 1, y0 + 3, 0) + q.count(s, high.top + 1, gap + 1, s + 1, high.top + 3, gap + 4) + Math.abs(s - (b.lo + b.hi) / 2) * 0.2;
    if (!best || n < best.n) best = { n, s };
  }
  if (!best) return false;
  const { s } = best, oak = w.block('core:plank-oak'), rise = w.block('core:plank-oak', SHAPE.STAIRS, q.rises('k')), beam = w.block('core:steel-dark', SHAPE.SLAB, 0, true);
  q.box(s, y0 + 1, -2, s + 1, y0 + 3, 0, 0);
  q.box(s, high.top + 1, gap + 1, s + 1, high.top + 3, gap + 3, 0);
  for (let k = 1; k <= gap; k++) {
    const up = Math.max(0, k - (gap - d)), feet = y0 + 1 + up;
    for (const a of [0, 1]) if (up) { q.set(s + a, feet - 1, k, rise); q.set(s + a, feet - 2, k, beam); } else q.set(s + a, y0, k, oak);
    for (const [a, e] of [[-1, 1], [2, -1]]) { q.set(s + a, feet - 1, k, beam); q.set(s + a, feet, k, w.block('core:glass', SHAPE.PANEL, q.side(e))); }
  }
  for (const [y, k] of [[y0 + 1, 0], [high.top + 1, gap + 1]]) for (const a of [-1, 2]) q.set(s + a, y + 1, k, lights(w));
  return true;
}

/** A place on a roof where something can stand: free, on solid ground, as near to its middle as possible. */
function spot(w, r, wide = 1) {
  let best = null;
  for (let z = r.z0 + 1; z + wide <= r.z1; z++) for (let x = r.x0 + 1; x + wide <= r.x1; x++) {
    let ok = true;
    for (let i = -1; i <= wide && ok; i++) for (let k = -1; k <= wide && ok; k++) {
      const inner = i >= 0 && k >= 0 && i < wide && k < wide;
      if (w.get(x + i, r.top + 1, z + k) || (inner && (w.get(x + i, r.top + 2, z + k) || !w.get(x + i, r.top, z + k)))) ok = false;
    }
    if (!ok) continue;
    const d = Math.hypot(x + wide / 2 - (r.x0 + r.x1 + 1) / 2, z + wide / 2 - (r.z0 + r.z1 + 1) / 2);
    if (!best || d < best.d) best = { d, x: x + wide / 2, z: z + wide / 2 };
  }
  return best;
}

/** Called after all houses: links, and what is hidden up there. plan.reached is every roof one can walk to, for the coinway. */
export function roofs(w, plan) {
  if (!plan.way) return;
  const all = plan.houses.map(rectOf), reached = [plan.way], pairs = [];
  const look = a => { for (const b of all) if (!b.linked) { const seam = border(a, b); if (seam && seam.gap <= GAP) pairs.push({ a, b, cost: (seam.gap && seam.gap + 2) + Math.abs(a.top - b.top) + a.depth * 0.5 }); } };
  look(plan.way);
  while (reached.length <= MOST && pairs.length) {
    pairs.sort((p, q) => p.cost - q.cost);
    const { a, b } = pairs.shift();
    if (b.linked) continue;
    const [low, high] = a.top <= b.top ? [a, b] : [b, a], seam = border(low, high);
    if (!(seam.gap ? plank : lean)(w, low, high, seam)) continue;
    b.linked = true; b.depth = a.depth + 1; b.from = a;
    reached.push(b);
    look(b);
  }
  plan.reached = reached;
  furnish(w, plan, reached.slice(1));
}

const south = r => r.x0 === PLOTS.WAY_UP[0] && r.z0 > PLOTS.WAY_UP[3];
function furnish(w, plan, list) {
  const row = list.filter(south).sort((a, b) => a.z0 - b.z0), ring = list.filter(r => !r.away).sort((a, b) => b.depth - a.depth || b.x0 - a.x0);
  const put = (id, r, dx = 0) => { const at = spot(w, r); if (at) drop(w, id, at.x + dx, r.top + 1, at.z); return at; };
  const seats = row[Math.min(1, row.length - 2)] ?? list[0], last = row.at(-1) ?? list.at(-1), tree = ring[0] ?? list[1] ?? list[0];
  if (seats) {
    const at = spot(w, seats, 3) ?? spot(w, seats);
    if (at) {
      const y = seats.top + 1;
      w.prop('core:table', at.x, y, at.z); w.prop('core:chair', at.x, y, at.z - 0.95, { yaw: 0, data: { color: '#ff7a3d' } }); w.prop('core:chair', at.x, y, at.z + 0.95, { yaw: Math.PI });
      drop(w, 12, at.x + 1.25, y, at.z);
    }
  }
  if (last) put(51, last);
  if (tree) {
    const at = spot(w, tree, 2) ?? spot(w, tree);
    if (at) { w.prop('core:tree-cherry', at.x, tree.top + 1, at.z, { scale: 0.7, yaw: 1 }); drop(w, 8, at.x + 1.1, tree.top + 1, at.z + 0.6); }
  }
  plan.launch = { south: row.at(-1) ?? null, ring: ring[0] ?? null };
}
