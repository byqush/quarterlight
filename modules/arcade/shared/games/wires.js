// WRONG NUMBER: a switchboard. Somebody calls and says one name, once. Later that line rings, and then the cord has to go where they wanted. Owner: W16.4.
//
// Twelve sockets in three rows of four; the third row opens later, with names that sound almost like the ones above. Six lines, one caller each.
// The longest ringing line is the one in your hand: the cursor is the plug, nothing else has to be chosen. The more names you carry, the more each is worth.
import { HZ, KEY, axisX, axisY, begin, curve, random, tell, whole } from '../sim.js';

export const COLS = 4, LINES = 6, LAMPS = 3;
/** What a line is doing. */
export const LINE = { free: 0, says: 1, holds: 2, rings: 3, talks: 4, gone: 5 };
export const FACES = 9;
export const OPENS_AT = 6;                                    // connections after which the third row opens
const MINDS_FROM = 10;                                 // from here on somebody may change their mind
const ROW_OF = 8;                                      // so many right ones in a row bring a lamp back
const TALK = 70, GONE = 85;                            // steps a finished call stays on the board
const SOON = 16, AGAIN = 7;                            // steps until a held direction repeats, and between two repeats

/** Families of names that are easily mixed up. A run takes eight of them. */
const NAMES = [
  ['BAKERY', 'BATTERY', 'BREWERY'], ['OLD MINT', 'OLD MILL', 'OLD MINK'], ['LOST HATS', 'LAST HATS', 'LOST CATS'], ['DR. MOLE', 'DR. MOTH', 'DR. MOULD'],
  ['TIN ROOF', 'TIN PROOF', 'THIN ROOF'], ['NIGHT TRAM', 'NIGHT TEAM', 'RIGHT TRAM'], ['PIANO BAR', 'PIANO CAR', 'PIANOLA'], ['MISS FINCH', 'MISS FLINCH', 'MR. FINCH'],
  ['CANAL', 'CANNON', 'KENNEL'], ['LAMP SHOP', 'LUMP SHOP', 'LAMB SHOP'], ['SOUP', 'SOAP', 'SOUP TWO'], ['WARD 4', 'WARD 14', 'YARD 4'], ['UNCLE BO', 'UNCLE JO', 'AUNT BO'], ['RADIO', 'RODEO', 'RATIO'],
];

/** How many names are to be remembered at once after n connections. */
const loadAt = n => (n < 1 ? 1 : n < 2 ? 2 : n < 4 ? 3 : n < 8 ? 4 : n < 16 ? 5 : 6);

function shuffle(s, list) {
  for (let i = list.length - 1; i > 0; i--) { const j = whole(s, 0, i), v = list[i]; list[i] = list[j]; list[j] = v; }
  return list;
}

/** Eight names that differ, and four relatives of them for the row that opens later. */
function directory(s) {
  const families = shuffle(s, NAMES.map((_, i) => i)).slice(0, COLS * 2), first = families.map(() => whole(s, 0, 2)), twins = shuffle(s, families.map((_, i) => i)).slice(0, COLS);
  return [...families.map((f, i) => NAMES[f][first[i]]), ...twins.map(i => NAMES[families[i]][(first[i] + whole(s, 1, 2)) % 3])];
}

const count = (s, what) => { let n = 0; for (const l of s.lines) if (l.is === what) n++; return n; };
/** Everybody who has said a name and is not through yet. */
export const waiting = s => count(s, LINE.says) + count(s, LINE.holds) + count(s, LINE.rings);
/** The line in the hand: the one that has been ringing longest. -1 when it is quiet. */
export function inHand(s) {
  let best = -1;
  for (let i = 0; i < LINES; i++) if (s.lines[i].is === LINE.rings && (best < 0 || s.lines[i].t > s.lines[best].t)) best = i;
  return best;
}
/** One of the lines that do this, by chance. */
function some(s, what) {
  let n = whole(s, 1, count(s, what));
  for (let i = 0; i < LINES; i++) if (s.lines[i].is === what && --n === 0) return i;
  return -1;
}

/** A socket nobody has asked for at the moment, so that two open calls never mean the same name. */
function wish(s) {
  let to = whole(s, 0, s.open - 1);
  for (let i = 0; i < s.open; i++) { if (!s.lines.some(l => l.to === to && l.is !== LINE.free)) break; to = (to + 1) % s.open; }
  return to;
}

function speak(s, i, changed) {
  const l = s.lines[i];
  if (!changed) { do l.who = whole(s, 0, FACES - 1); while (s.lines.some((o, j) => j !== i && o.is !== LINE.free && o.who === l.who)); }
  l.to = wish(s); l.is = LINE.says; l.t = 0; l.changed = changed; l.luck = random(s);
  s.say = Math.round(curve(s.n, 132, 70, 14));
  s.gap = s.say + whole(s, 8, 30);
  tell(s, changed ? 'mind' : 'call', i);
}

function ring(s, i) {
  const l = s.lines[i];
  l.is = LINE.rings; l.t = 0;
  l.wait = Math.round(curve(s.n, 9, 2.6, 16) * HZ);
  s.gap = whole(s, 42, 78);
}

/** What the exchange does next: another caller, or one of those who hold is through. */
function next(s) {
  if (count(s, LINE.says)) { s.gap = 1; return; }
  const held = count(s, LINE.holds), rings = count(s, LINE.rings), load = loadAt(s.n), busy = held + (s.n < 12 ? rings : 0);
  if (busy < load && !(held > 1 && random(s) < 0.2)) {
    if (s.n >= MINDS_FROM && held > 2 && random(s) < 0.14) { speak(s, some(s, LINE.holds), true); return; }
    const free = some(s, LINE.free);
    if (free >= 0) { speak(s, free, false); return; }
  }
  if (held && rings < (s.n < 10 ? 1 : 2)) { ring(s, some(s, LINE.holds)); return; }
  s.gap = 6;
}

function lose(s, i, kind) {
  const l = s.lines[i];
  s.last = { kind, line: i, at: kind === 'wrong' ? s.at : -1, to: l.to, points: 0, times: 1, t: s.t };
  l.is = LINE.gone; l.t = 0;
  s.streak = 0; s.lamps--; s.gap = Math.max(s.gap, 100);
  tell(s, kind);
  if (s.lamps <= 0) { s.over = true; tell(s, 'end'); }
}

function plug(s) {
  const i = inHand(s);
  if (i < 0) { tell(s, 'dull'); return; }
  const l = s.lines[i];
  if (l.to !== s.at) { lose(s, i, 'wrong'); return; }
  const times = waiting(s), points = (50 + Math.floor(5 * (1 - l.t / l.wait)) * 10) * times;
  s.score += points; s.n++; s.streak++;
  s.last = { kind: 'right', line: i, at: s.at, to: l.to, points, times, t: s.t };
  l.is = LINE.talks; l.t = 0;
  s.gap = Math.max(s.gap, 36);
  tell(s, 'right', times);
  if (s.streak % ROW_OF === 0 && s.lamps < LAMPS) { s.lamps++; tell(s, 'lamp'); }
  if (s.n === OPENS_AT) { s.open = COLS * 3; s.opened = s.t; s.gap = Math.max(s.gap, 80); tell(s, 'row'); }
}

function move(s, x, y) {
  const rows = s.open / COLS, col = (s.at % COLS + x + COLS) % COLS, row = (Math.floor(s.at / COLS) + y + rows) % rows;
  s.at = row * COLS + col;
  tell(s, 'move');
}
function steer(s, keys) {
  const x = axisX(keys), y = axisY(keys);
  if (x !== s.x || y !== s.y) { s.x = x; s.y = y; s.rep = SOON; if (x || y) move(s, x, y); } else if ((x || y) && --s.rep <= 0) { s.rep = AGAIN; move(s, x, y); }
}

/** How often somebody who is not very good forgets, by the number of names they carry. */
const FORGETS = [0, 0.04, 0.1, 0.2, 0.34, 0.46, 0.56];

export default {
  id: 'wires', title: 'WRONG NUMBER', color: '#38d6c4', color2: '#ff7a3d',
  line: 'Remember who asked for whom. Plug the line in when it rings.',
  controls: { move: 'xy', a: 'Plug in' },
  players: 1, longest: 600, ida: 12500,

  start(seed) {
    const s = begin(seed, { names: [], open: COLS * 2, opened: -999, at: 1, x: 0, y: 0, rep: 0, held: false, n: 0, streak: 0, lamps: LAMPS, gap: 30, say: 150, last: null, lines: [] });
    s.names = directory(s);
    for (let i = 0; i < LINES; i++) s.lines.push({ is: LINE.free, t: 0, who: i, to: -1, wait: 0, changed: false, luck: 0 });
    return s;
  },

  step(s, keys) {
    s.t++;
    for (let i = 0; i < LINES && !s.over; i++) {
      const l = s.lines[i];
      if (l.is === LINE.free) continue;
      l.t++;
      if (l.is === LINE.says && l.t >= s.say) { l.is = LINE.holds; l.t = 0; }
      else if (l.is === LINE.rings) { if (l.t >= l.wait) lose(s, i, 'gone'); else if (l.t % 66 === 1) tell(s, 'ring', i); }
      else if ((l.is === LINE.talks && l.t >= TALK) || (l.is === LINE.gone && l.t >= GONE)) l.is = LINE.free;
    }
    if (s.over) return;
    steer(s, keys);
    const down = (keys & KEY.A) !== 0;
    if (down && !s.held) plug(s);
    s.held = down;
    if (!s.over && --s.gap <= 0) next(s);
  },

  /** Takes its time, and forgets some names when there are many. luck was drawn with the call, so the answer is the same however often one asks. */
  demo(s) {
    const i = inHand(s);
    if (i < 0) return 0;
    const l = s.lines[i], forgot = l.luck < FORGETS[Math.min(6, waiting(s))], to = forgot ? (l.to + 1 + Math.floor(l.luck * 9973) % (s.open - 1)) % s.open : l.to;
    if (l.t < 34 + (l.luck * 977 % 1) * 50 || s.t % 13 >= 5) return 0;
    const x = to % COLS - s.at % COLS, y = Math.floor(to / COLS) - Math.floor(s.at / COLS);
    return x ? (x > 0 ? KEY.RIGHT : KEY.LEFT) : y ? (y > 0 ? KEY.DOWN : KEY.UP) : KEY.A;
  },
};
