// The Tuppenny itself: an amusement palace at dusk. Owner: W16.5. Raise `version` after every change that is meant to last.
//
//   north  z 17 to 26   the counter under the board of bulbs, the tables of the best, two dark corners
//          z 27 to 57   the nave: a carpet, eight machines on each side, turned a little towards the door; columns and a gallery behind them
//   south  z 58 to 68   where one arrives, with the hall ahead and the way back to the city behind; between them the bridge that joins both galleries
//
// x 48 is the middle. Machines, counter, boards and doors are not in the saved world: server/hall.js sets them on the marks when a room opens.
import { SHAPE } from '../../../../shared/cells.js';
import { MARK, PROP } from '../../shared/ids.js';
import { DECO } from '../../shared/defs/hall.js';
import { HIDDEN } from './places.js';

const { SLAB, PANEL, PLATE } = SHAPE;
const F = 8;                                          // height of the floor, where feet stand
const MID = 48, WEST = 32, EAST = 63, NORTH = 16, SOUTH = 69;
const G = F + 5;                                      // feet on the gallery
const SPRING = F + 10;                                // where the vault begins
const COLUMNS = [27, 33, 39, 45, 51, 57];
/** The games of a side, from the door to the counter. Nothing stands opposite its twin. */
const LEFT = ['tram', 'rings', 'lamps', 'coin', 'saucers', 'watch', 'flaps', 'wires'];
const RIGHT = ['coin', 'watch', 'flaps', 'saucers', 'wires', 'lamps', 'rings', 'tram'];
const WIDE = ['lamps', 'watch'];
const TURN = 1.0;                                     // radians a machine is turned, so that its glass looks at whoever comes in

/** Calls fn for both sides: x as counted from the west wall, and 1 in the west, -1 in the east. */
const both = fn => { fn(x => x, 1); fn(x => WEST + EAST - x, -1); };
const boxOf = (w, at, x0, y0, z0, x1, y1, z1, c) => w.box(Math.min(at(x0), at(x1)), y0, z0, Math.max(at(x0), at(x1)), y1, z1, c);

function floors(w, b) {
  w.box(WEST, F - 2, NORTH, EAST, F - 1, SOUTH, b('concrete-dark'));
  w.box(39, F - 1, 17, 56, F - 1, 68, b('terrazzo-night'));
  w.box(45, F - 1, 24, 50, F - 1, 68, b('carpet-theatre'));
  for (const x of [44, 51]) w.box(x, F - 1, 24, x, F - 1, 68, b('tread-brass'));
  w.box(44, F - 1, 23, 51, F - 1, 23, b('tread-brass'));
  both(at => boxOf(w, at, 33, F - 1, 17, 38, F - 1, 68, b('carpet-arcade')));
}

function walls(w, b) {
  const wood = b('plank-walnut'), brass = b('brass'), velvet = b('velvet-plum'), out = b('brick-soot');
  w.box(WEST - 1, F - 2, NORTH - 1, EAST + 1, SPRING + 7, SOUTH + 1, out);                       // what one would see from outside
  w.box(33, F - 1, 17, 62, SPRING + 5, 68, 0);
  const wall = (x0, z0, x1, z1) => {
    w.box(x0, F, z0, x1, F + 1, z1, wood);
    w.box(x0, F + 2, z0, x1, F + 2, z1, brass);
    w.box(x0, F + 3, z0, x1, G - 2, z1, velvet);
    w.box(x0, G - 1, z0, x1, G, z1, wood);
    w.box(x0, G + 1, z0, x1, SPRING + 5, z1, b('wallpaper-night'));
  };
  wall(WEST, NORTH, WEST, SOUTH); wall(EAST, NORTH, EAST, SOUTH); wall(33, SOUTH, 62, SOUTH); wall(33, NORTH, 62, NORTH);
  // tall windows on the gallery: the last light comes through coloured glass
  for (const x of [WEST, EAST]) for (let i = 0; i + 1 < COLUMNS.length; i++) {
    const z = COLUMNS[i] + 2;
    w.box(x, G + 1, z - 1, x, G + 5, z + 3, wood);
    w.box(x, G + 1, z, x, G + 4, z + 2, b('leaded-lit'));
    w.box(x < MID ? x - 1 : x + 1, G + 1, z, x < MID ? x - 1 : x + 1, G + 4, z + 2, b('paint-ember'));
  }
}

function vault(w, b) {
  const night = b('star-ink'), rib = b('velvet-plum'), dark = b('velvet-ink');
  for (let x = 40; x <= 55; x++) {
    const k = (x + 0.5 - MID) / 8.2, up = SPRING + Math.round(4.6 * Math.sqrt(1 - k * k));
    w.box(x, up, 17, x, SPRING + 6, 68, night);
    for (const z of COLUMNS) { w.box(x, up - 1, z, x, up, z, rib); if (x > 40 && x < 55) w.set(x, up - 2, z, b('bulbs', PLATE, 0, true)); }
  }
  both(at => {
    boxOf(w, at, 33, G + 6, 17, 39, SPRING + 6, 68, dark);
    boxOf(w, at, 39, G + 5, 17, 39, G + 5, 68, b('plank-walnut'));                                     // the beam over the columns
    for (const z of COLUMNS) if (z !== 57) w.set(at(36), G + 5, z + 3, b('lamp-candle', SLAB, 0, true));
  });
}

function gallery(w, b) {
  const boards = b('herringbone-dark'), front = b('velvet-red'), brass = b('brass');
  both((at, side) => {
    const rail = b('grate-brass', PANEL, side > 0 ? 3 : 1);
    boxOf(w, at, 33, G - 1, 27, 40, G - 1, 68, boards);
    boxOf(w, at, 40, G - 1, 27, 40, G - 1, 68, front);
    boxOf(w, at, 33, G - 1, 26, 40, G - 1, 26, front);
    boxOf(w, at, 40, G, 26, 40, G, 59, rail);
    boxOf(w, at, 33, G, 26, 39, G, 26, b('grate-brass', PANEL, 0));
    for (const z of COLUMNS) {
      w.box(at(39), F, z, at(39), G + 5, z, b('velvet-red'));
      w.set(at(39), F, z, b('plank-walnut')); w.set(at(39), G - 2, z, brass); w.set(at(39), G + 4, z, brass);
    }
    // under the edge a line of coloured light, rose in the west and teal in the east, and a warm lamp for every second machine
    boxOf(w, at, 40, G - 2, 28, 40, G - 2, 56, b(side > 0 ? 'neon-rose' : 'neon-teal', PLATE, 0, true));
    for (const z of [32, 41, 50]) w.set(at(39), G - 2, z, b('lamp-warm', SLAB, 0, true));
    w.set(at(36), G - 2, 22, b(side > 0 ? 'lamp-old' : 'lamp-paper', SLAB, 0, true));
    for (const z of [42, 63]) w.set(at(36), G - 2, z, b('lamp-paper', SLAB, 0, true));
    stairs(w, b, at, side);
  });
  // the bridge over the way in; behind it the room is open up to the vault, for the sign over the door
  w.box(41, G - 1, 61, 54, G - 1, 62, boards);
  w.box(40, G - 1, 63, 55, G - 1, 63, front);
  w.box(40, G - 1, 60, 55, G - 1, 60, front);
  w.box(41, G - 1, 60, 54, G - 1, 60, front);
  w.box(41, G, 60, 54, G, 60, b('grate-brass', PANEL, 0));
  w.box(41, G, 63, 54, G, 63, b('grate-brass', PANEL, 2));
  both((at, side) => { w.set(at(40), G, 60, brass); boxOf(w, at, 40, G, 64, 40, G, 68, b('grate-brass', PANEL, side > 0 ? 3 : 1)); });
  for (const x of [43, 52]) w.set(x, G - 2, 62, b('lamp-warm', PLATE, 0, true));
}

/** Along the outer wall, ten metres for five. Whoever climbs has the wall on one side and a rail on the other. */
function stairs(w, b, at, side) {
  const from = 28, wood = b('plank-walnut'), tread = b('carpet-theatre');
  boxOf(w, at, 33, G - 1, 31, 35, G - 1, 36, 0);
  for (let i = 0; i < 9; i++) {
    const h = (i + 1) / 2, full = Math.floor(h), z = from + i;
    if (full > 1) boxOf(w, at, 33, F, z, 35, F + full - 2, z, wood);
    if (full > 0) boxOf(w, at, 33, F + full - 1, z, 35, F + full - 1, z, h > full ? wood : tread);
    if (h > full) boxOf(w, at, 33, F + full, z, 35, F + full, z, b('carpet-theatre', SLAB));
  }
  if (side < 0) w.box(60, F, 34, 61, F + 1, 34, 0);                                              // the broom cupboard
  boxOf(w, at, 36, G, 31, 36, G, 36, b('grate-brass', PANEL, side > 0 ? 1 : 3));                  // around the opening
  boxOf(w, at, 33, G, 30, 35, G, 30, b('grate-brass', PANEL, 2));
}

/** The end of the hall: a stage of red folds, framed in bulbs, for the board and the counter. */
function stage(w, b) {
  const red = b('velvet-red'), brass = b('brass'), bulbs = b('bulbs');
  w.box(40, F, 17, 55, SPRING + 5, 17, red);
  for (let x = 40; x <= 55; x += 2) w.box(x, F, 18, x, G + 5, 18, red);
  w.box(39, F, 17, 40, SPRING, 18, brass); w.box(55, F, 17, 56, SPRING, 18, brass);
  for (const x of [40, 55]) w.box(x, F + 1, 19, x, SPRING - 1, 19, bulbs);
  w.box(40, SPRING, 18, 55, SPRING, 19, bulbs);
  w.box(41, G + 5, 18, 54, G + 5, 18, brass);
  // flat ground for what hangs there
  w.box(41, G, 18, 54, G + 4, 18, b('velvet-ink'));
  for (const x0 of [41, 51]) w.box(x0, F, 18, x0 + 3, G - 1, 18, b('plank-walnut'));
  for (const x of [43, 52]) w.set(x, G - 1, 19, b('lamp-warm', SLAB, 0, true));
}

/** The wall behind the way out: red folds between two rows of bulbs, so that one finds back. */
function porch(w, b) {
  const red = b('velvet-red'), bulbs = b('bulbs');
  w.box(44, F, 68, 51, G + 2, 68, red);
  for (const x of [43, 52]) w.box(x, F, 68, x, G + 3, 68, bulbs);
  w.box(44, G + 3, 68, 51, G + 3, 68, bulbs);
}

/** z of the i-th machine of a side, counted from the door. */
const zOf = i => 48.5 - 6 * Math.floor(i / 2) + (i % 2 ? -1.5 : 1.5);

function things(w) {
  const label = (text, x, y, z, yaw, tone = 'tape', scale = 1) => w.prop(DECO.label, x, y, z, { yaw, scale, data: { text, tone } });
  for (let i = 0; i < 8; i++) {
    w.mark(MARK.cabinet, 41.2, F, zOf(i), { yaw: TURN, game: LEFT[i], wide: WIDE.includes(LEFT[i]) });
    w.mark(MARK.cabinet, 54.8, F, zOf(i), { yaw: -TURN, game: RIGHT[i], wide: WIDE.includes(RIGHT[i]) });
  }
  w.mark(MARK.counter, MID, F, 21.4, { yaw: 0 });
  w.mark(MARK.wall, 43, F + 1.55, 19.02, { yaw: 0, scale: 1.25 }); w.mark(MARK.wall, 53, F + 1.55, 19.02, { yaw: 0, scale: 1.25 });
  w.mark(MARK.wall, 33.02, G + 0.9, 60, { yaw: Math.PI / 2, scale: 1 });
  w.mark(MARK.broken, 37.2, F, 22.6, { yaw: 0.75 });
  w.mark(MARK.exit, MID, F, 67.2, { yaw: Math.PI });
  for (const { part, at, yaw } of HIDDEN) w.mark(`_${MARK.part}`, ...at, { yaw, part });

  w.prop(DECO.bulbs, MID, G + 0.95, 19.02);
  for (const z of [30, 42, 54]) w.prop(DECO.lustre, MID, SPRING - 0.4, z);
  for (const z of [36, 48]) w.prop(DECO.settee, MID, F, z);

  w.prop('core:notice-board', 42, F, 55, { yaw: 0.9, data: { title: 'HOUSE RULES', text: 'One coin is enough, and you need none. Going on is free. Whoever waits, waits with a coin on the glass. If something breaks, say sorry to it.  IDA' } });
  w.prop('core:vending', 59.6, F, 18.2, { yaw: 0 });
  w.prop('core:table', 58.4, F, 22, { data: { color: '#ffd27a' } });
  w.prop('core:chair', 57.4, F, 22, { yaw: Math.PI / 2, data: { color: '#7e1f2e' } }); w.prop('core:chair', 59.4, F, 22, { yaw: -Math.PI / 2, data: { color: '#7e1f2e' } });
  for (const [x, yaw] of [[33.6, Math.PI / 2], [62.4, -Math.PI / 2]]) for (const z of [41, 47, 53]) w.prop('core:bench', x, F, z, { yaw, data: { color: '#7e1f2e' } });
  for (const [x, yaw] of [[34.2, Math.PI / 2], [61.8, -Math.PI / 2]]) for (const z of [42, 48]) w.prop('core:bench', x, G, z, { yaw, data: { color: '#c89b4a' } });
  for (const [x, z] of [[41.4, 67.6], [54.6, 67.6]]) w.prop('core:planter', x, F, z);
  w.prop(DECO.broom, 59.4, F, 34, { yaw: -Math.PI / 2 });

  // Ida's label printer
  label('YOU ARE BEHIND THE SCENES. MIND THE SCENES.', 33.02, F + 1.75, 44, Math.PI / 2);
  label('BEST SEAT IN THE HOUSE. I MEASURED.', 33.02, G + 0.72, 42, Math.PI / 2);
  label('GALLERY. FOR WHOEVER WOULD RATHER WATCH.', 33.02, F + 1.75, 27.2, Math.PI / 2);
  label('GALLERY. THE OTHER ONE. SAME CEILING.', 62.98, F + 1.75, 27.2, -Math.PI / 2);
  label('BROOMS. THEY DO NOT SING.', 59.98, F + 2.3, 34, -Math.PI / 2);
  label('WARM WHEN IT WORKS. LIKE EVERYBODY.', 62.98, F + 1.75, 50, -Math.PI / 2);
}

export const hall = {
  id: 'arcade:tuppenny', title: 'The Tuppenny', version: 5, size: [3, 1, 3], hidden: true,
  blurb: 'Ida\'s arcade hall. Eight games, one coin on the glass, and her name on the top line.',
  system: { slug: 'tuppenny', name: 'The Tuppenny' },
  env: { time: 19.6, stars: 1, clouds: 0.2, wind: [0, 0], fog: '#1a1226', fogDensity: 0.0025, ambient: 0.4, sunPower: 0.1, bloom: 1, music: 'music:arcade' },
  rules: { build: 'none', glide: false, fly: false, maxPlayers: 40 },

  generate(w) {
    const b = (id, ...more) => w.block(`core:${id}`, ...more);
    walls(w, b);
    floors(w, b);
    vault(w, b);
    gallery(w, b);
    stage(w, b);
    porch(w, b);
    things(w);
    w.spawn(MID, F, 59.5, 0);
  },
};
