// Drawing helpers shared by the starter worlds. Everything here is pure: same seed, same world.
import { SHAPE } from '../../../../shared/cells.js';

/** Shorthand for core blocks: b('stone'), b('stone', SHAPE.SLAB, rotation, flipped). */
export const blocks = w => (name, shape = 0, rot = 0, flip = false) => w.block(`core:${name}`, shape, rot, flip);

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

/** Height field kept in memory: at(x, z) is the exact height, feet(x, z) where a body stands. */
export class Ground {
  constructor(w, fn) {
    this.w = w;
    this.sx = w.size[0]; this.sz = w.size[2];
    this.h = new Float32Array(this.sx * this.sz);
    for (let z = 0; z < this.sz; z++) for (let x = 0; x < this.sx; x++) this.h[x + z * this.sx] = fn(x, z);
  }
  at(x, z) { return this.h[clamp(Math.floor(x), 0, this.sx - 1) + clamp(Math.floor(z), 0, this.sz - 1) * this.sx]; }
  set(x, z, v) { if (x >= 0 && z >= 0 && x < this.sx && z < this.sz) this.h[x + z * this.sx] = v; }
  /** Half steps make rolling ground of slabs instead of stairs of cubes. */
  feet(x, z) { return Math.floor(this.at(x, z) * 2) / 2; }
  slope(x, z) { return Math.max(Math.abs(this.at(x + 2, z) - this.at(x - 2, z)), Math.abs(this.at(x, z + 2) - this.at(x, z - 2))) / 4; }
  /** Levels the ground around a point: flat inside r, blending over `edge` more metres. */
  flatten(cx, cz, r, edge, level = this.at(cx, cz)) {
    const R = Math.ceil(r + edge);
    for (let z = Math.floor(cz) - R; z <= cz + R; z++) for (let x = Math.floor(cx) - R; x <= cx + R; x++) {
      if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) continue;
      const k = 1 - smooth(r, r + edge, Math.hypot(x - cx, z - cz));
      if (k > 0) this.set(x, z, mix(this.at(x, z), level, k));
    }
    return level;
  }
  /** Writes the ground. pick(x, z, h, slope) gives { top, slab, under, base }; slab is the half step in the material of top. */
  build(pick, { depth = 3, water } = {}) {
    const { w } = this;
    for (let z = 0; z < this.sz; z++) for (let x = 0; x < this.sx; x++) {
      const h = this.at(x, z), full = Math.max(1, Math.floor(h)), m = pick(x, z, h, this.slope(x, z));
      for (let y = 0; y < full; y++) w.set(x, y, z, y === full - 1 ? m.top : y >= full - 1 - depth ? m.under : m.base);
      if (h - full >= 0.5 && m.slab) w.set(x, full, z, m.slab);
      if (water) for (let y = full; y < water.level; y++) w.set(x, y, z, water.cell);
    }
  }
}

/**
 * What grows: grass in drifts, flowers in patches of one kind. Called last, so that nothing stands on a path or in a house.
 * soil: blocks it grows on. grass, flowers: names of plants. thick: how much of a drift is covered, 0..1. ok(x, z) may keep places free.
 */
export function green(w, g, b, { soil, grass, flowers = [], thick = 0.4, ok = () => true }) {
  const { noise } = w, [sx, , sz] = w.size, ground = new Set(soil.map(s => b(s))), blades = grass.map(p => b(p)), heads = flowers.map(p => b(p));
  const luck = (x, z, n) => { const v = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453; return v - Math.floor(v); };
  for (let z = 1; z < sz - 1; z++) for (let x = 1; x < sx - 1; x++) {
    const y = Math.floor(g.at(x, z));
    if (w.get(x, y, z) !== 0 || !ground.has(w.get(x, y - 1, z)) || !ok(x, z)) continue;
    if (luck(x, z, 1) >= thick * Math.min(1.15, noise.fbm2(x / 21 + 130, z / 21 + 40, 2) * 1.7 + 0.5)) continue;
    const patch = heads.length && noise.noise2(x / 12 + 300, z / 12 + 77) > 0.24;
    w.set(x, y, z, patch ? heads[Math.floor(luck(Math.floor(x / 26), Math.floor(z / 26), 2) * heads.length)] : blades[Math.floor(luck(x, z, 3) * blades.length)]);
  }
}

/** Tries `count` spots and calls fn(x, z, i) for those that are at least `gap` apart and pass ok(x, z). */
export function scatter(w, random, count, gap, ok, fn, margin = 6) {
  const [sx, , sz] = w.size, grid = new Map(), key = (x, z) => `${Math.floor(x / gap)},${Math.floor(z / gap)}`;
  for (let i = 0; i < count; i++) {
    const x = random.range(margin, sx - margin), z = random.range(margin, sz - margin);
    if (!ok(x, z)) continue;
    let free = true;
    for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1; b++) {
      const q = grid.get(key(x + a * gap, z + b * gap));
      if (q && Math.hypot(q[0] - x, q[1] - z) < gap) { free = false; break; }
    }
    if (!free) continue;
    grid.set(key(x, z), [x, z]);
    fn(x, z, i);
  }
}

/** Calls fn(x, z, t, side) for every cell within `half` metres of a smooth curve through points [x, z]. */
export function along(points, half, fn, step = 0.35) {
  const seen = new Set(), P = i => points[clamp(i, 0, points.length - 1)];
  for (let s = 0; s < points.length - 1; s++) {
    const [a, b, c, d] = [P(s - 1), P(s), P(s + 1), P(s + 2)], len = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(2, Math.ceil(len / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      const x = q(0), z = q(1);
      for (let j = -Math.ceil(half); j <= half; j++) for (let k = -Math.ceil(half); k <= half; k++) {
        if (j * j + k * k > half * half) continue;
        const cx = Math.floor(x + j), cz = Math.floor(z + k), id = cx * 4096 + cz;
        if (seen.has(id)) continue;
        seen.add(id);
        fn(cx, cz, (s + t) / (points.length - 1), Math.hypot(j, k) / half);
      }
    }
  }
}

/** A tree of blocks, for places where one big tree matters. */
export function bigTree(w, random, x, y, z, { trunk, leaves, height = 12, spread = 6 }) {
  w.cylinder(x, y, z, 1.2, Math.round(height * 0.6), trunk);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; w.line([x, y, z], [x + Math.cos(a) * 2.6, y - 1, z + Math.sin(a) * 2.6], 0.6, trunk); }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + random() * 0.6, r = spread * random.range(0.55, 0.95), top = y + height * random.range(0.62, 0.95);
    const end = [x + Math.cos(a) * r, top, z + Math.sin(a) * r];
    w.line([x, y + height * 0.42, z], end, 0.5, trunk);
    canopy(w, random, end[0], end[1] + 1, end[2], spread * random.range(0.42, 0.58), leaves);
  }
  canopy(w, random, x, y + height, z, spread * 0.62, leaves);
}

/** A flattened, ragged ball of leaves. */
export function canopy(w, random, x, y, z, r, leaves) {
  for (let j = -Math.ceil(r * 0.7); j <= r * 0.7; j++) for (let k = -Math.ceil(r); k <= r; k++) for (let i = -Math.ceil(r); i <= r; i++) {
    const d = Math.hypot(i, j / 0.68, k) / r;
    if (d > 1 || (d > 0.8 && random() < 0.45)) continue;
    if (w.get(x + i, y + j, z + k) === 0) w.set(x + i, y + j, z + k, leaves);
  }
}

/** A plank bridge with rope rails that sags in the middle; ends are [x, y, z] of the walking surface. */
export function ropeBridge(w, a, b, { deck, rail, post, half = 1, sag = 2, lamp }) {
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), px = -dz / len, pz = dx / len, n = Math.ceil(len * 1.6);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = a[0] + dx * t, z = a[2] + dz * t, y = mix(a[1], b[1], t) - Math.sin(t * Math.PI) * sag;
    const low = Math.floor(y * 2) % 2 === 0, cy = Math.floor(y - 0.25);
    for (let s = -half; s <= half; s += 0.5) w.set(Math.floor(x + px * s), cy, Math.floor(z + pz * s), low ? deck.low : deck.high);
    if (i % 3 === 0) for (const s of [-half - 1, half + 1]) w.set(Math.floor(x + px * s), cy + 1, Math.floor(z + pz * s), rail);
  }
  for (const e of [a, b]) for (const s of [-half - 1, half + 1]) {
    const x = Math.floor(e[0] + px * s), z = Math.floor(e[2] + pz * s), y = Math.floor(e[1]);
    w.box(x, y - 2, z, x, y + 2, z, post);
    if (lamp) w.set(x, y + 3, z, lamp);
  }
}

/** Gable roof over the box x0..x1, z0..z1, ridge along x (or z), overhanging by one block. */
export function gable(w, b, x0, y, z0, x1, z1, roof, wall, alongX = true) {
  const [u0, u1, v0, v1] = alongX ? [x0, x1, z0 - 1, z1 + 1] : [z0, z1, x0 - 1, x1 + 1];
  const put = (u, h, v, c) => (alongX ? w.set(u, h, v, c) : w.set(v, h, u, c));
  const rise = alongX ? [0, 2] : [1, 3];
  for (let k = 0; v0 + k <= v1 - k; k++) {
    const a = v0 + k, c = v1 - k;
    for (let u = u0 - 1; u <= u1 + 1; u++) {
      if (a === c) { put(u, y + k, a, b(roof, SHAPE.SLAB)); continue; }
      put(u, y + k, a, b(roof, SHAPE.STAIRS, rise[0]));
      put(u, y + k, c, b(roof, SHAPE.STAIRS, rise[1]));
      if (u >= u0 && u <= u1) for (let v = a + 1; v < c; v++) if (u === u0 || u === u1) put(u, y + k, v, wall);
    }
  }
}
