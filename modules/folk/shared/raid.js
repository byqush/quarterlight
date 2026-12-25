// The numbers and the geometry of a raid, the same on both sides: where a meter hangs, where a Collector stands, what he sees, and the needle,
// which is a pure function of the server's clock. So a browser draws what the server will judge, and nobody has to send a needle. Owner: W19.5.
import { hash } from '../../../shared/rng.js';

export const BOLTS = 4;                       // on every meter
export const MEN = { least: 2, most: 8, near: 70 };       // Collectors; one more for every further player within so many metres

/** Milliseconds. */
export const TIME = {
  warnBell: 7000, warn: 20000,                // the light goes grey, nobody is out yet: after the bell, and when they come by themselves
  on: 300000,                                 // so long they stay in the city
  won: 20000, gone: 14000,                    // how long the end is shown
  rest: 600000,                               // before the bell works again
  first: 720000, next: [2400000, 3600000],    // company in the city before they come by themselves, the first time and later
  alone: 45000,                               // an empty city sends them home after this
  odile: 1200000,                             // then Odile Wick takes a forgotten meter down
  hang: 3400, guard: 5200, busy: 6400,        // what a Collector does at a door, in turns
  stamp: 2000,                                // a stamped card keeps one busy
  late: 600, ahead: 150, press: 350,          // how old and how early a press may be, and the pause between two
  slip: 800,                                  // after a miss
  work: 4000,                                 // so long after a press the door of that meter does not take whoever pressed
};
export const REACH = { bolt: 3.2, work: 2, bag: 2.7, look: 5 };                    // metres; work: so close to a meter the key is its own, whichever way one looks; look: how far a Collector cares who stands before him
export const WIDE = { bag: 3.4, look: -0.1 };                                       // the bag in the dark of the great evening: metres, and how far beside the own look it may hang
export const SLACK = 0.7;                                                          // metres the server forgives, because it sees a body a little later

// ── places at a door, relative to it; its front looks towards +Z ──────────
// The meter stands beside the frame, not on it: the opening ends at 1.18, and whoever works here must be able to take a step to the side without being in another world.
const METER = [2.4, 1.3, 0.62], MAN = [2.4, 0, 1.55];
const spot = (d, [x, y, z]) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return [d.x + x * c + z * s, d.y + y, d.z + z * c - x * s]; };
/** The dial, as [x, y, z]. A meter prop stands exactly where its door stands. */
export const meterAt = door => spot(door, METER);
/** Where a Collector stands who works on it. */
export const manAt = door => spot(door, MAN);
/**
 * How far somebody at x, z who looks along (fx, fz) is from this dial, or Infinity when the key does not belong to it. Beside it every direction counts;
 * otherwise the doorway next to it would get the key and carry them away in the middle of a bolt. first: the small one of a first visit has the key everywhere
 * before the door and behind it, because whoever has never seen a meter walks up to the door.
 */
export function atMeter([mx, , mz], x, z, fx, fz, first = false) {
  const dx = mx - x, dz = mz - z, d = Math.hypot(dx, dz);
  return d < (first ? REACH.bolt : REACH.work) || (d < REACH.bolt && (dx * fx + dz * fz) / d > 0.62) ? d : Infinity;
}

// ── what he sees ──────────────────────────────────────────────────────────
const SIGHT = Math.cos(80 * Math.PI / 180);
/** Does a body at (mx, mz) that looks along yaw have (x, z) before its eyes? Behind it and well to the side: no. */
export function sees(yaw, mx, mz, x, z) {
  const dx = x - mx, dz = z - mz, l = Math.hypot(dx, dz);
  return l < 0.05 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / l > SIGHT;
}

// ── the needle ────────────────────────────────────────────────────────────
// of: how many bolts this meter began with. The small one of a first visit goes slower and has more light: nobody has told that player anything yet.
const nth = (left, of) => of - Math.max(1, Math.min(of, left));                    // 0 for the first bolt, 3 for the last
const small = of => of < BOLTS;
/** Ms from one end to the other and back. Every bolt sits a little tighter. */
export const swing = (left, of = BOLTS) => (small(of) ? 3500 : 2900) - nth(left, of) * 260;
/** Where the needle stands at this server time: 0 to 1. */
export function needle(id, left, at, of = BOLTS) {
  const p = swing(left, of), k = ((at + hash(id, left, 'needle') % p) % p) / p;
  return k < 0.5 ? k * 2 : 2 - k * 2;
}
/** The lit part of the dial for this bolt: [from, to]. */
export function field(id, left, of = BOLTS) {
  const w = (small(of) ? 0.34 : 0.25) - nth(left, of) * 0.03, from = 0.12 + (hash(id, left, 'field') % 1000) / 1000 * (0.76 - w);
  return [from, from + w];
}
const KIND = 0.02;                            // about one picture of a slow screen
export function hits(id, left, at, of = BOLTS) { const n = needle(id, left, at, of), [a, b] = field(id, left, of); return n >= a - KIND && n <= b + KIND; }

// ── the first visit: one man, one small meter, for whoever has just lit their first marquee ──
export const FIRST = {
  message: 'folk.raid.first',                 // browser: { ready: bool } -> { due, begun }. Server: { what: 'call' | 'won', ... }
  talk: 'folk.raid.why',                      // browser: { no } -> {}. He is asked what he wants, and says it in a bubble
  bolts: 2, coins: 15,
  most: 6,                                    // so many at once in one city; the others wait their turn
  door: 9000,                                 // ms: a new door needs a moment to get its place in the ring
  away: 120000,                               // ms: so long the hood waits for somebody who has gone, then Odile Wick takes it
  again: 600000,                              // ms: after a restart, or when the city was empty, it hangs there again, if one is back within this time
  alone: 480000,                              // ms: so long at most nothing else begins by itself beside it. It ends sooner, with the last bolt or when they have left the city. Whoever leaves the hood hanging does not hold up the whole city
};
/** Where he steps aside when the hood hangs, and looks on: beside the meter, never between it and whoever works. */
const ASIDE = [4.6, 0, 1.1];
export const asideAt = door => spot(door, ASIDE);

/** What somebody did, in one number: it divides the pay. */
export const share = h => h.bolts + h.bags * 3 + h.looks * 2;
