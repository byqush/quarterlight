// What every game of the hall is made of. Frozen: ask the lead.
//
// A game is a pure machine: the same seed and the same keys give the same run in every browser and on the server, sixty steps a second.
// The server plays every run again from its keys and counts the score itself. That is why nothing in shared/games may use Math.random, a clock,
// Math.sin and its relatives, Math.pow, ** or Math.hypot (engines round them differently). Allowed: + - * / %, Math.floor, round, abs, min, max, sqrt, imul, sign.
//
// The state of a game is plain data (numbers, strings, booleans, null, arrays, objects of these), so that copy() can take a picture of it.

export const HZ = 60;
export const W = 320, H = 240;                       // the screen in the units of a game; it is painted as sharp as the glass allows
export const KEY = { LEFT: 1, RIGHT: 2, UP: 4, DOWN: 8, A: 16, B: 32 };
export const ALL_KEYS = 63;

/** The state every game begins with. ev: what happened in this step, as [name, ...numbers], for sounds and sparks; emptied before every step. */
export const begin = (seed, more) => ({ r: seed >>> 0, t: 0, score: 0, over: false, ev: [], ...more });

/** The next random number of this run, 0 <= n < 1. */
export function random(s) {
  s.r = (s.r + 0x6D2B79F5) >>> 0;
  let t = s.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (s, a, b) => a + random(s) * (b - a);
/** A whole number from a to b, both included. */
export const whole = (s, a, b) => a + Math.floor(random(s) * (b - a + 1));
export const pick = (s, list) => list[Math.floor(random(s) * list.length)];

/** Something happened that can be heard or seen. */
export const tell = (s, name, ...data) => { s.ev.push([name, ...data]); };

/** Sine and cosine of an angle in TURNS (1 is all the way round), right to a thousandth and the same everywhere. */
export function sin(turns) {
  const t = turns - Math.floor(turns), h = t >= 0.5 ? t - 0.5 : t, p = h * (0.5 - h) * 16, v = p * (0.775 + 0.225 * p);
  return t >= 0.5 ? -v : v;
}
export const cos = turns => sin(turns + 0.25);
export const length = (x, y) => Math.sqrt(x * x + y * y);
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** A curve of difficulty: it starts at `from`, has gone half the way to `to` after `half` steps of n, and never quite arrives. */
export const curve = (n, from, to, half) => from + (to - from) * n / (n + half);

/** -1, 0 or 1 from two keys of a mask. */
export const axisX = keys => (keys & KEY.RIGHT ? 1 : 0) - (keys & KEY.LEFT ? 1 : 0);
export const axisY = keys => (keys & KEY.DOWN ? 1 : 0) - (keys & KEY.UP ? 1 : 0);

/** A deep copy of plain data. */
export function copy(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { const out = new Array(v.length); for (let i = 0; i < v.length; i++) out[i] = copy(v[i]); return out; }
  const out = {};
  for (const k in v) out[k] = copy(v[k]);
  return out;
}
