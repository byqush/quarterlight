// WorldBuilder: what a template's generate(w) draws with. All cells live in one flat array, so filling is fast.
// Runs inside the generator thread and must stay deterministic: same seed, same world.
// modules/worlds/server/core/sketch-worker.js imports this file by its path and makes a WorldBuilder of its own: whoever moves it or changes the constructor changes that worker too.
//
// Coordinates are whole cells. Fractions are allowed where shapes have a centre: x = 10 is the middle of cell 10,
// x = 10.5 the border between cells 10 and 11, which gives shapes of even width.
import { CHUNK, CHUNK_BITS, CHUNK_CELLS } from '../../shared/constants.js';
import { makeCell, cellNum, SHAPE_NAMES } from '../../shared/cells.js';
import { rng, makeNoise } from '../../shared/rng.js';
import { check } from '../../shared/schema.js';
import { glyphOf, FONT_HEIGHT } from './builder-font.js';

const ROUND = 0.35;                 // added to a radius so that circles have flat, equal sides instead of single-block nubs
const SPACE_WIDTH = 3;

// Text is read by somebody who stands in front of it. dir says which way the letters face: 0 +Z, 1 +X, 2 -Z, 3 -X
// (the same order as block rotations). [step to the right in x, in z, step into the wall in x, in z]
const TEXT_DIRS = [[1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1], [0, 1, 1, 0]];

const lowHigh = (a, b, max) => {
  const lo = Math.floor(Math.min(a, b)), hi = Math.floor(Math.max(a, b));
  return [Math.max(0, lo), Math.min(max - 1, hi)];
};

export class WorldBuilder {
  /** size in chunks. warn(text) is told about mistakes that do not spoil the world. */
  constructor({ reg, size, seed = 1, name = '', warn = () => {} }) {
    this.reg = reg;
    this.warn = warn;
    this.chunks = size.slice();
    this.size = size.map(n => n * CHUNK);
    this.seed = seed;
    this.name = name;
    this.rng = rng(seed);
    this.noise = makeNoise(seed);
    [this.sx, this.sy, this.sz] = this.size;
    this.layer = this.sx * this.sz;                       // cells of one horizontal layer: index = x + z * sx + y * layer
    this.cells = new Uint16Array(this.layer * this.sy);
    this.solid = new Uint8Array(1024);
    for (const b of reg.blocks.all()) this.solid[b.num] = b.solid ?? !b.liquid ? 1 : 0;
    this.props = [];
    this.marks = {};
    this.spawnAt = null;
    this.missing = new Set();
  }

  /** Cell of a block id. shape is a name ('slab') or number, rot counts quarter turns, flip turns it upside down. 'air' is 0. */
  block(id, shape = 0, rot = 0, flip = false) {
    if (id === 'air') return 0;
    const def = this.reg.blocks.get(id);
    if (!def) throw new Error(`there is no block "${id}"`);
    const s = typeof shape === 'string' ? SHAPE_NAMES.indexOf(shape) : shape;
    if (!(s >= 0 && s < 8)) throw new Error(`there is no block shape "${shape}"`);
    return makeCell(def.num, s, rot, flip);
  }

  // ── single cells ────────────────────────────────────────────────────────
  get(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    return x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz ? 0 : this.cells[x + z * this.sx + y * this.layer];
  }
  set(x, y, z, c) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return;
    this.cells[x + z * this.sx + y * this.layer] = c;
  }
  /** One run along x, both ends included, clipped to the world. Every filled shape is made of these. */
  row(x0, x1, y, z, c) {
    if (y < 0 || z < 0 || y >= this.sy || z >= this.sz) return;
    if (x0 < 0) x0 = 0;
    if (x1 >= this.sx) x1 = this.sx - 1;
    if (x1 < x0) return;
    const o = z * this.sx + y * this.layer;
    this.cells.fill(c, o + x0, o + x1 + 1);
  }

  // ── boxes ───────────────────────────────────────────────────────────────
  box(x0, y0, z0, x1, y1, z1, c) {
    const [ax, bx] = lowHigh(x0, x1, this.sx), [ay, by] = lowHigh(y0, y1, this.sy), [az, bz] = lowHigh(z0, z1, this.sz);
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) this.row(ax, bx, y, z, c);
  }
  /** Walls, floor and ceiling one block thick. The inside is left as it is unless a cell for it is given (0 clears it). */
  hollow(x0, y0, z0, x1, y1, z1, wall, inside) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    if (inside !== undefined && x1 - x0 > 1 && y1 - y0 > 1 && z1 - z0 > 1) this.box(x0 + 1, y0 + 1, z0 + 1, x1 - 1, y1 - 1, z1 - 1, inside);
    this.box(x0, y0, z0, x1, y0, z1, wall);
    this.box(x0, y1, z0, x1, y1, z1, wall);
    this.box(x0, y0, z0, x1, y1, z0, wall);
    this.box(x0, y0, z1, x1, y1, z1, wall);
    this.box(x0, y0, z0, x0, y1, z1, wall);
    this.box(x1, y0, z0, x1, y1, z1, wall);
  }

  // ── round things ────────────────────────────────────────────────────────
  /** hollow: thickness of the shell. half: only the upper half, a dome. */
  sphere(x, y, z, r, c, { hollow = 0, half = false } = {}) {
    const R = r + ROUND, inner = hollow ? Math.max(0, r - hollow + ROUND) : 0;
    const from = half ? Math.ceil(y) : Math.ceil(y - R), to = Math.floor(y + R);
    for (let j = from; j <= to; j++) {
      const dy = (j - y) * (j - y);
      for (let k = Math.ceil(z - R); k <= z + R; k++) {
        const dz = dy + (k - z) * (k - z);
        this.ring(x, j, k, R * R - dz, inner ? inner * inner - dz : -1, c);
      }
    }
  }
  /** Fills the part of a row that lies inside the outer circle but not inside the inner one (both given as squared half widths). */
  ring(x, y, z, outer, inner, c) {
    if (outer < 0) return;
    const w = Math.sqrt(outer), x0 = Math.ceil(x - w), x1 = Math.floor(x + w);
    if (inner < 0) { this.row(x0, x1, y, z, c); return; }
    const v = Math.sqrt(inner), h0 = Math.ceil(x - v), h1 = Math.floor(x + v);
    if (h0 > h1) { this.row(x0, x1, y, z, c); return; }
    this.row(x0, h0 - 1, y, z, c);
    this.row(h1 + 1, x1, y, z, c);
  }
  /** Starts at (x, y, z), the centre of its first disc, and grows h blocks along its axis. hollow: thickness of the wall. */
  cylinder(x, y, z, r, h, c, { hollow = 0, axis = 'y' } = {}) {
    const R = r + ROUND, inner = hollow ? Math.max(0, r - hollow + ROUND) : 0;
    const [cx, cy, cz] = [x, y, z];
    if (axis === 'y') {
      for (let j = Math.floor(cy); j < Math.floor(cy) + h; j++) {
        for (let k = Math.ceil(cz - R); k <= cz + R; k++) {
          const d = (k - cz) * (k - cz);
          this.ring(cx, j, k, R * R - d, inner ? inner * inner - d : -1, c);
        }
      }
      return;
    }
    if (axis === 'z') {
      for (let k = Math.floor(cz); k < Math.floor(cz) + h; k++) {
        for (let j = Math.ceil(cy - R); j <= cy + R; j++) {
          const d = (j - cy) * (j - cy);
          this.ring(cx, j, k, R * R - d, inner ? inner * inner - d : -1, c);
        }
      }
      return;
    }
    if (axis !== 'x') throw new Error(`a cylinder has the axis x, y or z, not "${axis}"`);
    const x0 = Math.floor(cx);
    for (let j = Math.ceil(cy - R); j <= cy + R; j++) {
      for (let k = Math.ceil(cz - R); k <= cz + R; k++) {
        const d = (j - cy) * (j - cy) + (k - cz) * (k - cz);
        if (d <= R * R && !(inner && d <= inner * inner)) this.row(x0, x0 + h - 1, j, k, c);
      }
    }
  }
  /** A straight rod with round ends. Radius 0 draws single blocks without gaps. */
  line(a, b, r, c) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    if (r <= 0) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]))));
      for (let i = 0; i <= n; i++) this.set(Math.round(a[0] + d[0] * i / n), Math.round(a[1] + d[1] * i / n), Math.round(a[2] + d[2] * i / n), c);
      return;
    }
    const R = r + ROUND, len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
    const lo = i => Math.max(0, Math.ceil(Math.min(a[i], b[i]) - R)), hi = i => Math.min(this.size[i] - 1, Math.floor(Math.max(a[i], b[i]) + R));
    const x0 = lo(0), x1 = hi(0), z0 = lo(2), z1 = hi(2), y1 = hi(1);
    for (let y = lo(1); y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        const o = z * this.sx + y * this.layer;
        for (let x = x0; x <= x1; x++) {
          const t = Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / len2));
          const ex = x - a[0] - d[0] * t, ey = y - a[1] - d[1] * t, ez = z - a[2] - d[2] * t;
          if (ex * ex + ey * ey + ez * ez <= R * R) this.cells[x + o] = c;
        }
      }
    }
  }

  // ── lettering ───────────────────────────────────────────────────────────
  /**
   * Writes in a pixel font, 7 blocks tall at scale 1. (x, y, z) is the lower left corner as the reader sees it.
   * dir: which way the letters face, 0 +Z, 1 +X, 2 -Z, 3 -X. depth: thickness, growing away from the reader.
   * Returns the size in blocks. To centre a sign, write it with cell 0 into empty space first and use the width.
   */
  text(s, x, y, z, c, { dir = 0, scale = 1, depth = 1 } = {}) {
    const [rx, rz, bx, bz] = TEXT_DIRS[dir & 3];
    let at = 0;
    for (const ch of String(s).toUpperCase()) {
      if (ch === ' ') { at += (SPACE_WIDTH + 1) * scale; continue; }
      const g = glyphOf(ch);
      for (let line = 0; line < FONT_HEIGHT; line++) {
        for (let col = 0; col < g.width; col++) {
          if (!(g.rows[line] >> (g.width - 1 - col) & 1)) continue;
          const u = at + col * scale, v = (FONT_HEIGHT - 1 - line) * scale;
          const x0 = x + rx * u, z0 = z + rz * u, w = scale - 1, d = depth - 1;
          this.box(x0, y + v, z0, x0 + rx * w + bx * d, y + v + w, z0 + rz * w + bz * d, c);
        }
      }
      at += (g.width + 1) * scale;
    }
    return { width: Math.max(0, at - scale), height: FONT_HEIGHT * scale };
  }

  // ── landscape ───────────────────────────────────────────────────────────
  /**
   * height(x, z) is where the ground ends: feet stand at y = height, the highest solid cell is height - 1, so top(x, z)
   * returns the same number. layers: one cell of top, `depth` cells of under (default 3), base below that.
   * water fills the free cells below y = level.
   */
  terrain(height, { top, under, base, depth = 3, water }) {
    const { sx, sy, sz, layer, cells } = this, level = water ? Math.min(sy, Math.floor(water.level)) : 0;
    for (let z = 0; z < sz; z++) {
      for (let x = 0; x < sx; x++) {
        const h = Math.max(0, Math.min(sy, Math.floor(height(x, z)))), soil = Math.max(0, h - 1 - depth);
        let i = x + z * sx, y = 0;
        for (; y < soil; y++, i += layer) cells[i] = base;
        for (; y < h - 1; y++, i += layer) cells[i] = under;
        if (y < h) { cells[i] = top; y++; i += layer; }
        for (; y < level; y++, i += layer) cells[i] = water.cell;
      }
    }
  }
  /** y of the first free cell above the highest solid one; 0 when the column is empty. Water does not count as solid. */
  top(x, z) {
    x = Math.floor(x); z = Math.floor(z);
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return 0;
    const o = x + z * this.sx;
    for (let y = this.sy - 1; y >= 0; y--) if (this.solid[cellNum(this.cells[o + y * this.layer])]) return y + 1;
    return 0;
  }

  // ── things and places ───────────────────────────────────────────────────
  prop(type, x, y, z, { yaw = 0, scale = 1, data } = {}) {
    const def = this.reg.props.get(type);
    if (!def) {                                             // its module may simply be switched off
      if (!this.missing.has(type)) { this.missing.add(type); this.warn(`there is no prop "${type}", it was left out`); }
      return;
    }
    let merged = { ...def.data, ...data };
    if (def.schema) {
      const r = check(def.schema, merged);
      if (r.ok) merged = { ...merged, ...r.value };
      else { this.warn(`prop "${type}": ${r.error}, its default data was used`); merged = { ...def.data }; }
    }
    if (![x, y, z, yaw, scale].every(Number.isFinite)) throw new Error(`prop "${type}" was placed at ${x}, ${y}, ${z}`);
    this.props.push({ type, x, y, z, yaw, scale, data: merged });
  }
  spawn(x, y, z, yaw = 0) { this.spawnAt = [x, y, z, yaw]; }
  mark(name, x, y, z, data) { (this.marks[name] ??= []).push(data === undefined ? { x, y, z } : { x, y, z, data }); }

  // ── the result ──────────────────────────────────────────────────────────
  /** The spawn that was set, or the ground in the middle of the world. */
  spawnPoint() {
    if (this.spawnAt) return this.spawnAt;
    const x = this.sx >> 1, z = this.sz >> 1;
    return [x + 0.5, this.top(x, z), z + 0.5, 0];
  }
  /** Run-length pairs [cell, run, ...] of one chunk, or null when it is empty. Same order as shared/protocol.js. */
  pairs(cx, cy, cz) {
    const { cells, sx, layer } = this, out = PAIRS;
    const x0 = cx << CHUNK_BITS, y0 = cy << CHUNK_BITS, z0 = cz << CHUNK_BITS;
    let n = 0, run = 0, v = cells[x0 + z0 * sx + y0 * layer];
    for (let y = 0; y < CHUNK; y++) {
      for (let z = 0; z < CHUNK; z++) {
        let i = x0 + (z0 + z) * sx + (y0 + y) * layer;
        for (const end = i + CHUNK; i < end; i++) {
          const c = cells[i];
          if (c === v) run++;
          else { out[n++] = v; out[n++] = run; v = c; run = 1; }
        }
      }
    }
    if (n === 0 && v === 0) return null;
    out[n++] = v; out[n++] = run;
    return out.slice(0, n);
  }
  /** Calls fn(cx, cy, cz, pairs) for every chunk that holds something. */
  eachChunk(fn) {
    for (let cy = 0; cy < this.chunks[1]; cy++) for (let cz = 0; cz < this.chunks[2]; cz++) for (let cx = 0; cx < this.chunks[0]; cx++) {
      const pairs = this.pairs(cx, cy, cz);
      if (pairs) fn(cx, cy, cz, pairs);
    }
  }
}

const PAIRS = new Uint16Array(CHUNK_CELLS * 2);           // scratch, large enough for a chunk without two equal neighbours
