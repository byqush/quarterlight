// From the sky of a world to the light in its miniature. A short cousin of client/kernel/engine-env.js: a colour that still has its default
// value follows the hour, a colour somebody chose is taken as it is. All results are linear rgb.
import { DEFAULT_ENV } from '../../../../shared/constants.js';

const toLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function linear(hex, power = 1) {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return [toLinear((n >> 16 & 255) / 255) * power, toLinear((n >> 8 & 255) / 255) * power, toLinear((n & 255) / 255) * power];
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// By height of the sun in degrees: sky, light from above and from the ground, strength of sun or moon, how much night there is.
const ROWS = [
  { at: -18, zenith: '#04061a', horizon: '#1d2348', ground: '#0a0c1c', sun: '#a9c0ff', up: ['#5a6cc0', 0.5], down: ['#3a3560', 0.24], power: 0.5, night: 1, stars: 1 },
  { at: -4, zenith: '#080d2b', horizon: '#a34c68', ground: '#151129', sun: '#c89ac0', up: ['#766fc0', 0.55], down: ['#5a3b5c', 0.27], power: 0.5, night: 0.92, stars: 0.8 },
  { at: 4.9, zenith: DEFAULT_ENV.zenith, horizon: DEFAULT_ENV.horizon, ground: DEFAULT_ENV.ground, sun: DEFAULT_ENV.sun, up: ['#8a7cc4', 0.66], down: ['#7a4a56', 0.34], power: 1.6, night: 0.7, stars: 0.6 },
  { at: 13, zenith: '#1f3a78', horizon: '#ffc18a', ground: '#4a3e44', sun: '#ffcb94', up: ['#a9b2dc', 0.85], down: ['#8a7064', 0.36], power: 2.4, night: 0.12, stars: 0.05 },
  { at: 28, zenith: '#3478cc', horizon: '#c4dcec', ground: '#66645e', sun: '#fff4e0', up: ['#a8c6f2', 0.9], down: ['#9a9080', 0.4], power: 3.2, night: 0, stars: 0 },
].map(r => ({ ...r, zenith: linear(r.zenith), horizon: linear(r.horizon), ground: linear(r.ground), sun: linear(r.sun), up: linear(...r.up), down: linear(...r.down) }));
const NUMBERS = ['power', 'night', 'stars'], COLORS = ['zenith', 'horizon', 'ground', 'sun', 'up', 'down'];
const DIM = { clear: 1, rain: 0.45, storm: 0.3, snow: 0.6, fog: 0.5, embers: 0.8, sand: 0.7 };

/** Height of the sun in degrees and the compass angle of the light at an hour. */
function sunAt(hour) {
  const h = ((hour % 24) + 24) % 24, day = Math.sin(((h - 5.6) / 13.4) * Math.PI), up = h > 5.6 && h < 19;
  return { height: up ? Math.asin(Math.min(1, day * 0.92)) * 180 / Math.PI : -Math.min(24, Math.min(Math.abs(h - 19), Math.abs(h + 5), Math.abs(5.6 - h)) * 8), side: up ? (h - 12.3) / 6.7 : 0.55 };
}

/** env: any part of an Env, for example card.sky. -> { zenith, horizon, ground, sun, up, down, dir, power, night, stars, haze } */
export function lightOf(env = {}) {
  const e = { ...DEFAULT_ENV, ...env }, { height, side } = sunAt(e.time);
  let i = 0;
  while (i < ROWS.length - 2 && height > ROWS[i + 1].at) i++;
  const a = ROWS[i], b = ROWS[i + 1], t = Math.min(1, Math.max(0, (height - a.at) / (b.at - a.at))), out = {};
  for (const c of COLORS) out[c] = mix(a[c], b[c], t);
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * t;
  const free = { zenith: out.zenith, horizon: out.horizon };
  let chosen = false;
  for (const c of ['zenith', 'horizon', 'ground', 'sun']) if (e[c] !== DEFAULT_ENV[c]) { out[c] = linear(e[c]); chosen ||= c === 'zenith' || c === 'horizon'; }
  if (chosen) {
    const was = mix(free.zenith, free.horizon, 0.35), is = mix(out.zenith, out.horizon, 0.35);
    out.up = out.up.map((v, k) => v * Math.min(3, Math.max(0.3, is[k] / Math.max(was[k], 1e-3))));
  }
  const dim = DIM[e.weather] ?? 1, ambient = 0.35 + 0.65 * e.ambient / DEFAULT_ENV.ambient;
  if (dim < 1) { const grey = (out.horizon[0] + out.horizon[1] + out.horizon[2]) / 3; out.horizon = mix(out.horizon, [grey, grey, grey * 1.1], 0.45); }
  out.up = out.up.map(v => v * ambient);
  out.down = out.down.map(v => v * ambient);
  out.power *= e.sunPower * dim;
  // In a world without any light of its own the lamps do the work, and a miniature has none. It gets as much moon as it takes to make out the shapes.
  const least = (v, n) => { const top = Math.max(...v); return top >= n ? v : top > 1e-4 ? v.map(x => x * n / top) : [n * 0.75, n * 0.8, n]; };
  out.up = least(out.up, 0.26);
  out.down = least(out.down, 0.1);
  out.power = Math.max(out.power, 0.45);
  out.stars *= e.stars * dim;
  out.haze = Math.min(1, e.fogDensity * 60 * (e.weather === 'fog' ? 3 : 1));
  const low = Math.max(height > -4 ? height : 34, 15) * Math.PI / 180, turn = side * 1.25;
  out.dir = [-Math.sin(turn) * Math.cos(low), Math.sin(low), Math.cos(turn) * Math.cos(low)];
  return out;
}
