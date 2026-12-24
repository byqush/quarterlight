// Turns the cells of one chunk into quads. Pure and without three.js: the workers, the ghost previews and the block icons all use it.
//
// Vertex layout, 12 bytes:
//   position  4 x uint16   x, y, z in sixteenths of a metre from the chunk corner, block number
//   data      4 x uint8    [0] normal index (4 bits), corner u, corner v, shaped, lowered liquid surface
//                          [1] free edges of a shaped quad (4 bits: u0, u1, v0, v1), rotation of the pattern (2 bits)
//                          [2] baked occlusion inside a shape   [3] size of a shaped quad in sixteenths minus one (u, v: 4 bits each)
// Every quad has four vertices, drawn as 0 1 2, 0 2 3. Triangles repeat their last corner.
// The quads of a part come in a fixed order, counted in `runs`: [shapes, +x, -x, +y, -y, +z, -z, plants]. `under` says that some of the +y quads look down.
// Plants (blocks with form 'plant') are two crossed pictures: bit 6 of data[1] is set, the pattern is taken from the corner u, v and turned by data[1] bits 4-5.
// Soft occlusion and light are not baked: the material reads them from the light volume, so flat walls stay one quad under any light.
import { CHUNK } from '../../shared/constants.js';
import { SHAPE, rotPoint } from '../../shared/cells.js';

const P = CHUNK + 2, PX = 1, PZ = P, PY = P * P;      // padded chunk: index = (x+1) + (z+1)*P + (y+1)*P*P
export const PADDED = P * P * P;
const AT = [PX, -PX, PY, -PY, PZ, -PZ];               // the neighbour in each of the six directions
const R = Math.SQRT1_2;
/** Unit normals by index. The shader holds the same table. */
export const NORMALS = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
  [R, R, 0], [-R, R, 0], [0, R, R], [0, R, -R], [R, -R, 0], [-R, -R, 0], [0, -R, R], [0, -R, -R],
];
const LOW = 14;                                       // height of a liquid's surface, in sixteenths

// ── the shapes ────────────────────────────────────────────────────────────
// Quads at rotation 0, points in sixteenths, any winding: the normal decides. o: occlusion per corner where a shape shades itself.
const box = (x0, y0, z0, x1, y1, z1) => [
  { n: [1, 0, 0], p: [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]] }, { n: [-1, 0, 0], p: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
  { n: [0, 1, 0], p: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] }, { n: [0, -1, 0], p: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
  { n: [0, 0, 1], p: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] }, { n: [0, 0, -1], p: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] },
];
const SHADE = 150;
const STAIRS = [
  { n: [0, -1, 0], p: [[0, 0, 0], [16, 0, 0], [16, 0, 16], [0, 0, 16]] }, { n: [0, 0, 1], p: [[0, 0, 16], [16, 0, 16], [16, 16, 16], [0, 16, 16]] },
  { n: [0, 0, -1], p: [[0, 0, 0], [16, 0, 0], [16, 8, 0], [0, 8, 0]] },
  { n: [0, 0, -1], p: [[0, 8, 8], [16, 8, 8], [16, 16, 8], [0, 16, 8]], o: [SHADE, SHADE, 255, 255] },
  { n: [0, 1, 0], p: [[0, 8, 0], [16, 8, 0], [16, 8, 8], [0, 8, 8]], o: [255, 255, SHADE, SHADE] },
  { n: [0, 1, 0], p: [[0, 16, 8], [16, 16, 8], [16, 16, 16], [0, 16, 16]] },
  ...[[1, 16], [-1, 0]].flatMap(([n, x]) => [
    { n: [n, 0, 0], p: [[x, 0, 0], [x, 0, 16], [x, 8, 16], [x, 8, 0]] }, { n: [n, 0, 0], p: [[x, 8, 8], [x, 8, 16], [x, 16, 16], [x, 16, 8]] },
  ]),
];
const SLOPE = [
  { n: [0, -1, 0], p: [[0, 0, 0], [16, 0, 0], [16, 0, 16], [0, 0, 16]] }, { n: [0, 0, 1], p: [[0, 0, 16], [16, 0, 16], [16, 16, 16], [0, 16, 16]] },
  { n: [0, R, -R], p: [[0, 0, 0], [16, 0, 0], [16, 16, 16], [0, 16, 16]] },
  { n: [1, 0, 0], p: [[16, 0, 0], [16, 0, 16], [16, 16, 16]] }, { n: [-1, 0, 0], p: [[0, 0, 0], [0, 0, 16], [0, 16, 16]] },
];
const CORNER = [
  { n: [0, -1, 0], p: [[0, 0, 0], [16, 0, 0], [16, 0, 16], [0, 0, 16]] },
  { n: [1, 0, 0], p: [[16, 0, 0], [16, 0, 16], [16, 16, 16]] }, { n: [0, 0, 1], p: [[0, 0, 16], [16, 0, 16], [16, 16, 16]] },
  { n: [-R, R, 0], p: [[0, 0, 0], [0, 0, 16], [16, 16, 16]] }, { n: [0, R, -R], p: [[0, 0, 0], [16, 0, 0], [16, 16, 16]] },
];
const BASE = [box(0, 0, 0, 16, 16, 16), box(0, 0, 0, 16, 8, 16), STAIRS, SLOPE, box(5, 0, 5, 11, 16, 11), box(0, 0, 0, 16, 16, 2), box(0, 0, 0, 16, 2, 16), CORNER];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalIndex = n => NORMALS.reduce((best, m, i) => (dot(n, m) > dot(n, NORMALS[best]) ? i : best), 0);

/** Axes of the pattern on a face: which coordinate runs along u and which along v. */
const uvAxes = n => (n < 2 ? [2, 1] : n < 4 || n > 5 ? [0, 2] : [0, 1]);

function turn({ n, p, o }, rot, flip) {
  const spin = ([x, y, z]) => { const [a, b] = rotPoint(x / 16, z / 16, rot); return [Math.round(a * 16), flip ? 16 - y : y, Math.round(b * 16)]; };
  const [nx, nz] = rotPoint(n[0] + 0.5, n[2] + 0.5, rot), normal = [nx - 0.5, flip ? -n[1] : n[1], nz - 0.5];
  let pts = p.map(spin), occ = o ?? p.map(() => 255);
  const a = pts[0], u = pts[1].map((v, i) => v - a[i]), w = pts[2].map((v, i) => v - a[i]);
  const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  if (dot(cross, normal) < 0) { pts = pts.slice().reverse(); occ = occ.slice().reverse(); }
  return { normal: normalIndex(normal), pts, occ };
}

/** 16 x 16 bits: the part of a side of the cube that a quad covers, null when it does not lie on that side. Triangles count by their covered squares. */
function coverage(q) {
  if (q.normal > 5) return null;
  const axis = q.normal >> 1, edge = q.normal & 1 ? 0 : 16, dim = axis === 0 ? 0 : axis === 1 ? 1 : 2;
  if (q.pts.some(p => p[dim] !== edge)) return null;
  const [ua, va] = uvAxes(q.normal), rows = new Uint16Array(16), pts = q.pts.map(p => [p[ua], p[va]]);
  for (let v = 0; v < 16; v++) for (let u = 0; u < 16; u++) {
    let pos = 0, neg = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], c = (bx - ax) * (v + 0.5 - ay) - (by - ay) * (u + 0.5 - ax);
      if (c > 1e-6) pos++; else if (c < -1e-6) neg++;
    }
    if (!pos || !neg) rows[v] |= 1 << u;
  }
  return rows;
}

const SHAPES = Array.from({ length: 64 }, (_, code) => {
  const shape = code & 7, rot = (code >> 3) & 3, flip = (code >> 5) & 1;
  return BASE[shape].map(quad => {
    const q = turn(quad, rot, flip), [ua, va] = uvAxes(q.normal);
    const us = q.pts.map(p => p[ua]), vs = q.pts.map(p => p[va]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const pts = q.pts.length === 3 ? [...q.pts, q.pts[2]] : q.pts, occ = q.occ.length === 3 ? [...q.occ, q.occ[2]] : q.occ;
    return {
      normal: q.normal, dir: q.normal < 6 ? q.normal : -1, cover: coverage(q), pts, occ,
      corners: pts.map(p => (p[ua] === u1 ? 16 : 0) | (p[va] === v1 ? 32 : 0)),
      size: (u1 - u0 - 1) | ((v1 - v0 - 1) << 4), triangle: q.pts.length === 3,
      // An edge that lies on the side of the cube is only free when the neighbour there does not carry on the same shape.
      sides: [u0 === 0 ? sideOf(ua, 0) : -1, u1 === 16 ? sideOf(ua, 1) : -1, v0 === 0 ? sideOf(va, 0) : -1, v1 === 16 ? sideOf(va, 1) : -1],
    };
  });
});
function sideOf(axis, high) { return axis * 2 + (high ? 0 : 1); }

/** What a shape covers on each side of its cube, all its quads together. */
const COVERS = SHAPES.map(quads => Array.from({ length: 6 }, (_, dir) => {
  const rows = new Uint16Array(16);
  for (const q of quads) if (q.dir === dir && q.cover) for (let i = 0; i < 16; i++) rows[i] |= q.cover[i];
  return rows;
}));
const FULL_SIDE = Uint8Array.from({ length: 64 * 6 }, (_, i) => (COVERS[Math.floor(i / 6)][i % 6].every(r => r === 0xffff) ? 1 : 0));
const isHidden = (cover, other) => { for (let i = 0; i < 16; i++) if ((cover[i] & ~other[i]) !== 0) return false; return true; };
// HIDES[code of the neighbour] per quad, worked out once: 1 when the neighbour's shape covers the quad completely.
for (const quads of SHAPES) for (const q of quads) {
  q.hiddenBy = Uint8Array.from({ length: 64 }, (_, code) => (q.cover && isHidden(q.cover, COVERS[code][q.dir ^ 1]) ? 1 : 0));
}

// ── output ────────────────────────────────────────────────────────────────
class Sink {
  constructor() { this.grow(4096); this.clear(); }
  grow(quads) {
    const pos = new Uint16Array(quads * 16), dat = new Uint8Array(quads * 16);
    if (this.pos) { pos.set(this.pos); dat.set(this.dat); }
    this.pos = pos; this.dat = dat; this.room = quads;
  }
  clear() { this.quads = 0; this.runs = new Uint32Array(8); this.under = false; this.min = [512, 512, 512]; this.max = [0, 0, 0]; }
  /** Counts everything since the last call as run r. */
  mark(r) { let n = this.quads; for (let i = 0; i < r; i++) n -= this.runs[i]; this.runs[r] = n; }
  next() { if (this.quads === this.room) this.grow(this.room * 2); return this.quads++ * 16; }
  put(o, x, y, z, num, a, b, c, d) {
    const { pos, dat, min, max } = this;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; pos[o + 3] = num;
    dat[o] = a; dat[o + 1] = b; dat[o + 2] = c; dat[o + 3] = d;
    if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
    if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
  }
  take() {
    if (!this.quads) return null;
    return { quads: this.quads, pos: this.pos.slice(0, this.quads * 16), dat: this.dat.slice(0, this.quads * 16), min: this.min, max: this.max, runs: this.runs, under: this.under };
  }
}
const solidOut = new Sink(), clearOut = new Sink();

// ── meshing ───────────────────────────────────────────────────────────────
/** Table by block number: 1 drawn in the opaque pass, 2 translucent, plus 4 when it is a liquid, 8 when a full cube of it hides its neighbours, 16 when it is a plant and 32 when nothing of it is seen (opacity 0: it only gives light). */
export function meshTable(info) {
  const table = new Uint8Array(1024);
  for (let n = 1; n < 1024; n++) {
    const def = info.defs[n];
    table[n] = (def && (def.opacity ?? 1) < 1 ? 2 : 1) | (info.liquid[n] ? 4 : 0) | (info.opaque[n] ? 8 : 0) | (def?.form === 'plant' ? 16 : 0) | (def?.opacity === 0 ? 32 : 0);
  }
  return table;
}

/** Copies a chunk of a VoxelWorld with one layer of its six neighbours. Outside the world is air. */
export function padChunk(world, cx, cy, cz, out) {
  const c = world.getChunk(cx, cy, cz);
  out.fill(0);
  if (!c) return false;
  for (let y = 0; y < 32; y++) for (let z = 0; z < 32; z++) {
    const from = (z << 5) | (y << 10);
    out.set(c.subarray(from, from + 32), 1 + (z + 1) * PZ + (y + 1) * PY);
  }
  const xn = world.getChunk(cx - 1, cy, cz), xp = world.getChunk(cx + 1, cy, cz), yn = world.getChunk(cx, cy - 1, cz), yp = world.getChunk(cx, cy + 1, cz);
  const zn = world.getChunk(cx, cy, cz - 1), zp = world.getChunk(cx, cy, cz + 1);
  for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) {
    const side = (b + 1) * PZ + (a + 1) * PY;
    if (xn) out[side] = xn[31 | (b << 5) | (a << 10)];
    if (xp) out[33 + side] = xp[(b << 5) | (a << 10)];
    const flat = b + 1 + (a + 1) * PZ;
    if (yn) out[flat] = yn[b | (a << 5) | (31 << 10)];
    if (yp) out[flat + 33 * PY] = yp[b | (a << 5)];
    const wall = b + 1 + (a + 1) * PY;
    if (zn) out[wall] = zn[b | (31 << 5) | (a << 10)];
    if (zp) out[wall + 33 * PZ] = zp[b | (a << 10)];
  }
  return true;
}

// What the mesher asks about a cell, by its complete value: one look instead of several. Made once per table.
const CUBE = 1, HIDES = 2, SHAPED = 4, PLANT = 8;       // a cube or a liquid; an opaque full cube; a shape; a plant
const kinds = new WeakMap();
function kindsOf(table) {
  let k = kinds.get(table);
  if (!k) {
    kinds.set(table, k = new Uint8Array(65536));
    for (let v = 1; v < 65536; v++) {
      const t = table[v & 1023], shape = (v & 0x1c00) !== 0;
      k[v] = (t & 16) !== 0 ? PLANT | ((t & 8) !== 0 && !shape ? HIDES : 0) : shape && (t & 4) === 0 ? SHAPED : CUBE | (shape ? SHAPED : 0) | ((t & 8) !== 0 && !shape ? HIDES : 0);
    }
  }
  return k;
}

// Rows of 32 cells along x as bits. cubes: what may have flat faces. hides: opaque full cubes, with one more row on every side.
const cubes = new Uint32Array(1024), hides = new Uint32Array(P * P);
// Faces of one direction, by slice, v and u. The greedy pass empties what it reads, so between two directions everything is zero.
const mask = new Uint32Array(CHUNK * 1024), used = new Uint32Array(CHUNK);      // used: rows of a slice that hold something, as bits
// For each direction: normal axis, u axis, v axis (0 x, 1 y, 2 z) and whether the corners must be reversed to face outwards.
const FACES = [[0, 2, 1, true], [0, 2, 1, false], [1, 0, 2, true], [1, 0, 2, false], [2, 0, 1, false], [2, 0, 1, true]];
const ORIGIN = PX + PY + PZ;
const LOWERED = 1 << 12, STRIP = 1 << 13, POST = SHAPE.POST << 10;

/** Meshes padded cells. Returns { solid, clear }, each { quads, pos, dat, min, max } in sixteenths, or null. */
export function meshChunk(cells, table) {
  solidOut.clear(); clearOut.clear();
  const kind = kindsOf(table);
  let shaped = 0, plants = 0, any = 0;
  for (let y = 0; y < P; y++) for (let z = 0; z < P; z++) {
    const inside = y > 0 && z > 0 && y < P - 1 && z < P - 1, row = PX + z * PZ + y * PY;
    let cube = 0, hide = 0;
    for (let x = 0; x < 32; x++) {
      const c = cells[row + x];
      if (c === 0) continue;
      const k = kind[c];
      if ((k & HIDES) !== 0) hide |= 1 << x;
      if ((k & CUBE) !== 0) cube |= 1 << x;
      if (k > 3 && inside) {
        if ((k & PLANT) !== 0) plants++; else { shaped++; if ((k & CUBE) === 0) shapeCell(cells, table, row + x, x, y - 1, z - 1); }
      }
    }
    hides[z + y * P] = hide;
    if (inside) { cubes[z - 1 + (y - 1) * 32] = cube; any |= cube; }
  }
  solidOut.mark(0); clearOut.mark(0);
  for (let dir = 0; dir < 6; dir++) { if (any !== 0) cubeFaces(cells, table, kind, dir, shaped > 0); solidOut.mark(dir + 1); clearOut.mark(dir + 1); }
  if (plants) for (let y = 0; y < 32; y++) for (let z = 0; z < 32; z++) {
    const row = ORIGIN + z * PZ + y * PY;
    for (let i = row; i < row + 32; i++) if ((table[cells[i] & 1023] & 16) !== 0) plantCell(cells[i], i - row, y, z);
  }
  solidOut.mark(7);
  return { solid: solidOut.take(), clear: clearOut.take() };
}

/** First all cubes of a row at once that have something else than an opaque cube next to them, then a closer look at these few. */
function cubeFaces(cells, table, kind, dir, shaped) {
  for (let y = 0; y < 32; y++) for (let z = 0; z < 32; z++) {
    const cube = cubes[z + y * 32];
    if (cube === 0) continue;
    const h = z + 1 + (y + 1) * P, row = ORIGIN + z * PZ + y * PY;
    let next;
    if (dir === 0) next = hides[h] >>> 1 | ((kind[cells[row + 32]] & HIDES) !== 0 ? 0x80000000 : 0);
    else if (dir === 1) next = hides[h] << 1 | ((kind[cells[row - 1]] & HIDES) !== 0 ? 1 : 0);
    else next = hides[dir === 2 ? h + P : dir === 3 ? h - P : dir === 4 ? h + 1 : h - 1];
    for (let bits = cube & ~next; bits !== 0; bits &= bits - 1) {
      const x = 31 - Math.clz32(bits & -bits), key = faceOf(cells, table, row + x, dir, shaped);
      if (key === 0) continue;
      const s = dir < 2 ? x : dir < 4 ? y : z, u = dir < 2 ? z : x, v = dir === 2 || dir === 3 ? z : y;
      mask[s << 10 | v << 5 | u] = key;
      used[s] |= 1 << v;
    }
  }
  const [na, ua, va, reverse] = FACES[dir];
  for (let s = 0; s < 32; s++) if (used[s] !== 0) greedy(table, dir, s, na, ua, va, reverse);
}

/** What the face of a cell in one direction looks like, as a number that is the same for faces that may be joined. 0: it cannot be seen. */
function faceOf(cells, table, i, dir, shaped) {
  const c = cells[i], num = c & 1023, b = cells[i + AT[dir]], bn = b & 1023, bk = table[bn], cube = (b & 0x1c00) === 0;
  if ((table[num] & 4) === 0) {
    if (b !== 0 && (cube ? (bk & 8) !== 0 || bn === num : (bk & 8) !== 0 && FULL_SIDE[(b >> 10) * 6 + (dir ^ 1)] === 1)) return 0;
    return num | ((c >> 13) & 3) << 10;
  }
  if (b !== 0 && (bk & 8) !== 0 && (cube || (shaped && FULL_SIDE[(b >> 10) * 6 + (dir ^ 1)]))) return 0;
  const above = cells[i + PY], over = above & 1023, low = over !== num && !((table[over] & 8) !== 0 && (above & 0x1c00) === 0), key = num | (low ? LOWERED : 0);
  // A post or a plant that stands in the water has no walls of water around it.
  if (b !== 0 && dir !== 2 && dir !== 3 && ((bk & 16) !== 0 || (b & 0x1c00) === POST)) return 0;
  if (bn !== num) return key;
  // The same liquid next door: only the strip above its lower surface shows.
  if (low || dir === 2 || dir === 3) return 0;
  const beside = cells[i + AT[dir] + PY];
  if ((beside & 1023) === num || ((table[beside & 1023] & 8) !== 0 && (beside & 0x1c00) === 0)) return 0;
  return key | STRIP;
}

function greedy(table, dir, s, na, ua, va, reverse) {
  const at = s << 10;
  for (let v = 0, rows = used[s]; v < 32; v++) {
    if ((rows & (1 << v)) === 0) continue;
    const row = at | v << 5;
    for (let u = 0; u < 32;) {
      const key = mask[row + u];
      if (key === 0) { u++; continue; }
      const low = (key & (LOWERED | STRIP)) !== 0 && na !== 1;           // sides of a liquid do not merge upwards
      let w = 1, h = 1;
      while (u + w < 32 && mask[row + u + w] === key) w++;
      if (!low) grow: for (; v + h < 32; h++) for (let k = row + u + h * 32, end = k + w; k < end; k++) if (mask[k] !== key) break grow;
      for (let j = 0; j < h; j++) for (let k = row + u + j * 32, end = k + w; k < end; k++) mask[k] = 0;
      emit(table[key & 1023], key, dir, s, na, ua, va, reverse, u, v, w, h);
      u += w;
    }
  }
  used[s] = 0;
}

const point = [0, 0, 0];
function emit(kind, key, dir, s, na, ua, va, reverse, u, v, w, h) {
  if ((kind & 32) !== 0) return;
  const sink = (kind & 3) === 2 ? clearOut : solidOut, lowered = (key & LOWERED) !== 0, num = key & 1023;
  let plane = (s + (dir & 1 ? 0 : 1)) * 16, v0 = v * 16, v1 = (v + h) * 16;
  if (lowered && dir === 2) plane -= 16 - LOW;
  if (lowered && na !== 1) v1 -= 16 - LOW;
  if ((key & STRIP) !== 0) v0 += LOW;
  const a = dir | (lowered && dir === 2 ? 128 : 0), b = (key & 0xc00) >> 6;
  const both = lowered && dir === 2 ? 2 : 1;                             // a liquid surface is also seen from below
  if (both === 2) sink.under = true;
  for (let side = 0; side < both; side++) {
    const o = sink.next(), back = side === 1 ? !reverse : reverse;
    for (let k = 0; k < 4; k++) {
      const c = back ? 3 - k : k, cu = c === 1 || c === 2, cv = c > 1;
      point[na] = plane; point[ua] = (cu ? u + w : u) * 16; point[va] = cv ? v1 : v0;
      sink.put(o + k * 4, point[0], point[1], point[2], num, a | (cu ? 16 : 0) | (cv ? 32 : 0), b, 255, 0);
    }
  }
}

function shapeCell(cells, table, i, x, y, z) {
  const c = cells[i], code = c >> 10, num = c & 1023, kind = table[num], sink = (kind & 3) === 2 ? clearOut : solidOut;
  if ((kind & 32) !== 0) return;
  for (const q of SHAPES[code]) {
    if (q.cover !== null) {
      const b = cells[i + AT[q.dir]];
      if (b !== 0 && ((table[b & 1023] & 8) !== 0 || (b & 1023) === num) && (table[b & 1023] & 4) === 0 && q.hiddenBy[b >> 10] === 1) continue;
    }
    let edges = 0;
    if (!q.triangle) for (let e = 0; e < 4; e++) {
      const side = q.sides[e];
      if (side < 0 || cells[i + AT[side]] !== c) edges |= 1 << e;
    }
    const o = sink.next();
    for (let k = 0; k < 4; k++) {
      const p = q.pts[k];
      sink.put(o + k * 4, x * 16 + p[0], y * 16 + p[1], z * 16 + p[2], num, q.normal | q.corners[k] | 64, edges | ((c >> 13) & 3) << 4, q.occ[k], q.size);
    }
  }
}

// Two upright pictures that cross, each seen from both sides. A plant stands a little off the middle, different in every cell, so a meadow has no rows.
const CROSS = [[3, 3, 13, 13], [13, 3, 3, 13]];
function plantCell(c, x, y, z) {
  const h = Math.imul(x * 73 + 11, 40503) ^ Math.imul(z * 151 + 7, 30011) ^ Math.imul(y + 3, 7919), dx = (h >> 4 & 3) - 1, dz = (h >> 7 & 3) - 1, kind = 64 | (h >> 10 & 3) << 4;
  for (const [ax, az, bx, bz] of CROSS) for (let side = 0; side < 2; side++) {
    const o = solidOut.next();
    for (let k = 0; k < 4; k++) {
      const v = side ? 3 - k : k, u1 = v === 1 || v === 2, top = v > 1;
      solidOut.put(o + k * 4, x * 16 + (u1 ? bx : ax) + dx, y * 16 + (top ? 16 : 0), z * 16 + (u1 ? bz : az) + dz, c & 1023, 2 | (u1 ? 16 : 0) | (top ? 32 : 0) | 64, kind, top ? 255 : 120, 255);
    }
  }
}

const alone = new Uint16Array(PADDED);
/** Meshes a single cell with nothing around it, a cube too, with all its edges free. */
export function meshOne(cell, table) {
  solidOut.clear(); clearOut.clear();
  alone[ORIGIN] = cell;
  if ((table[cell & 1023] & 16) !== 0) plantCell(cell, 0, 0, 0); else shapeCell(alone, table, ORIGIN, 0, 0, 0);
  alone[ORIGIN] = 0;
  return { solid: solidOut.take(), clear: clearOut.take() };
}
