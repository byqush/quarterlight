// Light that is seen spreading. When a lamp is lit its light runs outwards: a bright crest, and the calm light behind it.
//
// The volume holds one value per cell, and that value is what everybody sees and what sample() reads. A wave only decides *when* a cell gets its
// new value. So nothing can go wrong for good: every cell a wave holds back ends with exactly the light it was given last.
//
//   begin()   before new light is written: remembers how the cells looked and sorts those that become brighter by their distance to the lamps
//   settle()  after any light was written, by whoever: cells that still wait take the newer light as their goal. Light that is taken away is gone at once
//   step()    once per frame: moves the fronts on and writes only the cells they pass
//
// A cell belongs to one wave at most. All memory is made when a wave of its size is needed for the first time and used again afterwards.
import { CHUNK_CELLS } from '../../shared/constants.js';

export const WAVE = {
  most: 12,                                // boxes that may spread at once; beyond that light simply appears
  speed: 31,                               // cells per second: the 15 cells a lamp can reach take half a second
};
const FINE = 4;                            // steps of distance per cell
const RINGS = 72;                          // 18 cells; whatever changes even farther away changes with the last ring
const LAMPS = 24;                          // more lamps than this are thinned out: only the moment of arrival depends on it
const NONE = 0xffff, SKIP = 255, HELD = 254;

// What a cell looks like after the front has passed it by so many cells: how much of the new light it shows. Above 1 is the crest.
const BEHIND = [0, 0.55, 1.1, 1.9, 2.9, 4.1, 5.4];
const SHOWN = [0.5, 1.35, 1.95, 1.7, 1.4, 1.17, 1];
const STAGES = BEHIND.length, LAST = STAGES - 1;
const FAR = 0.05;                          // the crest grows a little with every cell it has run, so that one still sees it when the light behind it is faint

const rings = new Uint8Array(CHUNK_CELLS), looks = new Uint16Array(CHUNK_CELLS), places = new Uint32Array(CHUNK_CELLS);      // scratch of begin()
const lx = new Int32Array(LAMPS), ly = new Int32Array(LAMPS), lz = new Int32Array(LAMPS);
const ROOTS = Uint8Array.from({ length: (RINGS / FINE) ** 2 }, (_, i) => Math.min(RINGS - 1, Math.floor(Math.sqrt(i) * FINE)));     // squared distance in cells -> ring

/** One cell between how it looked and what it becomes. part: 256 is the new light itself. A channel that loses light loses it at once. */
function mix(base, goal, part) {
  const r = goal >> 11, g = goal >> 5 & 63, b = goal & 31, r0 = base >> 11, g0 = base >> 5 & 63, b0 = base & 31;
  let x = r > r0 ? r0 + ((r - r0) * part >> 8) : r, y = g > g0 ? g0 + ((g - g0) * part >> 8) : g, z = b > b0 ? b0 + ((b - b0) * part >> 8) : b;
  if (x > 31) x = 31;
  if (y > 63) y = 63;
  if (z > 31) z = 31;
  return x << 11 | y << 5 | z;
}
/** The darker one of two colours, channel by channel. */
const darker = (a, b) => Math.min(a & 0xf800, b & 0xf800) | Math.min(a & 0x7e0, b & 0x7e0) | Math.min(a & 31, b & 31);
const brighter = (a, b) => (a & 0xf800) > (b & 0xf800) || (a & 0x7e0) > (b & 0x7e0) || (a & 31) > (b & 31);

/** At most LAMPS of them, spread evenly: a brush full of neon must not cost more than a few lamps. */
function thin(lamps) {
  for (let grid = 2; lamps.length > LAMPS; grid *= 2) {
    const seen = new Set();
    lamps = lamps.filter(l => { const key = `${Math.floor(l.x / grid)} ${Math.floor(l.y / grid)} ${Math.floor(l.z / grid)}`; return !seen.has(key) && seen.add(key); });
  }
  return lamps;
}

class Slot {
  constructor() {
    this.on = false;
    this.box = new Int32Array(6);
    this.span = new Int32Array(6);         // the smallest box around the lamps of this wave
    this.chunks = new Int32Array(8);       // the chunks this box touches, by corner
    this.starts = new Uint16Array(RINGS + 1);
    this.passed = new Uint16Array(STAGES); // how many cells each stage has dealt with
    this.at = new Uint16Array(CHUNK_CELLS);         // cell of the box -> its place in the three lists below, or NONE
    this.place = new Uint32Array(CHUNK_CELLS);      // corner << 15 | cell in the chunk, nearest to a lamp first
    this.goal = new Uint16Array(CHUNK_CELLS);
    this.base = new Uint16Array(CHUNK_CELLS);
    this.count = 0; this.last = 0; this.since = -1; this.run = 0;
  }
}

export class Waves {
  constructor() { this.slots = []; this.running = 0; this.world = null; this.rgb = null; this.arrays = new Array(8).fill(null); }

  /** rgb: the arrays of the volume, one per chunk or null. They are read and written in place. */
  enter(world, rgb) { this.stop(); this.world = world; this.rgb = rgb; }
  leave() { this.stop(); this.world = this.rgb = null; this.arrays.fill(null); }
  stop() { for (const s of this.slots) s.on = false; this.running = 0; }

  #free() {
    for (const s of this.slots) if (!s.on) return s;
    if (this.slots.length >= WAVE.most) return null;
    this.slots.push(new Slot());
    return this.slots[this.slots.length - 1];
  }

  /** The arrays of the chunks a wave touches, as they are now: a chunk that was sent anew has a new one. */
  #open(s) { for (let c = 0; c < 8; c++) this.arrays[c] = s.chunks[c] < 0 ? null : this.rgb[s.chunks[c]]; }

  /**
   * light: { rgb } of the box x0..x1-1, y0..y1-1, z0..z1-1, at most 32 cells per edge, which the caller is about to write.
   * lamps: [{ x, y, z }] that were just lit. False when nothing here becomes brighter or too many waves are running: then the light just appears.
   */
  begin(x0, y0, z0, x1, y1, z1, light, lamps) {
    const s = this.#free();
    if (!s || !lamps.length) return false;
    const { world, rgb } = this, w = x1 - x0, d = z1 - z0, h = y1 - y0, cx = x0 >> 5, cy = y0 >> 5, cz = z0 >> 5, near = thin(lamps), n = near.length;
    for (let l = 0; l < n; l++) { lx[l] = near[l].x; ly[l] = near[l].y; lz[l] = near[l].z; }
    for (let c = 0; c < 8; c++) { const i = cx + (c & 1), j = cy + (c >> 2), k = cz + (c >> 1 & 1); s.chunks[c] = world.hasChunk(i, j, k) ? world.chunkIndex(i, j, k) : -1; }
    this.#open(s);
    rings.fill(SKIP);
    this.#claim(x0, y0, z0, x1, y1, z1);
    s.starts.fill(0);
    const { starts, at, place, goal, base } = s, { arrays } = this, fresh = light.rgb;
    let count = 0, last = 0;
    for (let y = y0, o = 0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1;) {
      // one row inside one chunk
      const c = (x >> 5) - cx | (z >> 5) - cz << 1 | (y >> 5) - cy << 2, a = arrays[c], end = Math.min(x1, (x | 31) + 1);
      let i = x & 31 | (z & 31) << 5 | (y & 31) << 10;
      for (; x < end; x++, o++, i++) {
        const next = fresh[o], old = a === null ? 0 : a[i];
        if (next === old || next === 0 || rings[o] === HELD || !brighter(next, old)) { rings[o] = SKIP; continue; }
        let far = 1 << 29;
        for (let l = 0; l < n; l++) { const dx = lx[l] - x, dy = ly[l] - y, dz = lz[l] - z, q = dx * dx + dy * dy + dz * dz; if (q < far) far = q; }
        const ring = far < ROOTS.length ? ROOTS[far] : RINGS - 1;
        rings[o] = ring; looks[o] = old; places[o] = c << 15 | i;
        starts[ring + 1]++;
        count++;
        if (ring > last) last = ring;
      }
    }
    if (!count) return false;
    for (let r = 0; r < RINGS; r++) s.starts[r + 1] += s.starts[r];
    for (let o = 0, cells = w * d * h; o < cells; o++) {
      if (rings[o] === SKIP) { at[o] = NONE; continue; }
      const k = starts[rings[o]]++;
      at[o] = k; place[k] = places[o]; goal[k] = light.rgb[o]; base[k] = looks[o];
    }
    for (let r = RINGS; r > 0; r--) starts[r] = starts[r - 1];       // filling moved every start to the next one
    starts[0] = 0;
    s.box[0] = x0; s.box[1] = y0; s.box[2] = z0; s.box[3] = x1; s.box[4] = y1; s.box[5] = z1;
    const { span } = s, [first] = near;
    span[0] = first.x; span[1] = first.y; span[2] = first.z; span[3] = first.x + 1; span[4] = first.y + 1; span[5] = first.z + 1;
    for (const l of near) {
      span[0] = Math.min(span[0], l.x); span[1] = Math.min(span[1], l.y); span[2] = Math.min(span[2], l.z);
      span[3] = Math.max(span[3], l.x + 1); span[4] = Math.max(span[4], l.y + 1); span[5] = Math.max(span[5], l.z + 1);
    }
    s.passed.fill(0);
    s.count = count; s.last = last; s.since = -1; s.run = 0; s.on = true;
    this.running++;
    return true;
  }

  /** Marks the cells of a box that another wave still holds: they stay with it. */
  #claim(x0, y0, z0, x1, y1, z1) {
    const w = x1 - x0, d = z1 - z0;
    for (const s of this.slots) {
      if (!s.on) continue;
      const { box, at } = s, sw = box[3] - box[0], sd = box[5] - box[2], from = s.passed[LAST];
      const ax = Math.max(x0, box[0]), bx = Math.min(x1, box[3]), ay = Math.max(y0, box[1]), by = Math.min(y1, box[4]), az = Math.max(z0, box[2]), bz = Math.min(z1, box[5]);
      for (let y = ay; y < by; y++) for (let z = az; z < bz; z++) {
        let i = ax - box[0] + (z - box[2] + (y - box[1]) * sd) * sw, o = ax - x0 + (z - z0 + (y - y0) * d) * w;
        for (let x = ax; x < bx; x++, i++, o++) { const k = at[i]; if (k !== NONE && k >= from) rings[o] = HELD; }
      }
    }
  }

  /** New light has just been written into this region. True when a wave holds some of it back, so that the arrays differ from what the caller wrote. */
  settle(x0, y0, z0, x1, y1, z1) {
    if (this.running === 0) return false;
    let held = false;
    for (const s of this.slots) {
      if (!s.on) continue;
      const { box, at, place, goal, base, passed } = s, sw = box[3] - box[0], sd = box[5] - box[2], from = passed[LAST];
      const ax = Math.max(x0, box[0]), bx = Math.min(x1, box[3]), ay = Math.max(y0, box[1]), by = Math.min(y1, box[4]), az = Math.max(z0, box[2]), bz = Math.min(z1, box[5]);
      if (ax >= bx || ay >= by || az >= bz) continue;
      this.#open(s);
      for (let y = ay; y < by; y++) for (let z = az; z < bz; z++) {
        let i = ax - box[0] + (z - box[2] + (y - box[1]) * sd) * sw;
        for (let x = ax; x < bx; x++, i++) {
          const k = at[i];
          if (k === NONE || k < from) continue;
          const p = place[k], a = this.arrays[p >> 15], next = a === null ? 0 : a[p & 32767];
          goal[k] = next;
          base[k] = darker(base[k], next);
          if (a === null) continue;
          let stage = LAST - 1;
          while (stage >= 0 && k >= passed[stage]) stage--;
          a[p & 32767] = stage < 0 ? base[k] : mix(base[k], next, this.#part(s, stage));
          held = true;
        }
      }
    }
    return held;
  }

  /** How strongly a stage shows the new light, in 256ths. */
  #part(s, stage) { const v = SHOWN[stage]; return (v > 1 ? 1 + (v - 1) * (1 + s.run * FAR) : v) * 256 | 0; }

  /** now: performance.now(). send(x0, y0, z0, x1, y1, z1) is told which part of the volume has changed. */
  step(now, send) {
    if (this.running === 0) return;
    for (let n = 0; n < this.slots.length; n++) {
      const s = this.slots[n];
      if (!s.on) continue;
      if (s.since < 0) s.since = now;
      const run = Math.max(0, now - s.since) / 1000 * WAVE.speed, { passed, starts, box, span } = s;
      s.run = Math.min(run, RINGS / FINE);
      this.#open(s);
      let done = passed[LAST], wrote = false;
      for (let stage = LAST; stage >= 0; stage--) {
        const ring = Math.floor((run - BEHIND[stage]) * FINE), end = ring < 0 ? 0 : ring >= s.last ? s.count : starts[ring + 1], from = Math.max(passed[stage], done);
        if (end > from) { this.#paint(s, from, end, stage === LAST ? 256 : this.#part(s, stage)); wrote = true; }
        if (end > passed[stage]) passed[stage] = end;
        done = passed[stage];
      }
      if (wrote) {
        const r = passed[0] < s.count ? Math.ceil(run) + 1 : 1 << 28;      // the last ring holds everything that lies beyond it
        send(Math.max(box[0], span[0] - r), Math.max(box[1], span[1] - r), Math.max(box[2], span[2] - r), Math.min(box[3], span[3] + r), Math.min(box[4], span[4] + r), Math.min(box[5], span[5] + r));
      }
      if (passed[LAST] >= s.count) { s.on = false; this.running--; }
    }
  }

  #paint(s, from, end, part) {
    const { place, goal, base } = s, { arrays } = this;
    if (part === 256) { for (let k = from; k < end; k++) { const p = place[k], a = arrays[p >> 15]; if (a !== null) a[p & 32767] = goal[k]; } return; }
    for (let k = from; k < end; k++) { const p = place[k], a = arrays[p >> 15]; if (a !== null) a[p & 32767] = mix(base[k], goal[k], part); }
  }
}
