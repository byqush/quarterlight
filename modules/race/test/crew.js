// Races in Node, without a server: a person made of keys or of the pilot against drivers of the house, with the same step for everybody. For drivers.test.js. Owner: f-drivers.
import { FEEL } from '../shared/defs/drive.js';
import { DRIVERS } from '../shared/defs/drivers.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { createCart, meetCarts, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { createPilot } from '../shared/pilot.js';
import { backAt, crosses, isFinish, metres, nextGate } from '../shared/track.js';
import { DT, createDriver } from '../server/control/driver.js';
import { FOLLOWS, castOf, followed, levelOf, needsBest, planOf, unasked } from '../server/control/pace.js';

const { road } = houseTracks(), SPOTS = [[3.5, 3], [-5, 1.2], [0.9, 1.2]];
/** Numbers that look like chance and are the same every time. */
export const dice = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const line = track => (track.closed ? 0 : 40);
export const place = (track, spot) => track.ribbon.pose(track.ribbon.wrap(line(track) - 5 + SPOTS[spot][1]), SPOTS[spot][0], 0.05);

/** Did this cart pass its next gate between two places? Answers true at the finish. */
function through(track, run, from, to) {
  const step = nextGate(track, run);
  if (!step || crosses(step.gate, from, to) < 0) return false;
  run.gate = step.index; run.lap = step.lap; run.branch = step.branch;
  return isFinish(track, step);
}

/** One driver alone. setup(driver): something in the way before GO. Answers { ms or null, falls, most: the highest speed, news: { word: times }, rolls: seconds from the finish until they stand }. */
export function solo(track, who, aim, seed = 1, setup = null) {
  const d = createDriver({ who, track, road, pose: place(track, seed % 3), rnd: dice(seed) }), news = {}, from = {}, others = setup?.(d) ?? [];
  let most = 0;
  d.aim(aim);
  for (let i = 0; i < 260 * 60; i++) {
    const c = d.cart;
    from.x = c.x; from.y = c.y; from.z = c.z;
    d.step(i * DT, 1e6 + seed * 777 + i * DT * 1000, others);
    most = Math.max(most, Math.hypot(c.vx, c.vy, c.vz));
    if (d.news) { news[d.news] = (news[d.news] ?? 0) + 1; d.news = ''; }
    if (!through(track, d.run, from, c)) continue;
    let rolls = 0;
    d.park(38, seed % 2 ? 1 : -1);
    for (let n = i; !d.parked && rolls < 15; rolls += DT) d.step(++n * DT, 1e6 + n * DT * 1000, []);
    return { ms: i * DT * 1000, falls: d.falls, news, most, rolls };
  }
  return { ms: null, falls: d.falls, news, most };
}

/** A race. hands: 'held', 'stood' (held, but only ten seconds after GO), 'new' (steers, and every six seconds the wheel goes into a wall for a
 *  moment) or the skill of the pilot. Answers { ms, place (of the person), order: [id], swaps, bumps, near: the part of the way with
 *  a driver within 40 metres, never: drivers who did not arrive, kept: id of the driver who is behind only because they have waited, or '' }. */
export function against(track, hands, best, last, rnd) {
  const level = levelOf(best, last), people = [{ level, best, first: !best && !last }], crew = [...DRIVERS].sort(() => rnd() - 0.5), sable = crew.findIndex(d => d.id === 'sable');
  if (needsBest(track, people)) crew.unshift(...crew.splice(sable, 1));
  crew.length = 3;
  const cast = castOf(track, people, crew, rnd), plan = planOf(track, road), total = track.length * track.laps, me = placeCart(createCart(), track.grid[0]), run = { gate: 0, lap: 1, branch: '' };
  const fresh = hands === 'new', pilot = fresh ? createPilot(track, { skill: 0.1, drift: false }) : typeof hands === 'string' ? null : createPilot(track, { skill: hands, drift: hands >= 0.8 }), form = pilot ? rnd() * 0.09 : 0, drivers = crew.map((who, i) => createDriver({ who, track, road, pose: place(track, i), rnd })), wish = { gas: 1, steer: 0, drift: false };
  const times = new Map(), was = [{}, {}, {}, {}], all = [me, ...drivers.map(d => d.cart)], start = 1e6 + rnd() * 1e5;
  let slips = 0, side = 1, settled = 0, ms = 0, lost = 0, bumps = 0, swaps = 0, before = 0, lift = 0, looks = 0, near40 = 0, usual = 0;
  for (const d of drivers) d.aim(cast.get(d.who.id).ms);
  me.person = true;
  if (hands >= 0.8) pushCart(me, FEEL.start, 'start');
  for (let i = 0; i < 260 * 60 && !(ms && times.size === 3); i++) {
    const t = i * DT, out = drivers.filter(d => !d.finished).map(d => d.cart), gate = run.gate;
    all.forEach((c, n) => { was[n].x = c.x; was[n].y = c.y; was[n].z = c.z; });
    if (!ms) {
      const w = pilot ? pilot.think(me, run, nextGate(track, run), t) : wish;
      if (lift <= 0 && rnd() < form * DT * 6) lift = 0.3 + rnd() * 0.5;                // nobody is the same every evening
      if (lift > 0) { lift -= DT; w.gas = 0; }
      if (fresh && slips <= 0 && settled <= 0 && me.on === 'road' && road.walled(me.spot) && rnd() < DT / 6) { slips = 0.5 + rnd() * 0.5; side = rnd() < 0.5 ? -1 : 1; }
      if (slips > 0) { slips -= DT; w.steer = side; w.gas = 1; }
      if (settled > 0) { settled -= DT; w.gas = 1; }
      if (hands === 'stood') w.gas = t < 10 ? 0 : 1;
      if (meetCarts(me, out, out.length, DT, w) > 1.8) bumps++;
      stepCart(me, w, road, null, DT);
      if (through(track, run, was[0], me)) ms = t * 1000;
      lost = run.gate === gate ? lost + DT : 0;
      if (!ms && (me.air > 1.9 || lost > 12)) { placeCart(me, backAt(track, run)); lost = 0; pilot?.reset(); if (fresh) settled = 4; }        // whoever has just been put back holds the pedal down for a while
    }
    const far = metres(track, run, me), done = far / total, near = ms ? out : [me, ...out];
    drivers.forEach((d, n) => {
      if (times.has(d)) return;
      if (!ms && i % 30 === 0 && done < FOLLOWS) {
        const role = cast.get(d.who.id), how = { level, pace: t * 1000 * plan.total / Math.max(1, plan.at(far)), done };
        d.aim(followed(role, track, how));
        if (role.company) usual = unasked(role, track, how);
      }
      d.step(t, start + t * 1000, near);
      if (through(track, d.run, was[n + 1], d.cart)) { times.set(d, t * 1000); d.park(20 + n * 8, n % 2 ? 1 : -1); }
    });
    const ahead = drivers.filter(d => times.has(d) || d.far > far).length;
    if (!ms && t > 3 && ahead !== before) { swaps++; before = ahead; }
    if (!ms && t > 3) { looks++; if (drivers.some(d => !d.finished && Math.abs(d.far - far) < 40)) near40++; }
  }
  const list = [['me', ms || Infinity], ...drivers.map(d => [d.who.id, times.get(d) ?? Infinity])].sort((a, b) => a[1] - b[1]);
  return { ms, place: list.findIndex(([id]) => id === 'me') + 1, order: list.map(([id]) => id), times: list.map(([, v]) => v), swaps, bumps, near: near40 / Math.max(1, looks), never: list.filter(([, v]) => v === Infinity).map(([id]) => id), kept: usual && ms > usual ? drivers.find(d => cast.get(d.who.id).company && times.get(d) > ms)?.who.id ?? '' : '' };
}

/** So many races of one person, who gets better or worse and is remembered by it. */
export function evening(track, hands, n, seed) {
  const rnd = dice(seed), out = [];
  let best = 0, last = 0;
  for (let i = 0; i < n; i++) { const r = against(track, hands, best, last, rnd); out.push(r); if (r.ms) { last = r.ms; best = best ? Math.min(best, r.ms) : r.ms; } }
  return out;
}
