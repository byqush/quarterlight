// How quick the drivers of the house are tonight: near those they drive with, one a little slower, one about equal, one a little faster. Numbers only, no carts and no rooms, so the
// tests can ask it. Owner: f-drivers.
//
// A driver gets a time to finish in, and a plan says when somebody with that time would be where. Whoever is ahead of the plan needs less pedal, whoever is behind it drives as well
// as they can. Nobody gets more speed than a person has: the best a driver can do is what test/pilot.js does.
import { FEEL } from '../../shared/defs/drive.js';
import { createCart, placeCart, pushCart, stepCart } from '../../shared/drive.js';
import { createPilot } from '../../shared/pilot.js';
import { isFinish, crosses, metres, nextGate } from '../../shared/track.js';

const DT = 1 / 60;
/** Of a gold medal, how long: a first evening before anything is known; the best a driver can do; and the slowest the fast, the equal and the slow one ever are, so that a held pedal wins nothing. held: what that takes. Whoever is known to need longer than that has drivers near their own level all the same. */
export const TIMES = { new: 1.42, best: 0.925, slowest: { change: { fast: 1.37, even: 1.58, slow: 1.85, held: 1.47 }, mile: { fast: 1.27, even: 1.42, slow: 1.75, held: 1.35 } } };
/** Role -> how long they take, as a part of what the person is expected to need. first: the slow one beside somebody who has never finished here; one of the three should be beaten on the first evening. */
const ROLES = { fast: [0.97, 1.015], even: [0.99, 1.035], slow: [1.04, 1.1], first: [1.07, 1.13] };
/** How much longer than expected the slow one takes at most, for the sake of somebody who is slower still. */
const WAITS = 1.3;
/** Which roles are on the grid when so many drivers fill it up. */
const CREWS = { 1: ['even'], 2: ['fast', 'slow'], 3: ['fast', 'even', 'slow'] };
const BAD_DAY = 1.2;                         // a last time worse than this part of the best says nothing about somebody
const MASTER = 1.02;                         // of gold: whoever is this quick has Sable Quill to beat, close to their own best

const between = ([a, b], rnd) => a + (b - a) * rnd();
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const plans = new Map();
/** The plan of a track: { total (ms), at(metres) -> ms after GO } of a good evening in the middle of the road, driven once in the head. */
export function planOf(track, road) {
  if (plans.has(track)) return plans.get(track);
  const c = placeCart(createCart(), track.grid[0]), run = { gate: 0, lap: 1, branch: '' }, pilot = createPilot(track, { skill: 0.6 }), way = [0], time = [0], from = { x: 0, y: 0, z: 0 };
  pushCart(c, FEEL.start / 2, 'start');
  for (let i = 0; i < 200 / DT; i++) {
    const step = nextGate(track, run);
    from.x = c.x; from.y = c.y; from.z = c.z;
    stepCart(c, pilot.think(c, run, step, i * DT), road, null, DT);
    if (crosses(step.gate, from, c) < 0) continue;
    run.gate = step.index; run.lap = step.lap; run.branch = step.branch;
    way.push(isFinish(track, step) ? track.length * track.laps : metres(track, run, step.gate)); time.push(i * DT * 1000);
    if (isFinish(track, step)) break;
  }
  const plan = {
    total: time.at(-1),
    at(m) {
      let i = 1;
      while (i < way.length - 1 && way[i] < m) i++;
      return Math.max(0, time[i - 1] + (time[i] - time[i - 1]) * (m - way[i - 1]) / Math.max(1, way[i] - way[i - 1]));
    },
  };
  plans.set(track, plan);
  return plan;
}

/** What to expect of somebody: between their best and their last time, ms. 0: they have never finished here. */
export const levelOf = (best, last) => (best ? (best + clamp(last || best, best, best * BAD_DAY)) / 2 : 0);

/**
 * Who drives, and how quick. people: [{ level, best }] of those on the grid, crew: drivers of defs/drivers.js, rnd() -> 0..1. Answers a Map driver id -> { ms, most (never slower than this), role, with: index of the
 * person they keep company, loose: see followed }. The strong ones are more often the quick ones, but not every time.
 */
export function castOf(track, people, crew, rnd = Math.random) {
  const gold = track.medals.gold, out = new Map(), roles = CREWS[crew.length] ?? CREWS[3], order = [...people.keys()].sort((a, b) => (people[a].level || Infinity) - (people[b].level || Infinity));
  const rank = new Map(crew.map(d => [d, d.strong + (rnd() - 0.5) * 0.5])), quick = [...crew].sort((a, b) => rank.get(b) - rank.get(a));
  quick.forEach((d, i) => {
    const role = roles[Math.min(i, roles.length - 1)], at = order[Math.min(order.length - 1, Math.round(i / Math.max(1, quick.length - 1) * (order.length - 1)))] ?? 0, { level, best } = people[at] ?? { level: 0, best: 0 };
    const slowest = TIMES.slowest[track.id] ?? TIMES.slowest.mile, loose = !level || level > gold * slowest.held * 1.04;
    const most = loose && role === 'slow' ? (level || gold * TIMES.new) * (1 + WAITS) : loose && level ? level * 1.12 : gold * slowest[role] * between([0.96, 1], rnd);
    let ms = (level || gold * TIMES.new) * between(ROLES[!level && role === 'slow' ? 'first' : role], rnd);
    if (role === 'fast' && best && best <= gold * MASTER) ms = best * between([0.98, 1.005], rnd);
    out.set(d.id, { ms: clamp(ms, gold * TIMES.best * between([1, 1.02], rnd), most), most, role, with: at, loose });
  });
  return out;
}
/** Is one of these people so quick that Sable Quill has to be there? */
export const needsBest = (track, people) => people.some(p => p.best && p.best <= track.medals.gold * MASTER);

/**
 * The time a driver should aim at now, when the person beside them turns out quicker or slower than expected. ms: from castOf, done: 0..1 of the way that person has behind them,
 * pace: the time they would need if they went on like this. Whoever has no time yet, or a very slow one, is followed closely (loose), everybody else hardly, and in the last quarter nobody.
 */
export function followed({ ms, most, role, loose }, track, { level, pace, done }) {
  if (done < (loose ? 0.12 : 0.3)) return ms;
  const gold = track.medals.gold, base = level || gold * TIMES.new, off = pace / base - 1;
  // The slow one waits: whoever falls off the road three times on their first evening still has somebody to race. Nobody wins anything by that, the other two are long gone.
  const waits = role === 'slow' && off > 0, much = waits ? (loose ? 0.95 : 0.6) : loose ? (level ? 1.2 : off < 0 ? 1 : 0.8) : 0.3, far = waits ? (loose ? WAITS : 0.12) : loose ? 0.3 : 0.035;
  // Known to be very slow, but not tonight: then the others are as quick as beside anybody, or a held pedal would win on the strength of one bad evening.
  const slowest = TIMES.slowest[track.id] ?? TIMES.slowest.mile, cap = loose && level && role !== 'slow' && pace < gold * slowest.held * 1.06 ? Math.min(most, gold * slowest[role]) : most;
  return clamp(ms * (1 + clamp(off * much, -far, far)), gold * TIMES.best, cap);
}
export const FOLLOWS = 0.75;                 // of the way: from here on everybody drives their own race

/** The skill of shared/pilot.js that is just quick enough for a time. */
export function skillFor(track, ms) {
  const x = ms / track.medals.gold * 0.97;
  return x > 1.1 ? clamp(0.5 * (1.28 - x) / 0.17, 0, 0.5) : clamp(0.8 + (1 - x) * 3.4, 0.8, 1);
}
