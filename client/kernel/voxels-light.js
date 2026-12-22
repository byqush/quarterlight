// Light in the world, computed for one box at a time and independent of every other box, so any worker can do any part.
// Coloured lamps and the open sky flood outwards through everything that is not an opaque full cube. The flood decides where light can go;
// how strong it is there follows the straight distance to its source, so pools of light are round and not diamond shaped.
import { CHUNK, CHUNK_BITS, CHUNK_MASK } from '../../shared/constants.js';
import { isFullShape } from '../../shared/cells.js';
import { cellIndex } from '../../shared/voxel.js';

export const REACH = 15;                       // cells that light travels

// Scratch space: a padded cube of 64 cells per edge. index = x | z << 6 | y << 12, with one blocked cell all around the region.
const SIDE = 64, CELLS = SIDE * SIDE * SIDE, DX = 1, DZ = SIDE, DY = SIDE * SIDE;
const STEPS = [DX, -DX, DZ, -DZ, DY, -DY];
const QUEUE = 1 << 19;
const WINDING = 0.6;                           // a path around corners counts at least this much of its length
const NOISE = 3;                               // improvements smaller than this (of 255) are not worth another visit
const ROOT = Float32Array.from({ length: REACH * REACH * 3 + 200 }, (_, i) => Math.sqrt(i));

let S = null;
const scratch = () => S ??= {
  blocked: new Uint8Array(CELLS), sky: new Uint8Array(CELLS), r: new Uint8Array(CELLS), g: new Uint8Array(CELLS), b: new Uint8Array(CELLS),
  er: new Uint8Array(CELLS), eg: new Uint8Array(CELLS), eb: new Uint8Array(CELLS),
  cell: new Int32Array(QUEUE), from: new Int32Array(QUEUE), cell2: new Int32Array(QUEUE), from2: new Int32Array(QUEUE),
};

/** For every column the height above which nothing stops the sky. Lives next to a VoxelWorld, in the page and in each worker. */
export class SkyMap {
  constructor(world) {
    this.world = world;
    this.top = new Int16Array(world.size[0] * world.size[2]);
  }

  /** Reads a column from `from` downwards; returns the first free height above the highest opaque cube. */
  scan(x, z, from) {
    const { world } = this, opaque = world.info.opaque, column = (x & CHUNK_MASK) | ((z & CHUNK_MASK) << 5);
    for (let y = from; y >= 0;) {
      const c = world.data[world.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)], floor = y & ~CHUNK_MASK;
      if (c !== null) for (let k = y; k >= floor; k--) { const v = c[column | ((k & CHUNK_MASK) << 10)]; if (opaque[v & 1023] === 1 && isFullShape(v)) return k + 1; }
      y = floor - 1;
    }
    return 0;
  }

  /** After a whole chunk changed. Returns true when some column became taller or shorter. */
  chunk(cx, cy, cz) {
    const w = this.world.size[0], x0 = cx * CHUNK, z0 = cz * CHUNK, y0 = cy * CHUNK, y1 = y0 + CHUNK;
    let changed = false;
    for (let z = z0; z < z0 + CHUNK; z++) for (let x = x0; x < x0 + CHUNK; x++) {
      const i = x + z * w, old = this.top[i];
      if (old > y1) continue;                                                // something higher already covers this column
      const now = this.scan(x, z, y1 - 1);
      if (now !== old) { this.top[i] = now; changed = true; }
    }
    return changed;
  }

  /** After one cell changed. Returns the lowest height whose sky light may be different now, or y itself. */
  cell(x, y, z) {
    const i = x + z * this.world.size[0], old = this.top[i];
    if (y + 1 < old) return y;
    const now = this.scan(x, z, Math.max(old - 1, y));
    this.top[i] = now;
    return Math.min(y, now, old);
  }
}

/**
 * Light of the cells x0..x1-1, y0..y1-1, z0..z1-1 (at most 32 per edge).
 * lamps: extra sources, a Map id -> { x, y, z, r, g, b } in cells and 0..15.
 * Returns null when the box is plain open air under the sky, otherwise { rgb: Uint16Array (5-6-5 bits), sd: Uint8Array pairs [solid, darkness] },
 * ordered x, then z, then y. Solid cells carry zeros so that filtering can weigh them out again.
 */
export function lightBox(world, sky, lamps, x0, y0, z0, x1, y1, z1) {
  const s = scratch(), { info, size, data } = world, { opaque, light } = info, { blocked, er, eg, eb } = s;
  const ax = Math.max(0, x0 - REACH), ay = Math.max(0, y0 - REACH), az = Math.max(0, z0 - REACH);
  const bx = Math.min(size[0], x1 + REACH), by = Math.min(size[1], y1 + REACH), bz = Math.min(size[2], z1 + REACH);
  const nx = bx - ax, ny = by - ay, nz = bz - az;
  // Offsets from world to scratch coordinates.
  const ox = 1 - ax, oy = 1 - ay, oz = 1 - az;
  blocked.fill(1);
  s.sky.fill(0); s.r.fill(0); s.g.fill(0); s.b.fill(0);
  let sources = 0, solids = 0;

  const addSource = (i, r, g, b) => {
    if (er[i] || eg[i] || eb[i]) { er[i] = Math.max(er[i], r); eg[i] = Math.max(eg[i], g); eb[i] = Math.max(eb[i], b); return; }
    er[i] = r; eg[i] = g; eb[i] = b;
    s.cell[sources] = s.from[sources] = i;
    sources++;
  };
  /** Distance in cells from a position to the box that was asked for. */
  const away = (x, y, z) => Math.hypot(Math.max(x0 - x, 0, x - x1 + 1), Math.max(y0 - y, 0, y - y1 + 1), Math.max(z0 - z, 0, z - z1 + 1));

  for (let y = ay; y < by; y++) for (let z = az; z < bz; z++) {
    const row = ox + ((z + oz) << 6) + ((y + oy) << 12);
    for (let x = ax; x < bx;) {
      const end = Math.min(bx, (x & ~CHUNK_MASK) + CHUNK), c = data[world.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)];
      if (c === null) { blocked.fill(0, row + x, row + end); x = end; continue; }
      for (let k = cellIndex(x, y, z); x < end; x++, k++) {
        const v = c[k], n = v & 1023;
        if (opaque[n] === 1 && isFullShape(v)) solids++; else blocked[row + x] = 0;
        if (n !== 0) {
          const r = light[n * 3], g = light[n * 3 + 1], b = light[n * 3 + 2];
          if ((r | g | b) !== 0 && away(x, y, z) < Math.max(r, g, b)) addSource(row + x, r, g, b);
        }
      }
    }
  }
  for (const l of lamps.values()) {
    if (l.x >= ax && l.y >= ay && l.z >= az && l.x < bx && l.y < by && l.z < bz && away(l.x, l.y, l.z) < Math.max(l.r, l.g, l.b)) {
      addSource((l.x + ox) | ((l.z + oz) << 6) | ((l.y + oy) << 12), l.r, l.g, l.b);
    }
  }
  if (sources) floodLamps(s, sources);
  const shaded = floodSky(s, sky, size[0], ax, ay, az, nx, ny, nz);
  if (!solids && !sources && !shaded) return null;
  return pack(s, x0 + ox, y0 + oy, z0 + oz, x1 - x0, y1 - y0, z1 - z0);
}

/** Straight distance between two scratch indices, as a square. */
const apart = (a, b) => {
  const x = (a & 63) - (b & 63), z = ((a >> 6) & 63) - ((b >> 6) & 63), y = (a >> 12) - (b >> 12);
  return x * x + y * y + z * z;
};

function floodLamps(s, count) {
  const { blocked, r: R, g: G, b: B, er, eg, eb } = s;
  let cell = s.cell, from = s.from, cell2 = s.cell2, from2 = s.from2, n = count;
  for (let i = 0; i < n; i++) {
    const c = cell[i];
    if (blocked[c] === 0) { R[c] = Math.max(R[c], er[c] * 17); G[c] = Math.max(G[c], eg[c] * 17); B[c] = Math.max(B[c], eb[c] * 17); }
  }
  const seeds = cell.slice(0, count);
  for (let path = 1; n > 0; path++) {
    let m = 0;
    const least = path * WINDING;
    for (let i = 0; i < n; i++) {
      const c = cell[i], src = from[i], cr = er[src], cg = eg[src], cb = eb[src], reach = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
      for (let d = 0; d < 6; d++) {
        const t = c + STEPS[d];
        if (blocked[t] !== 0) continue;
        const far = ROOT[apart(t, src)], w = (1 - (far > least ? far : least) / reach) * 17;
        if (w <= 0) continue;
        const r = cr * w, g = cg * w, b = cb * w;
        if (r <= R[t] + NOISE && g <= G[t] + NOISE && b <= B[t] + NOISE) continue;
        if (r > R[t]) R[t] = r;
        if (g > G[t]) G[t] = g;
        if (b > B[t]) B[t] = b;
        if (m < QUEUE) { cell2[m] = t; from2[m++] = src; }
      }
    }
    [cell, cell2] = [cell2, cell]; [from, from2] = [from2, from];
    n = m;
  }
  for (let i = 0; i < count; i++) er[seeds[i]] = eg[seeds[i]] = eb[seeds[i]] = 0;   // leave the scratch clean for the next box
}

/** Returns true when any cell of the region is not fully open to the sky. */
function floodSky(s, map, width, ax, ay, az, nx, ny, nz) {
  const { blocked, sky } = s, top = map.top;
  let cell = s.cell, from = s.from, cell2 = s.cell2, from2 = s.from2, n = 0, shaded = false;
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const at = (x + ax) + (z + az) * width, own = Math.max(0, top[at] - ay), column = (x + 1) | ((z + 1) << 6);
    if (own > 0) shaded = true;
    for (let y = own; y < ny; y++) sky[column | ((y + 1) << 12)] = 255;
    // Cells of this column that look sideways into a covered one are where the sky enters.
    let high = own;
    if (x > 0) high = Math.max(high, top[at - 1] - ay);
    if (x < nx - 1) high = Math.max(high, top[at + 1] - ay);
    if (z > 0) high = Math.max(high, top[at - width] - ay);
    if (z < nz - 1) high = Math.max(high, top[at + width] - ay);
    for (let y = own; y < Math.min(high, ny); y++) { const i = column | ((y + 1) << 12); cell[n] = from[n++] = i; }
  }
  if (!shaded) return false;
  for (let path = 1; n > 0; path++) {
    let m = 0;
    const least = path * WINDING;
    for (let i = 0; i < n; i++) {
      const c = cell[i], src = from[i];
      for (let d = 0; d < 6; d++) {
        const t = c + STEPS[d];
        if (blocked[t] !== 0) continue;
        const far = ROOT[apart(t, src)], v = 255 * (1 - (far > least ? far : least) / REACH);
        if (v <= sky[t] + NOISE) continue;
        sky[t] = v;
        if (m < QUEUE) { cell2[m] = t; from2[m++] = src; }
      }
    }
    [cell, cell2] = [cell2, cell]; [from, from2] = [from2, from];
    n = m;
  }
  return true;
}

function pack(s, x0, y0, z0, w, h, d) {
  const { blocked, sky, r, g, b } = s, count = w * h * d, rgb = new Uint16Array(count), sd = new Uint8Array(count * 2);
  let o = 0, any = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
    let i = x0 | ((z + z0) << 6) | ((y + y0) << 12);
    for (let x = 0; x < w; x++, i++, o++) {
      if (blocked[i] !== 0) { sd[o * 2] = 255; any = 1; continue; }
      const c = ((r[i] * 31 + 127) / 255 | 0) << 11 | ((g[i] * 63 + 127) / 255 | 0) << 5 | ((b[i] * 31 + 127) / 255 | 0);
      rgb[o] = c;
      sd[o * 2 + 1] = 255 - sky[i];
      any |= c | (255 - sky[i]);
    }
  }
  return any ? { rgb, sd } : null;
}
