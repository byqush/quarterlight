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
};
export const REACH = { bolt: 3.2, bag: 2.7, look: 5 };                             // metres; look: how far a Collector cares who stands before him
export const SLACK = 0.7;                                                          // metres the server forgives, because it sees a body a little later

// ── places at a door, relative to it; its front looks towards +Z ──────────
const METER = [1.5, 1.3, 0.62], MAN = [1.5, 0, 1.55];
const spot = (d, [x, y, z]) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return [d.x + x * c + z * s, d.y + y, d.z + z * c - x * s]; };
/** The dial, as [x, y, z]. A meter prop stands exactly where its door stands. */
export const meterAt = door => spot(door, METER);
/** Where a Collector stands who works on it. */
export const manAt = door => spot(door, MAN);

// ── what he sees ──────────────────────────────────────────────────────────
const SIGHT = Math.cos(80 * Math.PI / 180);
/** Does a body at (mx, mz) that looks along yaw have (x, z) before its eyes? Behind it and well to the side: no. */
export function sees(yaw, mx, mz, x, z) {
  const dx = x - mx, dz = z - mz, l = Math.hypot(dx, dz);
  return l < 0.05 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / l > SIGHT;
}

// ── the needle ────────────────────────────────────────────────────────────
const nth = left => BOLTS - Math.max(1, Math.min(BOLTS, left));                    // 0 for the first bolt, 3 for the last
/** Ms from one end to the other and back. Every bolt sits a little tighter. */
export const swing = left => 2900 - nth(left) * 260;
/** Where the needle stands at this server time: 0 to 1. */
export function needle(id, left, at) {
  const p = swing(left), k = ((at + hash(id, left, 'needle') % p) % p) / p;
  return k < 0.5 ? k * 2 : 2 - k * 2;
}
/** The lit part of the dial for this bolt: [from, to]. */
export function field(id, left) {
  const w = 0.25 - nth(left) * 0.03, from = 0.12 + (hash(id, left, 'field') % 1000) / 1000 * (0.76 - w);
  return [from, from + w];
}
const KIND = 0.02;                            // about one picture of a slow screen
export function hits(id, left, at) { const n = needle(id, left, at), [a, b] = field(id, left); return n >= a - KIND && n <= b + KIND; }

/** What somebody did, in one number: it divides the pay. */
export const share = h => h.bolts + h.bags * 3 + h.looks * 2;
