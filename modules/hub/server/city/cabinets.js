// Houses that grew out of an arcade: whole cabinets, six floors high. Three kinds:
//   upright  plywood sides with a stepped edge, a control panel as canopy over the door, a sunken screen, a lit marquee on top
//   board    a pinball table that somebody stood up: the playfield climbs the front, over it a back box with the score board
//   claw     a glass case full of prizes, and the claw that never quite holds
// All of them keep the rows G to G + 6 free for the shop (shops.js) and leave a flat roof at `top`, from the second row behind the front to the back.
import { SHAPE, windowOf } from './frame.js';
import { G } from './ground.js';
import { houseDoor, shopFront } from './shops.js';

export const VERSION = 3;

const ORDER = ['board', 'upright', 'claw', 'upright', 'board', 'upright', 'claw'];
const SCREENS = 6;                                       // the most screens (hub:screen) in the city: each of them is drawn anew when something happens
const DECK = G + 7;                                      // the underside of the control panel

/** paint: the one strong colour. edge: the band along the edge of the sides. art: two stripes on the sides. */
const LOOKS = [
  { paint: 'enamel-teal', edge: 'enamel-bulb', art: ['enamel-teal', 'enamel-bulb'], sign: { color: '#0d1020', back: '#ffd27a', frame: '#38d6c4' } },
  { paint: 'enamel-harbour', edge: 'enamel-ember', art: ['enamel-ember', 'enamel-harbour'], sign: { color: '#f5ecdd', back: '#24456a', frame: '#ff7a3d' } },
  { paint: 'enamel-mustard', edge: 'enamel-plum', art: ['enamel-plum', 'enamel-mustard'], sign: { color: '#ffd27a', back: '#4a2145', frame: '#ffd27a' } },
  { paint: 'enamel-rose', edge: 'enamel-paper', art: ['enamel-rose', 'enamel-ink'], sign: { color: '#f5ecdd', back: '#8f2747', frame: '#ffd27a' } },
  { paint: 'enamel-pine', edge: 'enamel-apricot', art: ['enamel-apricot', 'enamel-pine'], sign: { color: '#0d1020', back: '#e3a673', frame: '#38d6c4' } },
];
/** The uprights carry the names of games one can really play in the Tuppenny. pic: what stands on the screen where no news are shown. */
export const GAMES = [                                          // seven dots wide: that is what fits between the sides of the narrowest cabinet
  ['LAST TRAM', ['...t...', '..ttt..', 'bbbbbbb', 'btbtbtb', 'bbbbbbb', 'rrrrrrr', '.t...t.']],
  ['NIGHT WATCH', ['..bbb..', '.bb...t', 'bb.....', 'bb..t..', 'bb.....', '.bb...b', '..bbb..']],
  ['HOP THE GAP', ['..ttt..', '.t...t.', 't..b..t', 't.bbb..', 't..b..r', '.t...t.', '..ttt..']],
  ['LAMPLIGHTERS', ['...r...', '..bbb..', '.bbbbb.', '..bbb..', '...t...', '...t...', '..ttt..']],
  ['WRONG NUMBER', ['.rrrrr.', 'rr...rr', 'rr.b.rr', '..bbb..', '.bb.bb.', '.bbbbb.', 'bbbbbbb']],
];
const DOTS = { b: 'hub:dot-bulb', r: 'hub:dot-rose', t: 'hub:dot-teal' };
const TRY = ['SO CLOSE', 'ONE MORE TRY', 'ALMOST'];

/** What the whole city shares: which kind is next and how many screens hang already. */
const books = new WeakMap();
const bookOf = plan => { let b = books.get(plan); if (!b) books.set(plan, b = { n: 0, screens: 0, games: 0, tries: 0 }); return b; };

function screenProp(f, book, show, width, y, v, room) {
  if (book.screens >= SCREENS) return false;
  const scale = Math.min(1.25, room / 8);
  f.prop('hub:screen', width / 2, y, v - 0.02, { scale, data: { show, color: show === 'scores' ? '#ffd27a' : show === 'worlds' ? '#38d6c4' : '#ff7a3d', n: book.screens } });
  book.screens++;
  return true;
}

/** Everything the three kinds have in common: the body, the ground floor, stripes and lit windows on the sides, the roof. */
function body(f, random, { width, depth, top, look, shop, away }) {
  const wall = f.cell('plywood'), last = depth - 1;
  f.box(0, G, 0, width - 1, top, last, wall);
  const style = { wall: 'plywood', trim: look.paint, cornice: 'chrome' }, own = random.fork('ground');
  if (shop) shopFront(f, own, { width, depth, style, shop, open: !away }); else houseDoor(f, own, { width, style });
  f.box(0, G + 6, 0, width - 1, G + 6, 0, f.cell('hub:bezel'));
  // side art: two bands that climb towards the back, as painted on every cabinet in its day
  const art = look.art.map(id => f.cell(id));
  for (const u of [0, width - 1]) {
    for (let v = 1; v < last; v++) for (let y = G + 5; y <= top; y++) {
      const k = y - G - Math.round(v * 0.8);
      if ((k >= 9 && k < 13) || (k >= 20 && k < 22)) f.set(u, y, v, art[0]); else if (k === 14 || k === 23) f.set(u, y, v, art[1]);
    }
    for (let y = G + 8; y < top - 2; y += 4) for (let v = 5; v < last - 1; v += 4) if (random.chance(0.7)) f.box(u, y, v, u, y + 1, v, f.cell(windowOf(random())));
  }
  for (let y = G + 3; y < top - 2; y += 3) for (let u = 2; u < width - 2; u += 3) f.box(u, y, last, u, y + 1, last, f.cell(windowOf(random() + 0.15)));
  f.box(0, top, 0, width - 1, top, last, f.cell('concrete-dark'));
  for (const u of [0, width - 1]) f.box(u, top + 1, 1, u, top + 1, last, f.cell(look.paint));
  f.box(1, top + 1, last, width - 2, top + 1, last, f.cell(look.paint));
}

/** The control panel: a canopy three metres deep, lit from below, with a stick, buttons and two coin slots over the door. */
function panel(f, width, look, { stick = true } = {}) {
  const paint = f.cell(look.paint), edge = f.cell(look.edge), dark = f.cell('hub:bezel'), last = width - 1;
  f.box(1, DECK, -2, last - 1, DECK, 0, dark);
  for (let u = 2; u < last - 1; u += 3) f.set(u, DECK, -1, f.cell('lamp-warm'));
  f.box(1, DECK + 1, -3, last - 1, DECK + 1, 0, paint);
  f.box(1, DECK + 2, -3, last - 1, DECK + 2, -3, f.cell(look.paint, SHAPE.SLOPE, 2));
  f.box(1, DECK + 2, -2, last - 1, DECK + 2, 0, dark);
  f.box(1, DECK + 3, -1, last - 1, DECK + 3, -1, f.cell('hub:bezel', SHAPE.SLOPE, 2)); f.box(1, DECK + 3, 0, last - 1, DECK + 3, 0, dark);
  for (const u of [0, last]) {
    f.box(u, DECK, -2, u, DECK, 0, edge); f.box(u, DECK + 1, -3, u, DECK + 2, 0, f.cell('plywood')); f.box(u, DECK + 1, -3, u, DECK + 2, -3, edge); f.box(u, DECK + 3, -2, u, DECK + 3, 0, edge);
  }
  // the coin door, in the middle of the front where a hand would look for it
  const mid = width >> 1;
  f.box(mid - 1, DECK + 1, -3, mid + 1 - (width + 1) % 2, DECK + 1, -3, f.cell('steel-brushed'));
  for (const u of [mid - 1, mid + 1 - (width + 1) % 2]) f.set(u, DECK + 1, -4, f.cell('neon-ember', SHAPE.POST));
  if (!stick) return;
  f.set(2, DECK + 3, -2, f.cell('chrome', SHAPE.POST)); f.set(2, DECK + 4, -2, f.cell('enamel-ember'));
  ['neon-rose', 'neon-teal', 'neon-bulb'].forEach((id, i) => { if (last - 2 - i * 2 > mid) f.set(last - 2 - i * 2, DECK + 3, -2, f.cell(id, SHAPE.SLAB)); });
}

/** The marquee: a lit box that leans out over the front and stands above the roof. */
function marquee(f, width, y, look, name) {
  const last = width - 1, high = 4;
  f.box(0, y, -2, last, y + high, 0, f.cell(look.paint));
  f.box(1, y + 1, -2, last - 1, y + high - 1, -2, f.cell('hub:opal'));
  for (const row of [y, y + high]) f.box(1, row, -2, last - 1, row, -2, f.cell('bulbs-chase'));
  for (const u of [0, last]) { f.box(u, y - 1, -3, u, y + high + 1, 0, f.cell('plywood')); f.box(u, y - 1, -3, u, y + high + 1, -3, f.cell(look.edge)); }
  f.box(1, y + high + 1, -2, last - 1, y + high + 1, 0, f.cell('chrome', SHAPE.SLAB));
  for (let u = 2; u < last - 1; u += 3) f.set(u, y - 1, -1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));      // light falls on the screen below
  const scale = Math.min(2.1, (width - 2.2) / 4.4);
  f.prop('hub:sign', width / 2, y + (high + 1 - 1.5 * scale) / 2, -2.02, { scale, data: { text: name, look: 'board', ...look.sign } });
}

/** The edge of a side board: it stands out in front of whatever lies between the two. */
function cheeks(f, width, y0, y1, v, look) {
  for (const u of [0, width - 1]) { f.box(u, y0, v, u, y1, 0, f.cell('plywood')); f.box(u, y0, v, u, y1, v, f.cell(look.edge)); }
}

function upright(f, random, book, { width, top, look }) {
  const last = width - 1, low = DECK + 4, high = top - 2, [name, pic] = GAMES[book.games++ % GAMES.length], dark = f.cell('hub:bezel');
  f.box(1, low, 0, last - 1, high, 1, 0);                               // the screen lies two metres deep in the front
  f.box(1, low, 2, last - 1, high, 2, dark);
  for (const u of [1, last - 1]) f.box(u, low, 1, u, high, 1, dark);
  f.box(1, low, 0, last - 1, low, 0, f.cell('hub:bezel', SHAPE.SLOPE, 2)); f.box(1, low, 1, last - 1, low, 1, dark);
  f.box(1, high, 0, last - 1, high, 1, dark);
  cheeks(f, width, low, high, -1, look);
  panel(f, width, look);
  const room = width - 4, tall = high - low - 1, h = Math.min(tall, room * 0.625), y = low + 1 + Math.max(0, (tall - h) / 2);
  if (!screenProp(f, book, book.games % 2 ? 'news' : 'worlds', width, y, 2, room)) {
    const u0 = (width - 7) >> 1, y0 = low + 1 + ((tall - 7) >> 1);
    pic.forEach((line, i) => [...line].forEach((ch, k) => { const u = u0 + k; if (DOTS[ch]) f.set(u, y0 + 6 - i, 2, f.cell(DOTS[ch])); }));
  } else if (tall - h > 2.5) for (const row of [low + 1, high - 1]) f.box(2, row, 2, last - 2, row, 2, f.cell('vent'));
  marquee(f, width, top - 1, look, name);
}

/** The playfield as one looks down on it, eleven columns wide. o bumper, * lamp in the floor, / and \ the flippers, # rails. */
const FIELD = [
  '#....*....#', '#..oo.oo..#', '#..oo.oo..#', '#*.......*#', '#....oo...#', '#.*..oo.*.#', '##.......##', '#..*...*..#', '#.//...\\\\.#', '#.........#',
];

function board(f, random, book, { width, top, look }) {
  const last = width - 1, foot = DECK + 4, rows = 10, deep = 5, head = foot + rows, u0 = (width - 11) >> 1;
  const ink = f.cell('star-ink'), rail = f.cell('chrome');
  f.box(1, foot, 0, last - 1, top - 1, deep, 0);
  for (let r = 0; r < rows; r++) {                                       // two rows up for every row back: steep enough to be read from the street
    const y = foot + r, v = r >> 1;
    f.box(1, y, v, last - 1, y, deep + 1, ink);
    [...FIELD[rows - 1 - r]].forEach((ch, k) => {
      const u = u0 + k; if (u < 1 || u > last - 1) return;
      if (ch === '#') f.set(u, y, v, rail);
      else if (ch === '*') f.set(u, y, v, f.cell('hub:dot-bulb'));
      else if (ch === '/' || ch === '\\') f.set(u, y, v - 1, f.cell('enamel-ember'));
      else if (ch === 'o') { f.set(u, y, v, f.cell(k > 5 ? 'hub:dot-teal' : 'hub:dot-rose')); f.set(u, y, v - 1, f.cell(k > 5 ? 'neon-teal' : 'neon-rose', SHAPE.PANEL, 0)); }
    });
  }
  f.set(width >> 1, foot + 1, -1, f.cell('chrome'));                     // the ball, just between the flippers
  for (const u of [0, last]) for (let r = 0; r < rows; r++) f.set(u, foot + r, (r >> 1) - 1, f.cell(look.edge));
  panel(f, width, look, { stick: false });
  f.set(last - 1, DECK + 1, -4, f.cell('chrome', SHAPE.POST)); f.set(last - 1, DECK + 2, -4, f.cell('chrome', SHAPE.POST)); f.set(last - 1, DECK + 3, -4, f.cell('enamel-ember'));      // the plunger
  // the back box stands out again over the playfield
  const v = 1;
  f.box(0, head, v, last, top + 3, deep + 1, f.cell(look.paint)); f.box(1, top + 1, v + 2, last - 1, top + 3, deep + 1, 0);
  f.box(1, head + 1, v, last - 1, top + 2, v, f.cell('hub:bezel'));
  for (const row of [head, top + 3]) f.box(0, row, v, last, row, v, f.cell('bulbs-chase'));
  for (const u of [0, last]) f.box(u, head, v, u, top + 3, v, f.cell('bulbs'));
  const scale = Math.min(1.7, (width - 3) / 4.4), room = Math.min(width - 2.6, (top + 1.8 - head - 1.5 * scale) / 0.625);
  if (!screenProp(f, book, 'scores', width, head + 1.2, v, room)) f.box(2, head + 2, v, last - 2, head + 5, v, f.cell('screen-amber'));
  f.prop('hub:sign', width / 2, top + 2.7 - 1.5 * scale, v - 0.02, { scale, data: { text: 'TOP LINES', look: 'board', ...look.sign } });
  for (let u = 2; u < last - 1; u++) { const k = Math.round(2.4 * Math.sqrt(Math.max(0, 1 - ((u - last / 2) / (last / 2 - 1)) ** 2))); if (k > 0) f.box(u, top + 4, v, u, top + 3 + k, v, f.cell(k > 1 ? look.art[1] : look.paint)); }
  f.w.set(...starAt(f, width >> 1, top + 5, v - 1), f.cell('neon-bulb', SHAPE.POST));
}
const starAt = (f, u, y, v) => { const [x, z] = f.at(u, v); return [x, y, z]; };

const PLUSH = ['cloth-rose', 'cloth-ember', 'cloth-teal', 'cloth-moss', 'cloth-paper', 'velvet-gold', 'cloth-navy'];

function claw(f, random, book, { width, top, look }) {
  const last = width - 1, foot = DECK + 3, deep = 7, roof = top - 2, glass = f.cell('glass');
  f.box(1, foot, 0, last - 1, roof, deep, 0);
  f.box(1, foot, deep, last - 1, roof, deep, f.cell('star-ink'));
  for (let u = 2; u < last; u += 3) f.box(u, foot + 4, deep, u, roof - 1, deep, f.cell('hub:dot-bulb'));
  f.box(1, foot + 1, 0, last - 1, roof - 1, 0, glass);
  for (const u of [0, last]) { f.box(u, foot + 1, 1, u, roof - 1, deep - 1, glass); f.box(u, foot, -1, u, roof, 0, f.cell(look.paint)); f.box(u, foot, -1, u, roof, -1, f.cell(look.edge)); }
  f.box(1, foot, 0, last - 1, foot, 0, f.cell('chrome')); f.box(1, roof, 0, last - 1, roof, 0, f.cell('chrome'));
  // a heap of soft things, and on top of it animals as big as a room, with button eyes
  for (let u = 1; u < last; u++) for (let v = 1; v < deep; v++) f.box(u, foot, v, u, foot + random.int(0, 1) + (v > 3 ? 1 : 0), v, f.cell(random.pick(PLUSH)));
  const eye = f.cell('hub:bezel'), many = Math.floor((width - 2) / 4);
  for (let i = 0; i < many; i++) {
    const u = 1 + i * 4 + ((width - 1 - many * 4) >> 1), v = 1 + i % 2, y = foot + 1 + (i * 2) % 3, c = f.cell(PLUSH[(i * 3 + book.tries) % PLUSH.length]);
    f.box(u, foot, v, u + 2, y + 2, v + 2, c);
    for (const e of [u, u + 2]) { f.set(e, y + 1, v, eye); f.set(e, y + 3, v + 1, c); }                     // two eyes, two ears
    f.set(u + 1, y, v, f.cell('cloth-paper'));                                                             // a nose
  }
  // the claw on its rail, with something small that is about to fall
  const mid = width >> 1, y = roof - 5;
  f.box(1, roof - 1, 3, last - 1, roof - 1, 3, f.cell('steel')); f.box(mid - 1, roof - 2, 2, mid + 1, roof - 2, 4, f.cell('steel-dark'));
  f.box(mid, y + 1, 3, mid, roof - 3, 3, f.cell('chrome', SHAPE.POST));
  f.box(mid - 1, y, 3, mid + 1, y, 3, f.cell('chrome')); f.set(mid, y, 2, f.cell('chrome')); f.set(mid, y, 4, f.cell('chrome'));
  for (const [du, dv] of [[-2, 0], [2, 0], [0, -2]]) f.box(mid + du, y - 2, 3 + dv, mid + du, y - 1, 3 + dv, f.cell('chrome', SHAPE.POST));
  f.set(mid, y - 1, 3, f.cell('gold')); f.set(mid, y - 2, 3, f.cell('gold', SHAPE.POST));
  for (let u = 2; u < last - 1; u += 2) f.set(u, roof, 2, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  panel(f, width, look);
  marquee(f, width, top - 1, look, TRY[book.tries++ % TRY.length]);
}

/**
 * Called by facades.js for a house that shall be a cabinet. floors: storeys above the shop, at least five. shop and away as in facades.js.
 * Answers { top } when it was built (the roof slab, as for every house), and false when the plot does not suit a cabinet.
 */
export function cabinetHouse(f, random, { width, depth, floors, plan, shop = null, away = false }) {
  if (width < 11 || depth < 12) return false;
  const book = bookOf(plan), kind = ORDER[book.n % ORDER.length], look = LOOKS[book.n % LOOKS.length], top = G + 6 + Math.max(kind === 'board' ? 7 : 5, floors) * 3;
  book.n++;
  body(f, random, { width, depth, top, look, shop, away });
  ({ upright, board, claw })[kind](f, random, book, { width, depth, top, look });
  return { top, kind };
}
