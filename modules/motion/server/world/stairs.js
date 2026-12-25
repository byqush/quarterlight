// The Proving Stairs, where Ida tried out every way of moving before she let anybody else. A brick stairwell without stairs, open to the north and to the
// sky, with a yard around it. This file is the house and its landing; the four flights are in flights.js. Owner: W03.5.
import { SHAPE } from '../../../../shared/cells.js';
import { FLIGHT } from '../../shared/defs/course.js';
import { E, FLOOR, LANDING, N, S, W, cellsOf, drop, gates, hollow, ledge, stairs, wires } from './flights.js';

const X0 = 40, X1 = 103, Z0 = 72, Z1 = 135;                // the free space inside the shaft
const SIZE = 160;
const GLASS = [[63, 68], [76, 81]];                         // the two panes in the floor of the landing, from x to x

/** How high a wall was built before the bricks ran out: steps of a few metres, as masons leave them. */
function ragged(w, high, name) {
  const random = w.rng.fork(name), cuts = [];
  for (let top = high; cuts.length < 80; top = high + random.int(-6, 7)) for (let long = random.int(2, 6); long > 0; long--) cuts.push(top);
  return cuts;
}

// ── yard and neighbours ─────────────────────────────────────────────────────
function yard(w) {
  const b = cellsOf(w), last = SIZE - 1;
  w.box(0, 0, 0, last, FLOOR - 2, last, b('stone'));
  w.box(0, FLOOR - 1, 0, last, FLOOR - 1, last, b('paving-dark'));
  for (let z = 4; z < last; z += 12) for (let x = 4; x < last; x += 12) if (w.rng.chance(0.55)) w.box(x, FLOOR - 1, z, x + w.rng.int(3, 9), FLOOR - 1, z + w.rng.int(3, 8), b(w.rng.pick(['asphalt', 'gravel', 'asphalt-old'])));
  // the wall around the yard
  for (const [x0, z0, x1, z1] of [[0, 0, last, 1], [0, last - 1, last, last], [0, 0, 1, last], [last - 1, 0, last, last]]) {
    w.box(x0, FLOOR, z0, x1, FLOOR + 7, z1, b('brick-soot'));
    w.box(x0, FLOOR + 8, z0, x1, FLOOR + 8, z1, b('kerb', SHAPE.SLAB));
  }
  // houses that look over it from the north and the west, dark against the last light
  const random = w.rng, house = (x0, z0, wide, deep, high, face) => {
    const wall = b(random.pick(['brick-soot', 'brick-ink', 'brick-brown'])), top = FLOOR + high;
    w.box(x0, FLOOR, z0, x0 + wide - 1, top, z0 + deep - 1, wall);
    w.box(x0, top + 1, z0, x0 + wide - 1, top + 1, z0 + deep - 1, b('roof-slate', SHAPE.SLAB));
    for (let y = FLOOR + 4; y < top - 2; y += 5) for (let i = 2; i < (face === 'S' ? wide : deep) - 2; i += 3) {
      const c = b(random() < 0.3 ? 'window-warm' : 'window-dark');
      if (face === 'S') w.box(x0 + i, y, z0 + deep - 1, x0 + i, y + 1, z0 + deep - 1, c); else w.box(x0 + wide - 1, y, z0 + i, x0 + wide - 1, y + 1, z0 + i, c);
    }
    const cx = x0 + random.int(2, Math.max(3, wide - 4)), cz = z0 + Math.floor(deep / 2);
    w.box(cx, top + 1, cz, cx + 1, top + random.int(4, 7), cz + 1, b('brick-brown'));
  };
  for (let x = 2; x < last - 10;) { const wide = random.int(10, 17); house(x, 2, Math.min(wide, last - 1 - x), random.int(7, 11), random.chance(0.4) ? random.int(58, 82) : random.int(22, 48), 'S'); x += wide + random.int(0, 2); }
  for (let z = 16; z < last - 12;) { const wide = random.int(10, 16); house(2, z, random.int(5, 8), Math.min(wide, last - 2 - z), random.int(10, 26), 'E'); z += wide + random.int(0, 3); }
  // a chimney of the works next door
  w.cylinder(134, FLOOR, 34, 4, 62, b('brick-red')); w.cylinder(134, FLOOR + 62, 34, 5, 2, b('concrete-warm')); w.cylinder(134, FLOOR + 58, 34, 4, 1, b('brass')); w.cylinder(134, FLOOR + 40, 34, 4, 60 - 40, b('brick-red'));
  // what builders leave behind
  const heap = (x, z, block, rows) => { for (let i = 0; i < rows; i++) w.box(x + i % 2, FLOOR + i, z, x + 4 - i % 2, FLOOR + i, z + 2, b(block)); };
  heap(50, 60, 'brick-red', 3); heap(58, 61, 'brick-cream', 2); heap(70, 58, 'brick-red', 4); heap(126, 140, 'brick-brown', 3); heap(48, 146, 'plank-pine', 3);
  for (const [x, z] of [[66, 62], [67.2, 61], [46, 64], [120, 136], [54, 150]]) w.prop('core:crate', x, FLOOR, z, { yaw: x });
  for (const [x, z] of [[78, 62], [79, 63], [52, 143]]) w.prop('core:barrel', x, FLOOR, z);
  for (const [x, z, yaw] of [[40, 40, 0], [76, 40, 0], [112, 44, 0], [140, 70, 1.5], [90, 148, 3.1], [30, 100, 1.5]]) w.prop('core:lamp-street', x, FLOOR, z, { yaw });
}

// ── the shaft ───────────────────────────────────────────────────────────────
function shaft(w) {
  const b = cellsOf(w), red = b('brick-red'), soot = b('brick-soot'), pier = b('brick-brown'), band = b('concrete-warm'), teal = b('neon-teal');
  w.box(X0, FLOOR - 1, Z0, X1, FLOOR - 1, Z1, b('terrazzo-night'));
  const column = (put, top) => {                           // put(depth, y0, y1, cell): one metre of wall, inside 0, outside 1
    put(0, FLOOR, top, red); put(1, FLOOR, top, soot);
  };
  const west = ragged(w, 112, 'west'), east = ragged(w, 102, 'east'), south = ragged(w, 106, 'south'), north = ragged(w, 48, 'north');
  for (let i = 0; i < 68; i++) {
    const z = Z0 - 2 + i, x = X0 - 2 + i;
    column((d, y0, y1, c) => w.box(X0 - 1 - d, y0, z, X0 - 1 - d, y1, z, c), Math.max(west[i], 101));
    column((d, y0, y1, c) => w.box(X1 + 1 + d, y0, z, X1 + 1 + d, y1, z, c), Math.max(east[i], 93));
    column((d, y0, y1, c) => w.box(x, y0, Z1 + 1 + d, x, y1, Z1 + 1 + d, c), Math.max(south[i], 92));
    column((d, y0, y1, c) => w.box(x, y0, Z0 - 1 - d, x, y1, Z0 - 1 - d, c), Math.min(Math.max(north[i], 43), 49));
  }
  // brick piers and a ring of concrete every sixteen metres, flush with the wall: nothing may catch a wing
  for (let i = 6; i < 64; i += 8) for (const k of [i, i + 1]) {
    for (let y = FLOOR; y < 100; y++) {
      if (w.get(X0 - 1, y, Z0 + k)) w.set(X0 - 1, y, Z0 + k, pier);
      if (w.get(X1 + 1, y, Z0 + k)) w.set(X1 + 1, y, Z0 + k, pier);
      if (w.get(X0 + k, y, Z1 + 1)) w.set(X0 + k, y, Z1 + 1, pier);
      if (w.get(X0 + k, y, Z0 - 1)) w.set(X0 + k, y, Z0 - 1, pier);
    }
  }
  for (let y = 24; y < 100; y += 16) {
    w.box(X0 - 1, y, Z0, X0 - 1, y, Z1, band); w.box(X1 + 1, y, Z0, X1 + 1, y, Z1, band); w.box(X0, y, Z1 + 1, X1, y, Z1 + 1, band);
    if (y < LANDING) for (let i = 4; i < 64; i += 8) for (const [x, z] of [[X0 - 1, Z0 + i], [X1 + 1, Z0 + i], [X0 + i, Z1 + 1]]) if (w.get(x, y, z)) w.set(x, y, z, teal);
    if (y < 44) w.box(X0, y, Z0 - 1, X1, y, Z0 - 1, band);
  }
  // corner piers of the open side
  for (const x of [X0 - 4, X1 + 1]) { w.box(x, FLOOR, Z0 - 4, x + 3, 114, Z0 - 1, pier); w.box(x, 115, Z0 - 4, x + 3, 115, Z0 - 1, band); for (let y = 24; y < 112; y += 16) w.box(x, y, Z0 - 4, x + 3, y, Z0 - 1, band); }

  // openings without windows: the evening comes in from the west
  const arch = (wall, a, y0, wide, high) => {
    for (let i = 0; i < wide; i++) {
      const top = y0 + high - (i === 0 || i === wide - 1 ? 1 : 0);
      if (wall === 'W') { w.box(X0 - 2, y0, a + i, X0 - 1, top, a + i, 0); w.box(X0 - 2, y0 - 1, a + i, X0 - 1, y0 - 1, a + i, b('brick-cream')); }
      if (wall === 'E') { w.box(X1 + 1, y0, a + i, X1 + 2, top, a + i, 0); w.box(X1 + 1, y0 - 1, a + i, X1 + 2, y0 - 1, a + i, b('brick-cream')); }
      if (wall === 'S') { w.box(a + i, y0, Z1 + 1, a + i, top, Z1 + 2, 0); w.box(a + i, y0 - 1, Z1 + 1, a + i, y0 - 1, Z1 + 2, b('brick-cream')); }
      if (wall === 'N') { w.box(a + i, y0, Z0 - 2, a + i, top, Z0 - 1, 0); w.box(a + i, y0 - 1, Z0 - 2, a + i, y0 - 1, Z0 - 1, b('brick-cream')); }
    }
  };
  for (const [a, y, wide, high] of [[73, 12, 5, 9], [73, 28, 5, 9], [90, 12, 5, 9], [118, 12, 5, 9], [118, 28, 5, 9], [90, 42, 5, 7], [101, 44, 5, 9], [122, 44, 5, 9], [76, 76, 5, 9], [90, 76, 5, 9], [104, 72, 5, 9], [120, 72, 5, 9]]) arch('W', a, y, wide, high);
  for (const [a, y, wide, high] of [[74, 28, 5, 9], [74, 44, 5, 9], [74, 58, 5, 8], [80, 78, 5, 9]]) arch('E', a, y, wide, high);
  for (const [a, y, wide, high] of [[46, 12, 5, 9], [46, 28, 5, 9], [46, 44, 5, 9], [82, 30, 5, 8], [82, 44, 5, 9]]) arch('S', a, y, wide, high);
  for (const [a, y, wide, high] of [[46, 12, 5, 9], [60, 12, 5, 9], [88, 28, 5, 9], [60, 28, 5, 9]]) arch('N', a, y, wide, high);

  // how high one stands over the floor, painted on the wall for those who fall past it
  for (let y = 16; y <= 48; y += 16) { w.text(String(y - FLOOR), X1 + 1, y, 91, b('enamel-paper'), { dir: 3 }); w.text(String(y - FLOOR), X0 - 1, y, 89, b('enamel-paper'), { dir: 1 }); }
}

// ── the board behind the start ──────────────────────────────────────────────
/** Ida's plan of the house, four fields of seven by four: up, down, along a line, and the one that left the middle out. Each in the light of its flight. */
const PLAN = [
  ['stairs', 'enamel-ember', ['.....#.', '....##.', '...###.', '..####.']],
  ['drop', 'enamel-sky', ['...#...', '.#.#.#.', '..###..', '...#...']],
  ['wires', 'enamel-bulb', ['##.....', '..##...', '....###', '....#..']],
  ['hollow', 'enamel-mauve', ['..###..', '.#...#.', '.#...#.', '..###..']],
];
function board(w, x0, x1, y0) {
  const b = cellsOf(w), z = Z1 + 1;
  w.box(x0, y0, z, x1, y0 + 3, z, b('enamel-pine')); w.box(x0, y0 + 4, z, x1, y0 + 4, z, b('brass'));
  PLAN.forEach(([course, paint, rows], i) => {
    const left = x1 - i * 7;                                // whoever reads it looks south, so left is where x is large
    rows.forEach((row, k) => { for (let c = 0; c < row.length; c++) if (row[c] === '#') w.set(left - c, y0 + 3 - k, z, b(paint)); });
    w.prop('core:neon', left - 2.5, y0 + 4.02, z - 0.02, { yaw: S, scale: 0.8, data: { text: FLIGHT[course].name.toUpperCase(), color: FLIGHT[course].color, border: false } });
  });
}

// ── the landing ─────────────────────────────────────────────────────────────
function landing(w) {
  const b = cellsOf(w), top = LANDING, y = top - 1;
  w.box(X0, y, 114, X1, y, Z1, b('terrazzo-rose')); w.box(X0, y, 114, X1, y, 114, b('tread-brass'));
  w.box(X0, y, 100, 47, y, 113, b('terrazzo-rose')); w.box(47, y, 100, 47, y, 113, b('tread-brass'));
  w.box(96, y, 100, X1, y, 113, b('terrazzo-rose')); w.box(96, y, 100, 96, y, 113, b('tread-brass')); w.box(96, y, 100, X1, y, 100, b('tread-brass'));
  // two rings of brass in the floor, and the slab with its consoles below
  w.cylinder(72, y, 126, 5, 1, b('tread-brass'), { hollow: 1 }); w.cylinder(72, y, 126, 3, 1, b('terrazzo-night'));
  w.box(X0, y - 1, 114, X1, y - 2, Z1, b('brick-brown')); w.box(X0, y - 1, 100, 46, y - 2, 113, b('brick-brown')); w.box(97, y - 1, 100, X1, y - 2, 113, b('brick-brown'));
  for (let x = 44; x <= 100; x += 8) for (let k = 0; k < 5; k++) if (x !== 84) w.box(x, y - 3 - k, 117 + k * 4, x + 1, y - 3 - k, Z1, b('concrete-warm'));
  // a floor of glass on both sides of the way to Drop: whoever comes in sees how deep it goes, and stands on it before anybody dares
  for (const [a, c] of GLASS) {
    w.box(a, y - 7, 115, c, y - 1, 122, 0); w.box(a - 1, y, 115, c + 1, y, 122, b('tread-brass')); w.box(a, y, 115, c, y, 121, b('glass')); w.box(a, y - 1, 114, c, y - 1, 114, b('circuit-ink'));
  }
  // the one light that leads somewhere: from the pad to the edge
  for (let z = 118; z < 124; z += 2) w.box(71, y, z, 72, y, z, b('neon-teal'));

  // railings between the starts
  const fence = (x, z, yaw = 0) => w.prop('core:fence', x, top, z, { yaw });
  for (let x = 49; x < 69; x += 2) fence(x, 114.4);
  for (let x = 75; x < 78; x += 2) fence(x, 114.4);
  for (let x = 84; x < 89; x += 2) fence(x, 114.4);
  fence(95.4, 114.4);
  for (let z = 101; z < 114; z += 2) { fence(47.5, z, W); fence(96.5, z, W); }
  fence(99, 100.5); fence(101, 100.5); fence(102.8, 100.5);

  // behind you: the name, a few comforts, and what Ida had to say
  board(w, 58, 85, top);
  w.prop('core:marquee', 72, top + 5.4, Z1 + 0.98, { yaw: S, scale: 3, data: { text: 'THE PROVING STAIRS', color: '#0d1020', back: '#ffd27a', frame: '#a8431a' } });
  w.prop('core:spawn-pad', 72, top, 126);
  for (const x of [62, 82]) w.prop('core:bench', x, top, 134.6, { yaw: S });
  w.prop('core:vending', 57, top, 135.3, { yaw: S }); w.prop('core:clock', 88, top, 133.5, { yaw: S });
  // little light up here, so that the light from below is seen: a lamp at each of the two far starts, and their names on the wall
  w.prop('core:lamp-wall', X0, top + 3, 112, { yaw: W }); w.prop('core:lamp-wall', X1 + 1, top + 3, 111, { yaw: E });
  for (const [course, x, z, yaw] of [['stairs', X0, 114, W], ['hollow', X1 + 1, 112.5, E]]) w.prop('core:neon', x, top + 5, z, { yaw, scale: 1.6, data: { text: FLIGHT[course].name.toUpperCase(), color: FLIGHT[course].color, border: false } });
  const note = (x, z, yaw, title, text) => w.prop('core:notice-board', x, top, z, { yaw, data: { title, text } });
  note(60, 118, 0.3, 'Read this first', 'Four flights. The clock starts in the gate, not before.\nFall as often as you like. It costs time, nothing else.\nI. A.');
  note(84, 118.4, -0.3, 'The wind', 'Down there in the corner a fan is still running.\nIt brings you back up here. Steer south at the top.\nI. A.');

  // where she worked: tools left as they were, something green against the brick
  for (const [x, z] of [[41.6, 121], [41.6, 129], [102.4, 122], [102.4, 131]]) w.prop('core:planter', x, top, z, { yaw: W });
  w.prop('core:table', 48, top, 131.5, { yaw: 0.1 }); w.prop('core:chair', 48.4, top, 133, { yaw: S }); w.prop('core:crate', 44.6, top, 133.6, { yaw: 0.4 }); w.prop('core:crate', 43.3, top, 133, { yaw: 1.1 }); w.prop('core:barrel', 45.9, top, 134.4);
  w.prop('core:telescope', 93.5, top, 116.4, { yaw: 0.4 });
  for (const [x, z] of [[97.6, 133.8], [99.2, 134.2]]) w.prop('core:barrel', x, top, z);
  w.prop('core:crate', 100.8, top, 133.4, { yaw: 0.7 });
  // a table of records beside every start
  const table = (course, x, z, yaw) => w.prop('motion:records', x, top, z, { yaw, data: { course } });
  table('stairs', 50.6, 116.2, 0.5); table('drop', 56, 116.4, 0.35); table('wires', 87, 116.6, -0.2); table('hollow', 99.4, 118.2, -0.5);
}

/** The ground floor: where Drop and Wires end, and the wind that carries everybody back up. */
function ground(w) {
  const b = cellsOf(w);
  w.cylinder(72, FLOOR - 1, 104, 13, 1, b('tread-brass'), { hollow: 1 }); w.cylinder(72, FLOOR - 1, 104, 11, 1, b('terrazzo-teal')); w.cylinder(72, FLOOR - 1, 104, 4, 1, b('terrazzo-night')); w.cylinder(72, FLOOR - 1, 104, 8, 1, b('neon-teal'), { hollow: 1 });
  w.prop('motion:updraft', 80.5, FLOOR, 110.5, { scale: 1.6, data: { height: 58, power: 1.1, color: '#ffd27a' } });
  w.cylinder(80, FLOOR - 1, 110, 4, 1, b('tread-brass'));
  for (const [x, z] of [[50, 80], [94, 92], [50, 126], [66, 128]]) w.prop('core:lamp-globe', x, FLOOR, z);
  for (const [x, z, yaw] of [[58, 90, 0.8], [86, 96, -0.8]]) w.prop('core:bench', x, FLOOR, z, { yaw });
  w.prop('core:notice-board', 84.6, FLOOR, 106.6, { yaw: 0.6, data: { title: 'Up', text: 'Stand in the wind. At the top, step towards the light.\nNo coin needed. There was never a slot.\nI. A.' } });
}

export const provingStairs = {
  id: 'motion:stairs', title: 'The Proving Stairs', version: 4, size: [5, 5, 5], hidden: true,
  blurb: 'Four flights, four ways to move. The clock only knows your own best.',
  env: { time: 18.7, fogDensity: 0.0042, stars: 0.7, clouds: 0.45, wind: [0.5, 0.3] },
  rules: { build: 'none', glide: true, fly: false, maxPlayers: 40, voidY: -4 },
  system: { slug: 'proving-stairs', name: 'The Proving Stairs', visibility: 'public' },
  generate(w) {
    yard(w);
    shaft(w);
    hollow(w);
    landing(w);
    ground(w);
    stairs(w);
    drop(w);
    wires(w);
    gates(w);
    w.spawn(72, LANDING, 128.5, N);
    w.mark('landing', 72, LANDING, 126);
  },
};
