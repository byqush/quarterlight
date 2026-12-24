// LAMPLIGHTERS: a dark street plan, two lamplighters. Walk past a lamp and it burns for you, more lamps at the bell wins. Owner: W16.3.
//
// A walker stands at the corner (c, r) or has gone p units from there in direction d: 0 right, 1 down, 2 left, 3 up. He never stops by himself, `want` is where he turns next.
// The plan follows from a number (planOf), so the state holds only that number and who owns which lamp. Alone, side 1 is a machine from the ladder RIVALS.
import { HZ, KEY, begin, between, clamp, random, tell, whole } from '../sim.js';

export const LAMPS = {
  round: 45 * HZ, extra: 12 * HZ,      // a tie at the bell goes on until somebody leads, so long at most
  ready: 100, bell: 210, lost: 150,    // steps before a round, after it, and after the last one
  pace: 1.1, charge: 270, stun: 60, beam: 24,
};
export const COLS = 7, ROWS = 5;
export const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const BITS = [KEY.RIGHT, KEY.DOWN, KEY.LEFT, KEY.UP];
const LEFT = 20, TOP = 48, WIDE = 280, HIGH = 174;

/** Ever brighter. pace: against a player's; deep: corners it thinks ahead; slip: how often it takes any street; throws: how much a throw must be worth, 0: it never does. */
export const RIVALS = [
  { name: 'WICK', pace: 0.82, deep: 1, slip: 0.34, throws: 0 },
  { name: 'TALLOW', pace: 0.88, deep: 1, slip: 0.2, throws: 8 },
  { name: 'PARAFFIN', pace: 0.93, deep: 2, slip: 0.12, throws: 7 },
  { name: 'KEROSENE', pace: 1, deep: 3, slip: 0.06, throws: 6 },
  { name: 'CARBIDE', pace: 1.05, deep: 4, slip: 0.03, throws: 5 },
  { name: 'MAGNESIUM', pace: 1.11, deep: 5, slip: 0, throws: 5 },
];
/** Who waits in this round of a run alone. Behind the last one stands the last one again, and faster. */
export function rivalOf(round) {
  const last = RIVALS.length - 1, more = round - 1 - last;
  if (more <= 0) return RIVALS[round - 1];
  return { ...RIVALS[last], name: `MAGNESIUM ${more + 1}`, pace: Math.min(1.45, RIVALS[last].pace + more * 0.05) };
}

// ── the plan ──────────────────────────────────────────────────────────────
const plans = new Map();
const nodeOf = (c, r) => r * COLS + c;

/** Gaps between streets, the same from both ends, so that nobody has the better half of the town. */
function gaps(g, half, sum, spread) {
  const a = Array.from({ length: half }, () => 1 + between(g, -spread, spread)), k = sum / 2 / a.reduce((x, y) => x + y, 0), one = a.map(v => Math.round(v * k));
  one[half - 1] += Math.round(sum / 2) - one.reduce((x, y) => x + y, 0);
  return [...one, ...one.slice().reverse()];
}
const places = (from, list) => list.reduce((out, v) => { out.push(out[out.length - 1] + v); return out; }, [from]);

/** Can every corner still be reached, and does none of them end blind? */
function connected(open) {
  const seen = new Set([0]), list = [0];
  for (const n of list) for (let d = 0; d < 4; d++) if (open[n] & (1 << d)) { const m = n + WAYS[d][0] + WAYS[d][1] * COLS; if (!seen.has(m)) { seen.add(m); list.push(m); } }
  return list.length === open.length && open.every(m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1) >= 2);
}

function lay(number) {
  const g = { r: number >>> 0 }, xs = places(LEFT, gaps(g, 3, WIDE, 0.3)), ys = places(TOP, gaps(g, 2, HIGH, 0.18)), open = new Array(COLS * ROWS).fill(0), all = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const d of [0, 1]) if (c + WAYS[d][0] < COLS && r + WAYS[d][1] < ROWS) { all.push([nodeOf(c, r), d]); open[nodeOf(c, r)] |= 1 << d; open[nodeOf(c + WAYS[d][0], r + WAYS[d][1])] |= 1 << (d + 2); }
  const toggle = (n, d) => { const m = n + WAYS[d][0] + WAYS[d][1] * COLS; open[n] ^= 1 << d; open[m] ^= 1 << (d + 2); };
  const across = ([n, d]) => [open.length - 1 - (n + WAYS[d][0] + WAYS[d][1] * COLS), d];        // the same street seen from the other end of the town
  for (let tries = 0, left = 7; tries < 60 && left > 0; tries++) {
    const one = all[whole(g, 0, all.length - 1)], two = across(one), same = two[0] === one[0];
    if (!(open[one[0]] & (1 << one[1]))) continue;
    toggle(...one); if (!same) toggle(...two);
    if (connected(open)) left--; else { toggle(...one); if (!same) toggle(...two); }
  }
  const streets = [], lamps = [], at = new Array(open.length * 2).fill(null);
  for (const [n, d] of all) {
    if (!(open[n] & (1 << d))) continue;
    const c = n % COLS, r = (n - c) / COLS, long = d === 0 ? xs[c + 1] - xs[c] : ys[r + 1] - ys[r], many = long >= 44 ? 2 : 1, street = { n, d, long, lamps: [] };
    for (let i = 0; i < many; i++) { const p = long * (i + 1) / (many + 1); street.lamps.push([lamps.length, p]); lamps.push({ x: xs[c] + WAYS[d][0] * p, y: ys[r] + WAYS[d][1] * p, d }); }
    at[n * 2 + d] = street; streets.push(street);
  }
  return { xs, ys, open, streets, lamps, at };
}

/** The town with this number: { xs, ys, open: which ways lead from each corner, streets, lamps: [{ x, y, d }], at }. */
export function planOf(number) {
  let plan = plans.get(number);
  if (!plan) { if (plans.size > 60) plans.clear(); plan = lay(number); plans.set(number, plan); }
  return plan;
}

const isOpen = (plan, c, r, d) => (plan.open[nodeOf(c, r)] & (1 << d)) !== 0;
/** The street that leads from this corner in this direction. */
const streetAt = (plan, c, r, d) => (d < 2 ? plan.at[nodeOf(c, r) * 2 + d] : plan.at[nodeOf(c + WAYS[d][0], r + WAYS[d][1]) * 2 + d - 2]);
/** Where a walker is, on the glass. */
export const placeOf = (plan, w) => ({ x: plan.xs[w.c] + WAYS[w.d][0] * w.p, y: plan.ys[w.r] + WAYS[w.d][1] * w.p });

// ── walking and throwing ──────────────────────────────────────────────────
function light(s, i, side) {
  const before = s.own[i];
  if (before === side) return;
  if (before >= 0) s.many[before]--;
  s.own[i] = side; s.many[side]++; s.lit[i] = s.t;
}

function wants(w, keys) {
  let want = -1;
  for (let d = 0; d < 4; d++) if (keys & BITS[d] && (want < 0 || d !== w.d)) want = d;             // of two keys the one that is a change
  if (want >= 0) w.want = want;
}

function walk(s, side, pace) {
  const plan = planOf(s.plan), w = s.who[side];
  if (w.p > 0 && w.want !== w.d) {
    if ((w.want + 2) % 4 === w.d) { w.p = streetAt(plan, w.c, w.r, w.d).long - w.p; w.c += WAYS[w.d][0]; w.r += WAYS[w.d][1]; w.d = w.want; } else if (w.p < 6 && isOpen(plan, w.c, w.r, w.want)) { w.d = w.want; w.p = 0; }      // a little late at the corner is still in time
  }
  if (w.p === 0) { if (isOpen(plan, w.c, w.r, w.want)) w.d = w.want; else if (!isOpen(plan, w.c, w.r, w.d)) return; }
  const street = streetAt(plan, w.c, w.r, w.d);
  w.p += pace;
  const p = w.d < 2 ? w.p : street.long - w.p;
  for (const [i, at] of street.lamps) if (s.own[i] !== side && Math.abs(p - at) < 3) { light(s, i, side); tell(s, 'light', side); }
  if (w.p < street.long) return;
  w.c += WAYS[w.d][0]; w.r += WAYS[w.d][1];
  w.p = isOpen(plan, w.c, w.r, w.want) || isOpen(plan, w.c, w.r, w.d) ? w.p - street.long : 0;
  if (isOpen(plan, w.c, w.r, w.want)) w.d = w.want;
}

/** The street ahead, straight on until a house stands in the way. each(street, from, to) sees every piece of it; the answer is where the light ends. */
function ahead(plan, w, each) {
  let { c, r } = w, p = w.p;
  while (isOpen(plan, c, r, w.d)) {
    const street = streetAt(plan, c, r, w.d);
    each?.(street, w.d < 2 ? p : 0, w.d < 2 ? street.long : street.long - p);
    c += WAYS[w.d][0]; r += WAYS[w.d][1]; p = 0;
  }
  return { x: plan.xs[c], y: plan.ys[r] };
}
const within = (v, a, b) => v >= Math.min(a, b) - 5 && v <= Math.max(a, b) + 5;
const meets = (from, to, at) => within(at.x, from.x, to.x) && within(at.y, from.y, to.y);

/** What a throw would be worth now: a lamp of the other counts twice, the other himself four times. */
function worth(s, side) {
  const plan = planOf(s.plan), w = s.who[side], from = placeOf(plan, w);
  let sum = 0;
  const to = ahead(plan, w, (street, a, b) => { for (const [i, at] of street.lamps) if (at >= a && at <= b && s.own[i] !== side) sum += s.own[i] < 0 ? 1 : 2; });
  return sum + (sum && s.who[1 - side].stun === 0 && meets(from, to, placeOf(plan, s.who[1 - side])) ? 4 : 0);
}

function throwLight(s, side) {
  const plan = planOf(s.plan), w = s.who[side], other = s.who[1 - side], from = placeOf(plan, w);
  let many = 0;
  const to = ahead(plan, w, (street, a, b) => { for (const [i, at] of street.lamps) if (at >= a && at <= b && s.own[i] !== side) { light(s, i, side); many++; } });
  w.charge = 0;
  w.beam = [from.x, from.y, to.x, to.y, s.t];
  tell(s, 'throw', side, many);
  if (other.stun === 0 && meets(from, to, placeOf(plan, other))) { other.stun = LAMPS.stun; other.hits++; tell(s, 'stun', side); }
}

// ── the machine on the other side ─────────────────────────────────────────
/** What a way is worth, so many corners deep. */
function value(s, plan, side, c, r, d, deep) {
  let sum = 0;
  for (const [i] of streetAt(plan, c, r, d).lamps) if (s.own[i] !== side) sum += s.own[i] < 0 ? 1 : 1.6;
  if (deep <= 1) return sum;
  const nc = c + WAYS[d][0], nr = r + WAYS[d][1];
  let best = 0;
  for (let k = 0; k < 4; k++) if ((k + 2) % 4 !== d && isOpen(plan, nc, nr, k)) best = Math.max(best, value(s, plan, side, nc, nr, k, deep - 1));
  return sum + best * 0.86;
}

/** The first way towards the nearest lamp that is not one's own, when there is none within sight. */
function towards(s, plan, side, c, r) {
  const first = new Array(COLS * ROWS).fill(-1), list = [[c, r]];
  first[nodeOf(c, r)] = 9;
  for (const [x, y] of list) for (let d = 0; d < 4; d++) {
    if (!isOpen(plan, x, y, d)) continue;
    const nx = x + WAYS[d][0], ny = y + WAYS[d][1], way = first[nodeOf(x, y)] === 9 ? d : first[nodeOf(x, y)];
    if (streetAt(plan, x, y, d).lamps.some(([i]) => s.own[i] !== side)) return way;
    if (first[nodeOf(nx, ny)] < 0) { first[nodeOf(nx, ny)] = way; list.push([nx, ny]); }
  }
  return 0;
}

/** Which way to take at the corner that comes next, thinking so many corners ahead. */
function choose(s, side, deep) {
  const plan = planOf(s.plan), w = s.who[side], on = w.p > 0, c = on ? w.c + WAYS[w.d][0] : w.c, r = on ? w.r + WAYS[w.d][1] : w.r;
  let best = 0, way = -1;
  for (let i = 0; i < 4; i++) {
    const d = (w.d + i) % 4;                                          // straight on first, so that a tie does not turn him round and round
    if (!isOpen(plan, c, r, d)) continue;
    const v = value(s, plan, side, c, r, d, deep) * (on && (d + 2) % 4 === w.d ? 0.5 : 1);
    if (v > best + 0.01) { best = v; way = d; }
  }
  return way >= 0 ? way : towards(s, plan, side, c, r);
}
/** Is the walker about to reach a corner? Only then has a machine something to decide. */
function nearCorner(s, w, within) { return w.p === 0 || streetAt(planOf(s.plan), w.c, w.r, w.d).long - w.p <= within; }

function machine(s) {
  const rival = rivalOf(s.round), w = s.who[1], pace = LAMPS.pace * rival.pace;
  if (nearCorner(s, w, pace)) w.want = random(s) < rival.slip ? whole(s, 0, 3) : choose(s, 1, rival.deep);
  if (rival.throws && w.charge >= LAMPS.charge && s.t % 8 === 0 && worth(s, 1) >= rival.throws) throwLight(s, 1);
}

// ── rounds ────────────────────────────────────────────────────────────────
const walker = side => ({ c: side ? COLS - 1 : 0, r: side ? ROWS - 1 : 0, d: side ? 2 : 0, p: 0, want: side ? 2 : 0, charge: LAMPS.charge, stun: 0, hits: 0, held: false, beam: null });

function round(s) {
  s.round++;
  s.plan = Math.floor(random(s) * 4294967296);
  const many = planOf(s.plan).lamps.length;
  s.own = new Array(many).fill(-1); s.lit = new Array(many).fill(-999); s.many = [0, 0];
  s.who = [walker(0), walker(1)];
  s.phase = 'ready'; s.hold = LAMPS.ready; s.clock = LAMPS.round; s.extra = 0; s.last = null;
}

function finish(s, why) {
  s.over = true; s.why = why;
  if (s.players === 2) s.winner = s.sides[0] === s.sides[1] ? -1 : s.sides[0] > s.sides[1] ? 0 : 1;
  tell(s, 'end');
}

function bell(s) {
  const [a, b] = s.many, won = a === b ? -1 : a > b ? 0 : 1;
  if (won >= 0) s.sides[won]++;
  s.phase = 'bell';
  s.last = { won, many: [a, b], points: 0, t: s.t };
  tell(s, won === 0 || s.players === 2 ? 'bell' : 'beaten', won);
  if (s.players === 2) { s.hold = LAMPS.bell; return; }
  s.last.points = won === 0 ? 200 + 100 * s.round + (a - b) * 10 : 0;
  s.done += a * 10 + s.last.points;
  s.score = s.done;
  s.hold = won === 0 ? LAMPS.bell : LAMPS.lost;
}

function next(s) {
  if (s.players === 1) { if (s.last.won === 0) round(s); else finish(s, 'beaten'); return; }
  if (s.sides[0] === 2 || s.sides[1] === 2 || s.round === 3) finish(s, 'bell'); else round(s);
}

export default {
  id: 'lamps', title: 'LAMPLIGHTERS', color: '#ffd27a', color2: '#38d6c4',
  line: 'Walk past a lamp and it burns for you. More lamps at the bell wins.',
  controls: { move: 'xy', a: 'Throw light' },
  players: 2, mode: 'versus', longest: 900, ida: 3900,

  start(seed, opts) {
    const s = begin(seed, { players: opts.players === 2 ? 2 : 1, round: 0, plan: 0, own: [], lit: [], many: [0, 0], who: [], phase: 'ready', hold: 0, clock: 0, extra: 0, done: 0, last: null, winner: -1, sides: [0, 0], why: '' });
    round(s);
    return s;
  },

  step(s, keys, keys2) {
    s.t++;
    const two = s.players === 2;
    if (s.phase !== 'bell') { wants(s.who[0], keys); if (two) wants(s.who[1], keys2); }              // a direction chosen while the round begins counts
    if (s.phase === 'ready') { if (--s.hold <= 0) { s.phase = 'play'; tell(s, 'go'); } return; }
    if (s.phase === 'bell') { if (--s.hold <= 0) next(s); return; }
    for (let i = 0; i < 2; i++) {
      const side = (s.t + i) % 2, w = s.who[side], down = ((side ? keys2 : keys) & KEY.A) !== 0, own = side === 0 || two;     // nobody is always first
      if (w.charge < LAMPS.charge && ++w.charge === LAMPS.charge && own) tell(s, 'full', side);
      if (w.stun > 0) { w.stun--; w.held = down; continue; }
      if (!own) machine(s); else if (down && !w.held) { if (w.charge >= LAMPS.charge) throwLight(s, side); else tell(s, 'empty', side); }
      w.held = down;
      walk(s, side, own ? LAMPS.pace : LAMPS.pace * rivalOf(s.round).pace);
    }
    if (!two) s.score = s.done + s.many[0] * 10;
    s.clock--;
    if (s.clock > 0) { if (s.clock <= 5 * HZ && s.clock % HZ === 0) tell(s, 'tick', s.clock / HZ); return; }
    if (s.many[0] === s.many[1] && s.extra < LAMPS.extra) { if (s.extra++ === 0) tell(s, 'extra'); s.clock = 0; return; }
    bell(s);
  },

  /** Walks by itself: three corners ahead, sometimes only one, and throws when it pays. */
  demo(s, side) {
    if (s.phase !== 'play') return 0;
    const w = s.who[side];
    if (!w || w.stun > 0) return 0;
    const throwing = w.charge >= LAMPS.charge && s.t % 12 === 0 && worth(s, side) >= 6 ? KEY.A : 0;
    if (!nearCorner(s, w, 4)) return throwing;
    const careless = clamp((nodeOf(w.c, w.r) * 7 + s.round * 5 + side * 3 + Math.floor(s.clock / 90)) % 9, 0, 8) < 2;
    return BITS[choose(s, side, careless ? 1 : 3)] | throwing;
  },
};
