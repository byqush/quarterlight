// Coarse chunks for the far view: pure and without three.js, so the workers and the tests can use it.
// meshFar(world, table, cx, cy, cz) -> part or null, in the vertex layout of voxels-mesh.js (sixteenths of a metre from the chunk corner).
//
// A coarse cell is 2 x 2 x 2 blocks and is drawn as the box that just holds what stands in it. So flat ground, roofs and walls lie exactly
// where the fine chunk has them, a lamp post stays thin, and only slopes and ragged edges are up to one metre fuller.
// The four blocks on a side of such a cell are kept too, as two block numbers and a pattern of which quarter shows which:
//   position w  first block            data[0]  normal index, corner u, corner v, as in voxels-mesh.js
//   data[1]     bits 0-3: quarters that show the second block, bits 4-5: high bits of its number
//   data[2]     low bits of the number of the second block        data[3]  bit k: a slanting sun over the direction k * 45 degrees, from x to z, never gets here
// The quarter is bit (u & 1) | (v & 1) << 1 of the world coordinates along the pattern axes, so it goes on over merged cells by itself.
//
// Borders: a side that looks at the next chunk is only left out when the real blocks over there cover it completely. The neighbour may be
// drawn finely or coarsely at any moment, and in both cases nobody can look into the ground between the two.
//
// Light: real lamp light is only worked out around the player. A part therefore brings `glow`, 8 x 8 x 8 values of 5-6-5 bits (x, then z, then y)
// or null: what the shining blocks in and around the chunk would send there if no wall stood in between. `lamps` changes when those of this chunk do.
import { cellBoxes } from '../../shared/cells.js';

const N = 16, CELLS = N * N * N;                       // coarse cells per edge; index = x | z << 4 | y << 8
const STEP = [1, 256, 16];                             // to the next coarse cell along x, y, z
const FINE = [1, 1024, 32];                            // the same for blocks inside a chunk
const FULL = 32;                                       // a coarse cell in sixteenths of a metre
const CRUMB = 0.2;                                     // cubic metres: a single post or plate that does not shine is left out
// For each direction: normal axis, u axis, v axis (0 x, 1 y, 2 z) and whether the corners must be reversed to face outwards.
const FACES = [[0, 2, 1, true], [0, 2, 1, false], [1, 0, 2, true], [1, 0, 2, false], [2, 0, 1, false], [2, 0, 1, true]];

// What each of the 64 turned shapes fills of its block: a box in sixteenths, and its volume.
const SHAPE_BOX = new Uint8Array(64 * 6), SHAPE_VOLUME = new Float32Array(64);
for (let code = 0; code < 64; code++) {
  const boxes = cellBoxes(code << 10);
  for (let a = 0; a < 3; a++) {
    SHAPE_BOX[code * 6 + a] = Math.round(Math.min(...boxes.map(b => b[a])) * 16);
    SHAPE_BOX[code * 6 + 3 + a] = Math.round(Math.max(...boxes.map(b => b[a + 3])) * 16);
  }
  SHAPE_VOLUME[code] = boxes.reduce((sum, b) => sum + (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]), 0);
}

const lo = [0, 1, 2].map(() => new Uint8Array(CELLS)), hi = [0, 1, 2].map(() => new Uint8Array(CELLS)), volume = new Float32Array(CELLS);

/** Fills lo, hi and volume. Returns the number of coarse cells that are drawn. */
function gather(cells, table, light) {
  const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
  for (let a = 0; a < 3; a++) { lo[a].fill(FULL); hi[a].fill(0); }
  volume.fill(0);
  for (let k = 0; k < 32768; k++) {
    const c = cells[k];
    if (c === 0) continue;
    const num = c & 1023, kind = table[num];
    if ((kind & 48) !== 0) continue;                                       // plants, and what is only light
    const j = (k >> 1 & 15) | (k >> 6 & 15) << 4 | (k >> 11 & 15) << 8, ox = (k & 1) << 4, oz = (k >> 1 & 16), oy = (k >> 6 & 16);
    if ((c & 0x1c00) === 0 || (kind & 4) !== 0) {
      if (ox < x0[j]) x0[j] = ox; if (oy < y0[j]) y0[j] = oy; if (oz < z0[j]) z0[j] = oz;
      if (ox + 16 > x1[j]) x1[j] = ox + 16; if (oy + 16 > y1[j]) y1[j] = oy + 16; if (oz + 16 > z1[j]) z1[j] = oz + 16;
      volume[j] += 1;
      continue;
    }
    const code = c >> 10, b = code * 6, shines = light[num * 3] + light[num * 3 + 1] + light[num * 3 + 2] > 0;
    x0[j] = Math.min(x0[j], ox + SHAPE_BOX[b]); y0[j] = Math.min(y0[j], oy + SHAPE_BOX[b + 1]); z0[j] = Math.min(z0[j], oz + SHAPE_BOX[b + 2]);
    x1[j] = Math.max(x1[j], ox + SHAPE_BOX[b + 3]); y1[j] = Math.max(y1[j], oy + SHAPE_BOX[b + 4]); z1[j] = Math.max(z1[j], oz + SHAPE_BOX[b + 5]);
    volume[j] += shines ? 1 : SHAPE_VOLUME[code];
  }
  let n = 0;
  for (let j = 0; j < CELLS; j++) if (volume[j] < CRUMB) x1[j] = 0; else n++;
  return n;
}

// ── what a side shows ─────────────────────────────────────────────────────
const DEEP = 4;                                        // blocks one sees into glass
const quarter = new Uint16Array(4);
const NEAREST = [[1, 2, 3], [0, 3, 2], [3, 0, 1], [2, 1, 0]];               // where an empty quarter looks for a block, sideways first
let blockA = 0, blockB = 0, which = 0;

/**
 * What shines through a pane: the first opaque block within a few steps behind it, or the pane itself. k: its place in the chunk, axis and step
 * lead inwards. A thin thing, like the tube of light in a glass pipe, shows in every other place only, or it would look as thick as the pipe.
 */
function behind(cells, table, k, axis, step) {
  const shift = axis === 0 ? 0 : axis === 1 ? 10 : 5;
  for (let i = 1, at = (k >> shift & 31) + step; i <= DEEP && at >= 0 && at < 32; i++, at += step) {
    const c = cells[k + (at - (k >> shift & 31)) * FINE[axis]], n = c & 1023;
    if (n === 0 || (table[n] & 19) !== 1) continue;                        // drawn in the opaque pass and no plant
    if ((c & 0x1c00) === 0 || ((k ^ k >> 5 ^ k >> 10) & 1) === 0) return n;
    break;
  }
  return cells[k] & 1023;
}

/** Reads the outermost block of each quarter of a side and boils them down to two blocks and a pattern. */
function surface(cells, table, light, corner, dir) {
  const [na, ua, va] = FACES[dir], out = (dir & 1) === 0, outer = corner + (out ? FINE[na] : 0), inner = corner + (out ? 0 : FINE[na]);
  for (let q = 0; q < 4; q++) {
    const at = (q & 1) * FINE[ua] + (q >> 1) * FINE[va];
    let k = outer + at, n = cells[k] & 1023;
    const c = cells[inner + at], m = c & 1023;
    // Behind air or a plant comes the inner block. Seen from the side a slab does not hide the kerb behind it either.
    if (n === 0 || (table[n] & 48) !== 0 || (na !== 1 && (cells[k] & 0x1c00) !== 0 && (c & 0x1c00) === 0 && (table[m] & 8) !== 0)) { k = inner + at; n = (table[m] & 48) !== 0 ? 0 : m; }
    quarter[q] = (table[n] & 6) === 2 && n !== 0 ? behind(cells, table, k, na, out ? -1 : 1) : n;
  }
  for (let q = 0; q < 4; q++) if (quarter[q] === 0) for (const other of NEAREST[q]) if (quarter[other] !== 0 && other !== q) { quarter[q] = quarter[other]; break; }
  const first = quarter[0];
  let second = 0, best = 0;
  // Of three or four different blocks the most frequent stay, and one that shines beats one that does not.
  for (let q = 1; q < 4; q++) {
    const n = quarter[q];
    if (n === first || n === second) continue;
    let count = light[n * 3] + light[n * 3 + 1] + light[n * 3 + 2] > 0 ? 8 : 0;
    for (let p = 1; p < 4; p++) if (quarter[p] === n) count++;
    if (count > best) { best = count; second = n; }
  }
  blockA = first; blockB = second; which = 0;
  if (second !== 0) for (let q = 1; q < 4; q++) if (quarter[q] === second) which |= 1 << q;
}

/** Do the blocks of the next chunk cover this side of a coarse cell completely? at: the block over there that touches the cell's corner. */
function covered(next, table, liquid, at, su, sv, u0, u1, v0, v1) {
  if (next === null) return false;
  for (let v = v0 >> 4; v < v1 / 16; v++) for (let u = u0 >> 4; u < u1 / 16; u++) {
    const c = next[at + u * su + v * sv], kind = table[c & 1023];
    if (c === 0 || !((kind & 8) !== 0 && (c & 0x1c00) === 0) && !(liquid && (kind & 4) !== 0)) return false;
  }
  return true;
}

// ── output ────────────────────────────────────────────────────────────────
let room = 4096, pos = new Uint16Array(room * 16), dat = new Uint8Array(room * 16), quads = 0;
const min = [0, 0, 0], max = [0, 0, 0], point = [0, 0, 0];

function emit(dir, plane, u0, u1, v0, v1, a, b, pattern) {
  if (quads === room) {
    room *= 2;
    const p = new Uint16Array(room * 16), d = new Uint8Array(room * 16);
    p.set(pos); d.set(dat);
    pos = p; dat = d;
  }
  const [na, ua, va, reverse] = FACES[dir];
  for (let k = 0, o = quads++ * 16; k < 4; k++, o += 4) {
    const c = reverse ? 3 - k : k, cu = c === 1 || c === 2, cv = c > 1;
    point[na] = plane; point[ua] = cu ? u1 : u0; point[va] = cv ? v1 : v0;
    for (let i = 0; i < 3; i++) { const p = point[i]; pos[o + i] = p; if (p < min[i]) min[i] = p; if (p > max[i]) max[i] = p; }
    pos[o + 3] = a;
    dat[o] = dir | (cu ? 16 : 0) | (cv ? 32 : 0); dat[o + 1] = pattern | (b >> 8) << 4; dat[o + 2] = b & 255; dat[o + 3] = 0;
  }
}

// One slice of a direction: what each coarse cell shows there. look: two blocks and a pattern in one number, -1 for nothing.
const LAYER = N * N, look = new Int32Array(LAYER), planeOf = new Uint8Array(LAYER), U0 = new Uint8Array(LAYER), U1 = new Uint8Array(LAYER), V0 = new Uint8Array(LAYER), V1 = new Uint8Array(LAYER);

function sides(world, cells, table, light, dir, cx, cy, cz) {
  const [na, ua, va] = FACES[dir], out = (dir & 1) === 0, sn = STEP[na], su = STEP[ua], sv = STEP[va];
  const nLo = lo[na], nHi = hi[na], uLo = lo[ua], uHi = hi[ua], vLo = lo[va], vHi = hi[va], step = out ? 1 : -1;
  const next = world.getChunk(cx + (na === 0 ? step : 0), cy + (na === 1 ? step : 0), cz + (na === 2 ? step : 0));
  for (let s = 0; s < N; s++) {
    const edge = s === (out ? N - 1 : 0);
    let any = false;
    for (let v = 0, m = 0; v < N; v++) for (let u = 0; u < N; u++, m++) {
      const j = s * sn + u * su + v * sv;
      look[m] = -1;
      if (hi[0][j] === 0) continue;
      const plane = out ? nHi[j] : nLo[j], u0 = uLo[j], u1 = uHi[j], v0 = vLo[j], v1 = vHi[j], touches = plane === (out ? FULL : 0);
      if (touches && !edge) {
        const o = out ? j + sn : j - sn;
        if (hi[0][o] !== 0 && (out ? nLo[o] === 0 : nHi[o] === FULL) && uLo[o] <= u0 && uHi[o] >= u1 && vLo[o] <= v0 && vHi[o] >= v1) continue;
      }
      surface(cells, table, light, 2 * (s * FINE[na] + u * FINE[ua] + v * FINE[va]), dir);
      if (touches && edge && next !== null) {
        const liquid = (table[blockA] & 4) !== 0 && (which === 0 || (table[blockB] & 4) !== 0), at = (out ? 0 : 31 * FINE[na]) + 2 * (u * FINE[ua] + v * FINE[va]);
        if (covered(next, table, liquid, at, FINE[ua], FINE[va], u0, u1, v0, v1)) continue;
      }
      look[m] = blockA | blockB << 10 | which << 20;
      planeOf[m] = plane; U0[m] = u0; U1[m] = u1; V0[m] = v0; V1[m] = v1;
      any = true;
    }
    if (any) merge(dir, s);
  }
}

/** Joins neighbours that show the same into large quads. Cells join where both fill their cell up to the common edge. */
function merge(dir, s) {
  for (let v = 0; v < N; v++) for (let u = 0; u < N;) {
    const m = u + v * N, key = look[m];
    if (key < 0) { u++; continue; }
    const plane = planeOf[m], v0 = V0[m], u0 = U0[m];
    let v1 = V1[m], w = 1, h = 1;
    while (u + w < N && U1[m + w - 1] === FULL && look[m + w] === key && planeOf[m + w] === plane && U0[m + w] === 0 && V0[m + w] === v0 && V1[m + w] === v1) w++;
    const u1 = U1[m + w - 1];
    grow: for (; v + h < N && v1 === FULL; h++) {
      const row = m + h * N, top = V1[row];
      for (let k = 0; k < w; k++) {
        const c = row + k;
        if (look[c] !== key || planeOf[c] !== plane || V0[c] !== 0 || V1[c] !== top || U0[c] !== (k === 0 ? u0 : 0) || U1[c] !== (k === w - 1 ? u1 : FULL)) break grow;
      }
      v1 = top;
    }
    for (let j = 0; j < h; j++) look.fill(-1, m + j * N, m + j * N + w);
    emit(dir, s * FULL + plane, u * FULL + u0, (u + w - 1) * FULL + u1, v * FULL + v0, (v + h - 1) * FULL + v1, key & 1023, key >> 10 & 1023, key >> 20);
    u += w;
  }
}

// ── shade from afar ───────────────────────────────────────────────────────
// No shadow reaches this far out. Without this the tops and sides of all steps in a wall that has its back to the sun would shine: bright lines in the shade.
const RISE = Math.tan(40 * Math.PI / 180), PACES = [2, 4, 8];              // a slanting sun, and the metres over the ground at which something may stand in its way
const WAYS = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
const from = new Float32Array(3), least = new Float32Array(3), most = new Float32Array(3);

/** Is the way from a point to this sun shut? */
function shutFrom(world, table, x, y, z, [dx, dz]) {
  for (const t of PACES) {
    const c = world.get(Math.floor(x + dx * t), Math.floor(y + RISE * t), Math.floor(z + dz * t));
    if ((c & 0x1c00) === 0 && (table[c & 1023] & 8) !== 0) return true;
  }
  return false;
}

/** Fills data[3] of all quads. A large side only counts as shaded when it is so in the middle and at its ends: half a meadow must not go dark at once. */
function castShade(world, table, cx, cy, cz) {
  const corner = [cx * 32, cy * 32, cz * 32];
  for (let q = 0; q < quads; q++) {
    const o = q * 16, dir = dat[o] & 15, [na, ua, va] = FACES[dir], out = (dir & 1) === 0 ? 1 : -1;
    for (let a = 0; a < 3; a++) { least[a] = corner[a] + Math.min(pos[o + a], pos[o + 8 + a]) / 16; most[a] = corner[a] + Math.max(pos[o + a], pos[o + 8 + a]) / 16; }
    const nu = most[ua] - least[ua] > 4 ? 3 : 1, nv = most[va] - least[va] > 4 ? 3 : 1, along = (a, i, n) => (n === 1 ? (least[a] + most[a]) / 2 : least[a] + 1 + (most[a] - least[a] - 2) * i / 2);
    from[na] = least[na] + out * 0.5;
    let bits = 0;
    for (let k = 0; k < 8; k++) {
      if (na !== 1 ? WAYS[k][na >> 1] * out < 0.1 : out < 0) continue;     // this sun stands behind the side anyway
      let shut = true;
      for (let i = 0; i < nu && shut; i++) for (let j = 0; j < nv && shut; j++) {
        from[ua] = along(ua, i, nu); from[va] = along(va, j, nv);
        shut = shutFrom(world, table, from[0], from[1], from[2], WAYS[k]);
      }
      if (shut) bits |= 1 << k;
    }
    if (bits) for (let k = 3; k < 16; k += 4) dat[o + k] = bits;
  }
}

// ── light from afar ───────────────────────────────────────────────────────
const SPREAD = 15, G = 8, GLOW = G * G * G;            // metres that light travels; cells of four metres per edge
const NO_LAMPS = new Float32Array(0), sums = new Float32Array(GLOW * 4), best = new Uint8Array(GLOW * 3), glowing = new Float32Array(GLOW * 3);
const known = new WeakMap();                           // world -> per chunk the lamps that were found, and the version they belong to

/** The shining blocks of a chunk, gathered in cells of four metres: [x, y, z, r, g, b, ...] in metres of the world and 0..15. */
function lampsOf(world, i) {
  const cells = world.data[i];
  if (cells === null) return NO_LAMPS;
  let memo = known.get(world);
  if (!memo) known.set(world, memo = { versions: new Float64Array(world.count).fill(-1), lists: [] });
  if (memo.versions[i] === world.versions[i]) return memo.lists[i];
  const { light } = world.info, [cx, cy, cz] = world.chunkCoords(i), list = [];
  let any = false;
  for (let k = 0; k < 32768; k++) {
    const n = (cells[k] & 1023) * 3;
    if (n === 0 || (light[n] | light[n + 1] | light[n + 2]) === 0) continue;
    if (!any) { any = true; sums.fill(0); best.fill(0); }
    const x = k & 31, z = k >> 5 & 31, y = k >> 10, j = (x >> 2) + (z >> 2) * G + (y >> 2) * G * G;
    sums[j * 4] += x + 0.5; sums[j * 4 + 1] += y + 0.5; sums[j * 4 + 2] += z + 0.5; sums[j * 4 + 3]++;
    for (let a = 0; a < 3; a++) if (light[n + a] > best[j * 3 + a]) best[j * 3 + a] = light[n + a];
  }
  if (any) for (let j = 0; j < GLOW; j++) {
    const n = sums[j * 4 + 3];
    if (n) list.push(cx * 32 + sums[j * 4] / n, cy * 32 + sums[j * 4 + 1] / n, cz * 32 + sums[j * 4 + 2] / n, best[j * 3], best[j * 3 + 1], best[j * 3 + 2]);
  }
  memo.versions[i] = world.versions[i];
  return memo.lists[i] = list.length ? Float32Array.from(list) : NO_LAMPS;
}

function glowOf(world, cx, cy, cz) {
  const x0 = cx * 32, y0 = cy * 32, z0 = cz * 32;
  let any = false;
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    if (!world.hasChunk(cx + dx, cy + dy, cz + dz)) continue;
    const list = lampsOf(world, world.chunkIndex(cx + dx, cy + dy, cz + dz));
    for (let i = 0; i < list.length; i += 6) {
      // Positions in cells of the grid, counted from the middle of its first one.
      const x = (list[i] - x0 - 2) / 4, y = (list[i + 1] - y0 - 2) / 4, z = (list[i + 2] - z0 - 2) / 4, r = list[i + 3], g = list[i + 4], b = list[i + 5];
      const reach = Math.max(r, g, b), far = Math.min(SPREAD, reach + 1.5) / 4;
      const xa = Math.max(0, Math.ceil(x - far)), xb = Math.min(G - 1, Math.floor(x + far)), ya = Math.max(0, Math.ceil(y - far)), yb = Math.min(G - 1, Math.floor(y + far));
      const za = Math.max(0, Math.ceil(z - far)), zb = Math.min(G - 1, Math.floor(z + far));
      if (xa > xb || ya > yb || za > zb) continue;
      if (!any) { any = true; glowing.fill(0); }
      for (let v = ya; v <= yb; v++) for (let w = za; w <= zb; w++) for (let u = xa; u <= xb; u++) {
        const d = Math.sqrt((u - x) ** 2 + (v - y) ** 2 + (w - z) ** 2) * 4, k = Math.min(1, 1 - (d - 1.5) / reach), o = (u + w * G + v * G * G) * 3;
        if (k <= 0) continue;
        if (r * k > glowing[o]) glowing[o] = r * k;
        if (g * k > glowing[o + 1]) glowing[o + 1] = g * k;
        if (b * k > glowing[o + 2]) glowing[o + 2] = b * k;
      }
    }
  }
  if (!any) return null;
  const out = new Uint16Array(GLOW);
  for (let i = 0, o = 0; i < GLOW; i++, o += 3) out[i] = Math.round(glowing[o] / 15 * 31) << 11 | Math.round(glowing[o + 1] / 15 * 63) << 5 | Math.round(glowing[o + 2] / 15 * 31);
  return out;
}

/** The coarse picture of one chunk, or null when there is nothing to see. */
export function meshFar(world, table, cx, cy, cz) {
  const cells = world.getChunk(cx, cy, cz);
  if (cells === null) return null;
  const { light } = world.info;
  if (gather(cells, table, light) === 0) return null;
  quads = 0;
  min.fill(512); max.fill(0);
  const runs = new Uint32Array(8);
  for (let dir = 0, before = 0; dir < 6; dir++) {
    sides(world, cells, table, light, dir, cx, cy, cz);
    runs[dir + 1] = quads - before;
    before = quads;
  }
  if (quads === 0) return null;
  castShade(world, table, cx, cy, cz);
  const own = lampsOf(world, world.chunkIndex(cx, cy, cz));
  let lamps = own.length;
  for (let i = 0; i < own.length; i++) lamps = (lamps * 31 + own[i] * 16) % 1000003;
  return { quads, pos: pos.slice(0, quads * 16), dat: dat.slice(0, quads * 16), min: [...min], max: [...max], runs, under: false, glow: glowOf(world, cx, cy, cz), lamps };
}
