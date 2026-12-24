// From an Env (the settings a wright can change) to light: where the sun and moon stand, what colour everything has, how thick
// the air is. Pure numbers, no three.js: engine.js copies the result into the uniforms.
//
// How the colours of an Env are read:
//   a colour that still has its default value follows the height of the sun: dawn, day, dusk, blue hour, night;
//   a colour somebody chose is taken exactly as chosen at env.time, and in a day cycle it only gets brighter and darker with the sun.
import { DEFAULT_ENV } from '../../shared/constants.js';

const NOON = 12.3, HALF_DAY = 6.7, HALF_NIGHT = 12 - HALF_DAY;    // the sun sets at 19:00 and rises at 5:36
const TILT = 0.42, WEST = [0.88, 0.475];                          // the path leans south, and sunset stands between -X and -Z so two walls catch it
const LOWEST_LIGHT = Math.sin(14 * Math.PI / 180);                // light never comes in flatter than this, or every street would be black
const SWITCH = -4;                                                // degrees: below this the moon is the light

const COLORS = ['zenith', 'mid', 'horizon', 'ground', 'sun', 'fog', 'up', 'down'];
const SCALARS = ['sunPower', 'moonPower', 'twilight', 'night', 'stars', 'air', 'clouds', 'fogDensity', 'windX', 'windZ', 'bloom'];
const AT = Object.fromEntries([...COLORS.map((k, i) => [k, i * 3]), ...SCALARS.map((k, i) => [k, COLORS.length * 3 + i])]);
const SIZE = COLORS.length * 3 + SCALARS.length;

const toLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
/** '#rrggbb' to linear rgb, or null when it is no colour. */
export function linear(hex) {
  let v = cache.get(hex);
  if (v !== undefined) return v;
  v = null;
  if (typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex)) {
    const n = parseInt(hex.slice(1), 16);
    v = [toLinear((n >> 16 & 255) / 255), toLinear((n >> 8 & 255) / 255), toLinear((n & 255) / 255)];
  }
  if (cache.size > 500) cache.clear();
  cache.set(hex, v);
  return v;
}

const D = DEFAULT_ENV;
// One row per height of the sun in degrees. mid is the colour between zenith and horizon, up and down are the light from the
// sky and from the ground with their strength, twilight says how much the sky differs between the sun's side and the other one, air thins the haze of the day.
const PM = [
  { at: -24, zenith: '#04061a', mid: '#0a1030', horizon: '#1d2348', ground: '#0a0c1c', sun: '#a9c0ff', fog: '#10142c', up: ['#5a6cc0', 0.42], down: ['#3a3560', 0.2], sunPower: 0, moonPower: 0.42, twilight: 0.1, night: 1, stars: 1 },
  { at: -10, zenith: '#050822', mid: '#12143c', horizon: '#3a2a55', ground: '#0e0f22', sun: '#a9c0ff', fog: '#17173a', up: ['#5d68bc', 0.44], down: ['#40365f', 0.21], sunPower: 0, moonPower: 0.36, twilight: 0.55, night: 1, stars: 0.95 },
  { at: -3, zenith: '#080d2b', mid: '#33235a', horizon: '#c9576a', ground: '#151129', sun: '#ff8f6a', fog: '#2b2142', up: ['#766fc0', 0.5], down: ['#5a3b5c', 0.25], sunPower: 0.35, moonPower: 0, twilight: 1, night: 0.92, stars: 0.8 },
  { at: 4.9, zenith: D.zenith, mid: '#7a3a72', horizon: D.horizon, ground: D.ground, sun: D.sun, fog: D.fog, up: ['#8a7cc4', 0.62], down: ['#7a4a56', 0.32], sunPower: 1.5, moonPower: 0, twilight: 1, night: 0.7, stars: 0.62 },
  { at: 13, zenith: '#1f3a78', mid: '#9a7f9c', horizon: '#ffc18a', ground: '#4a3e44', sun: '#ffcb94', fog: '#8f7484', up: ['#a9b2dc', 0.85], down: ['#8a7064', 0.36], sunPower: 2.5, moonPower: 0, twilight: 0.7, night: 0.12, stars: 0.05, air: 0.8 },
  { at: 26, zenith: '#3a7ccc', mid: '#7fb4e2', horizon: '#cfe0ea', ground: '#66625c', sun: '#fff0d8', fog: '#a8c2d4', up: ['#a6c4f0', 0.86], down: ['#988c7c', 0.38], sunPower: 3.3, moonPower: 0, twilight: 0.15, night: 0, stars: 0, air: 0.55 },
  { at: 60, zenith: '#3478cc', mid: '#74aee2', horizon: '#c4dcec', ground: '#66645e', sun: '#fff6e6', fog: '#a4c2d8', up: ['#a8c6f2', 0.9], down: ['#9a9080', 0.4], sunPower: 3.5, moonPower: 0, twilight: 0, night: 0, stars: 0, air: 0.5 },
];
// Mornings are cleaner and cooler than evenings: rose instead of ember.
const AM = PM.map(r => ({ ...r }));
Object.assign(AM[2], { zenith: '#0d1838', mid: '#3a3a72', horizon: '#c8788c', fog: '#343058', night: 0.8, stars: 0.5 });
Object.assign(AM[3], { zenith: '#1c3266', mid: '#7a6ca4', horizon: '#ffb49a', ground: '#2c2840', sun: '#ffc4a0', fog: '#6e6286', up: ['#98a0dc', 0.72], down: ['#7c6272', 0.35], night: 0.4, stars: 0.2 });
Object.assign(AM[4], { zenith: '#2450a0', mid: '#8c9ccc', horizon: '#ffd4b4', fog: '#9a96b0', night: 0.05, stars: 0 });

function compile(rows) {
  return rows.map(r => {
    const v = new Float32Array(SIZE);
    for (const k of COLORS) {
      const [hex, power] = Array.isArray(r[k]) ? r[k] : [r[k], 1];
      const c = linear(hex);
      for (let i = 0; i < 3; i++) v[AT[k] + i] = c[i] * power;
    }
    for (const k of SCALARS) v[AT[k]] = r[k] ?? (k === 'air' ? 1 : 0);
    return { at: r.at, v };
  });
}
const TABLE = { am: compile(AM), pm: compile(PM) };

/** What a kind of weather does to the light. grey pulls the sky towards one overcast tone, tint colours the air. */
export const WEATHER = {
  clear: { clouds: 0, sun: 1, up: 1, fog: 1, wet: 0, wind: 1, grey: 0 },
  rain: { clouds: 0.86, sun: 0.35, up: 0.85, fog: 1.9, wet: 1, wind: 1.4, grey: 0.55 },
  storm: { clouds: 0.97, sun: 0.15, up: 0.62, fog: 2.6, wet: 1, wind: 2.6, grey: 0.72 },
  snow: { clouds: 0.78, sun: 0.5, up: 1.15, fog: 1.7, wet: 0.1, wind: 1, grey: 0.5 },
  fog: { clouds: 0.6, sun: 0.4, up: 0.95, fog: 7, wet: 0.35, wind: 0.5, grey: 0.45 },
  embers: { clouds: 0.45, sun: 0.8, up: 0.9, fog: 1.7, wet: 0, wind: 1.2, grey: 0.1, tint: '#5a2418' },
  sand: { clouds: 0.3, sun: 0.6, up: 0.95, fog: 4, wet: 0, wind: 2.6, grey: 0.2, tint: '#a8794c' },
};

const lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = h => ((h % 24) + 24) % 24;

/** Direction towards the sun at an hour, written into out, and its height in degrees. */
export function sunAt(hour, out) {
  let d = wrap(hour) - NOON;
  if (d < -12) d += 24; else if (d > 12) d -= 24;
  const side = d < 0 ? -1 : 1, a = Math.abs(d);
  const angle = (a <= HALF_DAY ? a / HALF_DAY : 1 + (a - HALF_DAY) / HALF_NIGHT) * Math.PI / 2;
  const x = -Math.sin(angle) * side, up = Math.cos(angle), z = up * Math.sin(TILT);
  out[0] = x * WEST[0] - z * WEST[1];
  out[1] = up * Math.cos(TILT);
  out[2] = x * WEST[1] + z * WEST[0];
  return Math.asin(clamp(out[1], -1, 1)) * 180 / Math.PI;
}

/** The moon is a stage light, not astronomy: always up while it is dark, half lit, slowly crossing the side the sun has left. */
export function moonAt(hour, out) {
  const q = wrap(hour - NOON) / 24, az = 0.55 + q * 2.4, el = (26 + 26 * Math.sin(Math.PI * q)) * Math.PI / 180;
  out[0] = Math.cos(az) * Math.cos(el);
  out[1] = Math.sin(el);
  out[2] = -Math.sin(az) * Math.cos(el);
}

function sampleTable(hour, out, dir) {
  const el = sunAt(hour, dir), rows = wrap(hour) < NOON ? TABLE.am : TABLE.pm;
  let i = 0;
  while (i < rows.length - 2 && el > rows[i + 1].at) i++;
  const a = rows[i], b = rows[i + 1], t = clamp((el - a.at) / (b.at - a.at), 0, 1);
  for (let k = 0; k < SIZE; k++) out[k] = mix(a.v[k], b.v[k], t);
  return el;
}

const now_ = new Float32Array(SIZE), then_ = new Float32Array(SIZE), dir_ = [0, 0, 0];

/** Works out every number for an Env at an hour. */
function resolve(env, hour, out) {
  const el = sampleTable(hour, now_, dir_);
  sampleTable(env.time, then_, dir_);
  out.set(now_);
  let chosen = false;
  for (const k of ['zenith', 'horizon', 'ground', 'sun', 'fog']) {
    const c = env[k] === D[k] ? null : linear(env[k]);
    if (!c) continue;
    const at = AT[k], gain = hour === env.time ? 1 : clamp(lum(now_, at) / Math.max(lum(then_, at), 1e-4), 0.02, 12);
    for (let i = 0; i < 3; i++) out[at + i] = Math.min(c[i] * gain, 1.4);
    if (k === 'zenith' || k === 'horizon') chosen = true;
  }
  const w = WEATHER[env.weather] ?? WEATHER.clear;
  for (let i = 0; i < 3; i++) {
    const z = AT.zenith + i, h = AT.horizon + i, g = AT.ground + i;
    if (chosen) {                                                   // light follows the sky that was chosen
      out[AT.mid + i] = mix(out[z], out[h], 0.4);
      out[AT.up + i] *= clamp(mix(out[z], out[h], 0.35) / Math.max(mix(now_[z], now_[h], 0.35), 1e-3), 0.3, 3);
    }
    out[AT.down + i] *= clamp(out[g] / Math.max(now_[g], 1e-3), 0.3, 4);
  }
  if (w.grey) {
    const tone = lum(out, AT.mid) * 0.5 + lum(out, AT.fog) * 0.5;
    for (const k of ['zenith', 'mid', 'horizon', 'fog']) {
      for (let i = 0; i < 3; i++) out[AT[k] + i] = mix(out[AT[k] + i], tone * (0.88 + 0.12 * i), w.grey * (k === 'fog' ? 0.5 : 1));
    }
    const s = lum(out, AT.sun);
    for (let i = 0; i < 3; i++) out[AT.sun + i] = mix(out[AT.sun + i], s, w.grey * 0.8);
  }
  if (w.tint) {
    const c = linear(w.tint), l = 0.35 + 0.65 * (1 - out[AT.night]);
    for (const k of ['fog', 'horizon', 'mid']) for (let i = 0; i < 3; i++) out[AT[k] + i] = mix(out[AT[k] + i], c[i] * l, 0.6);
  }
  const clouds = Math.max(clamp(env.clouds, 0, 1), w.clouds), shade = 1 - 0.55 * smooth(0.55, 1, clouds);
  const ambient = clamp(env.ambient, 0, 2) / D.ambient * w.up;
  for (let i = 0; i < 3; i++) { out[AT.up + i] *= ambient; out[AT.down + i] *= ambient; }
  const power = clamp(env.sunPower, 0, 4) * w.sun * shade;
  out[AT.sunPower] *= power * smooth(SWITCH, 3, el);
  out[AT.moonPower] *= power * smooth(SWITCH, SWITCH - 6, el);
  out[AT.stars] *= clamp(env.stars, 0, 2) * (1 - 0.85 * smooth(0.6, 1, clouds));
  out[AT.clouds] = clouds;
  out[AT.fogDensity] = clamp(env.fogDensity, 0, 0.2) * w.fog * (w.fog > 1 ? 1 : out[AT.air]);
  out[AT.windX] = (env.wind?.[0] ?? 0) * w.wind;
  out[AT.windZ] = (env.wind?.[1] ?? 0) * w.wind;
  out[AT.bloom] = clamp(env.bloom, 0, 3);
  return w.wet;
}

// ── bright days ───────────────────────────────────────────────────────────
// The tone curve has little to say above 1.5, and white snow in a noon sun would reach 3.5: one flat white. So strong light is held back before it
// falls on anything, the sun by what it does to a floor or to a wall, whichever it hits harder. Everything up to the brightness of dusk stays exactly as it is.
const SUN_FREE = 0.95, SUN_ROOM = 0.25, UP_FREE = 0.3, UP_ROOM = 0.14, DOWN_FREE = 0.12, DOWN_ROOM = 0.07, FOG_FREE = 0.42, FOG_ROOM = 0.12;
const hold = (x, free, room, soft) => (x <= free ? x : free + room * (1 - Math.exp((free - x) / soft)) + 0.1 * Math.log(x / free));

/** What is left of the power of the sun. dir: towards it. */
export function heldSun(power, color, dir) {
  const hit = power * lum(color, 0) * Math.max(dir[1], 0.8 * Math.hypot(dir[0], dir[2]));
  return hit > SUN_FREE ? power * hold(hit, SUN_FREE, SUN_ROOM, 0.4) / hit : power;
}
/** Light from above in place: less of it, so that shade stays shade, and never as blue as the sky itself. */
export function holdSky(up) {
  const l = lum(up, 0), k = l > UP_FREE ? hold(l, UP_FREE, UP_ROOM, 0.25) / l : 1, grey = 0.3 * smooth(0.55, 1.2, Math.max(up[0], up[1], up[2]));
  for (let i = 0; i < 3; i++) up[i] = mix(up[i], l, grey) * k;
}
/** Light from the ground in place: a white floor would light the shaded side of a figure nearly as much as the sky does. */
export function holdGround(down) {
  const l = lum(down, 0), k = l > DOWN_FREE ? hold(l, DOWN_FREE, DOWN_ROOM, 0.1) / l : 1;
  for (let i = 0; i < 3; i++) down[i] *= k;
}

/** The haze of a pale day in place: a little darker and cooler than the sky above it. Far snow in haze of its own brightness would have no horizon. */
export function holdFog(fog) {
  const l = lum(fog, 0);
  if (l <= FOG_FREE) return;
  const k = hold(l, FOG_FREE, FOG_ROOM, 0.25) / l, cool = 0.35 * (1 - k);
  fog[0] *= k * (1 - cool); fog[1] *= k; fog[2] *= k * (1 + cool * 0.5);
}

// ── dark nights ───────────────────────────────────────────────────────────
// A sky may be as black as somebody likes, but whoever stands under it must see the ground, the walls and each other. Below the brightness of dusk light runs out
// ever more slowly and never falls under half of these numbers. What is added has the blue of eyes that got used to the dark; lamps shine many times brighter.
const LEAST = 0.26, LEAST_DOWN = 0.03, LEAST_FOG = 0.016, STARLIGHT = [0.63, 1, 2.1];
const lift = (x, least) => (x >= least ? 0 : least / 2 + x * x / (2 * least) - x);
/** Adds what is missing, in place. sun: what the sun or the moon gives to open ground. */
export function liftNight(up, down, fog, sun) {
  const u = lift(lum(up, 0) + sun, LEAST), d = lift(lum(down, 0), LEAST_DOWN), f = lift(lum(fog, 0), LEAST_FOG);
  for (let i = 0; i < 3; i++) { up[i] += u * STARLIGHT[i]; down[i] += d * STARLIGHT[i]; fog[i] += f * STARLIGHT[i]; }
}

// ── lamps behind windows ──────────────────────────────────────────────────
// People put the light on when it gets dim outside, whatever the clock says: a storm at noon will do. Below the first brightness of open ground every room is lit,
// above the second none is. From dusk to dawn all of them are, however much sun or sky somebody has given a night.
const DIM = 0.46, BRIGHT = 1.04;
/** 0: every room is lit, 1: none is. open: brightness of open ground, night: 0..1 */
export const lampsOut = (open, night) => Math.min(clamp((open - DIM) / (BRIGHT - DIM), 0, 1), 1 - smooth(0.3, 0.66, night));

const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));

/**
 * @param {{ now(): number, still: boolean }} host now: server clock in ms, still: no day cycles (for screenshots)
 */
export function createEnv({ now, still }) {
  let base = { ...DEFAULT_ENV }, env = base, seq = 0, wet = 0, wetTo = 0;
  const layers = [];                                                // overrides, weakest first
  const from = new Float32Array(SIZE), to = new Float32Array(SIZE), look = new Float32Array(SIZE);
  const fade = { left: 0, total: 0, hour: 0 };
  let hour = base.time, moving = true;

  const clockHour = () => (still || !(env.cycle > 0) ? env.time : wrap(env.time + now() / 60000 / env.cycle * 24));

  function refresh(seconds) {
    const next = { ...base };
    for (const l of layers) Object.assign(next, l.patch);
    if (Object.keys(next).every(k => same(next[k], env[k])) && seconds > 0) { env = next; return; }
    from.set(look);
    fade.hour = hour;
    fade.left = fade.total = Math.max(seconds, 0);
    env = next;
    moving = true;
  }

  const api = {
    get: () => ({ ...env }),
    /** Changes the world's sky in this browser only. fade in seconds. */
    set(patch, { fade: s = 1.5 } = {}) { base = { ...base, ...patch }; refresh(s); },
    /** Puts a patch on top until the returned function is called. Higher priority wins, later wins among equals. */
    override(id, patch, { priority = 0, fade: s = 1.5 } = {}) {
      const old = layers.findIndex(l => l.id === id);
      if (old >= 0) layers.splice(old, 1);
      const layer = { id, patch: { ...patch }, priority, seq: seq++ };
      layers.push(layer);
      layers.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
      refresh(s);
      return () => { const i = layers.indexOf(layer); if (i >= 0) { layers.splice(i, 1); refresh(s); } };
    },
    /** The hour that is shown right now, day cycle included. */
    hour: () => hour,
  };

  return {
    api,
    /** The world's own settings, from the server. */
    world(next, instant) { base = { ...DEFAULT_ENV, ...next }; refresh(instant ? 0 : 2); if (instant) wet = -1; },
    /**
     * Moves time on and fills out, the plain description of the light. Returns false when nothing has changed since the last call.
     * out: { [colour]: [r,g,b], [scalar]: number, sunDir, sunDisc, moonDir, light, pale, day, elevation, hour, wet }
     */
    update(dt, out) {
      if (!moving && fade.left <= 0 && !(env.cycle > 0 && !still) && wet === wetTo) return false;
      moving = false;
      const target = clockHour();
      wetTo = resolve(env, target, to);
      hour = target;
      if (fade.left > 0) {
        fade.left -= dt;
        const k = smooth(0, 1, 1 - Math.max(fade.left, 0) / fade.total);
        let d = target - fade.hour;                                  // the short way round the clock
        if (d > 12) d -= 24; else if (d < -12) d += 24;
        hour = wrap(fade.hour + d * k);
        for (let i = 0; i < SIZE; i++) look[i] = mix(from[i], to[i], k);
      } else look.set(to);
      if (wet < 0) wet = wetTo;                                      // streets get wet in seconds and take their time to dry
      wet = wet < wetTo ? Math.min(wetTo, wet + dt / 8) : Math.max(wetTo, wet - dt / 30);
      write(out);
      return true;
    },
  };

  function write(out) {
    for (const k of COLORS) { const c = out[k] ??= [0, 0, 0], at = AT[k]; c[0] = look[at]; c[1] = look[at + 1]; c[2] = look[at + 2]; }
    for (const k of SCALARS) out[k] = look[AT[k]];
    const el = sunAt(hour, out.sunDisc ??= [0, 1, 0]);
    moonAt(hour, out.moonDir ??= [0, 1, 0]);
    const day = el > SWITCH, src = day ? out.sunDisc : out.moonDir, d = out.sunDir ??= [0, 1, 0];
    const y = Math.max(src[1], LOWEST_LIGHT), flat = Math.hypot(src[0], src[2]) || 1, r = Math.sqrt(1 - y * y) / flat;
    d[0] = src[0] * r; d[1] = y; d[2] = src[2] * r;
    out.light = heldSun(day ? out.sunPower : out.moonPower, out.sun, d);
    holdSky(out.up); holdGround(out.down); holdFog(out.fog);
    const sun = lum(out.sun, 0) * out.light * d[1], open = lum(out.up, 0) + sun;
    out.pale = smooth(0.8, 1.6, open);
    out.day = lampsOut(open, out.night);
    liftNight(out.up, out.down, out.fog, sun);
    out.elevation = el;
    out.hour = hour;
    out.wet = wet;
  }
}
