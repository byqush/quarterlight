// What people without a name have to know about two neighbours to be on time: the ring line (modules/hub/shared/tram.js) and the tunes of the suitcase band
// (modules/club/client/make/tunes.js). A module may not import from another one, and neither offers this as a service, so the few numbers stand here once more.
// modules/folk/test/life.test.js compares them with the originals: when a neighbour changes his timetable, that test fails and this file has to follow.
import { TRAM } from '../../shared/defs/life.js';

export const EPOCH = 1767225600000;             // 1 January 2026, for both of them
/** Seconds one round of every tune takes, by its number. */
export const TUNE_SECONDS = [510 / 14, 510 / 23, 340 / 11, 340 / 7, 510 / 13];

export const HOLD = 8, DRIVE = 18, CARS = 3, DECK = 0.5;      // seconds a car stands, and drives to the next stop; how many there are; where its floor is above the rails
const RAIL = { mid: 192, r: 51, y: 39.5 }, RAMP = 5, LEG = HOLD + DRIVE, ROUND = LEG * TRAM.length, RAD = Math.PI / 180;
const QUARTER = RAIL.r * Math.PI / 2, TOP = QUARTER / (DRIVE - RAMP), LIFT = 10.5, CLIMBS = [[114.5, 147, 167, 199.5], [204.5, 237, 257, 289.5]];
const ease = k => (1 - Math.cos(Math.PI * k)) / 2;

function lift(deg) {
  for (const [a, b, c, d] of CLIMBS) if (deg > a && deg < d) return LIFT * (deg < b ? ease((deg - a) / (b - a)) : deg <= c ? 1 : ease((d - deg) / (d - c)));
  return 0;
}
/** Metres from the last stop, t seconds after leaving it. */
function way(t) {
  if (t > DRIVE / 2) return QUARTER - way(DRIVE - t);
  if (t >= RAMP) return TOP * (t - RAMP / 2);
  const u = Math.max(0, t) / RAMP;
  return TOP * RAMP * (u ** 3 - u ** 4 / 2);
}
/** Seconds since car number `car` began its round at the first stop. */
export function since(car, ms) { const t = (ms - EPOCH) / 1000 + car * ROUND / CARS; return t - Math.floor(t / ROUND) * ROUND; }
/** Where the middle of a car is, on its rails: { x, y, z, yaw }. */
export function carAt(car, ms, out = {}) {
  const t = since(car, ms), leg = Math.min(TRAM.length - 1, Math.floor(t / LEG)), a = TRAM[0].deg * RAD + leg * Math.PI / 2 + way(t - leg * LEG - HOLD) / RAIL.r;
  out.x = RAIL.mid + Math.cos(a) * RAIL.r; out.y = RAIL.y + lift((a / RAD) % 360); out.z = RAIL.mid + Math.sin(a) * RAIL.r; out.yaw = Math.PI - a;
  return out;
}
/** A point of a car in the world. */
export function inWorld(q, x, y, z, out = {}) {
  const c = Math.cos(q.yaw), s = Math.sin(q.yaw);
  out.x = q.x + x * c + z * s; out.y = q.y + y; out.z = q.z - x * s + z * c;
  return out;
}
