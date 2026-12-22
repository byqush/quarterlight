// Paints the surface patterns. Every pattern is a square that repeats every two metres, drawn once by the workers and kept as one layer of a
// texture array with mipmaps, so a wall shows mortar and grain up close and calmly fades to its average colour in the distance.
//
// A layer stores four bytes per texel: [mix between color and color2, brightness (128 = unchanged), slope along u, slope along v].
// Painters receive u, v in metres (0..2) and fill `out`: m = mix 0..1, s = brightness around 1, h = height in millimetres.
// On walls v points up, on floors v points along +Z. Whatever is drawn must join at the edges, and per cell patterns must repeat every metre.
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
    const n = clouds(3, 6, 4), t = clouds(6, 4, 5, 24);
    return (u, v, o) => { const c = n(u, v), w = t(u, v); o.m = smooth(-0.6, 1, c) * 0.4; o.s = 1 + w * 0.05 + c * 0.03; o.h = w * 1.6 + c * 1.2; };
  },
  velvet() {
    const n = clouds(4, 3, 6), g = speckle(3);
    return (u, v, o) => { const f = Math.sin((u + n(u, v) * 0.045) * TAU * 4); o.m = 0.42 - f * 0.34; o.s = 1 + g(u, v) * 0.09 + f * 0.14; o.h = f * 11; };
  },
  cloth() {
    const n = clouds(8, 3, 7);
    return (u, v, o) => {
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
    const n = clouds(8, 5, 8), g = speckle(4);
    return (u, v, o) => {
      const row = Math.floor(v * 8), x = u + (row & 1) * 0.125, col = Math.floor(mod(x, 2) * 4), c = n(u, v);
      const d = Math.min(edge(x, 0.25), edge(v, 0.125)) + c * 0.0022, t = pick(8, col, row), face = smooth(0.0035, 0.0085, d);
      o.m = clamp(1 - face + smooth(0.55, 1, c) * 0.25);
      o.s = face ? 0.84 + t * 0.34 + c * 0.07 + g(u, v) * 0.05 : 0.95 + g(u, v) * 0.08;
      o.h = smooth(0.002, 0.012, d) * 6 + c * 1 * face;
    };
  },
  tile() {
    const n = clouds(4, 3, 9);
    return (u, v, o) => {
      const d = Math.min(edge(u, 0.25), edge(v, 0.25)), t = pick(9, Math.floor(mod(u, 2) * 4), Math.floor(mod(v, 2) * 4));
      o.m = 1 - smooth(0.004, 0.0075, d); o.s = 0.93 + t * 0.14 + n(u, v) * 0.03; o.h = smooth(0.003, 0.02, d) * 4 + n(u, v) * 0.35;
    };
  },
  checker() {
    const n = clouds(4, 5, 10);
    return (u, v, o) => {
      const d = Math.min(edge(u, 0.5), edge(v, 0.5)), dark = (Math.floor(u * 2) + Math.floor(v * 2)) & 1, c = n(u, v);
      o.m = mixf(0.5, dark, smooth(0, 0.004, d)); o.s = 0.94 + pick(10, Math.floor(mod(u, 2) * 2), Math.floor(mod(v, 2) * 2)) * 0.1 + c * 0.06; o.h = smooth(0.001, 0.007, d) * 1.6;
    };
  },
  slab() {
    const n = clouds(6, 6, 11), g = speckle(5);
    return (u, v, o) => {
      const d = Math.min(edge(u, 1), edge(v, 1)), c = n(u, v), t = pick(11, Math.floor(mod(u, 2)), Math.floor(mod(v, 2)));
      o.m = clamp(1 - smooth(0.007, 0.013, d + c * 0.002) + smooth(0.3, 1.1, c) * 0.35); o.s = 0.94 + t * 0.12 + c * 0.07 + g(u, v) * 0.05; o.h = smooth(0.004, 0.022, d) * 7 + c * 1.1;
    };
  },
  panel() {
    const n = clouds(3, 6, 12), g = speckle(6), pits = points(28, 12);
    return (u, v, o) => {
      const c = n(u, v), seam = Math.min(edge(u, 2), edge(v, 1)), hx = edge(u - 0.5, 1), hy = edge(v - 0.25, 0.5), hole = 1 - smooth(0.016, 0.021, Math.hypot(hx, hy)), p = pits(u, v), pit = p.id > 0.72 ? 1 - smooth(0.05, 0.13, p.f1) : 0;
      o.m = clamp(1 - smooth(0.004, 0.008, seam) + hole + pit * 0.7 + smooth(0, 1.1, c) * 0.5); o.s = 1 + c * 0.06 + g(u, v) * 0.05 - hole * 0.3; o.h = smooth(0.002, 0.01, seam) * 4 - hole * 6 - pit * 2 + c * 0.8;
    };
  },
  roof() {
    const n = clouds(8, 4, 13);
    return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 4), x = u + (row & 1) * 0.125, fx = mod(x, 0.25) / 0.25 - 0.5, fy = mod(v, 0.25) / 0.25, round = fy - (0.24 - Math.sqrt(Math.max(0, 0.25 - fx * fx)) * 0.48);
      const lap = smooth(-0.02, 0.05, round), t = pick(13, Math.floor(mod(x, 2) * 4), row), c = n(u, v);
      o.m = clamp(1 - lap + smooth(0.18, 0, round) * 0.35 + smooth(0.46, 0.5, Math.abs(fx)) * 0.5); o.s = 0.82 + t * 0.3 + c * 0.06 + (1 - fy) * 0.12; o.h = (1 - fy) * 16 * lap + c;
    };
  },
  stone() {
    const n = clouds(3, 6, 14), w = clouds(5, 4, 15), p = points(5, 14), g = speckle(7);
    return (u, v, o) => {
      const c = n(u, v), k = p(mod(u + w(u, v) * 0.09, 2), mod(v + w(v, u) * 0.09, 2)), crack = 1 - smooth(0.012, 0.055, k.f2 - k.f1), t = k.id;
      o.m = clamp(crack * 0.75 + smooth(-0.2, 1, c) * 0.6); o.s = 0.9 + t * 0.2 + c * 0.13 + g(u, v) * 0.06 - crack * 0.12; o.h = c * 8 + t * 5 - crack * 6;
    };
  },
  cobble() {
    const p = points(9, 16, 0.62), n = clouds(12, 4, 17);
    return (u, v, o) => {
      const c = n(u, v), k = p(u, v), gap = k.f2 - k.f1 + c * 0.05, top = smooth(0.05, 0.42, gap);
      o.m = 1 - smooth(0.05, 0.16, gap); o.s = 0.8 + k.id * 0.32 + c * 0.09 + top * 0.08; o.h = top * 22 + c * 1.5;
    };
  },
  strata() {
    const w = clouds(2, 4, 18), l = clouds(1, 6, 19, 12), g = speckle(8);
    return (u, v, o) => { const c = l(u, mod(v + w(u, v) * 0.05, 2)); o.m = smooth(-0.25, 0.5, c); o.s = 1 + g(u, v) * 0.06 + c * 0.1; o.h = c * 9; };
  },
  marble() {
    const n = clouds(2, 6, 20), k = clouds(3, 5, 21), t = clouds(2, 3, 22);
    return (u, v, o) => {
      const a = Math.abs(n(u, v)), b = Math.abs(k(u, v)), fade = smooth(-0.5, 0.6, t(u, v));
      o.m = clamp((1 - smooth(0, 0.045, a)) * fade * 0.9 + (1 - smooth(0, 0.02, b)) * 0.4 + (1 - smooth(0, 0.35, a)) * 0.16); o.s = 1 + t(u, v) * 0.05; o.h = 0;
    };
  },
  terrazzo() {
    const p = points(44, 23, 1), q = points(90, 24, 1), n = clouds(8, 3, 23);
    return (u, v, o) => {
      const a = p(u, v), big = a.id > 0.45 ? smooth(0.1, 0.17, a.f2 - a.f1) * (1 - smooth(0.42, 0.5, a.f1)) : 0, tone = a.id;
      const b = q(u, v), small = b.id > 0.7 ? 1 - smooth(0.26, 0.36, b.f1) : 0, chip = Math.max(big, small * 0.8);
      o.m = chip * (0.45 + 0.55 * pick(23, Math.floor(tone * 997))); o.s = mixf(1 + n(u, v) * 0.03, 0.66 + pick(24, Math.floor(tone * 997)) * 0.62, chip); o.h = 0;
    };
  },
  grass() {
    const n = clouds(3, 5, 25), blades = clouds(64, 3, 26, 48), p = points(52, 27, 1);
    return (u, v, o) => {
      const c = n(u, v), b = blades(u, v), k = p(u, v), tuft = 1 - smooth(0, 0.75, k.f1);
      o.m = smooth(0.75, 1.3, c - b * 0.2) * 0.45; o.s = 0.86 + b * 0.3 + c * 0.14 + tuft * (k.id - 0.35) * 0.45; o.h = b * 4 + tuft * 7 + c * 6;
    };
  },
  asphalt() {
    const p = points(120, 28, 1), n = clouds(4, 5, 29), w = clouds(2, 5, 30);
    return (u, v, o) => {
      const k = p(u, v), c = n(u, v), stone = 1 - smooth(0.2, 0.52, k.f1), crack = (1 - smooth(0.004, 0.014, Math.abs(w(u, v)))) * smooth(0.25, 0.6, c);
      o.m = stone * smooth(0.45, 1, k.id) * 0.75; o.s = 0.94 + c * 0.08 + stone * (k.id - 0.5) * 0.3 - crack * 0.5; o.h = stone * 2 - crack * 4 + c;
    };
  },
  sand() {
    const n = clouds(3, 4, 31), g = speckle(9);
    return (u, v, o) => { const c = n(u, v), r = Math.sin((v + c * 0.09) * TAU * 6 + Math.sin(u * TAU) * 0.6); o.m = clamp(0.32 - r * 0.2 + c * 0.25); o.s = 1 + g(u, v) * 0.08 + r * 0.03; o.h = r * 5 + c * 5 + g(u, v) * 0.25; };
  },
  snow() {
    const n = clouds(3, 5, 32), g = speckle(10);
    return (u, v, o) => { const c = n(u, v), spark = g(u, v) > 0.985 ? 0.22 : 0; o.m = smooth(0, 1.1, -c) * 0.55; o.s = 0.99 + c * 0.03 + spark + g(u, v) * 0.02; o.h = c * 9 + g(u, v) * 0.3; };
  },
  ice() {
    const n = clouds(3, 5, 33), p = points(4, 34), w = clouds(6, 4, 35);
    return (u, v, o) => {
      const k = p(mod(u + w(u, v) * 0.05, 2), mod(v + w(v, u) * 0.05, 2)), crack = 1 - smooth(0.004, 0.03, k.f2 - k.f1), c = n(u, v);
      o.m = clamp(crack * 0.85 + smooth(0.1, 1.1, c) * 0.5); o.s = 1 + c * 0.05; o.h = c * 1.6 + crack * 0.8;
    };
  },
  leaves() {
    const p = points(17, 36, 1), q = points(23, 37, 1), n = clouds(3, 4, 38);
    return (u, v, o) => {
      const leaf = (k, tilt) => { const a = k.id * TAU, x = k.dx * Math.cos(a) + k.dy * Math.sin(a), y = k.dy * Math.cos(a) - k.dx * Math.sin(a), d = Math.hypot(x * 0.85, y * 1.75); return { in: 1 - smooth(0.5, 0.58, d), vein: 1 - smooth(0.01, 0.04, Math.abs(y)), h: (1 - d) * 6 + x * tilt }; };
      const a = leaf(p(u, v), 13), top = p(u, v).id, b = leaf(q(u, v), 10), under = q(u, v).id, c = n(u, v);
      if (a.in > 0.5) { o.m = clamp(0.28 - top * 0.3 + a.vein * 0.12); o.s = 0.86 + top * 0.36 + c * 0.1; o.h = a.h + 9; } else if (b.in > 0.5) { o.m = 0.6 + under * 0.15; o.s = 0.72 + under * 0.25 + c * 0.08; o.h = b.h; } else { o.m = 1; o.s = 0.5; o.h = -8; }
    };
  },
  crystal() {
    const p = points(5, 39, 1), n = clouds(4, 4, 40);
    return (u, v, o) => {
      const k = p(u, v), a = k.id * TAU * 3, rim = 1 - smooth(0.012, 0.05, k.f2 - k.f1), c = n(u, v);
      o.m = clamp(rim * 0.9 + smooth(0.55, 1, pick(39, Math.floor(k.id * 997))) * 0.3 + c * 0.1); o.s = 0.72 + pick(40, Math.floor(k.id * 997)) * 0.5 + rim * 0.3; o.h = (k.dx * Math.cos(a) + k.dy * Math.sin(a)) * 95;
    };
  },
  ore() {
    const base = PAINT.stone(), p = points(7, 41, 1), q = points(26, 42, 1);
    return (u, v, o) => {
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
    const g = clouds(3, 5, 45, 48), n = clouds(3, 4, 46), f = speckle(11);
    return (u, v, o) => {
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
    const g = clouds(40, 3, 49, 4), n = clouds(5, 4, 50);
    return (u, v, o) => {
      const row = Math.floor(mod(v, 2) * 4), x = mod(u + pick(49, row) * 0.25 + n(u, 0.1) * 0.03, 2), col = Math.floor(x * 6), t = pick(50, col, row), fy = mod(v, 0.25) / 0.25, d = edge(x, 1 / 6), l = g(u, v);
      o.m = clamp(1 - smooth(0.002, 0.007, d) + smooth(0.07, 0, fy) + smooth(0.8, 1, fy) * 0.4 + l * 0.25); o.s = 0.8 + t * 0.34 + l * 0.08; o.h = (1 - fy) * 15 + smooth(0.001, 0.009, d) * 3 + l;
    };
  },
  crate() {
    const g = clouds(3, 5, 51, 40), k = clouds(40, 5, 52, 3);
    return (u, v, o) => {
      const x = mod(u, 1), y = mod(v, 1), e = Math.min(edge(u, 1), edge(v, 1)), across = Math.abs(x - y) * 0.707, standing = edge(u, 1) < 0.13 && edge(v, 1) >= edge(u, 1), frame = e < 0.13, brace = !frame && across < 0.065;
      const l = frame && standing ? k(u, v) : g(u, v), d = frame ? Math.min(0.13 - e, e + 0.02) : brace ? 0.065 - across : edge(v, 0.185);
      o.m = clamp(1 - smooth(0.002, 0.008, d) + smooth(0.2, 1, l) * 0.45); o.s = (frame ? 1.08 : brace ? 1 : 0.8) + l * 0.09; o.h = (frame ? 16 : brace ? 11 : 0) + l * 0.7 + smooth(0, 0.01, d) * 3;
    };
  },
  plate() {
    const n = clouds(3, 6, 53), g = clouds(4, 4, 54, 48);
    return (u, v, o) => {
      const d = Math.min(edge(u, 1), edge(v, 1)), a = edge(edge(u, 1) - 0.0625, 0.21875), b = edge(edge(v, 1) - 0.0625, 0.21875), line = Math.abs(d - 0.0625) < 0.03, r = Math.hypot(a, b), rivet = line ? 1 - smooth(0.011, 0.018, r) : 0, c = n(u, v), wear = smooth(0.35, 1.1, c);
      o.m = clamp(1 - smooth(0.003, 0.007, d) + wear * 0.55 + (line ? smooth(0.028, 0.018, r) * 0.35 * (1 - rivet) : 0)); o.s = 1 + c * 0.06 + g(u, v) * 0.03 + rivet * 0.12; o.h = smooth(0.002, 0.012, d) * 4 + (line ? Math.sqrt(Math.max(0, 1 - (r / 0.018) ** 2)) * 7 : 0) + g(u, v) * 0.15;
    };
  },
  tread() {
    const n = clouds(3, 5, 55);
    return (u, v, o) => {
      const i = Math.floor(mod(u, 2) * 8), j = Math.floor(mod(v, 2) * 8), x = mod(u, 0.125) - 0.0625, y = mod(v, 0.125) - 0.0625, s = (i + j) & 1 ? 1 : -1, a = (x + y * s) * 0.707, b = (x * s - y) * 0.707 * s, d = Math.hypot(a / 0.052, b / 0.015), up = 1 - smooth(0.7, 1.05, d), c = n(u, v);
      o.m = clamp((1 - up) * 0.45 + smooth(0.2, 1, c) * 0.35); o.s = 0.96 + up * 0.16 + c * 0.05; o.h = up * 5;
    };
  },
  brushed() { const a = clouds(2, 4, 56, 128), n = clouds(3, 3, 57); return (u, v, o) => { const l = a(u, v); o.m = clamp(0.3 + l * 0.35 + n(u, v) * 0.15); o.s = 1 + l * 0.06; o.h = l * 0.35; }; },
  corrugated() { const n = clouds(3, 5, 58); return (u, v, o) => { const w = Math.cos(u * TAU * 8), c = n(u, v); o.m = clamp(0.4 - w * 0.36 + smooth(0.3, 1.1, c) * 0.3); o.s = 1 + w * 0.09 + c * 0.05; o.h = w * 11; }; },
  vent() {
    const n = clouds(4, 4, 59);
    return (u, v, o) => {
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
    const n = clouds(4, 4, 63);
    return (u, v, o) => {
      const x = mod(u, 1), y = mod(v, 1), e = Math.min(edge(u, 1), edge(v, 1)), i = Math.floor(mod(u, 2)) + 2 * Math.floor(mod(v, 2)), bar = Math.min(Math.abs(x - 0.5), Math.abs(y - 0.58)), pane = smooth(0.15, 0.156, e) * smooth(0.016, 0.02, bar);
      const curtain = smooth(0.24 + pick(63, i) * 0.12, 0.2, Math.min(x, 1 - x)), fold = Math.sin(x * TAU * 14), sill = y < 0.15 && y > 0.1 ? 1 : 0;
      o.m = pane; o.s = pane ? 0.62 + y * 0.5 - curtain * (0.24 + fold * 0.07) + n(u, v) * 0.05 : 1 + n(u, v) * 0.06 + sill * 0.12; o.h = (1 - pane) * 24 + sill * 9;
    };
  },
  carpet() {
    const r = rng(64), marks = Array.from({ length: 26 }, (_, i) => ({ x: r() * 2, y: r() * 2, a: r() * TAU, k: i % 4, s: 0.09 + r() * 0.08 })), g = speckle(14);
    return (u, v, o) => {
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

  // Layers that only appear as the side, top or bottom of another pattern.
  soil() { const p = PAINT.noise(); return (u, v, o) => { p(u, v, o); o.s *= 1 - o.m * 0.3; o.m = 1; }; },
  'grass-side'() {
    const soil = PAINT.soil(), grass = PAINT.grass(), n = clouds(24, 4, 77, 3), w = clouds(5, 3, 78);
    return (u, v, o) => {
      const deep = 1 - mod(v, 1), hang = 0.14 + n(u, 0.3) * 0.09 + w(u, 0.7) * 0.05;
      if (deep < hang) { grass(u, v, o); o.m = 0; o.s *= 0.82 + (1 - deep / hang) * 0.25; o.h += 14; } else { soil(u, v, o); o.s *= 0.72 + 0.28 * smooth(hang, hang + 0.09, deep); }
    };
  },
  'log-end'() {
    const w = clouds(4, 4, 79), g = clouds(24, 3, 80);
    return (u, v, o) => {
      const x = mod(u, 1) - 0.5, y = mod(v, 1) - 0.5, box = Math.max(Math.abs(x), Math.abs(y)), r = mixf(Math.hypot(x, y), box, smooth(0.2, 0.5, box)) + w(u, v) * 0.012, ring = Math.sin(r * TAU * 15), bark = smooth(0.445, 0.455, box + w(v, u) * 0.012), split = (1 - smooth(0.004, 0.012, Math.abs(y - x * 0.4 + w(u, v) * 0.02))) * smooth(0.3, 0.05, Math.abs(x)) * (x > 0 ? 1 : 0);
      o.m = 1 - bark; o.s = bark ? 0.85 + g(u, v) * 0.2 : 0.93 + ring * 0.09 + g(u, v) * 0.05 - split * 0.4; o.h = bark * 5 + ring * 0.7 - split * 3;
    };
  },
};

/** Layer names in the order of the texture array. */
export const LAYERS = Object.keys(PAINT);
const FACES = {                                       // pattern -> [sides, top, bottom] where they differ
  grass: ['grass-side', 'grass', 'soil'], log: ['log', 'log-end', 'log-end'], strata: ['strata', 'stone', 'stone'], window: ['window', 'flat', 'flat'],
  rungs: ['rungs', 'flat', 'flat'], belt: ['flat', 'belt', 'flat'], vent: ['vent', 'flat', 'flat'], shingle: ['shingle', 'shingle', 'flat'], screen: ['screen', 'flat', 'flat'],
};
/** The three layers of a pattern: sides, top, bottom. Unknown names look flat. */
export function layersOf(pattern) {
  const names = FACES[pattern] ?? [pattern, pattern, pattern];
  return names.map(n => Math.max(0, LAYERS.indexOf(n)));
}

/** Paints one layer and returns its bytes. Takes some 30 to 90 ms, so only workers call it. */
export function paintLayer(index) {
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
