// LAST TRAM: one button. Hold it to drive, let go to brake, stop with the door at the lamp. Owner: L16; also the pattern for the other seven games.
//
// Metres and seconds. s.x is the door of the tram, s.at the lamp of the next stop. The clock stands still while the doors are open.
// Line 0 is the secret one behind the broken cabinet: opts { line: 0, names: [...] }, no clock, a missed stop comes again, over when all names were read.
import { HZ, KEY, begin, between, curve, random, tell } from '../sim.js';

const DT = 1 / HZ;
export const TRAM = { power: 4.6, brake: 5.6, top: 18, reach: 3.5, wet: 0.42, lamps: 3, doors: 50, most: 30 * HZ };
/** How near is how good: metres, points, name. */
export const GRADES = [[0.35, 500, 'exact'], [1, 250, 'good'], [2, 120, 'fair'], [TRAM.reach, 40, 'far']];

/** The best time for a way of so many metres. */
function par(way) {
  const { power: a, brake: b, top } = TRAM, peak = Math.sqrt(2 * way * a * b / (a + b));
  if (peak <= top) return peak / a + peak / b;
  return top / a + top / b + (way - top * top / 2 * (1 / a + 1 / b)) / top;
}

/** The way to the next stop. Rain comes with the third, hills with the fourth. */
function leg(s) {
  const n = s.n, secret = s.line === 0, way = between(s, 45, 95) + Math.min(n, 20) * 3;
  s.from = s.x; s.at = s.x + way; s.used = 0;
  s.name = Math.floor(random(s) * 1000);
  const wet = random(s), where = between(s, 0.3, 0.72), long = between(s, 18, 42), hill = random(s), steep = between(s, 0.4, 1.2);
  s.wet = n >= 2 && wet < 0.3 + Math.min(n, 14) * 0.035 ? [s.x + way * where, s.x + way * where + long] : null;
  s.slope = n >= 3 && hill < 0.55 ? (hill < 0.275 ? steep : -steep) : 0;
  s.allow = Math.round((par(way) * curve(n, 2.2, 0.2, 6) + 1.2) * HZ);
  s.clock = secret ? TRAM.most : Math.min(TRAM.most, s.clock + s.allow);
}

function arrive(s, off) {
  const [, base, grade] = GRADES.find(([reach]) => off <= reach), exact = grade === 'exact';
  s.streak = exact ? s.streak + 1 : grade === 'good' ? s.streak : 0;
  const times = exact ? Math.min(5, s.streak) : 1, early = Math.max(0, Math.floor((s.allow - s.used) / HZ)) * 10, points = base * times + early;
  s.score += points; s.n++; s.doors = TRAM.doors;
  s.last = { grade, points, times, off: s.x - s.at, t: s.t };
  if (exact && s.line !== 0) s.clock += HZ;                          // precision buys a second
  if (exact && s.streak % 5 === 0 && s.lamps < TRAM.lamps) { s.lamps++; tell(s, 'lamp'); }
  tell(s, grade, points, times);
}

function miss(s) {
  s.streak = 0;
  s.last = { grade: 'miss', points: 0, times: 1, off: 0, t: s.t };
  tell(s, 'miss');
  if (s.line === 0) { leg(s); return; }                              // the stop comes again
  s.lamps--;
  if (s.lamps <= 0) { s.over = true; s.why = 'passed'; tell(s, 'end'); } else leg(s);
}

const gripAt = (s, x) => (s.wet && x >= s.wet[0] && x <= s.wet[1] ? TRAM.wet : 1);

export default {
  id: 'tram', title: 'LAST TRAM', color: '#ffd27a', color2: '#ff7a3d',
  line: 'Hold to drive, let go to brake. Stop with the door at the lamp.',
  controls: { a: 'Drive' },                                          // what the keys are called here; what is missing is not used
  players: 1, longest: 900, ida: 6500,

  start(seed, opts) {
    const s = begin(seed, { line: opts.line ?? 1, names: opts.names ?? null, stops: opts.names?.length ?? 0, n: 0, x: 0, v: 0, from: 0, at: 0, used: 0, allow: 0, wet: null, slope: 0, clock: 5 * HZ, lamps: TRAM.lamps, streak: 0, doors: 0, on: false, name: 0, last: null, why: '', done: false });
    leg(s);
    return s;
  },

  step(s, keys) {
    s.t++;
    if (s.doors > 0) {
      s.doors--;
      if (s.doors > 0) return;
      if (s.line === 0 && s.n >= s.stops) { s.over = true; s.done = true; tell(s, 'end'); return; }
      leg(s);
      tell(s, 'bell');
      return;
    }
    const on = (keys & KEY.A) !== 0, grip = gripAt(s, s.x), before = s.v;
    if (on !== s.on) { s.on = on; tell(s, on ? 'power' : 'brake', s.v); }
    s.v += ((on ? TRAM.power : -TRAM.brake) * grip - s.slope) * DT;
    if (s.v > TRAM.top) s.v = TRAM.top;
    if (s.v < 0) s.v = 0;
    s.x += s.v * DT;
    s.used++;
    if (s.line !== 0) s.clock--;
    const past = s.x - s.at;
    if (past > TRAM.reach) miss(s);
    else if (!on && s.v === 0 && before > 0 && past >= -TRAM.reach) arrive(s, Math.abs(past));
    else if (s.clock <= 0) { s.over = true; s.why = 'late'; tell(s, 'end'); }
  },

  /** Drives by itself while nobody is there: looks how far the brakes would carry it, and is a little careless at every stop. */
  demo(s) {
    if (s.doors > 0) return 0;
    let { x, v } = s;
    for (let i = 0; i < 200 && v > 0; i++) { v -= (TRAM.brake * gripAt(s, x) + s.slope) * 0.05; if (v > 0) x += v * 0.05; }
    const careless = (s.name % 100) / 100 * 1.3 - 0.25;
    return x < s.at - careless ? KEY.A : 0;
  },
};
