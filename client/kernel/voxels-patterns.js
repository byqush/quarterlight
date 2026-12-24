// Paints the surface patterns. Every pattern is a square that repeats every two metres, drawn once by the workers and kept as one layer of a
// texture array with mipmaps, so a wall shows mortar and grain up close and calmly fades to its average colour in the distance.
//
// A layer stores four bytes per texel: [mix between color and color2, brightness (128 = unchanged), slope along u, slope along v].
// Painters receive u, v in metres (0..2) and fill `out`: m = mix 0..1, s = brightness around 1, h = height in millimetres.
// On walls v points up, on floors v points along +Z. Whatever is drawn must join at the edges, and per cell patterns must repeat every metre.
// Plants are the exception: four pictures share a layer, and its bytes are [mix, brightness, pollen, coverage].
import { hash, rng } from '../../shared/rng.js';

export const SIZE = 512;                              // texels per layer edge
export const SPAN = 2;                                // metres per layer
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (v, n) => ((v % n) + n) % n;
const mixf = (a, b, t) => a + (b - a) * t;

// ── repeating noise ───────────────────────────────────────────────────────
/** A field of gradient noise with `freq` waves over the whole layer in u and `freqV` in v, stored as Float32Array(SIZE²), about -1..1. */
function wave(freq, seed, freqV = freq) {
  const out = new Float32Array(SIZE * SIZE), r = rng(hash('wave', seed, freq)), gx = new Float32Array(freq * freqV), gy = new Float32Array(freq * freqV);
  for (let i = 0; i < gx.length; i++) { const a = r() * TAU; gx[i] = Math.cos(a) * 1.5; gy[i] = Math.sin(a) * 1.5; }
  for (let y = 0; y < SIZE; y++) {
    const v = y / SIZE * freqV, j = Math.floor(v), fy = v - j, j1 = (j + 1) % freqV, sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE * freq, i = Math.floor(u), fx = u - i, i1 = (i + 1) % freq, sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
      const a = i + j * freq, b = i1 + j * freq, c = i + j1 * freq, d = i1 + j1 * freq;
      out[x + y * SIZE] = mixf(mixf(gx[a] * fx + gy[a] * fy, gx[b] * (fx - 1) + gy[b] * fy, sx), mixf(gx[c] * fx + gy[c] * (fy - 1), gx[d] * (fx - 1) + gy[d] * (fy - 1), sx), sy);
    }
  }
  return out;
}

const fields = new Map();
const once = (key, make) => { let f = fields.get(key); if (!f) fields.set(key, f = make()); return f; };
/** Stacked noise; returns a sampler (u, v) that wraps, u and v in metres. */
function clouds(freq, octaves, seed, freqV = freq) {
  const f = once(`c${freq},${octaves},${seed},${freqV}`, () => {
    const sum = new Float32Array(SIZE * SIZE);
    let a = 1, total = 0;
    for (let o = 0; o < octaves; o++, a *= 0.55) {
      const w = wave(Math.min(freq << o, 256), seed + o * 17, Math.min(freqV << o, 256));
      for (let i = 0; i < sum.length; i++) sum[i] += w[i] * a;
      total += a;
    }
    for (let i = 0; i < sum.length; i++) sum[i] /= total * 0.7;
    return sum;
  });
  return (u, v) => f[(Math.round(u * SIZE / SPAN) & (SIZE - 1)) + (Math.round(v * SIZE / SPAN) & (SIZE - 1)) * SIZE];
}
/** Independent random texels, -1..1. */
function speckle(seed) {
  const f = once(`s${seed}`, () => { const r = rng(hash('speckle', seed)); return Float32Array.from({ length: SIZE * SIZE }, () => r() * 2 - 1); });
  return (u, v) => f[(Math.round(u * SIZE / SPAN) & (SIZE - 1)) + (Math.round(v * SIZE / SPAN) & (SIZE - 1)) * SIZE];
}
/** Scattered points, `n` per edge of the layer. near(u, v) fills { f1, f2, id, dx, dy }: distances in units of the spacing. */
function points(n, seed, jitter = 0.9) {
  const px = new Float32Array(n * n), py = new Float32Array(n * n), id = new Float32Array(n * n), r = rng(hash('points', seed, n));
  for (let i = 0; i < n * n; i++) { px[i] = 0.5 + (r() - 0.5) * jitter; py[i] = 0.5 + (r() - 0.5) * jitter; id[i] = r(); }
  const hit = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0 };
  return (u, v) => {
    const x = u / SPAN * n, y = v / SPAN * n, X = Math.floor(x), Y = Math.floor(y);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = mod(X + i, n) + mod(Y + j, n) * n, dx = x - (X + i + px[k]), dy = y - (Y + j + py[k]), d = dx * dx + dy * dy;
      if (d < f1) { f2 = f1; f1 = d; hit.id = id[k]; hit.dx = dx; hit.dy = dy; } else if (d < f2) f2 = d;
    }
    hit.f1 = Math.sqrt(f1); hit.f2 = Math.sqrt(f2);
    return hit;
  };
}
/** One random number per cell of a grid that repeats over the layer. */
const pick = (seed, x, y = 0) => hash('pick', seed, x, y) / 4294967296;
/** Distance to the nearest line of a grid with this period. */
const edge = (v, period) => { const f = mod(v, period); return Math.min(f, period - f); };

// ── the painters ──────────────────────────────────────────────────────────
// Each entry is a function that prepares its noise and returns the painter.
const PAINT = {
  flat() { const n = clouds(8, 3, 1); return (u, v, o) => { o.s = 1 + n(u, v) * 0.025; o.h = n(u, v) * 0.15; }; },
  grain() { const a = speckle(1), n = clouds(32, 3, 2); return (u, v, o) => { o.m = clamp(0.35 + n(u, v) * 0.5 + a(u, v) * 0.35); o.s = 1 + a(u, v) * 0.12; o.h = n(u, v) * 0.8 + a(u, v) * 0.15; }; },
  noise() { const n = clouds(4, 6, 3), g = speckle(2); return (u, v, o) => { const c = n(u, v); o.m = smooth(-0.55, 0.6, c); o.s = 1 + g(u, v) * 0.07 - c * 0.08; o.h = c * 9; }; },
  plaster() {
    // Trowel strokes that change their direction from patch to patch, high spots worn smooth, and here and there a hairline crack.
    const n = clouds(3, 6, 4), along = clouds(6, 4, 5, 24), across = clouds(20, 4, 5, 5), way = clouds(3, 3, 82), hair = clouds(3, 4, 83); return (u, v, o) => {
      const c = n(u, v), k = smooth(-0.25, 0.25, way(u, v)), w = mixf(along(u, v), across(u, v), k), crack = (1 - smooth(0.004, 0.02, Math.abs(hair(u, v)))) * smooth(0.35, 0.7, c);
      o.m = clamp(smooth(-0.6, 1, c) * 0.4 + smooth(0.1, 0.8, -w) * 0.3 + crack * 0.5); o.s = 1.01 + w * 0.12 + c * 0.08 - crack * 0.25; o.h = w * 2 + c * 2.4 - crack * 3;
    };
  },
  velvet() {
    const n = clouds(4, 3, 6), g = speckle(3);
    return (u, v, o) => { const f = Math.sin((u + n(u, v) * 0.045) * TAU * 4); o.m = 0.42 - f * 0.34; o.s = 1 + g(u, v) * 0.09 + f * 0.14; o.h = f * 11; };
  },
  cloth() {
    const n = clouds(8, 3, 7); return (u, v, o) => {
      const a = Math.sin(u * TAU * 32), b = Math.sin(v * TAU * 32), over = (Math.floor(u * 32) + Math.floor(v * 32)) & 1;
      const w = over ? Math.abs(Math.sin(u * Math.PI * 32)) : Math.abs(Math.sin(v * Math.PI * 32));
      o.m = 0.65 - w * 0.6 + n(u, v) * 0.12; o.s = 1 + (a * b) * 0.05 + n(u, v) * 0.05; o.h = w * 1.6;
    };
  },
  neon() { return (u, v, o) => { const f = Math.cos(v * TAU * 8); o.s = 1 + f * 0.045; o.h = f * 0.5; }; },
  lamp() {
    return (u, v, o) => {
      const e = Math.min(edge(u, 1), edge(v, 1)), frame = 1 - smooth(0.055, 0.065, e), rib = Math.cos(u * TAU * 16);
      o.m = frame; o.s = frame ? 1 : 1.06 - 0.45 * smooth(0.26, 0.06, e) + rib * 0.03; o.h = frame * 9 + (1 - frame) * rib * 0.5;
    };
  },
  brick() {
    const n = clouds(8, 5, 8), g = speckle(4); return (u, v, o) => {
      const row = Math.floor(v * 8), x = u + (row & 1) * 0.125, col = Math.floor(mod(x, 2) * 4), c = n(u, v);
      const d = Math.min(edge(x, 0.25), edge(v, 0.125)) + c * 0.0022, t = pick(8, col, row), face = smooth(0.0035, 0.0085, d);
      o.m = clamp(1 - face + smooth(0.55, 1, c) * 0.25);
      o.s = face ? 0.84 + t * 0.34 + c * 0.07 + g(u, v) * 0.05 : 0.95 + g(u, v) * 0.08;
      o.h = smooth(0.002, 0.012, d) * 6 + c * 1 * face;
    };
  },
  tile() {
    const n = clouds(4, 3, 9); return (u, v, o) => {
      const d = Math.min(edge(u, 0.25), edge(v, 0.25)), t = pick(9, Math.floor(mod(u, 2) * 4), Math.floor(mod(v, 2) * 4));
      o.m = 1 - smooth(0.004, 0.0075, d); o.s = 0.93 + t * 0.14 + n(u, v) * 0.03; o.h = smooth(0.003, 0.02, d) * 4 + n(u, v) * 0.35;
    };
  },
  checker() {
    const n = clouds(4, 5, 10); return (u, v, o) => {
      const d = Math.min(edge(u, 0.5), edge(v, 0.5)), dark = (Math.floor(u * 2) + Math.floor(v * 2)) & 1, c = n(u, v);
      o.m = mixf(0.5, dark, smooth(0, 0.004, d)); o.s = 0.94 + pick(10, Math.floor(mod(u, 2) * 2), Math.floor(mod(v, 2) * 2)) * 0.1 + c * 0.06; o.h = smooth(0.001, 0.007, d) * 1.6;
    };
  },
  slab() {
    const n = clouds(6, 6, 11), g = speckle(5); return (u, v, o) => {
      const d = Math.min(edge(u, 1), edge(v, 1)), c = n(u, v), t = pick(11, Math.floor(mod(u, 2)), Math.floor(mod(v, 2)));
      o.m = clamp(1 - smooth(0.007, 0.013, d + c * 0.002) + smooth(0.3, 1.1, c) * 0.35); o.s = 0.94 + t * 0.12 + c * 0.07 + g(u, v) * 0.05; o.h = smooth(0.004, 0.022, d) * 7 + c * 1.1;
    };
  },
  panel() {
    // Cast in two pours: every panel has its own tone, the grain of the boards it was cast against, water marks and a few bubbles.
    const n = clouds(3, 6, 12), g = speckle(6), pits = points(28, 12), boards = clouds(4, 4, 84, 56), run = clouds(22, 3, 85, 2); return (u, v, o) => {
      const c = n(u, v), b = boards(u, v), seam = Math.min(edge(u, 2), edge(v, 1)), hx = edge(u - 0.5, 1), hy = edge(v - 0.25, 0.5), hole = 1 - smooth(0.016, 0.021, Math.hypot(hx, hy)), p = pits(u, v), pit = p.id > 0.8 ? 1 - smooth(0.02, 0.05 + (p.id - 0.8) * 0.4, p.f1) : 0;
      const t = v < 1 ? 0.035 : -0.035, wet = smooth(0.15, 0.9, run(u, v)) * smooth(0.1, 0.9, mod(v, 1));
      o.m = clamp(1 - smooth(0.004, 0.008, seam) + hole + pit * 0.6 + smooth(0, 1.1, c) * 0.5 + wet * 0.45); o.s = 1 + t + c * 0.07 + b * 0.05 + g(u, v) * 0.05 - hole * 0.3 - pit * 0.12; o.h = smooth(0.002, 0.01, seam) * 5 - hole * 6 - pit * 3.5 + c * 1.6 + b * 1.1;
    };
  },
  roof() {
    const n = clouds(8, 4, 13); return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 4), x = u + (row & 1) * 0.125, fx = mod(x, 0.25) / 0.25 - 0.5, fy = mod(v, 0.25) / 0.25, round = fy - (0.24 - Math.sqrt(Math.max(0, 0.25 - fx * fx)) * 0.48);
      const lap = smooth(-0.02, 0.05, round), t = pick(13, Math.floor(mod(x, 2) * 4), row), c = n(u, v);
      o.m = clamp(1 - lap + smooth(0.18, 0, round) * 0.35 + smooth(0.46, 0.5, Math.abs(fx)) * 0.5); o.s = 0.82 + t * 0.3 + c * 0.06 + (1 - fy) * 0.12; o.h = (1 - fy) * 16 * lap + c;
    };
  },
  stone() {
    const n = clouds(3, 6, 14), w = clouds(5, 4, 15), p = points(5, 14), g = speckle(7); return (u, v, o) => {
      const c = n(u, v), k = p(mod(u + w(u, v) * 0.09, 2), mod(v + w(v, u) * 0.09, 2)), crack = 1 - smooth(0.012, 0.055, k.f2 - k.f1), t = k.id;
      o.m = clamp(crack * 0.75 + smooth(-0.2, 1, c) * 0.6); o.s = 0.9 + t * 0.2 + c * 0.13 + g(u, v) * 0.06 - crack * 0.12; o.h = c * 8 + t * 5 - crack * 6;
    };
  },
  cobble() {
    const p = points(9, 16, 0.62), n = clouds(12, 4, 17); return (u, v, o) => {
      const c = n(u, v), k = p(u, v), gap = k.f2 - k.f1 + c * 0.05, top = smooth(0.05, 0.42, gap);
      o.m = 1 - smooth(0.05, 0.16, gap); o.s = 0.8 + k.id * 0.32 + c * 0.09 + top * 0.08; o.h = top * 22 + c * 1.5;
    };
  },
  strata() {
    const w = clouds(2, 4, 18), l = clouds(1, 6, 19, 12), g = speckle(8);
    return (u, v, o) => { const c = l(u, mod(v + w(u, v) * 0.05, 2)); o.m = smooth(-0.25, 0.5, c); o.s = 1 + g(u, v) * 0.06 + c * 0.1; o.h = c * 9; };
  },
  bands() {
    // Rock: broad uneven beds that rise and sink, hard ones that jut out over soft ones, few lines, and cracks that end where the next bed begins.
    const cuts = [0, 0.14, 0.76, 0.97, 1.52, 2], tone = [0.8, 0.12, 0.55, 0.25, 0.05], jut = [1, 14, 5, 10, 17], split = [0, 1, 0, 2, 1];
    const w = clouds(2, 4, 107), l = clouds(2, 5, 108, 20), n = clouds(4, 6, 109), r = clouds(5, 4, 110, 3), g = speckle(21); return (u, v, o) => {
      const c = n(u, v), y = mod(v + w(u, v) * 0.08 + c * 0.018, 2); let i = 0; while (i < 4 && y >= cuts[i + 1]) i++;
      const low = y - cuts[i], high = cuts[i + 1] - y, below = (i + 4) % 5, joint = 1 - smooth(0.002, 0.02, low), lines = l(u, v) * (i & 1 ? 0.35 : 1);
      const x = split[i] ? edge(u + pick(107, i) * 2 + r(u, v) * 0.05, 2 / split[i]) : 1, crack = 1 - smooth(0.003, 0.014, x);
      o.m = clamp(mixf(tone[i], tone[below], 0.5 * smooth(0.03, 0, low)) + c * 0.22 + lines * 0.12 + joint * 0.2 + crack * 0.25);
      o.s = 1.02 + c * 0.12 + lines * 0.05 + g(u, v) * 0.06 - joint * 0.14 - crack * 0.2; o.h = jut[i] * smooth(0, 0.035, Math.min(low, high)) + c * 9 + lines * 2.5 - crack * 6;
    };
  },
  marble() {
    const n = clouds(2, 6, 20), k = clouds(3, 5, 21), t = clouds(2, 3, 22); return (u, v, o) => {
      const a = Math.abs(n(u, v)), b = Math.abs(k(u, v)), fade = smooth(-0.5, 0.6, t(u, v));
      o.m = clamp((1 - smooth(0, 0.045, a)) * fade * 0.9 + (1 - smooth(0, 0.02, b)) * 0.4 + (1 - smooth(0, 0.35, a)) * 0.16); o.s = 1 + t(u, v) * 0.05; o.h = 0;
    };
  },
  terrazzo() {
    const p = points(44, 23, 1), q = points(90, 24, 1), n = clouds(8, 3, 23); return (u, v, o) => {
      const a = p(u, v), big = a.id > 0.45 ? smooth(0.1, 0.17, a.f2 - a.f1) * (1 - smooth(0.42, 0.5, a.f1)) : 0, tone = a.id;
      const b = q(u, v), small = b.id > 0.7 ? 1 - smooth(0.26, 0.36, b.f1) : 0, chip = Math.max(big, small * 0.8);
      o.m = chip * (0.45 + 0.55 * pick(23, Math.floor(tone * 997))); o.s = mixf(1 + n(u, v) * 0.03, 0.66 + pick(24, Math.floor(tone * 997)) * 0.62, chip); o.h = 0;
    };
  },
  grass() {
    const n = clouds(3, 5, 25), blades = clouds(64, 3, 26, 48), p = points(52, 27, 1); return (u, v, o) => {
      const c = n(u, v), b = blades(u, v), k = p(u, v), tuft = 1 - smooth(0, 0.75, k.f1);
      o.m = smooth(0.75, 1.3, c - b * 0.2) * 0.45; o.s = 0.86 + b * 0.3 + c * 0.14 + tuft * (k.id - 0.35) * 0.45; o.h = b * 4 + tuft * 7 + c * 6;
    };
  },
  asphalt() {
    const p = points(120, 28, 1), n = clouds(4, 5, 29), w = clouds(2, 5, 30); return (u, v, o) => {
      const k = p(u, v), c = n(u, v), stone = 1 - smooth(0.2, 0.52, k.f1), crack = (1 - smooth(0.004, 0.014, Math.abs(w(u, v)))) * smooth(0.25, 0.6, c);
      o.m = stone * smooth(0.45, 1, k.id) * 0.75; o.s = 0.94 + c * 0.08 + stone * (k.id - 0.5) * 0.3 - crack * 0.5; o.h = stone * 2 - crack * 4 + c;
    };
  },
  sand() {
    // Ripples as the wind makes them: a long flank, a steep one, and the coarse dark grains that gather between them.
    const n = clouds(3, 4, 31), g = speckle(9), w = clouds(5, 3, 86); return (u, v, o) => {
      const c = n(u, v), p = mod((v + c * 0.09 + Math.sin(u * TAU) * 0.016 + w(u, v) * 0.02) * 6, 1), r = p < 0.72 ? smooth(0, 0.72, p) : 1 - smooth(0.72, 1, p), low = 1 - r, x = g(u, v), grain = x > 0.9 - low * 0.12 ? 1 : 0;
      o.m = clamp(0.1 + low * 0.42 + c * 0.22 + grain * 0.3); o.s = 1 + x * 0.09 + (r - 0.5) * 0.24 + c * 0.1; o.h = r * 9 + c * 6 + x * 0.35;
    };
  },
  snow() {
    // Wind has packed it into low crests that all lie the same way, with blue hollows behind them and a few crystals that catch the light.
    const n = clouds(3, 5, 32), g = speckle(10), d = clouds(2, 5, 87, 7), fine = clouds(10, 3, 88, 26); return (u, v, o) => {
      const c = n(u, v), k = d(mod(u + c * 0.05, 2), v), crest = (1 - Math.min(1, Math.abs(k) * 2.2)) ** 2, f = fine(u, v), x = g(u, v), spark = x > 0.985 ? 0.22 : 0;
      o.m = clamp(0.16 + smooth(-0.5, 1.3, -c * 0.5 - k * 0.7) * 0.5 - f * 0.12 - crest * 0.25); o.s = 0.94 + c * 0.1 + k * 0.13 + crest * 0.07 + f * 0.025 + spark + x * 0.02; o.h = c * 7 + k * 8 + crest * 3 + f * 1.1 + x * 0.3;
    };
  },
  ice() {
    const n = clouds(3, 5, 33), p = points(4, 34), w = clouds(6, 4, 35); return (u, v, o) => {
      const k = p(mod(u + w(u, v) * 0.05, 2), mod(v + w(v, u) * 0.05, 2)), crack = 1 - smooth(0.004, 0.03, k.f2 - k.f1), c = n(u, v);
      o.m = clamp(crack * 0.85 + smooth(0.1, 1.1, c) * 0.5); o.s = 1 + c * 0.05; o.h = c * 1.6 + crack * 0.8;
    };
  },
  leaves() {
    const p = points(17, 36, 1), q = points(23, 37, 1), n = clouds(3, 4, 38); return (u, v, o) => {
      const leaf = (k, tilt) => { const a = k.id * TAU, x = k.dx * Math.cos(a) + k.dy * Math.sin(a), y = k.dy * Math.cos(a) - k.dx * Math.sin(a), d = Math.hypot(x * 0.85, y * 1.75); return { in: 1 - smooth(0.5, 0.58, d), vein: 1 - smooth(0.01, 0.04, Math.abs(y)), h: (1 - d) * 6 + x * tilt }; };
      const a = leaf(p(u, v), 13), top = p(u, v).id, b = leaf(q(u, v), 10), under = q(u, v).id, c = n(u, v);
      if (a.in > 0.5) { o.m = clamp(0.28 - top * 0.3 + a.vein * 0.12); o.s = 0.86 + top * 0.36 + c * 0.1; o.h = a.h + 9; } else if (b.in > 0.5) { o.m = 0.6 + under * 0.15; o.s = 0.72 + under * 0.25 + c * 0.08; o.h = b.h; } else { o.m = 1; o.s = 0.5; o.h = -8; }
    };
  },
  crystal() {
    const p = points(5, 39, 1), n = clouds(4, 4, 40); return (u, v, o) => {
      const k = p(u, v), a = k.id * TAU * 3, rim = 1 - smooth(0.012, 0.05, k.f2 - k.f1), c = n(u, v);
      o.m = clamp(rim * 0.9 + smooth(0.55, 1, pick(39, Math.floor(k.id * 997))) * 0.3 + c * 0.1); o.s = 0.72 + pick(40, Math.floor(k.id * 997)) * 0.5 + rim * 0.3; o.h = (k.dx * Math.cos(a) + k.dy * Math.sin(a)) * 95;
    };
  },
  ore() {
    const base = PAINT.stone(), p = points(7, 41, 1), q = points(26, 42, 1); return (u, v, o) => {
      base(u, v, o);
      const k = p(u, v), g = q(u, v), vein = k.id > 0.42 ? 1 - smooth(0.2, 0.42, k.f1) : 0, nugget = vein * smooth(0.08, 0.16, g.f2 - g.f1) > 0.35 && g.id > 0.25;
      if (nugget) { o.m = 0.8 + g.id * 0.2; o.s = 0.8 + g.id * 0.45; o.h += 7 + (g.dx + g.dy) * 6; } else { o.s *= 1 - o.m * 0.4; o.m = 0; }
    };
  },
  shell() {
    const p = points(18, 43, 0.8), n = clouds(6, 4, 44);
    return (u, v, o) => { const k = p(u, v), d = smooth(0.03, 0.35, k.f2 - k.f1); o.m = clamp(0.85 - d * 0.85 + n(u, v) * 0.1); o.s = 0.88 + k.id * 0.16 + d * 0.06; o.h = d * 8; };
  },
  plank() {
    const g = clouds(3, 5, 45, 48), n = clouds(3, 4, 46), f = speckle(11); return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 4), shift = Math.floor(pick(45, row) * 8) * 0.25, x = mod(u + shift, 2), t = pick(46, row, Math.floor(x)), y = mod(v, 0.25);
      const d = Math.min(edge(v, 0.25), edge(x, 1)), line = g(mod(u + t, 2), v), nail = 1 - smooth(0.006, 0.009, Math.hypot(edge(x, 1) - 0.03, Math.min(Math.abs(y - 0.06), Math.abs(y - 0.19))));
      o.m = clamp(1 - smooth(0.0025, 0.007, d) + smooth(0.1, 0.9, line) * 0.55 + nail * 0.8); o.s = 0.86 + t * 0.24 + line * 0.07 + n(u, v) * 0.05 + f(u, v) * 0.03; o.h = smooth(0.001, 0.011, d) * 5 + line * 0.7 - nail;
    };
  },
  log() {
    const r = clouds(20, 4, 47, 3), n = clouds(4, 4, 48);
    return (u, v, o) => { const a = r(mod(u + n(u, v) * 0.03, 2), v), k = Math.abs(a), crack = 1 - smooth(0.02, 0.16, k); o.m = 0; o.s = 0.7 + smooth(0, 0.5, k) * 0.44 + n(u, v) * 0.1; o.h = smooth(0, 0.4, k) * 15 - crack * 3; };
  },
  shingle() {
    const g = clouds(40, 3, 49, 4), n = clouds(5, 4, 50); return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 4), x = mod(u + pick(49, row) * 0.25 + n(u, 0.1) * 0.03, 2), col = Math.floor(x * 6), t = pick(50, col, row), fy = mod(v, 0.25) / 0.25, d = edge(x, 1 / 6), l = g(u, v);
      o.m = clamp(1 - smooth(0.002, 0.007, d) + smooth(0.07, 0, fy) + smooth(0.8, 1, fy) * 0.4 + l * 0.25); o.s = 0.8 + t * 0.34 + l * 0.08; o.h = (1 - fy) * 15 + smooth(0.001, 0.009, d) * 3 + l;
    };
  },
  crate() {
    const g = clouds(3, 5, 51, 40), k = clouds(40, 5, 52, 3); return (u, v, o) => {
      const x = mod(u, 1), y = mod(v, 1), e = Math.min(edge(u, 1), edge(v, 1)), across = Math.abs(x - y) * 0.707, standing = edge(u, 1) < 0.13 && edge(v, 1) >= edge(u, 1), frame = e < 0.13, brace = !frame && across < 0.065;
      const l = frame && standing ? k(u, v) : g(u, v), d = frame ? Math.min(0.13 - e, e + 0.02) : brace ? 0.065 - across : edge(v, 0.185);
      o.m = clamp(1 - smooth(0.002, 0.008, d) + smooth(0.2, 1, l) * 0.45); o.s = (frame ? 1.08 : brace ? 1 : 0.8) + l * 0.09; o.h = (frame ? 16 : brace ? 11 : 0) + l * 0.7 + smooth(0, 0.01, d) * 3;
    };
  },
  plate() {
    const n = clouds(3, 6, 53), g = clouds(4, 4, 54, 48); return (u, v, o) => {
      const d = Math.min(edge(u, 1), edge(v, 1)), a = edge(edge(u, 1) - 0.0625, 0.21875), b = edge(edge(v, 1) - 0.0625, 0.21875), line = Math.abs(d - 0.0625) < 0.03, r = Math.hypot(a, b), rivet = line ? 1 - smooth(0.011, 0.018, r) : 0, c = n(u, v), wear = smooth(0.35, 1.1, c);
      o.m = clamp(1 - smooth(0.003, 0.007, d) + wear * 0.55 + (line ? smooth(0.028, 0.018, r) * 0.35 * (1 - rivet) : 0)); o.s = 1 + c * 0.06 + g(u, v) * 0.03 + rivet * 0.12; o.h = smooth(0.002, 0.012, d) * 4 + (line ? Math.sqrt(Math.max(0, 1 - (r / 0.018) ** 2)) * 7 : 0) + g(u, v) * 0.15;
    };
  },
  tread() {
    const n = clouds(3, 5, 55); return (u, v, o) => {
      const i = Math.floor(mod(u, 2) * 8), j = Math.floor(mod(v, 2) * 8), x = mod(u, 0.125) - 0.0625, y = mod(v, 0.125) - 0.0625, s = (i + j) & 1 ? 1 : -1, a = (x + y * s) * 0.707, b = (x * s - y) * 0.707 * s, d = Math.hypot(a / 0.052, b / 0.015), up = 1 - smooth(0.7, 1.05, d), c = n(u, v);
      o.m = clamp((1 - up) * 0.45 + smooth(0.2, 1, c) * 0.35); o.s = 0.96 + up * 0.16 + c * 0.05; o.h = up * 5;
    };
  },
  brushed() { const a = clouds(2, 4, 56, 128), n = clouds(3, 3, 57); return (u, v, o) => { const l = a(u, v); o.m = clamp(0.3 + l * 0.35 + n(u, v) * 0.15); o.s = 1 + l * 0.06; o.h = l * 0.35; }; },
  corrugated() { const n = clouds(3, 5, 58); return (u, v, o) => { const w = Math.cos(u * TAU * 8), c = n(u, v); o.m = clamp(0.4 - w * 0.36 + smooth(0.3, 1.1, c) * 0.3); o.s = 1 + w * 0.09 + c * 0.05; o.h = w * 11; }; },
  vent() {
    const n = clouds(4, 4, 59); return (u, v, o) => {
      const e = Math.min(edge(u, 1), edge(v, 1)), frame = 1 - smooth(0.07, 0.075, e), f = mod(v, 0.125) / 0.125, slit = smooth(0.62, 0.7, f) * smooth(1, 0.95, f);
      o.m = clamp((1 - frame) * slit + (1 - smooth(0.003, 0.007, e))); o.s = 1 + n(u, v) * 0.05 + (1 - frame) * (0.12 - f * 0.25); o.h = frame * 14 + (1 - frame) * (1 - f) * 16;
    };
  },
  grid() {
    const n = clouds(4, 4, 60);
    return (u, v, o) => { const a = edge(u, 0.125), b = edge(v, 0.125), d = Math.min(a, b), rim = Math.min(edge(u, 1), edge(v, 1)), bar = Math.max(1 - smooth(0.014, 0.019, d), 1 - smooth(0.04, 0.045, rim)); o.m = 1 - bar; o.s = bar ? 1 + n(u, v) * 0.06 : 0.8; o.h = Math.max(bar * (a < b ? 13 : 11), 0); };
  },
  stripes() {
    const n = clouds(3, 6, 61), g = speckle(12);
    return (u, v, o) => { const f = mod(u + v, 0.5), c = n(u, v), d = Math.min(Math.abs(f - 0.25), Math.min(f, 0.5 - f)); const dark = f < 0.25 ? 1 : 0; o.m = mixf(0.5, dark, smooth(0, 0.004, d)); o.s = 1 + c * 0.07 - smooth(0.65, 1, c) * 0.25 + g(u, v) * 0.03; o.h = c * 0.5; };
  },
  awning() {
    const g = speckle(13), n = clouds(4, 3, 62);
    return (u, v, o) => { const f = mod(u, 0.5), d = Math.min(Math.abs(f - 0.25), Math.min(f, 0.5 - f)), dark = f < 0.25 ? 1 : 0; o.m = mixf(0.5, dark, smooth(0, 0.004, d)); o.s = 1 + n(u, v) * 0.06 + g(u, v) * 0.05; o.h = Math.cos(u * TAU * 2) * 5 + n(u, v) * 2; };
  },
  window() {
    const n = clouds(4, 4, 63); return (u, v, o) => {
      const x = mod(u, 1), y = mod(v, 1), e = Math.min(edge(u, 1), edge(v, 1)), i = Math.floor(mod(u, 2)) + 2 * Math.floor(mod(v, 2)), bar = Math.min(Math.abs(x - 0.5), Math.abs(y - 0.58)), pane = smooth(0.15, 0.156, e) * smooth(0.016, 0.02, bar);
      const curtain = smooth(0.24 + pick(63, i) * 0.12, 0.2, Math.min(x, 1 - x)), fold = Math.sin(x * TAU * 14), sill = y < 0.15 && y > 0.1 ? 1 : 0;
      o.m = pane; o.s = pane ? 0.62 + y * 0.5 - curtain * (0.24 + fold * 0.07) + n(u, v) * 0.05 : 1 + n(u, v) * 0.06 + sill * 0.12; o.h = (1 - pane) * 24 + sill * 9;
    };
  },
  carpet() {
    const r = rng(64), marks = Array.from({ length: 26 }, (_, i) => ({ x: r() * 2, y: r() * 2, a: r() * TAU, k: i % 4, s: 0.09 + r() * 0.08 })), g = speckle(14); return (u, v, o) => {
      let m = 0;
      for (const { x, y, a, k, s } of marks) {
        const dx = mod(u - x + 1, 2) - 1, dy = mod(v - y + 1, 2) - 1;
        if (dx * dx + dy * dy > s * s * 3) continue;
        const p = (dx * Math.cos(a) + dy * Math.sin(a)) / s, q = (dy * Math.cos(a) - dx * Math.sin(a)) / s;
        const d = k === 0 ? Math.abs(Math.hypot(p, q) - 0.62) - 0.13 : k === 1 ? Math.max(Math.abs(q - (Math.abs(mod(p * 1.6, 1) - 0.5) - 0.25)) - 0.13, Math.abs(p) - 1.1) : k === 2 ? Math.max(Math.abs(p) * 0.87 + q * 0.5, -q) - 0.42 : Math.hypot(p, q) - 0.28;
        m = Math.max(m, (1 - smooth(-0.02, 0.05, d)) * (k === 3 ? 0.55 : 1));
      }
      o.m = m; o.s = 0.95 + g(u, v) * 0.16; o.h = g(u, v) * 0.8 + m * 1.4;
    };
  },
  belt() {
    const n = clouds(4, 4, 65);
    return (u, v, o) => { const f = mod(v - Math.abs(mod(u, 1) - 0.5) * 0.6, 0.5), rail = edge(u, 1) < 0.07, mark = !rail && Math.abs(mod(u, 1) - 0.5) < 0.3 ? smooth(0, 0.006, f) * smooth(0.13, 0.124, f) : 0, rib = Math.cos(v * TAU * 16); o.m = mark; o.s = 1 + n(u, v) * 0.08 + (rail ? 0.35 : rib * 0.07); o.h = rail ? 10 : rib * 1.6; };
  },
  rungs() {
    const n = clouds(5, 4, 66);
    return (u, v, o) => { const x = mod(u, 1), rail = Math.min(Math.abs(x - 0.14), Math.abs(x - 0.86)), rung = x > 0.14 && x < 0.86 ? edge(v - 0.125, 0.25) : 1, d = Math.min(rail - 0.012, rung), up = 1 - smooth(0.024, 0.03, d); o.m = 1 - up; o.s = up ? 1.02 + n(u, v) * 0.05 : 0.75 + n(u, v) * 0.1; o.h = up * Math.sqrt(Math.max(0, 1 - (d / 0.03) ** 2)) * 22; };
  },
  screen() {
    return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 16), x = mod(u, 1), col = Math.floor(x * 32), wide = 6 + Math.floor(pick(67, row) * 22), fy = mod(v, 0.0625) / 0.0625, on = col > 1 && col < wide && pick(68, col, row + 64 * Math.floor(mod(u, 2))) > 0.24 && fy > 0.25 && fy < 0.78;
      const line = 0.86 + 0.14 * Math.cos(v * TAU * 128); o.m = (on ? 1 : 0.07) * line; o.s = 1; o.h = 0;
    };
  },
  circuit() {
    const n = clouds(6, 3, 69), traces = once('traces', () => {
      const f = new Float32Array(SIZE * SIZE), r = rng(70), dot = (x, y, w) => { for (let j = -w; j <= w; j++) for (let i = -w; i <= w; i++) if (i * i + j * j <= w * w + 1) f[(x + i & 511) + (y + j & 511) * SIZE] = 1; };
      for (let k = 0; k < 74; k++) {
        let x = r.int(0, 31) * 16, y = r.int(0, 31) * 16, d = r.int(0, 3);
        dot(x, y, 6);
        for (let leg = r.int(2, 5); leg > 0; leg--) {
          for (let l = r.int(2, 9) * 16; l > 0; l--) { x += d === 0 ? 1 : d === 2 ? -1 : 0; y += d === 1 ? 1 : d === 3 ? -1 : 0; dot(x, y, 1); }
          d = (d + (r.chance(0.5) ? 1 : 3)) & 3;
        }
        dot(x, y, 6);
      }
      return f;
    });
    return (u, v, o) => { const t = traces[(Math.round(u * 256) & 511) + (Math.round(v * 256) & 511) * SIZE]; o.m = t; o.s = 1 + n(u, v) * 0.07; o.h = t * 1.5; };
  },
  bulbs() {
    const n = clouds(4, 4, 71);
    return (u, v, o) => { const r = Math.hypot(mod(u, 0.25) - 0.125, mod(v, 0.25) - 0.125), bulb = 1 - smooth(0.052, 0.058, r), ring = smooth(0.055, 0.06, r) * (1 - smooth(0.076, 0.082, r)); o.m = bulb; o.s = bulb ? 1.15 - r * 6 : 1 + n(u, v) * 0.06 + ring * 0.45; o.h = bulb * Math.sqrt(Math.max(0, 1 - (r / 0.058) ** 2)) * 26 + ring * 7; };
  },
  water() {
    const a = clouds(3, 4, 72), b = clouds(5, 4, 73);
    return (u, v, o) => { const x = a(u, v), y = b(u, v), r = 1 - Math.abs(x), k = 1 - Math.abs(y); o.m = smooth(0.6, 1, r * 0.6 + k * 0.4); o.s = 1 + x * 0.1; o.h = r * 15 + k * 9; };
  },
  lava() {
    const p = points(5, 74, 1), n = clouds(4, 5, 75);
    return (u, v, o) => { const c = n(u, v), k = p(mod(u + c * 0.09, 2), mod(v + n(v, u) * 0.09, 2)), hot = 1 - smooth(0.02, 0.24, k.f2 - k.f1 + c * 0.05); o.m = clamp(hot + smooth(0.45, 1.1, c) * 0.25); o.s = 0.85 + k.id * 0.25 + c * 0.12; o.h = (1 - hot) * 18 + c * 4; };
  },
  cloud() { const n = clouds(2, 5, 76); return (u, v, o) => { const c = n(u, v); o.m = smooth(0.15, 1, -c); o.s = 1 + c * 0.05; o.h = c * 34; }; },

  // Rooms, old walls and the stage.
  books() {
    // Three shelves to the metre. A book is [left edge, width, height, tone, brightness, bands, how far it leans].
    const r = rng(89), g = speckle(15), n = clouds(3, 4, 45, 48), rows = Array.from({ length: 12 }, () => {
      const list = [];
      for (let x = 0.035; x < 0.955;) {
        const w = Math.min(0.02 + r() * 0.034, 0.965 - x), gap = r() < 0.07;
        if (w > 0.012 && !gap) list.push([x, w, 0.185 + r() * 0.085, r() < 0.42 ? r() * 0.2 : 0.55 + r() * 0.45, 0.55 + r() ** 1.6 * 1.15, r(), r() < 0.08 ? 0.16 : 0]);
        x += gap ? 0.05 : w;
      }
      return list;
    });
    return (u, v, o) => {
      const x = mod(u, 1), y = mod(v, 1) * 3, shelf = Math.floor(y), f = (y - shelf) / 3, side = Math.min(x, 1 - x), grain = n(v, u);
      if (f < 0.034 || side < 0.026) { o.m = 0; o.s = 0.72 + grain * 0.1 + (f < 0.034 ? smooth(0.034, 0.024, f) * 0.1 : 0); o.h = 30 + grain * 0.5; return; }
      o.m = 0; o.s = 0.16; o.h = 0;
      for (const [left, w, tall, m, s, bands, lean] of rows[shelf + 3 * (Math.floor(mod(u, 2)) + 2 * Math.floor(mod(v, 2)))]) {
        if (left > x) break;                                             // books lean to the right, so nothing further along reaches here
        const h = f - 0.034, q = (x - left - h * lean) / w;
        if (q < 0 || q > 1 || h > tall) continue;
        const round = 1 - (q * 2 - 1) ** 2, t = h / tall, band = bands > 0.35 && (Math.abs(t - 0.82) < 0.022 || Math.abs(t - 0.2) < 0.022), label = bands > 0.7 && t > 0.52 && t < 0.72 && q > 0.14 && q < 0.86;
        o.m = label ? m * 0.4 : m; o.s = (label ? 1.75 : band ? 1.9 : s) * (0.55 + 0.45 * Math.sqrt(round)) + g(u, v) * 0.03; o.h = 12 + round * 9;
      }
    };
  },
  timber() {
    // Beams on the lines of the grid and a brace in every other field, plaster between them.
    const plaster = PAINT.plaster(), flat = clouds(3, 5, 90, 44), tall = clouds(44, 5, 91, 3); return (u, v, o) => {
      const ex = edge(u, 1), ey = edge(v, 1), i = Math.floor(mod(u, 2)), j = Math.floor(mod(v, 2)), x = mod(u, 1), y = mod(v, 1), slant = Math.abs((i ? 1 - x : x) - y) * 0.707, brace = (i + j) & 1 ? slant - 0.062 : 1;
      const post = ex - 0.07 + tall(u, v) * 0.004, rail = ey - 0.07 + flat(u, v) * 0.004, d = Math.min(post, rail, brace);
      if (d > 0) { plaster(u, v, o); o.m *= 0.2; o.s *= 0.86 + 0.14 * smooth(0, 0.05, d); return; }
      const l = rail < 0 ? flat(u, v) : post < 0 ? tall(u, v) : flat(mod(u + v, 2), mod(v - u, 2)), peg = 1 - smooth(0.009, 0.013, Math.hypot(ex - 0.03, ey - 0.03)), joint = rail < 0 && post > -0.004 && post < 0.004 ? 0.35 : 0;
      o.m = 1; o.s = 0.95 + l * 0.2 - peg * 0.35 - joint - smooth(-0.008, 0, d) * 0.3; o.h = 16 + l * 2 + smooth(0, -0.012, d) * 5 - peg * 3;
    };
  },
  herringbone() {
    // Bricks of one by four in a grid of an eighth of a metre: k tells which part of which brick a square belongs to.
    const g = clouds(2, 4, 92, 40), n = clouds(5, 4, 93), f = speckle(16); return (u, v, o) => {
      const X = mod(u, 2) * 8, Y = mod(v, 2) * 8, i = Math.floor(X), j = Math.floor(Y), k = mod(i - j, 8), flat = k < 4, along = flat ? k + X - i : 7 - k + Y - j, over = flat ? Y - j : X - i;
      const d = Math.min(over, 1 - over, along, 4 - along) / 8, t = pick(flat ? 92 : 93, flat ? mod(i - k, 16) : i, flat ? j : mod(j - 7 + k, 16)), l = flat ? g(mod(u + t, 2), v) : g(mod(v + t, 2), u);
      o.m = clamp(1 - smooth(0.002, 0.006, d) + smooth(0, 0.9, l) * 0.45); o.s = 0.84 + t * 0.3 + (flat ? 0.05 : -0.03) + l * 0.08 + n(u, v) * 0.04 + f(u, v) * 0.03; o.h = smooth(0.001, 0.01, d) * 5 + l * 0.6;
    };
  },
  wallpaper() {
    // An old damask: a flower in each eye of a net of swung lines, printed a little unevenly. Raised, so it is pressed tin as well.
    const n = clouds(4, 4, 94), g = speckle(17);
    const petal = (x, y, a, r, long, wide) => { const c = Math.cos(a), s = Math.sin(a), p = x * s + y * c - r, q = x * c - y * s; return 1 - Math.hypot(p / long, q / (wide * (1.05 + 0.3 * p / long))); };
    return (u, v, o) => {
      const X = u * 2, Y = v * 2, half = Math.cos(X * TAU) + Math.cos(Y * TAU) < 0 ? 0.5 : 0, x = Math.abs(mod(X + half + 0.5, 1) - 0.5) * 0.5, y = (mod(Y + half + 0.5, 1) - 0.5) * 0.5;
      let d = petal(x, y, 0, 0.036, 0.034, 0.021);
      for (const [a, r, long, wide] of [[1.257, 0.036, 0.034, 0.021], [2.513, 0.036, 0.034, 0.021], [Math.PI, 0.085, 0.035, 0.005], [2.75, 0.1, 0.03, 0.009]]) d = Math.max(d, petal(x, y, a, r, long, wide));
      const bud = 1 - Math.hypot(x, y) / 0.013, net = 0.13 - Math.abs(Math.cos(X * TAU) + Math.cos(Y * TAU) + Math.sin(Y * TAU * 2) * Math.sin(X * TAU * 2) * 0.3), up = Math.max(smooth(0, 0.16, d) * (bud > 0 ? 0 : 1), smooth(0, 0.08, net) * 0.8), c = n(u, v);
      o.m = clamp(up * 0.85 + smooth(0.5, 1.2, c) * 0.08); o.s = 1 + c * 0.05 + g(u, v) * 0.03 + up * 0.03 - smooth(0, 0.3, d) * smooth(0.6, 0.2, d) * 0.06; o.h = up * 3.2 + g(u, v) * 0.15;
    };
  },
  leaded() {
    // One window to the metre: a rose in a ring, small panes around it. Every pane has a glass of its own, the lead between them is nearly black.
    const n = clouds(6, 4, 95); return (u, v, o) => {
      const x = mod(u, 1) - 0.5, y = mod(v, 1) - 0.5, r = Math.hypot(x, y), a = Math.atan2(y, x) / TAU + 1, box = 0.5 - Math.max(Math.abs(x), Math.abs(y));
      let d = Math.min(Math.abs(r - 0.1), Math.abs(r - 0.29), Math.abs(r - 0.39)), id = 0;
      const spokes = (count, turn) => { const p = mod(a * count + turn, 1); d = Math.min(d, Math.min(p, 1 - p) / count * TAU * r); return Math.floor(mod(a * count + turn, count)); };
      if (r > 0.1 && r < 0.29) id = 1 + spokes(8, 0.5); else if (r >= 0.29 && r < 0.39) id = 20 + spokes(16, 0);
      else if (r >= 0.39) { const p = (x + y) * 5.5 + 0.5, q = (x - y) * 5.5 + 0.5; d = Math.min(d, edge(p, 1) / 7.8, edge(q, 1) / 7.8); id = 60 + Math.floor(p + 9) + 19 * Math.floor(q + 9); }
      d = Math.min(d, box);
      const lead = 1 - smooth(0.0075, 0.0105, box < 0.02 ? Math.min(d, 0.004) : d), c = n(u, v);
      o.m = id === 0 ? 0.1 : id < 20 ? (id & 1 ? 0.95 : 0.3) : id < 60 ? (id & 1 ? 0 : 0.6) : pick(95, id) * 0.9; o.s = (0.8 + pick(96, id) * 0.45 + c * 0.12) * (1 - lead) + lead * 0.05; o.h = lead * 7 + c * 2.2;
    };
  },
  mosaic() {
    // Small stones set by hand along a wave, from one colour to the other. No two lie quite alike.
    const n = clouds(2, 3, 97); return (u, v, o) => {
      const y = v * 20 + Math.sin(u * TAU) * 0.9, j = Math.floor(y), x = u * 20 + pick(97, mod(j, 40)) , i = Math.floor(x), a = mod(i, 40), b = mod(j, 40), t = pick(98, a, b), k = pick(99, a, b), z = (t - 0.5) * 0.22, fx = x - i - 0.5, fy = y - j - 0.5;
      const d = 0.44 + (k - 0.5) * 0.08 - Math.max(Math.abs(fx + fy * z), Math.abs(fy - fx * z)), stone = smooth(0, 0.07, d), wave = Math.sin((v + Math.sin(u * TAU) * 0.14 + n(u, v) * 0.05) * TAU * 1.5);
      o.m = mixf(0.6, clamp(0.5 + wave * 0.55 + (t - 0.5) * 0.5), stone); o.s = mixf(0.5, 0.78 + k * 0.5, stone); o.h = stone * 5 + (fx * (t - 0.5) + fy * (k - 0.5)) * 9 * stone;
    };
  },
  rubble() {
    // Flat field stones laid dry: twice as wide as high, broken edges, deep joints.
    const p = points(6, 100, 0.95), w = clouds(7, 4, 101), n = clouds(5, 6, 102), g = speckle(18); return (u, v, o) => {
      const c = n(u, v), k = p(mod(u + w(u, v) * 0.03, 2), mod(v * 2 + w(v, u) * 0.05, 2)), gap = k.f2 - k.f1 + c * 0.03, face = smooth(0.03, 0.12, gap), t = k.id, tone = pick(103, Math.floor(t * 997));
      o.m = clamp(mixf(1, tone * 0.55 + smooth(0.1, 1, c) * 0.3, face)); o.s = mixf(0.42, 0.8 + t * 0.36 + c * 0.13 + g(u, v) * 0.05, face); o.h = smooth(0.02, 0.2, gap) * 20 + c * 5 + (k.dx * (tone - 0.5) + k.dy * (t - 0.5)) * 16;
    };
  },
  fans() {
    // Fans in rows, as on the curtain of an old picture house. The lower row lies over the one above.
    const n = clouds(4, 4, 104), g = speckle(19); return (u, v, o) => {
      const c = n(u, v), row = Math.floor(v * 8);
      for (let j = row - 1; j <= row + 1; j++) {
        const x = mod(u + (j & 1) * 0.25, 0.5) - 0.25, y = v - j * 0.125, r = Math.hypot(x, y) / 0.25;
        if (r > 1 || y < 0) continue;
        const a = Math.atan2(x, y), rib = Math.abs(mod(a / 0.3927 + 0.5, 1) - 0.5) * 0.0982 * r, line = Math.max(1 - smooth(0.018, 0.034, Math.abs(r - 0.955)), 1 - smooth(0.014, 0.028, Math.abs(r - 0.83)), 1 - smooth(0.02, 0.034, Math.abs(r - 0.33)), r > 0.33 && r < 0.83 ? 1 - smooth(0.0025, 0.005, rib) : 0, r < 0.24 ? 1 : 0);
        o.m = clamp(line); o.s = 0.9 + r * 0.14 + c * 0.06 + g(u, v) * 0.04; o.h = r * 5 + line * 1.5;
        return;
      }
      o.m = 0; o.s = 0.9; o.h = 0;
    };
  },
  'star-board'() {
    // A painted board with a star whose arms are half in the light, a line around it, and the paint worn where people brush past.
    const n = clouds(3, 6, 105), g = clouds(3, 4, 106, 48), f = speckle(20); return (u, v, o) => {
      const x = mod(u, 1) - 0.5, y = mod(v, 1) - 0.485, c = n(u, v), l = g(u, v), e = Math.min(edge(u, 1), edge(v, 1)), a = mod(Math.atan2(x, y) / TAU * 5 + 0.5, 1) - 0.5, r = Math.hypot(x, y), t = Math.abs(a) * TAU / 5;
      const px = r * Math.cos(t), py = r * Math.sin(t), reach = (0.33 - px) * 0.363 - py * 0.932, star = smooth(-0.002, 0.003, reach), ring = 1 - smooth(0.006, 0.009, Math.abs(r - 0.385)), line = 1 - smooth(0.009, 0.012, Math.abs(e - 0.062)), boards = Math.min(edge(v, 0.25), 0.02), worn = smooth(0.55, 0.95, c + l * 0.25);
      o.m = clamp(Math.max(star, ring, line) * (1 - worn * 0.75) + worn * 0.12); o.s = (star && a > 0 ? 0.72 : 1) + l * 0.07 + c * 0.05 + f(u, v) * 0.03 - (1 - smooth(0.002, 0.006, boards)) * 0.45 - (1 - smooth(0.003, 0.008, e)) * 0.3; o.h = smooth(0.001, 0.009, boards) * 4 + l * 0.8 - worn * 0.6;
    };
  },

  // Layers that only appear as the side, top or bottom of another pattern.
  soil() { const p = PAINT.noise(); return (u, v, o) => { p(u, v, o); o.s *= 1 - o.m * 0.3; o.m = 1; }; },
  'grass-side'() {
    // Grass hangs over more than half of the side, so a hill has no brown lines. It is darker than the top, or a low sun would draw pale ones.
    const soil = PAINT.soil(), grass = PAINT.grass(), n = clouds(24, 4, 77, 3), w = clouds(5, 3, 78), b = clouds(96, 2, 111, 3); return (u, v, o) => {
      const deep = 1 - mod(v, 1), hang = clamp(0.62 + n(u, 0.3) * 0.17 + w(u, 0.7) * 0.12 + b(u, 1.1) * 0.05, 0.3, 0.9);
      if (deep < hang) { grass(u, v, o); o.m = 0; o.s *= 0.86 - smooth(hang - 0.3, hang, deep) * 0.2; o.h += 14; } else { soil(u, v, o); o.s *= 0.72 + 0.28 * smooth(hang, hang + 0.09, deep); }
    };
  },
  'log-end'() {
    const w = clouds(4, 4, 79), g = clouds(24, 3, 80); return (u, v, o) => {
      const x = mod(u, 1) - 0.5, y = mod(v, 1) - 0.5, box = Math.max(Math.abs(x), Math.abs(y)), r = mixf(Math.hypot(x, y), box, smooth(0.2, 0.5, box)) + w(u, v) * 0.012, ring = Math.sin(r * TAU * 15), bark = smooth(0.445, 0.455, box + w(v, u) * 0.012), split = (1 - smooth(0.004, 0.012, Math.abs(y - x * 0.4 + w(u, v) * 0.02))) * smooth(0.3, 0.05, Math.abs(x)) * (x > 0 ? 1 : 0);
      o.m = 1 - bark; o.s = bark ? 0.85 + g(u, v) * 0.2 : 0.93 + ring * 0.09 + g(u, v) * 0.05 - split * 0.4; o.h = bark * 5 + ring * 0.7 - split * 3;
    };
  },
};

// ── plants ────────────────────────────────────────────────────────────────
// Four pictures of one metre share a layer. They are drawn with strokes, leaves and heads, back to front, y pointing up from the ground.
// A picture keeps 8 texels free at its sides and on top, so that its neighbour never shows in the distance.
const TILE = SIZE / 2;
/** pattern: which picture, how much it gives way to the wind (0..1), how high it reaches (metres, for its picture on the shelf). */
export const PLANTS = {
  tuft: { sheet: 'plants-grass', tile: 0, sway: 0.5, tall: 0.6 }, tall: { sheet: 'plants-grass', tile: 1, sway: 1, tall: 0.97 }, wheat: { sheet: 'plants-grass', tile: 2, sway: 0.9, tall: 0.97 }, reeds: { sheet: 'plants-grass', tile: 3, sway: 0.6, tall: 0.97 },
  fern: { sheet: 'plants-leaf', tile: 0, sway: 0.4, tall: 0.72 }, twigs: { sheet: 'plants-leaf', tile: 1, sway: 0.1, tall: 0.85 }, bramble: { sheet: 'plants-leaf', tile: 2, sway: 0.25, tall: 0.8 }, toadstool: { sheet: 'plants-leaf', tile: 3, sway: 0, tall: 0.5 },
  daisy: { sheet: 'plants-bloom', tile: 0, sway: 0.6, tall: 0.72 }, poppy: { sheet: 'plants-bloom', tile: 1, sway: 0.7, tall: 0.86 }, spikes: { sheet: 'plants-bloom', tile: 2, sway: 0.7, tall: 0.92 }, sunflower: { sheet: 'plants-bloom', tile: 3, sway: 0.35, tall: 0.97 },
};
export const PLANT_SHEETS = [...new Set(Object.values(PLANTS).map(p => p.sheet))];
const plantPlace = pattern => PLANTS[pattern] ?? null;

/** Paper for one picture. Everything drawn has a mix (0 color, 1 color2), a brightness and a share of pollen. */
class Sketch {
  constructor(seed) { const n = TILE * TILE; this.r = rng(hash('plant', seed)); this.m = new Float32Array(n); this.s = new Float32Array(n); this.c = new Float32Array(n); this.a = new Float32Array(n); }
  between(a, b) { return a + (b - a) * this.r(); }
  dot(x, y, cover, m, s, c) {
    if (cover <= 0 || x < 8 || x > TILE - 9 || y < 0 || y > TILE - 9) return;
    const i = x + y * TILE, k = this.a[i] > 0 ? Math.min(1, cover) : 1;
    this.m[i] = mixf(this.m[i], m, k); this.s[i] = mixf(this.s[i], s, k); this.c[i] = mixf(this.c[i], c, k); this.a[i] = Math.max(this.a[i], Math.min(1, cover));
  }
  /** Fills where inside(x, y) is positive: the distance to the rim in texels. */
  shape(x0, y0, x1, y1, inside, m, s, c = 0) {
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) { const d = inside(x, y); if (d > -0.5) this.dot(x, y, d + 0.5, typeof m === 'function' ? m(x, y) : m, typeof s === 'function' ? s(x, y) : s, c); }
  }
  /** A bent stroke from a to c, pulled towards b, that gets thinner. Its left half is a little lighter. tone, light: [at the foot, at the tip]. */
  stroke([ax, ay], [bx, by], [cx, cy], w0, w1, tone, light) {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) + Math.hypot(cx - bx, cy - by));
    for (let i = 0; i <= n; i++) {
      const t = i / n, k = 1 - t, x = k * k * ax + 2 * k * t * bx + t * t * cx, y = k * k * ay + 2 * k * t * by + t * t * cy, w = mixf(w0, w1, t) / 2, m = mixf(tone[0], tone[1], t), s = mixf(light[0], light[1], t);
      this.shape(x - w - 1, y - w - 1, x + w + 1, y + w + 1, (X, Y) => w - Math.hypot(X - x, Y - y), m, X => s * (X < x ? 1.1 : 0.9));
    }
  }
  /** A leaf from its stem to its tip, widest a little below the middle, with a pale vein. */
  leaf(x, y, angle, long, wide, m, s, vein = 0.16) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    this.shape(x - long, y - long, x + long, y + long, (X, Y) => {
      const p = ((X - x) * sin + (Y - y) * cos) / long, q = Math.abs((X - x) * cos - (Y - y) * sin);
      return p < 0 || p > 1 ? -1 : wide / 2 * Math.sin(Math.PI * p ** 0.8) - q;
    }, m, (X, Y) => { const q = (X - x) * cos - (Y - y) * sin; return s * (Math.abs(q) < 0.9 ? 1 + vein : q < 0 ? 1.06 : 0.9); });
  }
  oval(x, y, rx, ry, angle, m, s, c = 0) {
    const sin = Math.sin(angle), cos = Math.cos(angle), r = Math.max(rx, ry) + 1;
    this.shape(x - r, y - r, x + r, y + r, (X, Y) => (1 - Math.hypot(((X - x) * cos - (Y - y) * sin) / rx, ((X - x) * sin + (Y - y) * cos) / ry)) * Math.min(rx, ry), m, s, c);
  }
  /** Colours spread into the empty paper around what was drawn, so that small copies of the picture keep clean edges. */
  finish() {
    const { m, s, c, a } = this;
    let sum = 0, tone = 0, light = 0;
    for (let i = 0; i < a.length; i++) if (a[i] > 0) { sum++; tone += m[i]; light += s[i]; }
    const known = Uint8Array.from(a, v => (v > 0 ? 1 : 0));
    for (let round = 0; round < 6; round++) {
      const fresh = [];
      for (let y = 1; y < TILE - 1; y++) for (let x = 1; x < TILE - 1; x++) { const i = x + y * TILE; if (!known[i]) for (const j of [i - 1, i + 1, i - TILE, i + TILE]) if (known[j]) { fresh.push(i, j); break; } }
      for (let k = 0; k < fresh.length; k += 2) { const i = fresh[k], j = fresh[k + 1]; m[i] = m[j]; s[i] = s[j]; c[i] = c[j]; known[i] = 1; }
    }
    for (let i = 0; i < a.length; i++) if (!known[i]) { m[i] = tone / sum; s[i] = light / sum; }
    return this;
  }
}
/** Blades of grass that fan out from the middle. */
function blades(p, count, low, high, spread, width, tone) {
  for (let i = 0; i < count; i++) {
    const back = 1 - i / count, x = 128 + p.between(-1, 1) * spread, tall = p.between(low, high) * (0.8 + back * 0.25), lean = (x - 128) * p.between(0.25, 0.75) + p.between(-22, 22), t = p.r();
    p.stroke([x, 0], [x + lean * 0.15, tall * 0.62], [x + lean, tall], width * p.between(0.8, 1.2), 1.4, [tone * 0.1, tone * (0.35 + t * 0.65)], [0.62 - back * 0.14, 1.28 - back * 0.4 + t * 0.12]);
  }
}
const stem = (p, x, tall, lean, w = 3.4) => { p.stroke([x, 0], [x + lean * 0.2, tall * 0.55], [x + lean, tall], w, w * 0.7, [0, 0], [0.6, 1]); return [x + lean, tall]; };

const PICTURES = {
  tuft(p) { blades(p, 30, 70, 146, 62, 8.5, 0.5); },
  tall(p) {
    blades(p, 34, 120, 226, 88, 8.5, 0.55);
    for (let i = 0; i < 6; i++) { const [x, y] = stem(p, p.between(50, 206), p.between(196, 226), p.between(-20, 20), 2.6); for (let k = 0; k < 9; k++) p.oval(x + (k & 1 ? 3 : -3), y - 26 + k * 5, 3, 5.5, k & 1 ? 0.4 : -0.4, 1, 0.95 + p.r() * 0.3); }
  },
  wheat(p) {
    blades(p, 12, 60, 130, 88, 6.5, 0.25);
    for (let i = 0; i < 11; i++) {
      const [x, y] = stem(p, 30 + i * 19.6 + p.between(-7, 7), p.between(148, 196), p.between(-14, 14), 3.6), a = p.between(-0.16, 0.16), l = p.between(0.86, 1.12);
      for (let k = 0; k < 12; k++) { const d = k * 3.7, side = k & 1 ? 1 : -1, X = x + Math.sin(a) * d + side * 3.6, Y = y + Math.cos(a) * d; if (k > 3) p.stroke([X, Y], [X + side * 3, Y + 9], [X + side * 6 + a * 20, Math.min(Y + 24, 246)], 1.7, 1, [0.8, 1], [1.05 * l, 1.25 * l]); p.oval(X, Y, 3.7, 6, a + side * 0.42, 1, (0.86 + (k % 3) * 0.12) * l); }
    }
  },
  reeds(p) {
    for (let i = 0; i < 15; i++) { const x = p.between(30, 226), tall = p.between(130, 236), lean = (x - 128) * 0.3 + p.between(-26, 26); p.stroke([x, 0], [x + lean * 0.1, tall * 0.7], [x + lean, tall], 9, 1.4, [0, 0.12], [0.55, 1.2]); }
    for (const [x0, tall] of [[62, 176], [104, 206], [150, 190], [196, 166]]) {
      const [x, y] = stem(p, x0, tall, p.between(-10, 10), 4.4);
      p.stroke([x, y], [x, y + 8], [x, y + 34], 2.4, 1.4, [0.2, 0.2], [1.2, 1.2]);
      p.shape(x - 9, y - 40, x + 9, y + 12, (X, Y) => 7.4 - Math.hypot(X - x, Math.max(0, Math.abs(Y - y + 14) - 17)), 1, X => 1.12 - Math.abs(X - x + 2) * 0.07);
    }
  },
  fern(p) {
    for (let i = 0; i < 11; i++) {
      const side = i & 1 ? 1 : -1, reach = p.between(20, 104) * side * (i > 8 ? 0.4 : 1), tall = p.between(96, 184) - Math.abs(reach) * 0.25, x0 = 128 + side * p.between(0, 14), light = 0.62 + i * 0.05;
      const at = t => { const k = 1 - t; return [k * k * x0 + 2 * k * t * (x0 + reach * 0.35) + t * t * (x0 + reach), 2 * k * t * tall * 1.12 + t * t * tall * 0.86]; };
      p.stroke(at(0), [x0 + reach * 0.35, tall * 1.12], at(1), 3.4, 1.4, [0.5, 0.2], [0.55, light]);
      for (let k = 3; k < 22; k++) {
        const t = k / 22, [x, y] = at(t), [X, Y] = at(t + 0.02), a = Math.atan2(X - x, Y - y), long = 27 * Math.sin(Math.PI * (0.12 + t * 0.86)) ** 0.8;
        for (const s of [-1, 1]) p.leaf(x, y, a + s * 1.12, long, 6.6, 0.1 + p.r() * 0.3, light * (0.86 + t * 0.32), 0.1);
      }
    }
  },
  twigs(p) {
    const grow = (x, y, a, long, w, left) => {
      const X = x + Math.sin(a) * long, Y = y + Math.cos(a) * long, bend = p.between(-6, 6);
      p.stroke([x, y], [(x + X) / 2 + bend, (y + Y) / 2], [X, Y], w, w * 0.68, [p.r() * 0.6, p.r() * 0.6], [0.66 + (5 - left) * 0.08, 0.76 + (5 - left) * 0.09]);
      if (left > 0) for (let i = 0, n = left > 3 ? 3 : 2; i < n; i++) grow(X, Y, a + (i - (n - 1) / 2) * p.between(0.5, 0.95) + p.between(-0.15, 0.15), long * p.between(0.62, 0.84), Math.max(w * 0.68, 2), left - 1);
    };
    for (const [x, a] of [[122, -0.42], [128, 0.04], [134, 0.5]]) grow(x, 0, a, p.between(50, 58), 9, 4);
  },
  bramble(p) {
    for (let i = 0; i < 12; i++) {
      const x0 = p.between(62, 194), x1 = x0 + (x0 - 128) * 0.55 + p.between(-34, 34), tall = p.between(88, 196), l = 0.6 + i * 0.042;
      p.stroke([x0, 0], [x0, tall], [x1, tall * 0.92], 4.2, 2.2, [0.25, 0.1], [0.5, l]);
      for (let k = 2; k < 9; k++) { const t = k / 8, q = 1 - t, x = q * q * x0 + 2 * q * t * x0 + t * t * x1, y = 2 * q * t * tall + t * t * tall * 0.92, a = p.between(-1, 1) + (k & 1 ? 1.5 : -1.5); for (const s of [-0.75, 0.75, 0]) p.leaf(x, y, a + s, 24, 14, 0, l * p.between(0.8, 1.15)); }
    }
    for (let i = 0; i < 17; i++) { const x = p.between(52, 204), y = p.between(48, 170); for (const [dx, dy] of [[-3.5, 3], [3.5, 3], [0, -2.5]]) p.oval(x + dx, y + dy, 4.6, 4.6, 0, 1, (X, Y) => 0.72 + 0.09 * (Y - y - dy) - 0.07 * (X - x - dx)); }
  },
  toadstool(p) {
    for (const [x, tall, r, lean] of [[74, 62, 25, -8], [186, 74, 27, 7], [128, 112, 40, 2], [98, 30, 16, -3], [160, 36, 17, 4]]) {
      const X = x + lean, at = tall - r * 0.18;
      p.stroke([x, 0], [x, tall * 0.5], [X, tall], r * 0.42, r * 0.3, [0, 0], [0.78, 1]);
      p.oval(X, at, r * 0.94, r * 0.2, 0, 0, 0.6);
      p.shape(X - r - 1, at - 2, X + r + 1, at + r, (a, b) => Math.min((1 - Math.hypot((a - X) / r, (b - at) / (r * 0.82))) * r * 0.82, b - at + 1.2), 1, (a, b) => 0.7 + 0.5 * (b - at) / r - 0.14 * (a - X) / r);
      for (const [dx, dy, k] of [[-0.5, 0.3, 0.13], [0.06, 0.52, 0.15], [0.52, 0.26, 0.11], [-0.12, 0.16, 0.09]]) p.oval(X + dx * r, at + dy * r, k * r, k * r * 0.8, 0, 0, 1.12);
    }
  },
  daisy(p) {
    blades(p, 18, 34, 84, 72, 7, 0);
    for (const [x, tall] of [[58, 96], [190, 104], [92, 146], [160, 158], [126, 116], [206, 150], [40, 138]]) {
      const [X, Y] = stem(p, x, tall, p.between(-12, 12)), turn = p.r() * 3, flat = p.between(0.72, 0.95);
      for (let k = 0; k < 12; k++) { const a = turn + k * TAU / 12; p.oval(X + Math.sin(a) * 13.5, Y + Math.cos(a) * 13.5 * flat, 4.7, 9.5, Math.atan2(Math.sin(a), Math.cos(a) * flat), 1, 0.9 + (k % 3) * 0.08); }
      p.oval(X, Y, 7.4, 7.4 * flat, 0, 1, (a, b) => 1.02 + (b - Y) * 0.03, 1);
    }
  },
  poppy(p) {
    blades(p, 16, 40, 96, 64, 6, 0);
    for (const [x, tall, bud] of [[86, 92, 1], [198, 116, 1], [62, 150], [174, 142], [118, 186], [212, 176], [146, 98]]) {
      const [X, Y] = stem(p, x, tall, p.between(-14, 14), 3);
      if (bud) { p.oval(X, Y + 5, 5.5, 9, 0.2, 0.12, 0.95); continue; }
      const deep = (a, b) => 0.66 + 0.5 * Math.min(1, Math.hypot(a - X, b - Y) / 20);
      for (const [dx, dy, rx, ry, l] of [[0, 9, 19, 14, 0.8], [-11, 2, 14, 15, 0.92], [11, 2, 14, 15, 0.98], [0, -5, 18, 12, 1.1]]) p.oval(X + dx, Y + dy, rx, ry, 0, 1, (a, b) => deep(a, b) * l);
      p.oval(X, Y + 1, 5.6, 5, 0, 1, 0.1);
    }
  },
  spikes(p) {
    blades(p, 20, 50, 110, 60, 6, 0);
    for (let i = 0; i < 11; i++) {
      const x = 34 + i * 18.8 + p.between(-5, 5), tall = p.between(166, 230), lean = (x - 128) * 0.12 + p.between(-6, 6), [X, Y] = stem(p, x, tall, lean, 3), from = tall * 0.46, l = p.between(0.82, 1.14);
      for (let y = from, k = 0; y < tall; y += 8, k++) { const t = (y - from) / (tall - from), r = mixf(7.4, 2.6, t) * smooth(-0.12, 0.16, t), cx = X - lean * (1 - (y / Y)) * 0.9; for (const s of [-1, 1, 0]) p.oval(cx + s * r * 0.8, y + (s ? 0 : 4), r * 0.62, 5, s * 0.7, 1, l * (0.76 + 0.32 * t + (s < 0 ? 0.12 : s ? 0 : 0.06))); }
    }
  },
  sunflower(p) {
    for (const [x, tall, lean, r] of [[186, 124, 10, 23], [106, 194, -6, 35]]) {
      const [X, Y] = stem(p, x, tall, lean, r * 0.2);
      for (const [t, side] of [[0.3, 1], [0.42, -1], [0.58, 1], [0.7, -1]]) p.leaf(x + lean * t * t, tall * t, side * 1.15, r * 1.75, r * 1.05, 0, 0.72 + t * 0.35);
      for (const [ring, l] of [[0, 0.8], [0.5, 1.06]]) for (let k = 0; k < 15; k++) p.leaf(X + Math.sin((k + ring) * TAU / 15) * r * 0.5, Y + Math.cos((k + ring) * TAU / 15) * r * 0.5, (k + ring) * TAU / 15, r * 0.92, r * 0.36, 1, l * (0.92 + (k % 3) * 0.07), 0.06);
      p.oval(X, Y, r * 0.58, r * 0.58, 0, 1, (a, b) => { const d = Math.hypot(a - X, b - Y) / r; return (d > 0.4 ? 0.3 : 0.17) + ((a + b) & 3 ? 0 : 0.07); });
    }
  },
};

/** One layer with its four pictures: [mix, brightness, pollen, coverage] per texel. */
function drawSheet(name) {
  const bytes = new Uint8Array(SIZE * SIZE * 4);
  for (const [pattern, { sheet, tile }] of Object.entries(PLANTS)) {
    if (sheet !== name) continue;
    const p = new Sketch(pattern);
    PICTURES[pattern](p);
    p.finish();
    for (let y = 0, i = 0; y < TILE; y++) for (let x = 0; x < TILE; x++, i++) {
      const o = (x + (tile & 1) * TILE + (y + (tile >> 1) * TILE) * SIZE) * 4;
      bytes[o] = clamp(p.m[i]) * 255; bytes[o + 1] = clamp(p.s[i] * 0.5) * 255; bytes[o + 2] = clamp(p.c[i]) * 255; bytes[o + 3] = clamp(p.a[i]) * 255;
    }
  }
  return bytes;
}

/** Layer names in the order of the texture array. */
export const LAYERS = [...Object.keys(PAINT), ...PLANT_SHEETS];
const FACES = {                                       // pattern -> [sides, top, bottom] where they differ
  grass: ['grass-side', 'grass', 'soil'], log: ['log', 'log-end', 'log-end'], strata: ['strata', 'stone', 'stone'], bands: ['bands', 'stone', 'stone'], window: ['window', 'flat', 'flat'],
  rungs: ['rungs', 'flat', 'flat'], belt: ['flat', 'belt', 'flat'], vent: ['vent', 'flat', 'flat'], shingle: ['shingle', 'shingle', 'flat'], screen: ['screen', 'flat', 'flat'],
  books: ['books', 'plank', 'plank'], wallpaper: ['wallpaper', 'flat', 'flat'], timber: ['timber', 'plank', 'plank'], 'star-board': ['star-board', 'plank', 'plank'],
  path: ['asphalt', 'asphalt', 'asphalt'], furrow: ['noise', 'sand', 'noise'], litter: ['soil', 'leaves', 'soil'],          // no layer of their own, only put together anew
};
/** The three layers of a pattern: sides, top, bottom. Unknown names look flat. For a plant: its layer, and twice which of the four pictures it is. */
export function layersOf(pattern) {
  const plant = plantPlace(pattern);
  if (plant) return [LAYERS.indexOf(plant.sheet), plant.tile, plant.tile];
  const names = FACES[pattern] ?? [pattern, pattern, pattern];
  return names.map(n => Math.max(0, LAYERS.indexOf(n)));
}

/** Paints one layer and returns its bytes. Takes some 30 to 90 ms, so only workers call it. */
export function paintLayer(index) {
  if (PLANT_SHEETS.includes(LAYERS[index])) return drawSheet(LAYERS[index]);
  const paint = PAINT[LAYERS[index]](), N = SIZE * SIZE, heights = new Float32Array(N), bytes = new Uint8Array(N * 4), o = { m: 0, s: 1, h: 0 };
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
    o.m = 0; o.s = 1; o.h = 0;
    paint((x + 0.5) * SPAN / SIZE, (y + 0.5) * SPAN / SIZE, o);
    bytes[i * 4] = clamp(o.m) * 255; bytes[i * 4 + 1] = clamp(o.s * 0.5) * 255; heights[i] = o.h;
  }
  const texel = SPAN * 1000 / SIZE, slope = d => 127.5 + clamp(-d / (2 * texel) * 0.7, -1, 1) * 127.5;
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) {
    const row = y * SIZE, up = ((y + 1) & (SIZE - 1)) * SIZE, down = ((y - 1) & (SIZE - 1)) * SIZE;
    bytes[i * 4 + 2] = slope(heights[row + ((x + 1) & (SIZE - 1))] - heights[row + ((x - 1) & (SIZE - 1))]);
    bytes[i * 4 + 3] = slope(heights[up + x] - heights[down + x]);
  }
  return bytes;
}
