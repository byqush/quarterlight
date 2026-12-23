// Shaping the ground when the world engine offers no service of its own for it: raise, lower, smooth, flatten.
//
// Ground is a field of heights. It is kept with fractions for as long as the button is held (opts.field) and only its rounded form becomes
// blocks, so slow strokes add up softly. Earth that gets too steep slides down to its neighbours: hills grow wide, never into needles.
// Houses, trees and walls are not ground. Columns with something built on them stay as they are, so nothing is left hanging in the air.
import { cellNum } from '../../../shared/cells.js';

export const OPS = ['raise', 'lower', 'smooth', 'flatten'];
const GRASS = 3, DIRT = 2;                // core:grass and core:dirt, for ground that has no earth of its own
const STEEP = 0.85;                       // metres of height per metre: a walk, not a climb
const SPILL = [4, 26];                    // how far earth may slide beyond the brush, least and most
const UP = 72, DOWN = 72;                 // how far from the crosshair the ground of a column is looked for
const SLIDES = 5;

/** The ground of one column: { y: first free cell above it, earth, up: may rise, down: may sink } or null when there is none. */
function groundOf(voxels, info, x, z, from, also) {
  const solid = y => info.solid[cellNum(voxels.get(x, y, z))] === 1;
  let y = Math.min(voxels.size[1] - 1, Math.max(0, from)), climbed = 0;
  if (solid(y)) { while (solid(y)) { y++; if (++climbed > UP || y >= voxels.size[1]) return null; } } else { const low = Math.max(0, y - DOWN); while (!solid(y - 1)) if (--y <= low) return null; }
  const num = cellNum(voxels.get(x, y - 1, z)), kind = info.defs[num]?.category, earth = kind === 'Earth' || kind === 'Ores and crystals';
  if (earth) return { y, earth, up: true, down: true };
  if (climbed > 1 || kind === 'Leaves') return { y, earth, up: false, down: false };          // a wall, a trunk, a crown
  return { y, earth, up: true, down: num === also };
}

/**
 * Returns the cells [x, y, z, cell, ...] that one short push of the tool changes; nothing is written here.
 * op: one of OPS. voxels: a VoxelWorld. at: the cell the crosshair rests on or the one above it. radius in cells.
 * opts: strength (raise and lower: metres in the middle; smooth and flatten: share of the way, 0..1), level (height that flatten makes, a
 * free cell), field (a Map that lives as long as the stroke; without it every call stands alone).
 */
export function sculpt(op, voxels, at, radius, { strength = 1, level = at[1], field = new Map() } = {}) {
  const { info } = voxels, [sx, sy, sz] = voxels.size, cx = Math.floor(at[0]), cz = Math.floor(at[2]), from = Math.floor(at[1]), also = cellNum(voxels.get(cx, from - 1, cz)) || cellNum(voxels.get(cx, from, cz));
  const slides = op === 'raise' || op === 'lower';
  if (slides && field.most === undefined) field.most = 0;
  const reach = radius + 0.5, spill = slides ? Math.min(SPILL[1], Math.max(SPILL[0], Math.ceil((field.most + strength) * 1.3))) : 2, half = Math.ceil(radius) + spill, side = half * 2 + 1;
  const cols = new Array(side * side).fill(null);

  // ── read ──────────────────────────────────────────────────────────────
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const x = cx - half + i, z = cz - half + j;
    if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
    const key = x + sx * z;
    let c = field.get(key);
    // The start of the search moves with the column, so a hill that has grown past the crosshair is still found.
    const g = groundOf(voxels, info, x, z, c ? c.is : from, also);
    if (!g) continue;
    if (!c) field.set(key, c = { x, z, h: g.y, base: g.y, is: g.y, up: g.up, down: g.down, earth: g.earth });
    else if (c.is !== g.y) { c.h = c.base = c.is = g.y; c.up = g.up; c.down = g.down; c.earth = g.earth; }       // somebody else built here meanwhile
    cols[j * side + i] = c;
  }
  const col = (i, j) => (i < 0 || j < 0 || i >= side || j >= side ? null : cols[j * side + i]);

  // ── push ──────────────────────────────────────────────────────────────
  const touched = new Set(), wish = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const c = col(i, j), d = Math.hypot(i - half, j - half);
    if (!c || d >= reach || !(c.up || c.down)) continue;
    const round = (1 - (d / reach) ** 2) ** 2;
    let h = c.h;
    if (op === 'raise') h += strength * round;
    else if (op === 'lower') h -= strength * round;
    else if (op === 'flatten') h += (level - h) * Math.min(1, strength * Math.min(1, (reach - d) / (reach * 0.35)));
    else {
      let sum = 0, all = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const n = col(i + a, j + b); if (!n || !(n.up || n.down)) continue; const w = 1 / (1 + a * a + b * b); sum += n.h * w; all += w; }
      h += (sum / all - h) * Math.min(1, strength * (0.35 + 0.65 * round));
    }
    wish.push(c, h);
  }
  for (let k = 0; k < wish.length; k += 2) { const c = wish[k], h = wish[k + 1]; c.h = h > c.h ? (c.up ? h : c.h) : c.down ? h : c.h; touched.add(c); }

  // ── slide ─────────────────────────────────────────────────────────────
  // Two neighbours may differ as much as they did before the stroke, or by what earth can hold. The rest is shared between them.
  if (slides) for (let round = 0; round < SLIDES; round++) for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const c = col(i, j);
    if (!c) continue;
    for (let way = 0; way < 4; way++) {
      const n = col(i + (way === 1 ? 0 : 1), j + (way === 0 ? 0 : way === 3 ? -1 : 1)), far = way > 1 ? 1.4142 : 1;
      if (!n || (c.h === c.base && n.h === n.base)) continue;
      const high = c.h > n.h ? c : n, low = high === c ? n : c, more = high.h - low.h - Math.max(STEEP * far, high.base - low.base);
      if (more <= 0.01 || !high.down || !low.up) continue;
      const part = more * 0.3;
      high.h -= part; low.h += part;
      touched.add(high); touched.add(low);
    }
  }

  // ── round ─────────────────────────────────────────────────────────────
  const want = new Map(), whole = c => want.get(c) ?? c.is;
  for (const c of touched) want.set(c, Math.max(1, Math.min(sy - 1, Math.round(c.h))));
  // A single cell that stands out of its surroundings is a pimple, not a hill; the same for a single hole. Only the smallest brush may make one.
  const hair = radius > 1 ? Infinity : 0.9;
  // Twice, because levelling one cell can leave its neighbour alone. What this stroke has not moved keeps its shape.
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const c = col(i, j);
    if (!c || !want.has(c) || c.h === c.base) continue;
    let high = -Infinity, low = Infinity;
    for (let way = 0; way < 4; way++) { const n = col(i + [1, -1, 0, 0][way], j + [0, 0, 1, -1][way]); if (!n) continue; const v = whole(n); if (v > high) high = v; if (v < low) low = v; }
    if (high === -Infinity) continue;
    const r = want.get(c);
    if (r > high && c.h - high < hair && c.down) want.set(c, Math.max(high, 1)); else if (r < low && low - c.h < hair && c.up) want.set(c, low);
  }

  // ── and write ─────────────────────────────────────────────────────────
  const out = [], emptied = new Map();
  for (const [c, r] of want) {
    field.most = Math.max(field.most ?? 0, Math.abs(c.h - c.base));
    if (r > c.is) rise(c, r); else if (r < c.is) sink(c, r);
  }

  function rise(c, r) {
    const { x, z } = c, g = c.is, top = c.earth ? cellNum(voxels.get(x, g - 1, z)) : GRASS, under = cellNum(voxels.get(x, g - 2, z)), grassy = info.defs[top]?.pattern === 'grass' || info.defs[top]?.pattern === 'snow';
    const cover = voxels.get(x, g, z), plant = cover && !info.solid[cellNum(cover)] && !info.liquid[cellNum(cover)] ? cover : 0;
    let to = g;
    while (to < r && !info.solid[cellNum(voxels.get(x, to, z))]) to++;                    // a bridge or a roof above: the earth stops under it
    if (to === g) { c.h = g; return; }
    const soil = !grassy ? top : c.earth && info.defs[under]?.category === 'Earth' && info.defs[under]?.pattern !== 'grass' ? under : DIRT;
    if (c.earth) out.push(x, g - 1, z, soil);
    for (let y = g; y < to - 1; y++) out.push(x, y, z, soil);
    out.push(x, to - 1, z, top);
    if (plant && voxels.get(x, to, z) === 0) out.push(x, to, z, plant);
    if (to < r) c.h = to;
    c.is = to; c.earth = c.down = true;
  }

  function sink(c, r) {
    const { x, z } = c, g = c.is, top = voxels.get(x, g - 1, z), topNum = cellNum(top), cover = voxels.get(x, g, z), coverNum = cellNum(cover), wet = info.liquid[coverNum] ? cover : 0;
    let to = g - 1;
    const gives = y => { const n = cellNum(voxels.get(x, y, z)), kind = info.defs[n]?.category; return info.solid[n] === 1 && (kind === 'Earth' || kind === 'Ores and crystals' || n === topNum); };
    while (to > r && gives(to - 1)) to--;
    if (!info.solid[cellNum(voxels.get(x, to - 1, z))]) { c.h = g; return; }                // a cave right below: its roof holds
    for (let y = to; y < g; y++) { out.push(x, y, z, wet); if (!wet) emptied.set(x + sx * (z + sz * y), out.length - 1); }
    if (gives(to - 1) && cellNum(voxels.get(x, to - 1, z)) !== topNum) out.push(x, to - 1, z, topNum);
    if (cover && !info.solid[coverNum] && !wet) { out.push(x, g, z, 0); out.push(x, to, z, cover); emptied.delete(x + sx * (z + sz * to)); }
    if (to > r) c.h = to;
    c.is = to;
  }

  // A hole dug beside a pond fills with its water.
  if (emptied.size) {
    const queue = [];
    const flow = (x, y, z) => { const n = voxels.get(x, y, z); return info.liquid[cellNum(n)] ? n : 0; };
    for (const [key, i] of emptied) { const x = key % sx, z = Math.floor(key / sx) % sz, y = Math.floor(key / (sx * sz)), w = flow(x + 1, y, z) || flow(x - 1, y, z) || flow(x, y, z + 1) || flow(x, y, z - 1) || flow(x, y + 1, z); if (w) { out[i] = w; queue.push(key); } }
    while (queue.length) {
      const key = queue.pop(), water = out[emptied.get(key)], x = key % sx, z = Math.floor(key / sx) % sz, y = Math.floor(key / (sx * sz));
      for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
        const u = x + i, v = y + j, w = z + k, next = u + sx * (w + sz * v), c = field.get(u + sx * w);
        // Also into what earlier pushes of this stroke have dug and what was dry until now.
        if (u < 0 || w < 0 || u >= sx || w >= sz || !c || v < c.is || v >= c.base) continue;
        const own = emptied.get(next);
        if (own === undefined ? voxels.get(u, v, w) !== 0 : out[own] !== 0) continue;
        if (own === undefined) { out.push(u, v, w, water); emptied.set(next, out.length - 1); } else out[own] = water;
        queue.push(next);
      }
    }
  }
  return out;
}
