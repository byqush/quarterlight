// What happens in the sky, and when: pure choreography. The same seed gives the same rockets on every screen, and because everything is a function
// of the time since the beginning, whoever arrives in the middle sees the middle. No DOM, no three.js, no clock in here. Owner: W02.4.
//
// A shot is one rocket:  { at, rise, kind, seed, colors: [first, second], from: [x,y,z], to: [x,y,z], r, face, flash, light }
//   at       ms after the beginning at which it leaves the ground        rise    ms until it opens
//   kind     one of BURSTS                                               r       metres from the middle to its outermost stars
//   from,to  metres. In the sky they count from the eye of whoever looks, so that everybody sees a rocket in the same direction; for a battery from its muzzle
//   face     where a flat picture (ring, coin) looks, as a yaw           flash   true when it may light up its surroundings
import { rng } from '../../../shared/rng.js';

/** Where the sun goes down, as an angle from +X towards +Z: engine-env.js lets it set there in every world. The shows have their middle on that side. */
export const WEST = Math.atan2(-0.475, -0.88);

/** What a rocket can open into. shell: a ball. willow: long golden branches. ring, coin: flat pictures. arc: a quarter of a coin. crackle: a ball that ends in glitter. glint: a handful of stars. */
export const BURSTS = ['shell', 'willow', 'ring', 'coin', 'arc', 'crackle', 'glint'];

export const FLASH_MS = 360;                 // two lit bursts are never closer together than this: less than three flashes a second
const QUARTERS = ['#ff4f7b', '#38d6c4', '#6aa8ff', '#ff7a3d'];
const PARTY = ['#ffd27a', '#ff4f7b', '#38d6c4', '#6aa8ff', '#ff7a3d', '#b48cff'];
const GOLD = '#ffd27a', PALE = '#fff2cf';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── the course of a spectacle ─────────────────────────────────────────────
/** Seconds. sky: when the light turns and when it begins to turn back, over `turn` seconds. aurora: comes, is there, goes, is gone. words: when the sign appears, and for how long. */
export const COURSE = {
  quarter: { sky: [0, 20.2], turn: 5, aurora: [7.2, 13, 19.5, 24.6], words: [3.4, 9] },
  finale: { sky: [0, 53.5], turn: 6, aurora: [12, 21, 48, 57], words: [5, 11] },
  grey: { sky: [0, 15], turn: 3.4, aurora: null, words: [3.4, 8] },
  fireworks: { sky: [0, 18.2], turn: 3.2, aurora: null, words: [0.8, 6] },
  ignite: { sky: null, turn: 0, aurora: null, words: null },
};

const DIPS = [6.1, 6.6, 7.9, 9.4, 9.9, 13.2];                      // seconds at which the current fails while everything is grey

/** What is to be seen at a moment, t seconds after the beginning. Writes into out, so it can be asked in every frame. calm: no flicker. */
export function cues(kind, t, out, calm = false) {
  const c = COURSE[kind];
  out.sky = c.sky !== null && t >= c.sky[0] && t < c.sky[1];
  out.aurora = c.aurora === null ? 0 : smooth(c.aurora[0], c.aurora[1], t) * (1 - smooth(c.aurora[2], c.aurora[3], t));
  if (kind === 'finale') out.aurora *= 1 - 0.55 * smooth(38, 42.5, t);          // it makes room for the last rockets
  out.unroll = c.aurora === null ? 0 : clamp((t - c.aurora[0]) / (c.aurora[1] - c.aurora[0]) * 0.8 + Math.max(0, t - c.aurora[1]) * 0.03, 0, 1.25);
  out.grey = kind === 'grey' ? smooth(0.2, 4.2, t) * (1 - smooth(15.4, 18.8, t)) : 0;
  out.dim = 1;
  if (kind === 'grey' && !calm) for (let i = 0; i < DIPS.length; i++) { const d = t - DIPS[i]; if (d > 0 && d < 0.3) out.dim = 1 - 0.42 * (1 - d / 0.3) * smooth(0, 0.05, d); }
  return out;
}
export const dips = () => DIPS;

/** Mixes two colours '#rrggbb'. */
export function blend(a, b, k) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round((x >> s & 255) * (1 - k) + (y >> s & 255) * k) << s;
  return `#${out.toString(16).padStart(6, '0')}`;
}

/**
 * The part of an Env that a spectacle puts over the sky of a world, or null when it leaves the sky alone. env: what the world has, hour: the hour it shows.
 * A world in daylight goes through its own sunset; where it is dark already the hour stays.
 */
export function mood(kind, color, env, hour) {
  if (kind === 'ignite' || !COURSE[kind]) return null;
  if (kind === 'grey') {
    return { cycle: 0, time: hour, zenith: '#23242c', horizon: '#6d6b76', ground: '#24242a', sun: '#a9a7b2', fog: '#43424b', sunPower: Math.min(env.sunPower, 0.55), ambient: Math.min(env.ambient, 0.42), stars: 0, clouds: Math.max(env.clouds, 0.62), bloom: Math.min(env.bloom, 0.6) };
  }
  const dark = hour >= 19.3 || hour < 4.6, night = { cycle: 0, time: dark ? hour : 19.35, weather: 'clear', fogDensity: Math.min(env.fogDensity, 0.0045), ambient: Math.max(env.ambient, 0.5) };
  if (kind === 'fireworks') return { ...night, zenith: '#060922', horizon: '#5c3054', fog: '#231b38', ground: '#171329', clouds: Math.min(env.clouds, 0.22), stars: 0.9 };
  return {
    ...night, zenith: blend('#050820', color, 0.05), horizon: blend('#33204a', color, kind === 'finale' ? 0.22 : 0.3), fog: blend('#1b1732', color, 0.1), ground: blend('#141228', color, 0.08),
    clouds: Math.min(env.clouds, 0.1), stars: 1.5,
  };
}

// ── rockets in the sky ────────────────────────────────────────────────────
/** A place in the sky as seen from the eye: angle around, height in degrees, distance in metres. */
function aloft(angle, degrees, far) {
  const up = Math.tan(degrees * Math.PI / 180) * far;
  return [Math.cos(angle) * far, up, Math.sin(angle) * far];
}
/** The yaw with which a picture at this angle looks back at the eye. */
const facing = angle => Math.atan2(-Math.cos(angle), -Math.sin(angle));

function sky(r, { at, kind, colors, angle = WEST, up = 22, far = 620, size = 100, rise = 2100, light = false }) {
  const to = aloft(angle, up, far), lean = r.range(-0.035, 0.035);
  return { at: Math.round(at), rise: Math.round(rise), kind, seed: r.int(1, 2 ** 30), colors, from: [Math.cos(angle + lean) * far, -26, Math.sin(angle + lean) * far], to, r: size, face: facing(angle), flash: false, light };
}

/** Lets only as many bursts light up their surroundings as the eye can bear, and sorts by time. */
function settle(shots) {
  shots.sort((a, b) => a.at - b.at);
  let last = -1e9;
  for (const s of [...shots].sort((a, b) => a.at + a.rise - b.at - b.rise)) {
    const opens = s.at + s.rise;
    if (opens - last >= FLASH_MS) { s.flash = true; last = opens; }
  }
  return shots;
}

function palette(r, color) {
  const first = r.chance(0.42) ? color : r.pick(PARTY);
  const rest = PARTY.filter(c => c !== first);
  return [first, r.pick(rest)];
}

/** A few rockets at once, spread around the horizon: mostly in the west, but whoever looks elsewhere gets some too. */
function volley(r, at, color, wide) {
  const out = [], kind = r.pick(['shell', 'shell', 'crackle', 'ring', 'willow']), far = r.range(560, 700), colors = palette(r, color);
  const one = (angle, more = {}) => out.push(sky(r, { at: at + r.range(0, 180), kind, colors, angle, up: r.range(17, 29), far, size: r.range(82, 122), rise: r.range(1800, 2400), ...more }));
  const middle = WEST + r.range(-0.2, 0.2);
  if (wide) { const off = r.range(0.28, 0.5); one(middle - off); one(middle + off); } else one(middle);
  one(WEST + Math.PI / 2 + r.range(-0.55, 0.55));
  one(WEST - Math.PI / 2 + r.range(-0.55, 0.55));
  if (r.chance(0.7)) one(WEST + Math.PI + r.range(-0.5, 0.5));
  return out;
}

/** The last seconds: gold over the whole horizon. */
function barrage(r, from, to, color, step) {
  const out = [];
  for (let t = from, i = 0; t <= to; t += step, i++) {
    const kind = i % 4 === 3 ? 'willow' : i % 3 === 1 ? 'crackle' : 'shell';
    out.push(sky(r, { at: t, kind, colors: i % 2 ? palette(r, color) : [GOLD, PALE], angle: WEST + (i % 3 ? r.range(-0.62, 0.62) : r.range(-Math.PI, Math.PI)), up: r.range(15, 32), far: r.range(540, 720), size: r.range(85, 125), rise: r.range(1500, 2100) }));
  }
  return out;
}

function fireworks(r, color) {
  const shots = [sky(r, { at: 500, kind: 'willow', colors: [GOLD, PALE], up: 25, size: 120, rise: 2300 })];
  for (let t = 2900, i = 0; t < 12000; t += r.range(1150, 1500), i++) shots.push(...volley(r, t, color, i % 2 === 0));
  shots.push(sky(r, { at: 9600, kind: 'coin', colors: [color, PALE], up: 21.5, far: 600, size: 108, rise: 2200 }));
  shots.push(...barrage(r, 12500, 14500, color, 180));
  shots.push(sky(r, { at: 14500, kind: 'willow', colors: [GOLD, PALE], angle: WEST - 0.34, up: 27, size: 135 }), sky(r, { at: 14500, kind: 'willow', colors: [GOLD, PALE], angle: WEST + 0.34, up: 27, size: 135 }));
  return shots;
}

/** Four rockets in four colours draw one coin together. Each arc knows which quarter it is: 0 to 3 in the first five bits of its seed. */
function wholeCoin(r, at, size) {
  return QUARTERS.map((c, i) => ({ ...sky(r, { at, kind: 'arc', colors: [c, PALE], up: 21.5, far: 600, size, rise: 2600 }), seed: quarterSeed(r.int(1, 2 ** 24), i) }));
}
const quarterSeed = (seed, quarter) => seed * 4 + quarter;

function finale(r, color) {
  const shots = [sky(r, { at: 7000, kind: 'glint', colors: [GOLD, PALE], up: 25, far: 600, size: 34, rise: 4200, light: true }), ...wholeCoin(r, 10200, 108)];
  for (let t = 16500, i = 0; t < 41000; t += r.range(1500, 1900) - i * 22, i++) shots.push(...volley(r, t, color, i % 2 === 1));
  shots.push(sky(r, { at: 27000, kind: 'coin', colors: [GOLD, PALE], up: 22, far: 590, size: 112, rise: 2300 }));
  shots.push(...barrage(r, 41500, 47500, color, 195));
  for (const off of [-0.7, -0.36, 0, 0.36, 0.7]) shots.push(sky(r, { at: 48200 + Math.abs(off) * 900, kind: 'willow', colors: [GOLD, PALE], angle: WEST + off, up: 28, size: 140 }));
  return shots;
}

/** All rockets of a spectacle, sorted by time. */
export function skyShots(kind, seed, color) {
  const r = rng(seed);
  if (kind === 'fireworks') return settle(fireworks(r, color));
  if (kind === 'finale') return settle(finale(r, color));
  if (kind === 'quarter') {
    const arc = quarter => ({ ...sky(r, { at: 2500, kind: 'arc', colors: [color, PALE], up: 21, far: 600, size: 118, rise: 2700 }), seed: quarterSeed(r.int(1, 2 ** 24), quarter) });
    return settle([arc(r.int(0, 3))]);
  }
  if (kind === 'ignite') return settle([sky(r, { at: 300, kind: 'glint', colors: [color, PALE], angle: WEST + r.range(-0.42, 0.42), up: r.range(17, 20), far: 600, size: 60, rise: 5200, light: true })]);
  return [];
}

// ── a battery in the street ───────────────────────────────────────────────
export const SHAPES = ['mix', 'shell', 'willow', 'ring', 'coin'];
export const FUSE_MS = 2600;                 // time to step back
export const COUNT = [3, 12];

/** The rockets of a battery, sorted by time. yaw: how the box stands, its pictures look the same way. scale: 0.6 to 1.6. */
export function batteryShots(seed, shape, color, count, yaw = 0) {
  const r = rng(seed), shots = [], n = clamp(Math.round(count), COUNT[0], COUNT[1]), step = r.range(620, 760);
  for (let i = 0; i < n; i++) {
    const last = i === n - 1, side = ((i * 5) % n) / Math.max(1, n - 1) - 0.5, up = r.range(26, 32) + (last ? 5 : 0);
    const kind = shape === 'mix' ? (last ? 'coin' : ['shell', 'ring', 'crackle', 'willow'][(i + seed) % 4]) : shape;
    const x = last ? 0 : side * 17 + r.range(-1.5, 1.5), z = last ? 0 : r.range(-3, 3), c = Math.cos(yaw), s = Math.sin(yaw);
    shots.push({
      at: Math.round(FUSE_MS + i * step + (last ? 500 : 0)), rise: Math.round(r.range(1150, 1350)), kind, seed: r.int(1, 2 ** 30), colors: [i % 3 === 2 && shape === 'mix' ? r.pick(PARTY) : color, PALE],
      from: [0, 0, 0], to: [x * c + z * s, up, z * c - x * s], r: r.range(8.5, 10.5) * (last ? 1.25 : 1), face: yaw, flash: false, light: false,
    });
  }
  return settle(shots);
}

/** Ms from the match to the last spark. */
export const lasts = shots => shots.reduce((end, s) => Math.max(end, s.at + s.rise + LIFE[s.kind] * 1000), 0);

// ── the stars of one burst ────────────────────────────────────────────────
/** Seconds the longest-lived stars of a burst are seen. */
export const LIFE = { shell: 2.7, crackle: 3, willow: 5.2, ring: 2.5, coin: 3.3, arc: 4.6, glint: 3 };

const ring = (n, from = 0, to = 1, r = 1) => Array.from({ length: n }, (_, i) => { const a = (from + (to - from) * (i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
function strokes(points, step) {
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [x, y] = points[i], [u, v] = points[i + 1], n = Math.max(1, Math.round(Math.hypot(u - x, v - y) / step));
    for (let k = 0; k < n; k++) out.push([x + (u - x) * k / n, y + (v - y) * k / n]);
  }
  out.push(points.at(-1));
  return out;
}
/** Ida's coin: a rim, and in it a window with a round top and four panes. */
const COIN = (() => {
  const arch = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 - i / 8); return [Math.cos(a) * 0.32, 0.12 + Math.sin(a) * 0.32]; });
  return [...ring(54), ...strokes([[-0.32, -0.42], ...arch, [0.32, -0.42], [-0.32, -0.42]], 0.105), ...strokes([[0, -0.42], [0, 0.44]], 0.105), ...strokes([[-0.32, 0.02], [0.32, 0.02]], 0.105)];
})();
/** One quarter of it: the arc, and the two straight edges along which it was cut. */
const ARCS = [0, 1, 2, 3].map(q => {
  const a = q * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), gap = 0.05, turn = ([x, y]) => [x * c - y * s, x * s + y * c];
  return [...ring(26, 0.012, 0.238), ...ring(14, 0.03, 0.22, 0.66), ...strokes([[gap, gap], [0.98, gap]], 0.08), ...strokes([[gap, gap + 0.08], [gap, 0.98]], 0.08)].map(turn);
});

// Every star flies the same way as a particle of app.fx: position = start + end * t + (v - end) * (1 - exp(-drag * t)) / drag, with end = -fall / drag downwards.
// So a star that shall come to rest at a distance r starts with r * drag.
/**
 * Calls put(vx, vy, vz, drag, fall, life, size, trail, glitter, first, last, shine) for every star. trail: seconds of its way that still glow, 0 for a round dot. first and last: which colour it has at the beginning and at the end,
 * 0 and 1 the colours of the shot, 2 almost white. share: 0..1 how many of the stars this computer wants; flat pictures always get all of them.
 */
export function stars(shot, share, put) {
  const r = rng(shot.seed), R = shot.r, { kind } = shot, long = LIFE[kind], size = R * 0.015;
  if (kind === 'ring' || kind === 'coin' || kind === 'arc') {
    const flat = kind === 'coin' ? COIN : kind === 'arc' ? ARCS[shot.seed % 4] : ring(46), c = Math.cos(shot.face), s = Math.sin(shot.face), drag = 2.7;
    const tilt = kind === 'ring' ? r.range(-0.9, 0.9) : 0, ct = Math.cos(tilt), st = Math.sin(tilt), lean = kind === 'ring' ? r.range(0.35, 1) : 1, back = Math.sqrt(1 - lean * lean);
    flat.forEach(([px, py], i) => {
      const x = px * ct - py * st * lean, y = px * st + py * ct * lean, z = py * back, v = R * drag;
      const inner = kind === 'coin' && i >= 54;
      put((x * c + z * s) * v, y * v, (z * c - x * s) * v, drag, R * 0.07, long * r.range(0.9, 1), size * (kind === 'ring' ? 2.6 : 3), 0, 0, inner ? 1 : 0, inner ? 1 : 0, 1.5);
    });
    if (kind === 'ring') scatter(r, Math.round(26 * share), R * 0.34, 2.4, (x, y, z) => put(x, y, z, 2.4, R * 0.1, long * 0.8, size, 0.14, 0, 1, 1, 0.9));
    return;
  }
  if (kind === 'willow') {
    scatter(r, Math.max(24, Math.round(64 * share)), R * 0.92, 1.05, (x, y, z) => put(x, y + R * 0.16, z, 1.05, R * 0.27, long * r.range(0.78, 1), size * 0.75, 1.5, 0.5, 0, 0, 0.9));
    return;
  }
  if (kind === 'glint') {
    scatter(r, 46, R, 1.7, (x, y, z) => put(x, y, z, 1.7, R * 0.13, long * r.range(0.7, 1), R * 0.028, 0.34, 0.3, 2, 0, 1.4));
    return;
  }
  const crackle = kind === 'crackle', n = Math.max(40, Math.round((crackle ? 120 : 146) * share));
  scatter(r, n, R, 1.95, (x, y, z) => put(x, y, z, 1.95, R * 0.2, long * r.range(0.82, 1), size, 0.3, crackle ? 1 : 0, 0, crackle || r.chance(0.3) ? 1 : 0, 1));
  scatter(r, Math.round(34 * share), R * 0.45, 1.95, (x, y, z) => put(x, y, z, 1.95, R * 0.16, long * r.range(0.6, 0.75), size * 0.95, 0.2, 0, 1, 1, 0.9));
}

/** Directions spread evenly over a ball, a little untidy, as speeds that carry a star `radius` metres far. */
function scatter(r, n, radius, drag, fn) {
  const start = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, a = start + i * 2.39996 + r.range(-0.12, 0.12), flat = Math.sqrt(1 - y * y), v = radius * drag * r.range(0.9, 1.04);
    fn(Math.cos(a) * flat * v, y * v, Math.sin(a) * flat * v);
  }
}
