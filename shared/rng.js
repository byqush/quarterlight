// Deterministic randomness and noise: the same seed gives the same world everywhere.

/** 32-bit hash of a string or of integers. */
export function hash(...parts) {
  let h = 2166136261;
  for (const p of parts) {
    if (typeof p === 'string') for (let i = 0; i < p.length; i++) h = Math.imul(h ^ p.charCodeAt(i), 16777619);
    else { h = Math.imul(h ^ (p | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); }
  }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
  return h >>> 0;
}

/** Seeded generator: r() in [0,1), r.int(a,b) inclusive, r.pick(list), r.chance(p), r.range(a,b), r.shuffle(list), r.fork(name). */
export function rng(seed) {
  let s = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.chance = p => r() < p;
  r.pick = list => list[Math.floor(r() * list.length)];
  r.shuffle = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  r.fork = name => rng(hash(s, String(name)));
  return r;
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

/** Gradient noise bound to a seed. noise2/noise3 return about -1..1; fbm2/fbm3 stack octaves; ridge2 makes mountain crests; cell2 returns Worley distances [f1, f2, cellHash]. */
export function makeNoise(seed) {
  const r = rng(hash('noise', typeof seed === 'string' ? hash(seed) : seed));
  const perm = new Uint8Array(512);
  const base = r.shuffle(Array.from({ length: 256 }, (_, i) => i));
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];

  const g2 = (h, x, y) => { switch (h & 7) { case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y; case 4: return 1.4142 * x; case 5: return -1.4142 * x; case 6: return 1.4142 * y; default: return -1.4142 * y; } };
  const g3 = (h, x, y, z) => { switch (h & 15) { case 0: case 12: return x + y; case 1: case 13: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z; case 8: return y + z; case 9: case 14: return -y + z; case 10: return y - z; default: return -y - z; } };

  function noise2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, xi = X & 255, yi = Y & 255;
    const u = fade(fx), v = fade(fy), a = perm[xi] + yi, b = perm[xi + 1] + yi;
    return lerp(lerp(g2(perm[a], fx, fy), g2(perm[b], fx - 1, fy), u), lerp(g2(perm[a + 1], fx, fy - 1), g2(perm[b + 1], fx - 1, fy - 1), u), v) * 0.9;
  }
  function noise3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
    const xi = X & 255, yi = Y & 255, zi = Z & 255, u = fade(fx), v = fade(fy), w = fade(fz);
    const A = perm[xi] + yi, AA = perm[A & 511] + zi, AB = perm[(A + 1) & 511] + zi, B = perm[xi + 1] + yi, BA = perm[B & 511] + zi, BB = perm[(B + 1) & 511] + zi;
    return lerp(
      lerp(lerp(g3(perm[AA & 511], fx, fy, fz), g3(perm[BA & 511], fx - 1, fy, fz), u), lerp(g3(perm[AB & 511], fx, fy - 1, fz), g3(perm[BB & 511], fx - 1, fy - 1, fz), u), v),
      lerp(lerp(g3(perm[(AA + 1) & 511], fx, fy, fz - 1), g3(perm[(BA + 1) & 511], fx - 1, fy, fz - 1), u), lerp(g3(perm[(AB + 1) & 511], fx, fy - 1, fz - 1), g3(perm[(BB + 1) & 511], fx - 1, fy - 1, fz - 1), u), v), w);
  }
  const fbm2 = (x, y, oct = 4, gain = 0.5, lac = 2) => { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; a *= gain; x *= lac; y *= lac; } return s / n; };
  const fbm3 = (x, y, z, oct = 4, gain = 0.5, lac = 2) => { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); n += a; a *= gain; x *= lac; y *= lac; z *= lac; } return s / n; };
  const ridge2 = (x, y, oct = 4, gain = 0.5, lac = 2) => { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { const v = 1 - Math.abs(noise2(x, y)); s += a * v * v; n += a; a *= gain; x *= lac; y *= lac; } return s / n; };
  function cell2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const h = hash(X + i, Y + j, perm[1]), px = X + i + (h & 1023) / 1023, py = Y + j + ((h >>> 10) & 1023) / 1023, d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d;
    }
    return [f1, f2, id];
  }
  return { noise2, noise3, fbm2, fbm3, ridge2, cell2 };
}
