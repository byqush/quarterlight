// The rules of a Raising that the server and every browser must work out alike: how much one pour is, what is still missing, and when which layer rises.

export const REACH = 6;                  // metres from the body to the ghost at which one can pour
export const POUR_MS = 180;              // the server takes no two pours of one person closer together than this
export const LEAD_MS = 1600;             // between the last pour and the first layer: time for the news to reach everybody
const SHOW = [2600, 9000], STEP = [90, 340];      // ms of a whole finale and of one layer, at least and at most
export const FALL_MS = 1500;             // how long the light of the last layer takes to go out

/** Blocks of one pour. Small things take a few pours, large ones never more than about a quarter of an hour of one patient person. */
export const pourSize = total => Math.min(40, Math.max(1, Math.ceil(total / 240)));

const SHOULDER = 0.8, HEAD = 1.8;        // no block closes around a body: half its width and half a block, and its height
/** Does somebody whose feet are at p stand where this cell belongs? */
export const standsIn = (p, x, y, z) => Math.abs(p.x - x - 0.5) < SHOULDER && Math.abs(p.z - z - 0.5) < SHOULDER && y + 0.98 > p.y && y < p.y + HEAD;

/** Metres from a body (feet at x, y, z) to the box of a site; 0 inside. */
export function gapTo(at, size, x, y, z) {
  const dx = Math.max(at[0] - x, 0, x - at[0] - size[0]), dz = Math.max(at[2] - z, 0, z - at[2] - size[2]);
  const dy = Math.max(at[1] - (y + 1.8), 0, y - at[1] - size[1]);
  return Math.hypot(dx, dy, dz);
}

/** What of a blueprint stands already. Kept up to date cell by cell; nothing here ever looks at the whole world twice. */
export class Progress {
  /** get(x, y, z): the cell of the world. lacks(index): what somebody who knows better says about a cell, instead of get. */
  constructor(clip, at, get, lacks = null) {
    const [w, h, d] = clip.size, n = clip.cells.length;
    this.clip = clip; this.at = [...at];
    this.open = new Uint8Array(n);                    // 1: this cell is still missing
    this.layers = new Int32Array(h);                  // missing cells per layer
    this.total = this.left = 0;
    for (let y = 0, i = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++, i++) {
      const want = clip.cells[i];
      if (!want) continue;
      this.total++;
      if (get(at[0] + x, at[1] + y, at[2] + z) === want || (lacks && !lacks(i))) continue;
      this.open[i] = 1; this.layers[y]++; this.left++;
    }
  }
  /** A cell of the world has a new value. Returns 1 when it became right, -1 when it was right before, 0 when it does not matter here. */
  look(x, y, z, cell) {
    const [w, h, d] = this.clip.size, dx = x - this.at[0], dy = y - this.at[1], dz = z - this.at[2];
    if (dx < 0 || dy < 0 || dz < 0 || dx >= w || dy >= h || dz >= d) return 0;
    const i = dx + w * (dz + d * dy), want = this.clip.cells[i], lacks = want !== 0 && cell !== want ? 1 : 0;
    if (!want || this.open[i] === lacks) return 0;
    this.open[i] = lacks;
    this.layers[dy] += lacks ? 1 : -1;
    this.left += lacks ? 1 : -1;
    return lacks ? -1 : 1;
  }
  /** The next missing cells as a flat edit list: lowest layer first, and within a layer those nearest to a point. free(x, y, z, cell) may hold a cell back. */
  next(count, near, free = null) {
    const { clip: { size: [w, h, d], cells }, at, open } = this, out = [];
    for (let y = 0; y < h && out.length < count * 4; y++) {
      if (!this.layers[y]) continue;
      // Only the nearest few are kept in order: a wide floor has thousands of cells, and many hands pour at once.
      const need = count - out.length / 4, best = [];
      for (let z = 0, i = y * w * d; z < d; z++) for (let x = 0; x < w; x++, i++) {
        if (!open[i]) continue;
        const far = (at[0] + x + 0.5 - near[0]) ** 2 + (at[2] + z + 0.5 - near[2]) ** 2;
        if ((best.length === need && far >= best[need - 1].far) || (free && !free(at[0] + x, at[1] + y, at[2] + z, cells[i]))) continue;
        let k = best.length === need ? need - 1 : best.length;
        while (k > 0 && best[k - 1].far > far) { best[k] = best[k - 1]; k--; }
        best[k] = { far, x, z, cell: cells[i] };
      }
      for (const { x, z, cell } of best) out.push(at[0] + x, at[1] + y, at[2] + z, cell);
    }
    return out;
  }
  /** The missing cells that somebody stands in, as { min, max } around all of them, or null. While they stand there, no pour can fill these. */
  under(p) {
    const [w, h, d] = this.clip.size, { at, open } = this, x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
    let box = null;
    for (let y = Math.max(0, y0 - 1 - at[1]); y < h && y <= y0 + 2 - at[1]; y++) for (let z = Math.max(0, z0 - 1 - at[2]); z < d && z <= z0 + 1 - at[2]; z++) for (let x = Math.max(0, x0 - 1 - at[0]); x < w && x <= x0 + 1 - at[0]; x++) {
      if (!open[x + w * (z + d * y)] || !standsIn(p, at[0] + x, at[1] + y, at[2] + z)) continue;
      const c = [at[0] + x, at[1] + y, at[2] + z];
      if (!box) box = { min: c, max: [...c] }; else for (let i = 0; i < 3; i++) { box.min[i] = Math.min(box.min[i], c[i]); box.max[i] = Math.max(box.max[i], c[i]); }
    }
    return box;
  }
  /** Every missing cell, when there are no more than `most`: flat x, y, z. Otherwise nothing. */
  last(most) {
    const [w, , d] = this.clip.size, out = [];
    if (this.left > most) return out;
    for (let i = this.open.indexOf(1); i >= 0; i = this.open.indexOf(1, i + 1)) out.push(this.at[0] + i % w, this.at[1] + Math.floor(i / (w * d)), this.at[2] + Math.floor(i / w) % d);
    return out;
  }
  /** The lowest layer with something missing, counted from the ground of the site. */
  get level() { const y = this.layers.findIndex(n => n > 0); return y < 0 ? this.clip.size[1] : y; }
}

// ── a list of yes and no as text ──────────────────────────────────────────
export function packBits(flags) {
  const bytes = new Uint8Array(Math.ceil(flags.length / 8));
  for (let i = 0; i < flags.length; i++) if (flags[i]) bytes[i >> 3] |= 1 << (i & 7);
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
/** Returns (index) -> boolean. */
export function readBits(text) {
  const raw = atob(text);
  return i => (raw.charCodeAt(i >> 3) >> (i & 7) & 1) === 1;
}

// ── the finale ────────────────────────────────────────────────────────────
/** Layers that hold something, lowest first, and the beat they rise in: { layers: [y], step, length } with length in ms from the first layer to darkness. */
export function timeline(clip) {
  const [w, h, d] = clip.size, layers = [];
  for (let y = 0; y < h; y++) for (let i = y * w * d, end = i + w * d; i < end; i++) if (clip.cells[i]) { layers.push(y); break; }
  const n = Math.max(1, layers.length), step = Math.min(STEP[1], Math.max(STEP[0], Math.min(SHOW[1], Math.max(SHOW[0], n * 260)) / n));
  return { layers, step, length: Math.round(n * step + FALL_MS) };
}

const SCALE = [0, 2, 4, 7, 9];           // major pentatonic: whatever sounds together, sounds good
const NOTES = 16;                        // a little more than three octaves up
/** Semitones above the lowest note for layer i of n. Every layer has a note, and the last one is always the highest. */
export function noteOf(i, n) {
  const k = n <= NOTES ? NOTES - n + i : Math.round(i / (n - 1) * (NOTES - 1));
  return Math.floor(k / 5) * 12 + SCALE[k % 5];
}

/** "Ann", "Ann and Bob", "Ann, Bob and 3 others" */
export function nameList(names, more = 0, most = 3) {
  const shown = names.slice(0, most), rest = names.length - shown.length + more;
  if (rest > 0) shown.push(rest === 1 ? 'one more' : `${rest} others`);
  return shown.length < 2 ? shown[0] ?? '' : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}
