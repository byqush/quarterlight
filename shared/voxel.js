// The voxel world itself: cells, chunks, rays. The same class runs in the server, the browser and the mesh workers.
import { CHUNK, CHUNK_BITS, CHUNK_CELLS, CHUNK_MASK } from './constants.js';
import { cellBoxes, isFullShape } from './cells.js';

/** Order of the sound index in the block tables. */
export const SOUNDS = ['stone', 'wood', 'metal', 'glass', 'soft', 'grass', 'sand', 'snow', 'water', 'neon'];
const BLOCKS = 1024;

/** Index of a cell inside its chunk. Accepts world coordinates. */
export const cellIndex = (x, y, z) => (x & CHUNK_MASK) | ((z & CHUNK_MASK) << 5) | ((y & CHUNK_MASK) << 10);

/**
 * Typed tables by block number, for code that asks about millions of cells.
 * solid, liquid, opaque (a full cube of it hides its neighbours and stops light), climb, sound: Uint8Array(1024).
 * bounce, slip, hurt: Float32Array(1024). light, push: three values per block. defs[num] is the definition or null.
 */
export function buildBlockInfo(reg) {
  const info = {
    solid: new Uint8Array(BLOCKS), liquid: new Uint8Array(BLOCKS), opaque: new Uint8Array(BLOCKS), climb: new Uint8Array(BLOCKS), sound: new Uint8Array(BLOCKS),
    bounce: new Float32Array(BLOCKS), slip: new Float32Array(BLOCKS), hurt: new Float32Array(BLOCKS),
    light: new Uint8Array(BLOCKS * 3), push: new Float32Array(BLOCKS * 3),
    defs: new Array(BLOCKS).fill(null),
  };
  for (const def of reg.blocks.all()) {
    const n = def.num;
    if (!Number.isInteger(n) || n < 1 || n >= BLOCKS) throw new Error(`block "${def.id}" needs a number from 1 to 1023, got ${n}`);
    if (info.defs[n]) throw new Error(`blocks "${info.defs[n].id}" and "${def.id}" share the number ${n}`);
    info.defs[n] = def;
    const solid = def.solid ?? !def.liquid;
    info.solid[n] = solid ? 1 : 0;
    info.liquid[n] = def.liquid ? 1 : 0;
    info.opaque[n] = solid && !def.liquid && (def.opacity ?? 1) >= 1 ? 1 : 0;
    info.climb[n] = def.climb ? 1 : 0;
    info.sound[n] = Math.max(0, SOUNDS.indexOf(def.sound ?? 'stone'));
    info.bounce[n] = def.bounce ?? 0;
    info.slip[n] = def.slip ?? 0;
    info.hurt[n] = def.hurt ?? 0;
    for (let i = 0; i < 3; i++) {
      info.light[n * 3 + i] = Math.max(0, Math.min(15, Math.round(def.light?.[i] ?? 0)));
      info.push[n * 3 + i] = def.push?.[i] ?? 0;
    }
  }
  return info;
}

export class VoxelWorld {
  /** chunks: [cx, cy, cz], the size in chunks. info: result of buildBlockInfo. */
  constructor(chunks, info) {
    this.chunks = [chunks[0], chunks[1], chunks[2]];
    this.size = [chunks[0] * CHUNK, chunks[1] * CHUNK, chunks[2] * CHUNK];
    this.info = info;
    this.count = chunks[0] * chunks[1] * chunks[2];
    this.data = new Array(this.count).fill(null);   // Uint16Array(32768) or null for a chunk of air
    this.filled = new Uint16Array(this.count);      // cells that are not air, so emptied chunks can be let go
    this.versions = new Uint32Array(this.count);    // grows with every change
    this.dirty = new Set();                         // chunk indices changed since the owner last cleared it
  }

  chunkIndex(cx, cy, cz) { return cx + this.chunks[0] * (cz + this.chunks[2] * cy); }
  chunkCoords(i) {
    const [sx, , sz] = this.chunks;
    return [i % sx, Math.floor(i / (sx * sz)), Math.floor(i / sx) % sz];
  }
  hasChunk(cx, cy, cz) { return cx >= 0 && cy >= 0 && cz >= 0 && cx < this.chunks[0] && cy < this.chunks[1] && cz < this.chunks[2]; }
  inside(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.size[0] && y < this.size[1] && z < this.size[2]; }

  /** The live cells of a chunk, or null when it is all air or outside. Change cells only through set() and setChunk(). */
  getChunk(cx, cy, cz) { return this.hasChunk(cx, cy, cz) ? this.data[this.chunkIndex(cx, cy, cz)] : null; }

  /** Replaces a whole chunk and keeps the array it is given. Does not mark it dirty: this is how saved worlds are loaded. */
  setChunk(cx, cy, cz, cells, version = this.versions[this.chunkIndex(cx, cy, cz)] + 1) {
    if (!this.hasChunk(cx, cy, cz)) return false;
    if (cells && cells.length !== CHUNK_CELLS) throw new Error(`a chunk has ${CHUNK_CELLS} cells, got ${cells.length}`);
    const i = this.chunkIndex(cx, cy, cz);
    let n = 0;
    if (cells) for (let k = 0; k < CHUNK_CELLS; k++) if (cells[k] !== 0) n++;
    this.data[i] = n ? cells : null;
    this.filled[i] = n;
    this.versions[i] = version;
    return true;
  }

  /** setChunk from run-length pairs [cell, run, cell, run, ...], as they come over the line. Three times as fast as unpacking first. */
  setRuns(cx, cy, cz, pairs, version = this.versions[this.chunkIndex(cx, cy, cz)] + 1) {
    if (!this.hasChunk(cx, cy, cz)) return false;
    const i = this.chunkIndex(cx, cy, cz), cells = new Uint16Array(CHUNK_CELLS);
    let p = 0, n = 0;
    for (let k = 0; k + 1 < pairs.length; k += 2) {
      const cell = pairs[k], end = p + pairs[k + 1];
      if (end > CHUNK_CELLS) { p = end; break; }
      if (cell !== 0) { n += end - p; if (end - p > 40) cells.fill(cell, p, end); else for (let q = p; q < end; q++) cells[q] = cell; }
      p = end;
    }
    if (p !== CHUNK_CELLS) throw new Error(`a chunk has ${CHUNK_CELLS} cells, got ${p}`);
    this.data[i] = n ? cells : null;
    this.filled[i] = n;
    this.versions[i] = version;
    return true;
  }

  get(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inside(x, y, z)) return 0;
    const c = this.data[this.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)];
    return c === null ? 0 : c[cellIndex(x, y, z)];
  }

  /** Sets one cell and returns what was there before. Outside the world nothing happens. */
  set(x, y, z, cell) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (!this.inside(x, y, z)) return 0;
    const i = this.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS), k = cellIndex(x, y, z);
    let c = this.data[i];
    const old = c === null ? 0 : c[k];
    if (old === cell) return old;
    if (c === null) c = this.data[i] = new Uint16Array(CHUNK_CELLS);
    c[k] = cell;
    if (old === 0) this.filled[i]++;
    else if (cell === 0 && --this.filled[i] === 0) this.data[i] = null;
    this.versions[i]++;
    this.dirty.add(i);
    return old;
  }

  solid(x, y, z) { return this.info.solid[this.get(x, y, z) & 1023] === 1; }

  /** True when this cell hides the faces next to it and stops light. */
  opaque(x, y, z) { const c = this.get(x, y, z); return this.info.opaque[c & 1023] === 1 && isFullShape(c); }

  /** Height of the first free cell above the highest solid one of a column, searching down from `from`. 0 when the column is empty. */
  top(x, z, from = this.size[1] - 1) {
    x = Math.floor(x); z = Math.floor(z);
    if (x < 0 || z < 0 || x >= this.size[0] || z >= this.size[2]) return 0;
    const solid = this.info.solid, column = (x & CHUNK_MASK) | ((z & CHUNK_MASK) << 5);
    for (let y = Math.min(Math.floor(from), this.size[1] - 1); y >= 0;) {
      const c = this.data[this.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)], floor = y & ~CHUNK_MASK;
      if (c !== null) for (let k = y; k >= floor; k--) if (solid[c[column | ((k & CHUNK_MASK) << 10)] & 1023]) return k + 1;
      y = floor - 1;
    }
    return 0;
  }

  /**
   * First solid thing along a ray, exact for every shape. d need not have unit length; t is in metres.
   * A ray that starts inside something solid hits it at t = 0, with the normal pointing back along the ray.
   */
  raycast(o, d, max, opts) {
    const len = Math.hypot(d[0], d[1], d[2]);
    if (!(len > 0) || !(max >= 0) || !Number.isFinite(o[0] + o[1] + o[2] + len)) return null;
    const dx = d[0] / len, dy = d[1] / len, dz = d[2] / len, [sx, sy, sz] = this.size;
    // Skip the empty space in front of the world, so rays from far outside stay cheap.
    let t = 0, far = max;
    for (let a = 0; a < 3; a++) {
      const v = a === 0 ? dx : a === 1 ? dy : dz, s = this.size[a];
      if (v === 0) { if (o[a] < 0 || o[a] >= s) return null; continue; }
      const t0 = -o[a] / v, t1 = (s - o[a]) / v;
      t = Math.max(t, Math.min(t0, t1)); far = Math.min(far, Math.max(t0, t1));
    }
    if (t > far) return null;
    const start = (p, v, s) => Math.max(0, Math.min(s - 1, Math.floor(p + v * t + (t > 0 ? v * 1e-9 : 0))));
    let x = start(o[0], dx, sx), y = start(o[1], dy, sy), z = start(o[2], dz, sz);
    const ix = dx > 0 ? 1 : -1, iy = dy > 0 ? 1 : -1, iz = dz > 0 ? 1 : -1;
    const ex = dx === 0 ? Infinity : Math.abs(1 / dx), ey = dy === 0 ? Infinity : Math.abs(1 / dy), ez = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tx = dx === 0 ? Infinity : (x + (dx > 0 ? 1 : 0) - o[0]) / dx, ty = dy === 0 ? Infinity : (y + (dy > 0 ? 1 : 0) - o[1]) / dy, tz = dz === 0 ? Infinity : (z + (dz > 0 ? 1 : 0) - o[2]) / dz;
    const liquids = opts?.liquids === true, solid = this.info.solid, liquid = this.info.liquid;
    while (t <= far) {
      const cell = this.data[this.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)]?.[cellIndex(x, y, z)] ?? 0;
      if (cell !== 0 && (solid[cell & 1023] === 1 || (liquids && liquid[cell & 1023] === 1))) {
        const hit = hitCell(cell, o[0] - x, o[1] - y, o[2] - z, dx, dy, dz, max);
        if (hit) return { x, y, z, nx: hit.nx, ny: hit.ny, nz: hit.nz, cell, t: hit.t };
      }
      if (tx <= ty && tx <= tz) { t = tx; tx += ex; x += ix; if (x < 0 || x >= sx) return null; }
      else if (ty <= tz) { t = ty; ty += ey; y += iy; if (y < 0 || y >= sy) return null; }
      else { t = tz; tz += ez; z += iz; if (z < 0 || z >= sz) return null; }
    }
    return null;
  }
}

/** Nearest hit of a ray with the boxes of one cell, origin in cell space. */
function hitCell(cell, ox, oy, oz, dx, dy, dz, max) {
  let best = null;
  for (const b of cellBoxes(cell)) {
    let near = -Infinity, far = Infinity, axis = 0;
    for (let a = 0; a < 3; a++) {
      const p = a === 0 ? ox : a === 1 ? oy : oz, v = a === 0 ? dx : a === 1 ? dy : dz;
      if (v === 0) { if (p < b[a] || p > b[a + 3]) { near = Infinity; break; } continue; }
      const t0 = (b[a] - p) / v, t1 = (b[a + 3] - p) / v, lo = Math.min(t0, t1);
      if (lo > near) { near = lo; axis = a; }
      far = Math.min(far, Math.max(t0, t1));
    }
    if (near > far || far < 0 || near > max || (best && Math.max(near, 0) >= best.t)) continue;
    if (near < 0) axis = Math.abs(dx) > Math.abs(dy) ? (Math.abs(dx) > Math.abs(dz) ? 0 : 2) : (Math.abs(dy) > Math.abs(dz) ? 1 : 2);
    best = { t: Math.max(near, 0), nx: axis === 0 ? -Math.sign(dx) : 0, ny: axis === 1 ? -Math.sign(dy) : 0, nz: axis === 2 ? -Math.sign(dz) : 0 };
  }
  return best;
}
