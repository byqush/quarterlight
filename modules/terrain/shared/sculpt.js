// Shaping the ground, the service `terrain` on both sides. Pure: it reads a VoxelWorld and returns the cells that change, it writes nothing.
//
//   sculpt(op, voxels, at, radius, opts) -> flat [x, y, z, cell, ...]
//   op       one of OPS in ids.js        at      [x, y, z], the cell on the ground under the crosshair      radius   in cells
//   opts     strength   raise, lower: metres in the middle. The others: how much of the work this push does, 0 to 1
//            level      flatten: the height to make, a free cell
//            field      a Map that lives as long as the stroke; without it every push stands alone
//            block      paint: the cell to paint with        seed   roughen, erode: another number, another relief
//            keep       a Set of columns (x + width * z) that shall not move, because something stands there that is no block
//
// Ground is a field of heights. It is kept with fractions while the button is held (in opts.field) and rounded to half metres, slabs, so slopes can
// be walked. Earth that gets too steep slides down to its neighbours. Whatever is built is not ground: walls, trunks, floors and leaves keep
// the column they stand on. A floor counts as ground only for a stroke that begins on it, or on earth that lies on it.
import { cellFlip, cellNum, cellShape, makeCell, SHAPE } from '../../../shared/cells.js';
import { makeNoise } from '../../../shared/rng.js';
import { OPS, SCULPT } from './ids.js';

const GRASS = 3, DIRT = 2;                // core:grass and core:dirt, for ground that has no earth of its own
const STEEP = 0.85, ROUGH_STEEP = 1.15, GULLY_STEEP = 1.7;       // metres of height per metre before earth slides
const SPILL = [4, 26];                    // how far earth may slide beyond the brush, least and most
const SEEK = 72;                          // how far up and down the ground of a column is looked for
const SLIDES = 5;
const THIN_WALL = 3;                      // earth that stands this high over both sides is a wall somebody built
const SKIN = 24;                          // metres of a cliff that one brush of paint covers from its edge down
const WASH = 9;                           // how far beyond the brush water carries its soil

// ── what a block is to the ground ─────────────────────────────────────────
const kinds = new WeakMap();
/** natural: earth and stone that may be moved. grassy: covered with something that does not grow below the surface. */
function kindsOf(info) {
  let k = kinds.get(info);
  if (k) return k;
  k = { natural: new Uint8Array(1024), grassy: new Uint8Array(1024) };
  info.defs.forEach((d, n) => {
    if (!d || !info.solid[n]) return;
    k.natural[n] = d.category === 'Earth' || (d.category === 'Ores and crystals' && d.pattern !== 'crystal') ? 1 : 0;
    k.grassy[n] = d.pattern === 'grass' || d.pattern === 'snow' ? 1 : 0;
  });
  kinds.set(info, k);
  return k;
}

// ── reading ───────────────────────────────────────────────────────────────
const orders = new Map();
/** All cells of a square window from the middle outwards, each with the inner neighbour it follows: [index, dx, dz, index of that neighbour, ...]. */
function orderOf(half) {
  let list = orders.get(half);
  if (list) return list;
  const side = half * 2 + 1, at = (i, j) => (j + half) * side + i + half, out = [];
  for (let b = 0; b <= half; b++) for (const j of b ? [b, -b] : [0]) for (let a = 0; a <= half; a++) for (const i of a ? [a, -a] : [0]) {
    out.push(at(i, j), i, j, a ? at(i - Math.sign(i), j) : b ? at(0, j - Math.sign(j)) : at(0, 0));
  }
  orders.set(half, list = Int32Array.from(out));
  return list;
}

/** First free cell above the ground, looked for from a height; 0 when there is none. climbed tells how much solid was above that height. */
function findGround(voxels, solid, x, z, from) {
  const sy = voxels.size[1];
  let y = Math.min(sy - 1, Math.max(1, from)), climbed = 0;
  if (solid[cellNum(voxels.get(x, y, z))]) { do { y++; if (++climbed > SEEK) return [0, climbed]; } while (y < sy && solid[cellNum(voxels.get(x, y, z))]); return [y, climbed]; }
  for (const low = Math.max(0, y - SEEK); !solid[cellNum(voxels.get(x, y - 1, z))];) if (--y <= low) return [0, 0];
  return [y, 0];
}

/** Floors that count as ground during this stroke: what it begins on, and what lies under the earth it begins on. */
function floorsUnder(voxels, kind, x, z, from) {
  const found = new Set(), { solid } = voxels.info;
  let [y, climbed] = findGround(voxels, solid, x, z, from);
  if (!y) return found;
  let num = cellNum(voxels.get(x, y - 1, z));
  if (!kind.natural[num]) { if (climbed <= 1) found.add(num); return found; }
  for (const low = Math.max(0, y - SEEK); y > low && kind.natural[num]; y--) num = cellNum(voxels.get(x, y - 2, z));
  if (num && solid[num]) found.add(num);
  return found;
}

/**
 * A column of ground: { x, z, y: first free cell, top: height of its surface, h: the same with fractions, base: top when the stroke came here,
 * cell: its highest block, earth, move: may its height change, whole: no half steps, something lies or grows on it }.
 */
function look(job, c, x, z, from) {
  const { voxels, kind, field } = job, { info } = voxels, [y, climbed] = findGround(voxels, info.solid, x, z, from);
  if (!y) return null;
  const cell = voxels.get(x, y - 1, z), num = cellNum(cell), shape = cellShape(cell), slab = shape === SHAPE.SLAB && !cellFlip(cell);
  if (shape !== SHAPE.CUBE && !slab) return null;                                       // stairs and posts are made by hands
  const earth = kind.natural[num] === 1;
  if (!earth && (climbed > 1 || !field.floors.has(num) || info.defs[num]?.category === 'Leaves')) return null;
  const top = slab ? y - 0.5 : y;
  return Object.assign(c ?? { x, z, fresh: true, rough: 0 }, { y, top, h: top, base: top, cell, earth, move: true, whole: voxels.get(x, y, z) !== 0 });
}

function open(op, voxels, at, radius, spill, field, keep) {
  const { info } = voxels, [sx, , sz] = voxels.size, kind = kindsOf(info), cx = Math.floor(at[0]), cz = Math.floor(at[2]), from = Math.floor(at[1]);
  const half = Math.ceil(radius) + spill, side = half * 2 + 1, order = orderOf(half), cols = new Array(side * side).fill(null), starts = new Int32Array(side * side).fill(from), fresh = [];
  field.floors ??= floorsUnder(voxels, kind, cx, cz, from);
  const job = { op, voxels, info, kind, field, cx, cz, half, side, cols, radius, reach: radius + 0.5, out: [], places: new Map(), holes: new Map(), sx, sz };
  for (let k = 0; k < order.length; k += 4) {
    const i = order[k], x = cx + order[k + 1], z = cz + order[k + 2], before = starts[order[k + 3]];
    starts[i] = before;
    if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
    const key = x + sx * z, old = field.get(key);
    // The search follows the ground outwards, so a hill behind the crosshair is found on its outside and not in a cave at the same height.
    let c = old;
    if (!old || voxels.get(x, old.y - 1, z) !== old.cell || info.solid[cellNum(voxels.get(x, old.y, z))]) c = look(job, old, x, z, old ? old.y : before);
    if (!c) continue;
    if (!old) { field.set(key, c); fresh.push(i); if (keep?.has(key)) c.move = false; }
    cols[i] = c;
    starts[i] = c.y;
  }
  for (const i of fresh) { const c = cols[i]; if (!kind.grassy[cellNum(c.cell)] && (wall(cols[i - 1], c, cols[i + 1], cols[i - side], cols[i + side]) || wall(cols[i - side], c, cols[i + side], cols[i - 1], cols[i + 1]))) c.move = false; }
  return job;
}
/** High over both sides, and going on to the front or the back. */
const wall = (a, c, b, on, back) => a && b && c.top - a.top >= THIN_WALL && c.top - b.top >= THIN_WALL && ((on && Math.abs(on.top - c.top) <= 1) || (back && Math.abs(back.top - c.top) <= 1));

/** Calls fn(column, distance to the middle, index) for the columns under the brush. */
function under(job, fn) {
  const { half, side, cols, reach } = job, r = Math.ceil(reach);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const d = Math.hypot(i, j), at = (j + half) * side + i + half;
    if (d < reach && cols[at]?.move) fn(cols[at], d, at);
  }
}
const dome = t => (1 - t * t) ** 2;

// ── the ways ──────────────────────────────────────────────────────────────
function heave(job, metres) {
  under(job, (c, d) => { c.h += metres * dome(d / job.reach); });
  slide(job, STEEP);
}

function smooth(job, share) {
  const { cols, side, reach } = job, wish = [];
  under(job, (c, d, at) => {
    const i = at % side, j = (at - i) / side;
    let sum = 0, all = 0;
    for (let b = Math.max(-2, -j); b <= Math.min(2, side - 1 - j); b++) for (let a = Math.max(-2, -i); a <= Math.min(2, side - 1 - i); a++) {
      const n = cols[at + b * side + a];
      if (!n?.move) continue;
      const w = 1 / (1 + a * a + b * b);
      sum += n.h * w; all += w;
    }
    wish.push(c, c.h + (sum / all - c.h) * Math.min(1, share * (0.35 + 0.65 * dome(d / reach))));
  });
  for (let k = 0; k < wish.length; k += 2) wish[k].h = wish[k + 1];
}

function flatten(job, share, level) {
  const { reach } = job;
  under(job, (c, d) => { c.h += (level - c.h) * Math.min(1, share * Math.min(1, (reach - d) / (reach * 0.35))); });
}

/** Low hills and hollows. The longer it lasts the higher they get, up to a limit that grows with the brush. */
function roughen(job, share, seed) {
  const { reach, radius, field } = job, noise = field.noise ??= makeNoise(seed), wide = Math.max(4.5, radius * 0.95), most = 0.9 + radius * 0.3;
  const high = v => most * (1 - Math.exp(-v * 0.9));
  under(job, (c, d) => {
    const before = high(c.rough), n = noise.fbm2(c.x / wide, c.z / wide, 3, 0.45) * 1.9 + noise.noise2(c.x / 2.7, c.z / 2.7) * 0.22;
    c.rough += share * Math.sqrt(dome(d / reach));
    c.h += (high(c.rough) - before) * n;
  });
  slide(job, ROUGH_STEEP);
}

/** Two neighbours may differ as much as they did before the stroke, or by what earth can hold. The rest is shared between them. */
function slide(job, steep) {
  const { cols, side } = job;
  for (let round = 0; round < SLIDES; round++) {
    const back = round & 1;                                                             // to and fro, or the earth would drift to one side
    for (let k = 0; k < cols.length; k++) {
      const at = back ? cols.length - 1 - k : k, c = cols[at];
      if (!c) continue;
      const i = at % side, right = i < side - 1, left = i > 0;
      if (right) pair(c, cols[at + 1], steep);
      if (at + side < cols.length) {
        pair(c, cols[at + side], steep);
        if (right) pair(c, cols[at + side + 1], steep * 1.4142);
        if (left) pair(c, cols[at + side - 1], steep * 1.4142);
      }
    }
  }
}
function pair(a, b, hold) {
  if (!b || !a.move || !b.move || (a.h === a.base && b.h === b.base)) return;
  const high = a.h > b.h ? a : b, low = high === a ? b : a, more = high.h - low.h - Math.max(hold, high.base - low.base);
  if (more <= 0.01) return;
  high.h -= more * 0.3; low.h += more * 0.3;
}

/**
 * Rain on the brush. From the highest cell to the lowest, each one hands its water and the soil in it to the two steepest neighbours. Where much
 * water comes together it cuts, so ridges stay and gullies form between them; where the slope ends the soil is left behind as a fan.
 */
function erode(job, share, seed) {
  const { cols, side, half, reach, field, radius } = job, n = side * side, ground = new Float32Array(n), water = new Float32Array(n), soil = new Float32Array(n), order = [];
  const noise = field.noise ??= makeNoise(seed), deepest = 1.6 + radius * 0.3, highest = 1 + radius * 0.12;
  // Blocks are steps, and on a step no water runs. The way is therefore found on a softened copy; the noise in it makes the water find the same bed every time.
  for (let at = 0; at < n; at++) {
    const c = cols[at];
    if (!c) { ground[at] = NaN; continue; }
    const i = at % side, j = (at - i) / side;
    let sum = 0, all = 0;
    for (let b = Math.max(-1, -j); b <= Math.min(1, side - 1 - j); b++) for (let a = Math.max(-1, -i); a <= Math.min(1, side - 1 - i); a++) { const q = cols[at + b * side + a]; if (q) { const w = 1 / (1 + a * a + b * b); sum += q.h * w; all += w; } }
    ground[at] = sum / all + noise.noise2(c.x / 4.3, c.z / 4.3) * 0.5;
    water[at] = Math.hypot(i - half, j - half) < reach ? 1 : 0;
    order.push(at);
  }
  order.sort((a, b) => ground[b] - ground[a] || a - b);
  const change = (at, metres) => {
    const c = cols[at];
    if (!c?.move) return 0;
    const to = Math.max(c.base - deepest, Math.min(c.base + highest, c.h + metres)), real = to - c.h;
    c.h = to;
    return real;
  };
  for (const at of order) {
    if (water[at] === 0) continue;
    const i = at % side, j = (at - i) / side;
    if (i < 1 || j < 1 || i >= side - 1 || j >= side - 1) continue;                       // it has left the picture
    let first = -1, second = -1, steep = 0, next = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const to = at + b * side + a, fall = a || b ? (ground[at] - ground[to]) / (a && b ? 1.4142 : 1) : 0;
      if (fall > steep) { second = first; next = steep; first = to; steep = fall; } else if (fall > next) { second = to; next = fall; }
    }
    const room = water[at] * Math.max(0, steep - 0.12) * 0.5 * share;
    if (soil[at] > room) {                                                                 // too slow for what it carries: a part stays here, wide and flat
      const drop = (soil[at] - room) * (first < 0 ? 1 : 0.3);
      let left = change(at, drop * 0.36);
      for (const to of [at - 1, at + 1, at - side, at + side]) left += change(to, drop * 0.16);
      soil[at] -= left;
    } else if (first >= 0) {
      const edge = Math.min(1, Math.max(0, (reach - Math.hypot(i - half, j - half)) / (reach * 0.25))), cut = Math.min(steep * 0.5, Math.max(0, water[at] ** 0.62 - 1.7) * steep * 0.34) * share * edge;
      if (cut > 0) { soil[at] -= change(at, -cut); if (second >= 0 && water[at] > 6) soil[at] -= change(second, -cut * 0.35); }
    }
    if (first < 0) continue;
    const part = second < 0 ? 1 : steep ** 3 / (steep ** 3 + next ** 3);
    water[first] += water[at] * part; soil[first] += soil[at] * part;
    if (second >= 0) { water[second] += water[at] * (1 - part); soil[second] += soil[at] * (1 - part); }
  }
  slide(job, GULLY_STEEP);
}

const WAYS = {
  raise: (job, o) => heave(job, o.strength), lower: (job, o) => heave(job, -o.strength), smooth: (job, o) => smooth(job, o.strength), flatten: (job, o) => flatten(job, o.strength, o.level),
  roughen: (job, o) => roughen(job, o.strength, o.seed), erode: (job, o) => erode(job, o.strength, o.seed),
};

// ── rounding ──────────────────────────────────────────────────────────────
/** The heights that become blocks: half metres, without single cells that stick out. Returns [column, height, ...]. */
function round(job) {
  const { cols, side, radius, op } = job, n = cols.length, want = new Float32Array(n), top = job.voxels.size[1] - 1, wish = [];
  const halves = op !== 'flatten';
  for (let at = 0; at < n; at++) {
    const c = cols[at];
    if (!c) { want[at] = NaN; continue; }
    const v = c.h === c.top ? c.top : halves && !c.whole && c.earth ? Math.round(c.h * 2) / 2 : Math.round(c.h);
    want[at] = v === c.top ? v : Math.max(1, Math.min(Math.max(top, c.top), v));
  }
  // A single cell that stands out of its surroundings is a pimple, not a hill; the same for a single hole. Only the smallest brush may make one.
  const hair = radius > 1 ? Infinity : 0.9;
  // Twice, because levelling one cell can leave its neighbour alone. What this stroke has not moved keeps its shape.
  for (let pass = 0; pass < 2; pass++) for (let at = 0; at < n; at++) {
    const c = cols[at];
    if (!c?.move || c.h === c.base) continue;
    const i = at % side;
    let high = -Infinity, low = Infinity;
    for (let way = 0; way < 4; way++) {
      const v = way === 0 ? (i > 0 ? want[at - 1] : NaN) : way === 1 ? (i < side - 1 ? want[at + 1] : NaN) : way === 2 ? want[at - side] : want[at + side];
      if (!(v === v)) continue;                                                         // outside the window (undefined) or no ground there (NaN)
      if (v > high) high = v;
      if (v < low) low = v;
    }
    if (high === -Infinity) continue;
    if (want[at] > high && c.h - high < hair) want[at] = Math.max(1, c.whole ? Math.floor(high) : high);
    else if (want[at] < low && low - c.h < hair) want[at] = c.whole ? Math.floor(low) : low;
  }
  for (let at = 0; at < n; at++) if (cols[at]?.move && want[at] !== cols[at].top) wish.push(cols[at], want[at]);
  return wish;
}

// ── writing ───────────────────────────────────────────────────────────────
const keyOf = (job, x, y, z) => x + job.sx * (z + job.sz * y);
function put(job, x, y, z, cell) {
  const key = keyOf(job, x, y, z), old = job.places.get(key);
  if (old !== undefined) { job.out[old] = cell; return; }
  job.out.push(x, y, z, cell);
  job.places.set(key, job.out.length - 1);
}
function now(job, x, y, z) { const i = job.places.get(keyOf(job, x, y, z)); return i === undefined ? job.voxels.get(x, y, z) : job.out[i]; }

/** What lies below a surface: the block under its grass, or earth. */
function soilUnder(job, x, y, z, num) {
  if (!job.kind.grassy[num]) return num;
  const below = cellNum(job.voxels.get(x, y - 1, z)), def = job.info.defs[below];
  return def?.category === 'Earth' && def.pattern !== 'grass' && job.info.solid[below] ? below : DIRT;
}

function rise(job, c, r) {
  const { voxels, info } = job, { x, z, y: g } = c, cube = c.top < g ? g - 2 : g - 1, first = cellNum(c.cell), cover = voxels.get(x, g, z), plant = cover && !info.liquid[cellNum(cover)] ? cover : 0;
  const soil = c.earth ? soilUnder(job, x, cube, z, first) : DIRT, top = !c.earth ? GRASS : job.op === 'erode' && r - c.base >= 1 ? soil : first;      // what water leaves is bare
  let full = Math.floor(r), half = r > full;
  for (let y = g; y < full + (half ? 1 : 0); y++) if (info.solid[cellNum(voxels.get(x, y, z))]) { full = y; half = false; break; }                       // a bridge or a roof above: the earth stops under it
  const top0 = full + (half ? 0.5 : 0);
  if (top0 <= c.top) { c.h = c.top; return; }
  if (c.earth && cube < full - 1 && soil !== first) put(job, x, cube, z, makeCell(soil));
  for (let y = cube + 1; y < full; y++) put(job, x, y, z, makeCell(y === full - 1 ? top : soil));
  if (half) put(job, x, full, z, makeCell(top, SHAPE.SLAB));
  if (plant && !half && voxels.get(x, full, z) === 0) put(job, x, full, z, plant);
  settle(job, c, top0, r);
}

function sink(job, c, r) {
  const { voxels, info, kind } = job, { x, z, y: g } = c, cube = c.top < g ? g - 2 : g - 1, first = cellNum(c.cell), cover = voxels.get(x, g, z), wet = info.liquid[cellNum(cover)] ? cover : 0, plant = cover && !wet ? cover : 0;
  const bare = job.op === 'erode' && c.base - r >= 1, gives = y => { const n = cellNum(voxels.get(x, y, z)); return n === first || kind.natural[n] === 1; };
  let full = Math.floor(r), half = r > full, y = cube + 1;
  while (y > full && y > 1 && gives(y - 1) && info.solid[cellNum(voxels.get(x, y - 2, z))]) y--;          // the last block over a cave stays: its roof holds
  if (y > full) { full = y; half = false; }
  const top0 = full + (half ? 0.5 : 0);
  if (top0 >= c.top) { c.h = c.top; return; }
  const own = cellNum(voxels.get(x, half ? full : full - 1, z)), skin = bare ? own : first;
  for (let v = full; v < g; v++) {
    if (v === full && half) put(job, x, v, z, makeCell(skin, SHAPE.SLAB)); else put(job, x, v, z, wet);
    if (!wet) job.holes.set(keyOf(job, x, v, z), c);
  }
  if (!bare && gives(full - 1) && cellNum(voxels.get(x, full - 1, z)) !== first) put(job, x, full - 1, z, makeCell(first));
  if (plant) { put(job, x, g, z, 0); put(job, x, full, z, plant); job.holes.delete(keyOf(job, x, full, z)); }
  settle(job, c, top0, r);
}

/** What the column is after it has moved. When something was in the way, the wish ends there as well. */
function settle(job, c, top, wished) {
  if (top !== wished) c.h = top;
  c.top = top; c.y = Math.ceil(top);
  c.cell = now(job, c.x, c.y - 1, c.z);
  c.earth = job.kind.natural[cellNum(c.cell)] === 1;
  c.whole = now(job, c.x, c.y, c.z) !== 0;
}

/** A hole dug beside a pond fills with its water, and the water runs on into everything this stroke has dug. */
function fill(job) {
  const { info, field, holes, sx, sz } = job, queue = [], liquid = (x, y, z) => { const v = now(job, x, y, z); return info.liquid[cellNum(v)] ? v : 0; };
  const pour = (c, x, y, z, water) => {
    put(job, x, y, z, water);
    if (y === c.y - 1) { c.y = c.top = y; c.cell = now(job, x, y - 1, z); }               // a half step under water becomes a whole one
    c.whole = true;
    queue.push(x, y, z, water);
  };
  for (const [key, c] of holes) {
    const y = Math.floor(key / (sx * sz)), { x, z } = c;
    if (liquid(x, y, z)) continue;
    const water = liquid(x + 1, y, z) || liquid(x - 1, y, z) || liquid(x, y, z + 1) || liquid(x, y, z - 1) || liquid(x, y + 1, z);
    if (water) pour(c, x, y, z, water);
  }
  for (let k = 0; k < queue.length; k += 4) {
    for (let way = 0; way < 5; way++) {
      const x = queue[k] + (way === 0 ? 1 : way === 1 ? -1 : 0), y = queue[k + 1] - (way === 4 ? 1 : 0), z = queue[k + 2] + (way === 2 ? 1 : way === 3 ? -1 : 0);
      if (x < 0 || z < 0 || x >= sx || z >= sz) continue;
      const c = field.get(x + sx * z);
      if (!c || y >= c.base || c.top >= c.base) continue;
      if (y >= c.y ? now(job, x, y, z) === 0 : y === c.y - 1 && c.top < c.y) pour(c, x, y, z, queue[k + 3]);
    }
  }
}

// ── paint ─────────────────────────────────────────────────────────────────
/** Only what can be seen: the surface, and the face of a cliff. Shapes stay. The edge of the brush is ragged, always in the same places. */
function paint(job, block) {
  const { voxels, info, kind, cols, side, reach } = job, num = cellNum(block);
  if (!info.solid[num]) return;
  const noise = job.field.noise ??= makeNoise(1), over = kind.grassy[num] === 1, dye = (x, y, z) => { const is = voxels.get(x, y, z); if (cellNum(is) !== num) put(job, x, y, z, (is & ~1023) | num); };
  under(job, (c, d, at) => {
    if (reach > 1.6 && d / reach > 0.8 + noise.noise2(c.x / 1.7, c.z / 1.7) * 0.28) return;
    const cube = c.top < c.y ? c.y - 2 : c.y - 1;
    dye(c.x, c.y - 1, c.z);
    if (cube < c.y - 1 && kind.natural[cellNum(voxels.get(c.x, cube, c.z))]) dye(c.x, cube, c.z);
    if (!over) {                                                                        // grass grows on top only
      let low = cube;
      for (const n of [cols[at - 1], cols[at + 1], cols[at - side], cols[at + side]]) if (n) low = Math.min(low, Math.floor(n.top));
      for (let y = cube - 1; y >= Math.max(low, cube - SKIN) && kind.natural[cellNum(voxels.get(c.x, y, c.z))]; y--) dye(c.x, y, c.z);
    }
    c.cell = now(job, c.x, c.y - 1, c.z);
  });
}

// ── the service ───────────────────────────────────────────────────────────
const number = (v, fallback) => (Number.isFinite(v) ? v : fallback);

export function sculpt(op, voxels, at, radius, { strength, level, field = new Map(), block = GRASS, seed = 1, keep = null } = {}) {
  if (!OPS.includes(op) || !at?.every?.(Number.isFinite)) return [];
  const size = Math.max(0, Math.min(SCULPT.radius, number(radius, 1))), heaves = op === 'raise' || op === 'lower';
  const o = { strength: Math.max(0, Math.min(heaves ? SCULPT.strength : 1, number(strength, 1))), level: Math.max(1, Math.min(voxels.size[1] - 1, number(level, Math.floor(at[1])))), seed: number(seed, 1) >>> 0 };
  field.most ??= 0;
  const slides = heaves ? Math.min(SPILL[1], Math.max(SPILL[0], Math.ceil((field.most + o.strength) * 1.3))) : op === 'erode' ? WASH : op === 'roughen' ? SPILL[0] : op === 'paint' ? 1 : 2;
  const job = open(op, voxels, at, size, slides, field, keep);
  if (op === 'paint') { paint(job, block); return job.out; }
  WAYS[op](job, o);
  for (const c of job.cols) if (c && c.move) field.most = Math.max(field.most, Math.abs(c.h - c.base));
  const wish = round(job);
  for (let k = 0; k < wish.length; k += 2) if (wish[k + 1] > wish[k].top) rise(job, wish[k], wish[k + 1]); else sink(job, wish[k], wish[k + 1]);
  if (job.holes.size) fill(job);
  return job.out;
}
