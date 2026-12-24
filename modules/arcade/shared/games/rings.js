// HOP THE GAP: one button. A spark runs round the rings of a big sign on a roof, a hop takes it to the next ring. Owner: W16.2. Rules of the house for games: ../sim.js.
//
// Every angle is in turns along the way of the spark (0 to 1, always growing); s.dir only says which way round it is painted.
// A hop goes on inwards until the innermost ring and then comes back outwards: s.way. In the air nothing can happen to the spark, it counts where it lands.
import { KEY, begin, between, clamp, curve, sin, tell, whole } from '../sim.js';

export const RINGS = {
  air: 8,                              // steps a hop takes
  close: 10,                           // a hop so many steps before a gap is a close one
  late: 6,                             // so many steps inside a gap can still be hopped out of
  want: 9,                             // a press so many steps too early is remembered
  lamps: 3, pause: 70, back: 55,
  calmLaps: 5,                         // after so many laps in one round the spark grows impatient,
  hurry: 1.3,                          // up to so many times as fast; every round can still be done then
};
const EDGE = 0.005;                    // a gap is this much narrower than it looks

export const turn = a => a - Math.floor(a);
/** The way from a to b, the short way round: -0.5 to 0.5. */
export const apart = (a, b) => { const d = b - a; return d - Math.floor(d + 0.5); };
/** Where the middle of a gap is after so many steps of the round. */
export const middle = (gap, time) => (gap.swing ? gap.at + gap.swing * sin(time * gap.pace + gap.phase) : gap.at);
/** The gap in which this place lies, or null. */
export function gapAt(s, ring, a, time) {
  for (const g of s.gaps) if (g.ring === ring && Math.abs(apart(middle(g, time), a)) < g.half - EDGE) return g;
  return null;
}
/** Which ring a hop leads to. */
export const nextRing = (s, ring, way) => (ring + way < 0 || ring + way >= s.rings ? ring - way : ring + way);

/** Steps until the spark meets a gap if it stays on this ring, starting `after` steps from now. At most `far`. */
function freeFor(s, ring, after, far) {
  let best = far;
  for (const g of s.gaps) {
    if (g.ring !== ring) continue;
    const a = s.a + s.w * after, m = middle(g, s.time + after), d = apart(m, a);
    if (Math.abs(d) < g.half) return 0;
    const steps = (turn(m - a) - g.half) / s.w - (g.swing ? 3 : 0);
    if (steps < best) best = steps;
  }
  return best;
}

/** What is new in this round. The picture says it. */
export const newsOf = n => ['LIGHT THE SIGN', 'ONE GAP MORE', 'THE GAPS MOVE', 'A THIRD RING', '', '', 'IT ALL MOVES', '', 'TWO GAPS AT ONCE'][n] ?? '';

/** Builds a round so that it can always be done: every gap has its own part of the circle, and between two parts there is time to hop. */
export function lay(s, n) {
  s.n = n; s.time = 0; s.laps = 0; s.a = 0; s.ring = 0; s.way = 1; s.air = 0; s.late = 0; s.want = 0;
  s.rings = n < 3 ? 2 : 3;
  s.dir = n % 2 ? -1 : 1;
  s.w = 1 / curve(n, 292, 128, 9); s.top = s.w * RINGS.hurry;
  const moving = n === 2 || n >= 6, twice = n >= 8, many = twice ? 3 : [2, 3, 3, 4, 5, 5, 4, 4][n];
  const first = whole(s, 0, s.rings - 1), part = 0.94 / many, need = (twice ? 3 * RINGS.air + 12 : RINGS.air + 14) * s.w;
  s.gaps = []; s.bulbs = [];
  let before = -1;
  for (let i = 0; i < many; i++) {
    let ring = i < s.rings ? (first + i) % s.rings : whole(s, 0, s.rings - 1);
    if (ring === before && random2(s)) ring = (ring + 1) % s.rings;
    before = ring;
    const half = Math.min((0.027 + Math.min(n, 12) * 0.0011) * (1 + ring * 0.28), (part - need) / 2);
    const air = Math.max(0, part - need - half * 2) / 2, swing = moving ? Math.min(air * 0.8, between(s, 0.018, 0.034)) : 0;
    const at = 0.06 + part * (i + 0.5) + between(s, -1, 1) * (air - swing) * 0.8;
    const gap = { ring, at, half, swing, pace: between(s, 0.0045, 0.0075), phase: between(s, 0, 1), paid: false };
    s.gaps.push(gap);
    if (twice && (i < 2 || n >= 12)) s.gaps.push({ ...gap, ring: (ring + whole(s, 1, 2)) % 3 });
  }
  const after = RINGS.air * s.top + 0.012, ahead = 0.018;
  const spare = [];
  for (let ring = 0; ring < s.rings; ring++) {
    const slots = [14, 10, 7][ring], every = n < 2 ? 2 : 1, from = whole(s, 0, 1);
    for (let i = from; i < slots; i += every) {
      const at = turn((i + 0.5) / slots);
      if (s.gaps.every(g => { if (g.ring !== ring) return true; const d = apart(g.at, at); return d > g.half + g.swing + after || d < -g.half - g.swing - ahead; })) (every === 1 && between(s, 0, 1) < 0.42 ? spare : s.bulbs).push({ ring, at, lit: false });
    }
  }
  while (s.bulbs.length < 8 && spare.length) s.bulbs.push(spare.splice(whole(s, 0, spare.length - 1), 1)[0]);
  s.left = s.bulbs.length;
  s.wait = RINGS.pause;
}
const random2 = s => between(s, 0, 1) < 0.7;

/** After a fall: the nearest place ahead with a good stretch of ring before it. */
function comeBack(s) {
  let best = -1, ring = 0, at = 0;
  const from = s.a;
  for (let i = 0; i < 24 && best < 60; i++) for (let r = 0; r < s.rings; r++) {
    s.a = turn(from + i / 24);
    const free = Math.min(60, freeFor(s, r, 0, 60));
    if (free > best) { best = free; ring = r; at = s.a; }
  }
  s.a = at; s.ring = ring; s.way = ring === s.rings - 1 ? -1 : 1; s.air = 0; s.late = 0; s.want = 0; s.wait = RINGS.back;
}

function fall(s) {
  s.lamps--; s.streak = 0;
  s.last = { what: 'fall', points: 0, times: 0, t: s.t };
  tell(s, 'fall', s.ring, s.a);
  if (s.lamps <= 0) { s.over = true; tell(s, 'end'); } else comeBack(s);
}

function hop(s) {
  const inside = gapAt(s, s.ring, s.a, s.time);
  let near = inside;
  if (!near) for (const g of s.gaps) if (g.ring === s.ring && !g.paid) { const d = turn(middle(g, s.time) - g.half - s.a); if (d < RINGS.close * s.w) near = g; }
  if (near && !near.paid) {
    near.paid = true;
    s.streak++;
    const times = Math.min(5, s.streak), points = 40 * times;
    s.score += points;
    s.last = { what: 'close', points, times, t: s.t };
    tell(s, 'close', times, points);
  } else tell(s, 'hop', s.ring);
  s.from = s.ring;
  s.ring = nextRing(s, s.ring, s.way);
  if (s.ring === 0) s.way = 1; else if (s.ring === s.rings - 1) s.way = -1;
  s.air = RINGS.air; s.want = 0; s.late = 0;
}

function touch(s) {
  for (const b of s.bulbs) {
    if (b.lit || b.ring !== s.ring || Math.abs(apart(b.at, s.a)) > s.w * 0.5 + 0.008) continue;
    b.lit = true; s.left--;
    s.score += 10 * Math.min(6, s.n + 1);
    tell(s, 'bulb', s.bulbs.length - s.left, b.ring, b.at);
  }
  if (s.left > 0) return;
  const quick = Math.max(0, RINGS.calmLaps - s.laps), points = (100 + quick * 40) * Math.min(6, s.n + 1);
  s.score += points;
  s.last = { what: 'round', points, times: quick, t: s.t };
  tell(s, 'round', s.n + 1, points);
  lay(s, s.n + 1);
}

/**
 * Should somebody who thinks like this hop now? early: how many steps before a gap the hop is meant to come.
 * Looks for the last moment at which the other ring is free where the spark would land, and goes over for bulbs when there is time.
 */
export function think(s, early) {
  if (s.wait > 0 || s.air > 0 || s.over) return false;
  const to = nextRing(s, s.ring, s.way), here = freeFor(s, s.ring, 0, 60), good = RINGS.air + 8;
  if (here < 26) {
    for (let h = Math.floor(here) - 1; h > early; h--) if (freeFor(s, to, h + RINGS.air, 60) >= good) return false;      // there is a better moment later
    return here <= early || freeFor(s, to, RINGS.air, 60) >= good;
  }
  if (s.laps >= 2 && (Math.floor(s.a * 16) + s.laps * 5) % 11 === 0 && freeFor(s, to, RINGS.air, 60) >= 30) return true;   // round and round without luck: try another way
  let next = null, far = 9;                                              // the nearest dark bulb that can still be reached, and how many hops away it is
  for (const b of s.bulbs) {
    if (b.lit) continue;
    const hops = hopsTo(s, b.ring), d = turn(b.at - s.a);
    if (d < far && d > hops * (RINGS.air + 3) * s.w) { far = d; next = b; }
  }
  if (!next || next.ring === s.ring) return false;
  const there = freeFor(s, to, RINGS.air, 60);
  return there >= 34 || (next.ring === to ? there >= far / s.w - RINGS.air + 6 : there >= good + 4);
}
/** How many hops it takes from here to a ring. */
function hopsTo(s, ring) {
  let r = s.ring, way = s.way, n = 0;
  while (r !== ring) { r = nextRing(s, r, way); way = r === 0 ? 1 : r === s.rings - 1 ? -1 : way; n++; }
  return n;
}

export default {
  id: 'rings', title: 'HOP THE GAP', color: '#38d6c4', color2: '#ff4f7b',
  line: 'Hop from ring to ring. Light every bulb, never run into a gap.',
  controls: { a: 'Hop' },
  players: 1, longest: 900, ida: 26000,

  start(seed) {
    const s = begin(seed, {
      n: 0, time: 0, laps: 0, a: 0, ring: 0, from: 0, way: 1, air: 0, late: 0, want: 0, rings: 2, dir: 1, w: 0, top: 0,
      gaps: [], bulbs: [], left: 0, wait: 0, lamps: RINGS.lamps, streak: 0, held: false, last: null,
    });
    lay(s, 0);
    return s;
  },

  step(s, keys) {
    s.t++;
    const down = (keys & KEY.A) !== 0;
    if (down && !s.held) s.want = RINGS.want;
    s.held = down;
    if (s.wait > 0) { s.wait--; if (s.want > 0) s.want--; if (s.wait === 0) tell(s, 'go'); return; }
    s.time++;
    s.a += s.w;
    if (s.a >= 1) { s.a -= 1; s.laps++; if (s.laps >= RINGS.calmLaps) { s.w = Math.min(s.top, s.w * 1.07); tell(s, 'faster', s.laps); } }
    if (s.air > 0) { s.air--; if (s.air > 0) { if (s.want > 0) s.want--; return; } tell(s, 'land', s.ring); }
    if (s.want > 0) { hop(s); return; }
    if (gapAt(s, s.ring, s.a, s.time)) { s.late++; if (s.late > RINGS.late) fall(s); return; }
    s.late = 0;
    touch(s);
  },

  /** Plays by itself while nobody is there. Now and then it looks at the pigeons. */
  demo(s) {
    if (s.held) return 0;
    const mood = Math.floor(sin(s.n * 0.37 + s.laps * 0.23 + s.score * 0.0131) * 9);
    return think(s, clamp(3 + mood, mood < -6 ? -9 : 1, 8)) ? KEY.A : 0;
  },
};
