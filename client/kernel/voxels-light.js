// Light in the world, computed for one box at a time and independent of every other box, so any worker can do any part.
// Coloured lamps and the open sky flood outwards through everything that is not an opaque full cube. The flood decides where light can go;
// how strong it is there follows the straight distance to its source, so pools of light are round and not diamond shaped.
import { CHUNK, CHUNK_BITS, CHUNK_MASK } from '../../shared/constants.js';
import { isFullShape } from '../../shared/cells.js';
import { cellIndex } from '../../shared/voxel.js';

export const REACH = 15;                       // cells that light travels

// Scratch space: a padded cube of 64 cells per edge. index = x | z << 6 | y << 12, with one blocked cell all around the region.
const SIDE = 64, CELLS = SIDE * SIDE * SIDE, DX = 1, DZ = SIDE, DY = SIDE * SIDE;
const QUEUE = 1 << 19;
const WINDING = 0.6;                           // a path around corners counts at least this much of its length
const NOISE = 3;                               // improvements smaller than this (of 255) are not worth another visit
const ROOT = Float32Array.from({ length: REACH * REACH * 3 + 200 }, (_, i) => Math.sqrt(i));
const BLOCKED = 1, SHINES = 2;

let S = null;
const scratch = () => S ??= {
  blocked: new Uint8Array(CELLS), sky: new Uint8Array(CELLS), r: new Uint8Array(CELLS), g: new Uint8Array(CELLS), b: new Uint8Array(CELLS), lampLeft: false,
  // Sources: colour, how far they reach, place. number: the source that sits in a cell, plus one.
  number: new Int32Array(CELLS), sr: new Uint8Array(CELLS), sg: new Uint8Array(CELLS), sb: new Uint8Array(CELLS), at: new Int32Array(CELLS),
  cell: new Int32Array(QUEUE), from: new Int32Array(QUEUE), cell2: new Int32Array(QUEUE), from2: new Int32Array(QUEUE),
  own: new Int16Array(SIDE * SIDE), rowTop: new Int16Array(SIDE),
};

// What light needs to know about a cell, by its complete value, shape included: one look instead of three. Made once per block table.
const kinds = new WeakMap();
function kindsOf(info) {
  let k = kinds.get(info);
  if (!k) {
    kinds.set(info, k = new Uint8Array(65536));
    for (let v = 1; v < 65536; v++) { const n = v & 1023; k[v] = (info.opaque[n] === 1 && isFullShape(v) ? BLOCKED : 0) | (info.light[n * 3] | info.light[n * 3 + 1] | info.light[n * 3 + 2] ? SHINES : 0); }
  }
  return k;
}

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
    const { world, top } = this, w = world.size[0], x0 = cx * CHUNK, z0 = cz * CHUNK, y0 = cy * CHUNK, y1 = y0 + CHUNK, c = world.getChunk(cx, cy, cz), kind = kindsOf(world.info);
    let changed = false;
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const i = x + x0 + (z + z0) * w, old = top[i];
      if (old > y1) continue;                                                // something higher already covers this column
      let now = y0;
      if (c !== null) for (let k = x | (z << 5) | (31 << 10), y = y1; k >= 0; k -= 1024, y--) if ((kind[c[k]] & BLOCKED) !== 0) { now = y; break; }
      // Nothing in here: what was known about the chunks below still holds, unless the highest cube used to be in this one.
      if (now === y0) now = old <= y0 ? old : this.scan(x + x0, z + z0, y0 - 1);
      if (now !== old) { top[i] = now; changed = true; }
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
  const s = scratch(), { info, size, data } = world, { light } = info, { blocked, number } = s, kind = kindsOf(info);
  const ax = Math.max(0, x0 - REACH), ay = Math.max(0, y0 - REACH), az = Math.max(0, z0 - REACH);
  const bx = Math.min(size[0], x1 + REACH), by = Math.min(size[1], y1 + REACH), bz = Math.min(size[2], z1 + REACH);
  if (lamps.size === 0 && openAir(world, sky, x0, y0, z0, x1, y1, z1)) return null;
  // Offsets from world to scratch coordinates.
  const ox = 1 - ax, oy = 1 - ay, oz = 1 - az;
  let sources = 0;

  const addSource = (i, r, g, b) => {
    let k = number[i] - 1;
    if (k < 0) { k = sources++; number[i] = k + 1; s.at[k] = i; s.sr[k] = r; s.sg[k] = g; s.sb[k] = b; return; }
    s.sr[k] = Math.max(s.sr[k], r); s.sg[k] = Math.max(s.sg[k], g); s.sb[k] = Math.max(s.sb[k], b);
  };
  /** Distance in cells from a position to the box that was asked for. */
  const away = (x, y, z) => Math.hypot(Math.max(x0 - x, 0, x - x1 + 1), Math.max(y0 - y, 0, y - y1 + 1), Math.max(z0 - z, 0, z - z1 + 1));

  blocked.fill(1);
  for (let y = ay; y < by; y++) for (let z = az; z < bz; z++) {
    const row = ox + ((z + oz) << 6) + ((y + oy) << 12);
    for (let x = ax; x < bx;) {
      const end = Math.min(bx, (x & ~CHUNK_MASK) + CHUNK), c = data[world.chunkIndex(x >> CHUNK_BITS, y >> CHUNK_BITS, z >> CHUNK_BITS)];
      if (c === null) { blocked.fill(0, row + x, row + end); x = end; continue; }
      let any = 0;
      const k0 = cellIndex(x, y, z) - x;
      for (let k = k0 + x, o = row + x, stop = row + end; o < stop; k++, o++) { const q = kind[c[k]]; any |= q; blocked[o] = q & BLOCKED; }
      if ((any & SHINES) !== 0) for (let i = x; i < end; i++) {
        const v = c[k0 + i];
        if ((kind[v] & SHINES) === 0) continue;
        const n = (v & 1023) * 3, r = light[n], g = light[n + 1], b = light[n + 2];
        if (away(i, y, z) < Math.max(r, g, b)) addSource(row + i, r, g, b);
      }
      x = end;
    }
  }
  for (const l of lamps.values()) {
    if (l.x >= ax && l.y >= ay && l.z >= az && l.x < bx && l.y < by && l.z < bz && away(l.x, l.y, l.z) < Math.max(l.r, l.g, l.b)) {
      addSource((l.x + ox) | ((l.z + oz) << 6) | ((l.y + oy) << 12), l.r, l.g, l.b);
    }
  }
  // The box in scratch coordinates: what lies further from it than light still goes is left alone.
  const box = [x0 + ox, y0 + oy, z0 + oz, x1 + ox - 1, y1 + oy - 1, z1 + oz - 1], room = lookInside(s, sky.top, size[0], box, ox, oy, oz);
  if (s.lampLeft) { s.r.fill(0); s.g.fill(0); s.b.fill(0); s.lampLeft = false; }
  if (sources && room !== SHUT) { floodLamps(s, sources, box); s.lampLeft = true; }
  for (let i = 0; i < sources; i++) number[s.at[i]] = 0;                     // leave the scratch clean for the next box
  if (room === SHADED) floodSky(s, sky.top, size[0], ax, ay, az, bx - ax, by - ay, bz - az, box);
  return pack(s, room === SHADED, box[0], box[1], box[2], x1 - x0, y1 - y0, z1 - z0);
}

/** True when there is nothing at all around the box and above it. Half of the chunks of most worlds are like that. */
function openAir(world, sky, x0, y0, z0, x1, y1, z1) {
  for (let y = y0 - REACH >> CHUNK_BITS; y <= y1 + REACH - 1 >> CHUNK_BITS; y++) for (let z = z0 - REACH >> CHUNK_BITS; z <= z1 + REACH - 1 >> CHUNK_BITS; z++) {
    for (let x = x0 - REACH >> CHUNK_BITS; x <= x1 + REACH - 1 >> CHUNK_BITS; x++) if (world.getChunk(x, y, z) !== null) return false;
  }
  for (let z = z0; z < z1; z++) for (let x = x0, i = x0 + z * world.size[0]; x < x1; x++, i++) if (sky.top[i] > y0) return false;
  return true;
}

const SHUT = 0, OPEN = 1, SHADED = 2;
/** SHUT: there is no free cell in the box. OPEN: all free cells stand under the sky. SHADED: some do not. */
function lookInside({ blocked }, top, width, [x0, y0, z0, x1, y1, z1], ox, oy, oz) {
  let free = false;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const own = top[x - ox + (z - oz) * width] + oy, column = x | (z << 6);
    for (let y = Math.min(own - 1, y1); y >= y0; y--) if (blocked[column | (y << 12)] === 0) return SHADED;
    free ||= own <= y1;
  }
  return free ? OPEN : SHUT;
}

function floodLamps(s, count, [x0, y0, z0, x1, y1, z1]) {
  const { blocked, r: R, g: G, b: B, sr, sg, sb, at } = s;
  let cell = s.cell, from = s.from, cell2 = s.cell2, from2 = s.from2, n = count;
  for (let i = 0; i < n; i++) {
    const c = cell[i] = at[i];
    from[i] = i;
    if (blocked[c] === 0) { R[c] = Math.max(R[c], sr[i] * 17); G[c] = Math.max(G[c], sg[i] * 17); B[c] = Math.max(B[c], sb[i] * 17); }
  }
  for (let path = 1; n > 0; path++) {
    let m = 0;
    const least = path * WINDING;
    for (let i = 0; i < n; i++) {
      const c = cell[i], k = from[i], src = at[k], cr = sr[k], cg = sg[k], cb = sb[k], reach = cr > cg ? (cr > cb ? cr : cb) : (cg > cb ? cg : cb);
      const x = c & 63, z = (c >> 6) & 63, y = c >> 12;
      // From here into the box is still a way to go. Whoever cannot make it is not followed any further.
      const way = (x < x0 ? x0 - x : x > x1 ? x - x1 : 0) + (y < y0 ? y0 - y : y > y1 ? y - y1 : 0) + (z < z0 ? z0 - z : z > z1 ? z - z1 : 0);
      if (way > 0 && (path - 1 + way) * WINDING >= reach) continue;
      const dx = x - (src & 63), dz = z - ((src >> 6) & 63), dy = y - (src >> 12), near = dx * dx + dy * dy + dz * dz + 1, scale = 17 / reach;
      if (path > 1) {
        // Another lamp has brightened this cell in the meantime and shines further than this one does: it will win behind it as well.
        const own = ROOT[near - 1], v = 17 - (own > least - WINDING ? own : least - WINDING) * scale;
        if (cr * v + NOISE < R[c] && cg * v + NOISE < G[c] && cb * v + NOISE < B[c]) continue;
      }
      for (let d = 0; d < 6; d++) {
        let t, far;
        if (d === 0) { t = c + DX; far = near + 2 * dx; } else if (d === 1) { t = c - DX; far = near - 2 * dx; }
        else if (d === 2) { t = c + DZ; far = near + 2 * dz; } else if (d === 3) { t = c - DZ; far = near - 2 * dz; }
        else if (d === 4) { t = c + DY; far = near + 2 * dy; } else { t = c - DY; far = near - 2 * dy; }
        if (blocked[t] !== 0) continue;
        far = ROOT[far];
        const w = 17 - (far > least ? far : least) * scale;
        if (w <= 0) continue;
        const r = cr * w, g = cg * w, b = cb * w;
        if (r <= R[t] + NOISE && g <= G[t] + NOISE && b <= B[t] + NOISE) continue;
        if (r > R[t]) R[t] = r;
        if (g > G[t]) G[t] = g;
        if (b > B[t]) B[t] = b;
        if (m < QUEUE) { cell2[m] = t; from2[m++] = k; }
      }
    }
    [cell, cell2] = [cell2, cell]; [from, from2] = [from2, from];
    n = m;
  }
}

function floodSky(s, top, width, ax, ay, az, nx, ny, nz, [x0, y0, z0, x1, y1, z1]) {
  const { blocked, sky, own, rowTop } = s;
  let cell = s.cell, from = s.from, cell2 = s.cell2, from2 = s.from2, n = 0;
  sky.fill(0);
  for (let z = 0; z < nz; z++) {
    let high = 0;
    for (let x = 0; x < nx; x++) { const h = own[x | (z << 6)] = Math.max(0, Math.min(ny, top[x + ax + (z + az) * width] - ay)); if (h > high) high = h; }
    rowTop[z] = high;
  }
  // Open air, row by row as it lies in memory.
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    const row = 1 | ((z + 1) << 6) | ((y + 1) << 12);
    if (y >= rowTop[z]) { sky.fill(255, row, row + nx); continue; }
    for (let x = 0, o = z << 6; x < nx; x++, o++) if (y >= own[o]) sky[row + x] = 255;
  }
  // Cells that look sideways into a covered one are where the sky enters.
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const o = x | (z << 6), low = own[o];
    let high = low;
    if (x > 0 && own[o - 1] > high) high = own[o - 1];
    if (x < nx - 1 && own[o + 1] > high) high = own[o + 1];
    if (z > 0 && own[o - 64] > high) high = own[o - 64];
    if (z < nz - 1 && own[o + 64] > high) high = own[o + 64];
    for (let y = low; y < high; y++) cell[n] = from[n++] = (x + 1) | ((z + 1) << 6) | ((y + 1) << 12);
  }
  const scale = 255 / REACH;
  for (let path = 1; n > 0; path++) {
    let m = 0;
    const least = path * WINDING;
    for (let i = 0; i < n; i++) {
      const c = cell[i], src = from[i], x = c & 63, z = (c >> 6) & 63, y = c >> 12;
      const way = (x < x0 ? x0 - x : x > x1 ? x - x1 : 0) + (y < y0 ? y0 - y : y > y1 ? y - y1 : 0) + (z < z0 ? z0 - z : z > z1 ? z - z1 : 0);
      if (way > 0 && (path - 1 + way) * WINDING >= REACH) continue;
      const dx = x - (src & 63), dz = z - ((src >> 6) & 63), dy = y - (src >> 12), near = dx * dx + dy * dy + dz * dz + 1;
      for (let d = 0; d < 6; d++) {
        let t, far;
        if (d === 0) { t = c + DX; far = near + 2 * dx; } else if (d === 1) { t = c - DX; far = near - 2 * dx; }
        else if (d === 2) { t = c + DZ; far = near + 2 * dz; } else if (d === 3) { t = c - DZ; far = near - 2 * dz; }
        else if (d === 4) { t = c + DY; far = near + 2 * dy; } else { t = c - DY; far = near - 2 * dy; }
        if (blocked[t] !== 0 || sky[t] === 255) continue;
        far = ROOT[far];
        const v = 255 - (far > least ? far : least) * scale;
        if (v <= sky[t] + NOISE) continue;
        sky[t] = v;
        if (m < QUEUE) { cell2[m] = t; from2[m++] = src; }
      }
    }
    [cell, cell2] = [cell2, cell]; [from, from2] = [from2, from];
    n = m;
  }
}

// 0..255 in five and in six bits.
const FIVE = Uint8Array.from({ length: 256 }, (_, v) => (v * 31 + 127) / 255 | 0), SIX = Uint8Array.from({ length: 256 }, (_, v) => (v * 63 + 127) / 255 | 0);

/** shaded: false when every free cell of the box stands under the open sky. */
function pack(s, shaded, x0, y0, z0, w, h, d) {
  const { blocked, sky, r, g, b, lampLeft } = s, count = w * h * d, rgb = new Uint16Array(count), sd = new Uint8Array(count * 2);
  let o = 0, any = 0;
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
    let i = x0 | ((z + z0) << 6) | ((y + y0) << 12);
    for (let x = 0; x < w; x++, i++, o++) {
      if (blocked[i] !== 0) { sd[o * 2] = 255; any = 1; continue; }
      if (lampLeft) any |= rgb[o] = FIVE[r[i]] << 11 | SIX[g[i]] << 5 | FIVE[b[i]];
      if (shaded) any |= sd[o * 2 + 1] = 255 - sky[i];
    }
  }
  return any ? { rgb, sd } : null;
}
