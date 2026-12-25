// The evening everybody wins together: its rules, places, lines and clock, the same on both sides. The server decides (server/great/), browsers draw the same
// moment from the shared clock (client/great/). Every place stands here relative to the mark `glass`, the foot of Ida's coin. Owner: L19.
import { hash } from '../../../shared/rng.js';

/** Doors that have to be freed before Amalgam loses its patience: for the first evening, and for every later one. */
export const DOORS = { first: 8, next: 12 };
export const wanted = evenings => (evenings ? DOORS.next : DOORS.first);

/** Milliseconds. */
export const SPAN = {
  auto: 150000,                               // company in the city after the call, then it begins without the bell
  gather: 25000, again: 8000,                 // from the bell to the first dark lamp: whoever is in another world needs the time. again: after a server that crashed
  dark: 17000, cables: 330000, meter: 150000, lost: 16000,
  rest: 300000,                               // after a try that failed
  alone: 45000,                               // so long an empty city waits, then it is put aside for whoever comes back
  keep: 900000,                               // put aside, or broken off by a crash, it can be taken up again for so long
};
/** From the first dark lamp: when the last one is out, and when the Great Meter hangs. */
export const NIGHT = { lamps: 11500, meter: 13000 };
/** ms after the last bolt. From there on nothing is decided any more: one clock for everybody. ground: the meter hits it and takes every lamp with it; wave: the light sets out. */
export const SHOW = { ground: 1500, wave: 2900, lit: 8400, minute: 68400, shout: 70200, puff: 71500, paid: 84000, plaque: 90000, relit: 97500, end: 101000 };

export const GREAT = {
  state: 'folk.great',                        // room state: null, or { id, n, phase, at, until, stands: [server time a cable fell, or 0], left, from, who: [ids], by: [names], first }
  count: 'folk.great.count',                  // room state: { left, rest, main } doors until it happens, until when the office rests, and whether this is the copy of the city in which it happens
  message: 'folk.great',                      // server to browsers: { what: 'call' | 'begin' | 'hands' | 'paid' | 'tried', ... }
  press: 'folk.great.press',                  // { at } a press at the Great Meter -> { hit, out, n, need }
  hello: 'folk.great.hello',                  // {} from any world -> { on: phase or null, ready, at: [x, y, z] at the coin }
  names: 'folk.great.names',                  // { before } -> { evenings: [{ n, names }], left, of }
  plaque: 'folk:plaque', lamp: 'folk:sixty',  // prop, item
  bolts: 8,
};

// ── places ────────────────────────────────────────────────────────────────
const RING = 27, SLOT = 1.75;                 // metres from the coin to a stand, and from its post to a dial
export const STANDS = [0, 120, 240].map(deg => { const a = deg * Math.PI / 180; return { a, x: Math.cos(a) * RING, z: Math.sin(a) * RING }; });
export const METER = { x: 5.7, y: 17, w: 12, h: 15, d: 4.6, dial: 4.6 };                    // one box on each face of the coin: its middle from the axis, its size, the radius of its dial
export const ODILE = { x: 11, z: 5.6 }, LANTERN = { x: 11.5, y: 1.05, z: 7.1 }, FITCH = { x: 11.6, z: 8.5 };          // she, her lantern on its hook, and he who gets too close to it
export const PLAQUE = { x: 7.4, z: -8.6 };
export const GUEST = { x: 16, z: 25 };        // where somebody lands who follows the call from another world: between two stands, the coin before their eyes
export const PRESS = 38;                      // metres from the coin within which a press counts

/**
 * A place for one small meter at a stand, in the shape of a door: what shared/raid.js works out for a door (dial, Collector) comes out right.
 * n: 0 looks away from the coin, so whoever works there has the Great Meter before their eyes; the others go round the post.
 */
export function slotOf(glass, stand, n) {
  const { a, x, z } = STANDS[stand], yaw = Math.atan2(Math.cos(a), Math.sin(a)) + [0, Math.PI / 2, -Math.PI / 2, Math.PI][n], s = Math.sin(yaw), c = Math.cos(yaw), r = SLOT - 0.62;
  return { id: `great-${stand}-${n}`, x: glass.x + x + s * r - c * 2.4, y: glass.y, z: glass.z + z + c * r + s * 2.4, yaw, stand };
}

// ── how many ──────────────────────────────────────────────────────────────
/** Meters at this stand (0, 1, 2), and as many Collectors, for so many players. The stand one comes to first has fewer: nobody has seen this evening before. */
export const crowd = (players, stand) => (players < 3 ? [1, 2, 2][stand] : players < 8 ? 2 : players < 16 ? 3 : 4);
/** Hands that have to press in the same round. Every third round without success the people of the city lend one more, down to a single one. */
export const handsFor = (players, rounds = 0) => Math.max(1, (players < 2 ? 1 : Math.max(2, Math.ceil(players * 0.5))) - Math.floor(Math.max(0, rounds) / 3));

// ── the needle for everybody ──────────────────────────────────────────────
const LIT = 0.14, KIND = 0.02;                // the lit part of the round, and what is forgiven on both sides
/** Ms of one round: a little shorter with every bolt. */
export const turn = left => 4000 - (GREAT.bolts - left) * 150;
/** Rounds since `from`, the server time of the first one. Before that the needle rests at the top. */
export const turns = (from, left, at) => Math.max(0, (at - from) / turn(left));
/** The lit part for this bolt, as parts of a round: late enough that one hears it coming. */
export function glow(id, left) { const a = 0.52 + (hash(id, left, 'great') % 1000) / 1000 * 0.3; return [a, a + LIT]; }
/** The number of the round in which this press met the light, or -1. */
export function met(id, from, left, at) {
  const t = turns(from, left, at), n = Math.floor(t), [a, b] = glow(id, left);
  return at >= from && t - n >= a - KIND && t - n <= b + KIND ? n : -1;
}

// ── what is said, by the clock: every browser says it by itself, also one that came late ──
export const PERSONS = ['odile', 'fitch'];    // always there: she waited for it, and he has to write about it
const TENS = ['Ten.', 'Twenty.', 'Thirty. Holding.', 'Forty.', 'Fifty.', 'Fifty-nine. Sixty.'];
/** [ms after the last bolt, who, what, gesture]. first: the first evening there ever was. */
export const script = first => [
  [SHOW.lit + 900, 'odile', first ? 'Full light. No gaps.' : 'Full light. No gaps. Again.'],
  ...TENS.map((text, i) => [SHOW.lit + (i + 1) * 10000 - (i === 5 ? 1000 : 0), 'odile', text]),
  [SHOW.shout, 'fitch', 'EXTRA! EVERY LAMP IN THE CITY IS LIT!', 'cheer'],
  [SHOW.puff + 2000, 'fitch', 'Extra. Every lamp but one.', 'shrug'],
  [SHOW.puff + 5200, 'odile', 'One lamp out, beside the coin. Somebody always does it.'],
  [SHOW.relit, 'odile', first ? 'It is on record now. One full minute. Outlook: evening.' : 'One more full minute on record. Outlook: evening.', 'wave'],
];
