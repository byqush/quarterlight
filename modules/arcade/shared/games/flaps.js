// FLIP FLAP: a coin falls through rows of flaps, and every flap it touches turns over. Drop each coin so that it lands in its own colour. Owner: W16.3.
//
// Places are counted in half steps from 0 to 12. Under the last row stand six boxes at 1, 3 ... 11. The rows above take turns: five flaps at 2, 4 ... 10 with a
// rounded wall at both ends, or six flaps at 1, 3 ... 11. A flap is 0 when it sends a coin to the left and 1 when it sends it to the right.
import { HZ, KEY, axisX, begin, curve, pick, random, tell, whole } from '../sim.js';

export const FLAPS = {
  lamps: 3, most: 6, boxes: 6,
  fall: 9, land: 34,                   // steps a coin takes from row to row, and rests in its box
  build: 100,                          // steps a new board stands before the first coin
  repeat: 13, again: 6,                // a held key moves on after so many steps, and then every so many
  climb: 3, times: 5,                  // so many right coins in a row are worth one times more, up to
  gift: 10,                            // so many in a row bring a lamp back
};
/** From which coin on there are so many rows. */
export const GROWS = [[0, 3], [6, 4], [16, 5], [30, 6]];
export const rowsAt = n => GROWS.reduce((rows, [from, many]) => (n >= from ? many : rows), 3);

/** So many rows of the way are drawn on the glass for whoever is new: at first all of it, then the beginning. */
export const guideAt = n => (n < 4 ? 6 : n < 9 ? 2 : 1);

/** Five flaps stand in this row, not six. */
export const narrow = (rows, r) => (rows - 1 - r) % 2 === 0;
/** The place of a flap, or of a slot: slots stand over the flaps of the first row. */
export const placeOf = (rows, r, i) => (narrow(rows, r) ? 2 * i + 2 : 2 * i + 1);
export const slotsOf = rows => (narrow(rows, 0) ? 5 : 6);

/** The way of a coin from this slot: { box, places } with its place at every row and at last over its box. Nothing is changed. */
export function wayOf(s, slot) {
  const places = [placeOf(s.rows, 0, slot)];
  for (let r = 0; r < s.rows; r++) places.push(after(s, r, places[r]));
  return { box: (places[s.rows] - 1) / 2, places };
}
const flapAt = (s, r, place) => (narrow(s.rows, r) ? (place === 0 || place === 12 ? -1 : place / 2 - 1) : (place - 1) / 2);
function after(s, r, place) {
  const i = flapAt(s, r, place);
  if (i < 0) return place === 0 ? 1 : 11;
  return place + (s.flaps[r][i] ? 1 : -1);
}
/** The slots from which this colour finds its box. */
export function rightSlots(s, color = s.coin) {
  const out = [];
  for (let i = 0; i < slotsOf(s.rows); i++) if (s.boxes[wayOf(s, i).box] === color) out.push(i);
  return out;
}

/** The fewest flaps that would have to turn so that this colour can be answered: [[row, flap], ...]. */
function fewest(s, color) {
  let best = null;
  const go = (r, place, turned) => {
    if (best && turned.length >= best.length) return;
    if (r === s.rows) { if (s.boxes[(place - 1) / 2] === color) best = turned; return; }
    const i = flapAt(s, r, place);
    if (i < 0) { go(r + 1, place === 0 ? 1 : 11, turned); return; }
    const way = s.flaps[r][i];
    go(r + 1, place + (way ? 1 : -1), turned);
    go(r + 1, place + (way ? -1 : 1), [...turned, [r, i]]);
  };
  for (let i = 0; i < slotsOf(s.rows); i++) go(0, placeOf(s.rows, 0, i), []);
  return best;
}

function board(s) {
  s.rows = rowsAt(s.n);
  s.flaps = [];
  for (let r = 0; r < s.rows; r++) s.flaps.push(Array.from({ length: narrow(s.rows, r) ? 5 : 6 }, () => (random(s) < 0.5 ? 0 : 1)));
  do { s.boxes = [0, 0, 1, 1, 2, 2]; for (let i = 5; i > 0; i--) { const k = whole(s, 0, i), v = s.boxes[i]; s.boxes[i] = s.boxes[k]; s.boxes[k] = v; } } while (s.boxes.some((c, i) => c === s.boxes[i + 1]));
  s.slot = Math.min(s.slot, slotsOf(s.rows) - 1);
  s.build = FLAPS.build; s.builtAt = s.t;
  tell(s, 'build', s.rows);
}

/** The next coin hangs over the slots. A board without an answer for it gets one: the house turns the fewest flaps it can, for everybody to see. */
function deal(s) {
  s.coin = s.next.shift();
  s.next.push(pick(s, s.next[0] === s.coin ? [0, 1, 2].filter(c => c !== s.coin) : [0, 1, 2]));               // never three of a colour
  s.help = null;
  if (!rightSlots(s).length) {                                        // it helps, but this coin counts only once: whoever thinks ahead needs no help
    const list = fewest(s, s.coin);
    for (const [r, i] of list) s.flaps[r][i] = 1 - s.flaps[r][i];
    s.help = { list, t: s.t };
    tell(s, 'help');
  }
  s.allow = Math.round(curve(s.n, 11, 2, 21) * HZ);
  s.clock = s.allow;
}

/** What the next right coin is worth after so many in a row. */
export const timesOf = streak => Math.min(FLAPS.times, 1 + Math.floor(streak / FLAPS.climb));

function drop(s) {
  s.fall = { places: [placeOf(s.rows, 0, s.slot)], row: 0, step: 0 };
  tell(s, 'drop');
}

function land(s) {
  const place = s.fall.places[s.rows], box = (place - 1) / 2, right = s.boxes[box] === s.coin;
  let points = 0, times = 1;
  if (right) {
    s.streak++;
    times = s.help ? 1 : timesOf(s.streak);
    points = (50 + 10 * (s.rows - 3) + Math.floor(s.clock / HZ) * 5) * times;
    s.score += points;
    if (s.streak % FLAPS.gift === 0 && s.lamps < FLAPS.lamps) { s.lamps++; tell(s, 'lamp'); }
    tell(s, 'right', times);
  } else { s.streak = 0; s.lamps--; tell(s, 'wrong'); }
  s.last = { right, points, times, box, coin: s.coin, t: s.t };
  s.fall = null; s.n++; s.rest = FLAPS.land;
}

export default {
  id: 'flaps', title: 'FLIP FLAP', color: '#ff4f7b', color2: '#ffd27a',
  line: 'Every coin turns the flaps it touches. Drop each into its own colour.',
  controls: { move: 'x', a: 'Drop' },
  players: 1, longest: 900, ida: 11000,

  start(seed) {
    const s = begin(seed, { n: 0, rows: 3, flaps: [], boxes: [], coin: 0, next: [], slot: 2, clock: 0, allow: 1, fall: null, rest: 0, build: 0, builtAt: 0, lamps: FLAPS.lamps, streak: 0, last: null, help: null, held: 0, since: 0, why: '' });
    s.next = [whole(s, 0, 2), whole(s, 0, 2)];
    board(s);
    deal(s);
    return s;
  },

  step(s, keys) {
    s.t++;
    const way = axisX(keys), a = (keys & KEY.A) !== 0, press = a && !(s.held & KEY.A);
    s.since = way !== 0 && way === axisX(s.held) ? s.since + 1 : 0;
    s.held = keys;
    if (s.rest > 0) {
      if (--s.rest > 0) return;
      if (s.lamps <= 0) { s.over = true; s.why = 'lamps'; tell(s, 'end'); return; }
      if (rowsAt(s.n) !== s.rows) board(s);
      deal(s);
      return;
    }
    if (s.fall) {
      const f = s.fall;
      if (++f.step < FLAPS.fall) return;
      f.step = 0;
      if (f.row === s.rows) { land(s); return; }
      const place = f.places[f.row], i = flapAt(s, f.row, place);
      f.places.push(after(s, f.row, place));
      if (i >= 0) { s.flaps[f.row][i] = 1 - s.flaps[f.row][i]; tell(s, 'flap', f.row); }
      f.row++;
      return;
    }
    if (way !== 0 && (s.since === 0 || (s.since >= FLAPS.repeat && (s.since - FLAPS.repeat) % FLAPS.again === 0))) {
      const to = s.slot + way;
      if (to >= 0 && to < slotsOf(s.rows)) { s.slot = to; tell(s, 'move', to); }
    }
    if (s.build > 0) { s.build--; return; }                          // time to look at a new board, nothing runs yet
    if (press) { drop(s); return; }
    s.clock--;
    if (s.clock <= 0) { s.clock = 0; drop(s); } else if (s.clock <= 2 * HZ && s.clock % 30 === 0) tell(s, 'tick');
  },

  /** Plays by itself: thinks a moment, takes a right slot, and is mistaken now and then. */
  demo(s) {
    if (s.rest > 0 || s.fall || s.build > 0) return 0;
    const spent = s.allow - s.clock, think = 40 + (s.n * 37) % 50;
    if (spent < think * 0.5) return 0;
    const right = rightSlots(s), slip = (s.n * 29 + s.boxes[0] * 7 + 5) % 8 === 0, to = slip ? (right[0] + 1) % slotsOf(s.rows) : right[s.n % right.length];
    if (to !== s.slot) return s.t % 10 < 5 ? (to > s.slot ? KEY.RIGHT : KEY.LEFT) : 0;
    return spent >= think ? KEY.A : 0;
  },
};
