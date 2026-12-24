// The ground floor of every house: open shops, shops that are closed for the night, and front doors. facades.js and cabinets.js call these two:
//   shopFront(f, random, { width, depth, style, shop, open })    shop: an entry of SHOPS or null, open: one can see and walk into it
//   houseDoor(f, random, { width, style })                       a house without a shop
// They own the rows G to G + 5 of the house, three blocks of pavement in front of it and seven behind the front. style: { wall, trim, cornice }.
//
// An open shop, from the pavement inwards: awning over the window (row -1), glass, a counter on which three things stand under a strip of lamps (rows 0 and 1), a dark
// wall that lets them shine (row 2), and beside it the open door to a small room with a till (rows 3 to 6). The name hangs above the awning, where nothing covers it.
import { SHAPE, windowOf } from './frame.js';
import { G } from './ground.js';

export const VERSION = 3;

/**
 * Names go around in this order; the ring street comes first. [name, colour, { goods, look, wall, stock }]:
 * goods: three kinds of hub:goods (client/life/goods.js), look: of the sign, wall: behind the window, stock: blocks on the shelf inside.
 */
export const SHOPS = [
  ['TUBES & VALVES', '#ff7a3d', { goods: ['valves', 'radio', 'horn'], look: 'neon', wall: 'paint-ink', stock: 'machine-panel' }],
  ['NOODLES', '#ff4f7b', { goods: ['noodle-bowl', 'steamer', 'sauces'], look: 'board', wall: 'velvet-ink', stock: 'wicker' }],
  ['SECOND SUN CAFE', '#ffd27a', { goods: ['coffee-machine', 'cups', 'cake-stand'], look: 'board', wall: 'paint-pine', stock: 'plank-walnut' }],
  ['RECORDS', '#38d6c4', { goods: ['record-crate', 'gramophone', 'record-stand'], look: 'neon', wall: 'velvet-plum', stock: 'books' }],
  ['HATS', '#6aa8ff', { goods: ['top-hat', 'sun-hat', 'bowler'], look: 'enamel', wall: 'velvet-ink', stock: 'plank-cherry' }],
  ['LAUNDRY', '#38d6c4', { goods: ['washer', 'towels', 'shirt'], look: 'board', wall: 'paint-harbour', stock: 'tile-teal' }],
  ['PHOTOS IN 1 HOUR', '#ff4f7b', { goods: ['camera', 'photographs', 'studio-lamp'], look: 'board', wall: 'paint-ink', stock: 'books-old' }],
  ['KEYS CUT', '#ffd27a', { goods: ['hooks', 'padlock', 'grinder'], look: 'enamel', wall: 'velvet-teal', stock: 'machine-panel' }],
  ['SPARE PARTS', '#ff7a3d', { goods: ['gears', 'spring', 'screw-jars'], look: 'board', wall: 'paint-soot', stock: 'crate' }],
  ['BAKERY', '#ffd27a', { goods: ['loaves', 'cake', 'baguettes'], look: 'board', wall: 'velvet-teal', stock: 'wicker' }],
  ['MODEL TRAINS', '#38d6c4', { goods: ['engine', 'wagons', 'signal'], look: 'enamel', wall: 'paint-pine', stock: 'crate' }],
  ['BOOKS', '#6aa8ff', { goods: ['book-pile', 'open-book', 'book-row'], look: 'enamel', wall: 'velvet-plum', stock: 'books' }],
  ['BARBER', '#ff4f7b', { goods: ['barber-pole', 'looking-glass', 'tonics'], look: 'neon', wall: 'paint-ink', stock: 'tile-white' }],
  ['TEA & TOAST', '#ffd27a', { goods: ['teapot', 'toaster', 'tea-tins'], look: 'board', wall: 'paint-plum', stock: 'plank-walnut' }],
  ['LAMPS', '#ff7a3d', { goods: ['table-lamp', 'lantern', 'globe-lamp'], look: 'neon', wall: 'velvet-ink', stock: 'plank-ebony' }],
  ['FLOWERS', '#ff4f7b', { goods: ['tulips', 'sunflowers', 'roses'], look: 'enamel', wall: 'paint-pine', stock: 'hedge' }],
  ['PINBALL', '#38d6c4', { goods: ['pinball-table', 'steel-balls', 'flippers'], look: 'neon', wall: 'paint-ink', stock: 'machine-panel' }],
  ['UMBRELLAS', '#6aa8ff', { goods: ['umbrella', 'umbrella-stand', 'parasol'], look: 'enamel', wall: 'velvet-plum', stock: 'plank-cherry' }],
  ['CLOCKS', '#ffd27a', { goods: ['mantel-clock', 'station-clock', 'hourglass'], look: 'board', wall: 'velvet-ink', stock: 'plank-walnut' }],
  ['MAPS', '#38d6c4', { goods: ['globe', 'map-rolls', 'compass'], look: 'enamel', wall: 'velvet-teal', stock: 'books-old' }],
  ['SOUP', '#ff7a3d', { goods: ['soup-pot', 'soup-tins', 'soup-bowl'], look: 'neon', wall: 'paint-ink', stock: 'plank-oak' }],
  ['BUTTONS', '#ff4f7b', { goods: ['button-jars', 'great-button', 'spools'], look: 'board', wall: 'velvet-teal', stock: 'books-paper' }],
];
const PLAIN = { goods: ['screw-jars', 'book-pile', 'mantel-clock'], look: 'board', wall: 'velvet-ink', stock: 'plank-walnut' };
const AWNINGS = { '#ff7a3d': 'awning-red', '#ff4f7b': 'awning-red', '#ffd27a': 'awning-ink', '#38d6c4': 'awning-teal', '#6aa8ff': 'awning-ink' };
const DOORS = ['#a5322f', '#1f6f6a', '#7a4a22', '#2c4a7c', '#8a3a5c', '#b0791f'];
const FLOORS = ['floor-diner', 'parquet', 'terrazzo', 'tile-teal'];
const LETTERS = '#241a38', CREAM = '#ffe2b0';

/** The name over the awning: dark letters on a lit board or on enamel, or tubes on a dark plate. */
function nameOn(f, width, [text, color, { look }]) {
  const scale = Math.min(1.25, (width - 0.8) / 4.4), data = look === 'neon' ? { text, look, color, back: '#141726', frame: color } : { text, look, color: LETTERS, back: look === 'board' ? CREAM : '#f5ecdd', frame: color };
  f.prop('hub:sign', width / 2, G + 4.08 + (1.875 - 1.5 * scale) / 2, -0.02, { scale: Math.round(scale * 100) / 100, data });
}

function awning(f, u0, u1, color) { f.box(u0, G + 3, -1, u1, G + 3, -1, f.cell(AWNINGS[color] ?? 'awning-ink', SHAPE.SLOPE, 2)); }

/** What every shop front shares: a base, the band on which the name hangs, corner posts. */
function front(f, width, style) {
  f.box(0, G, 0, width - 1, G + 5, 0, f.cell(style.trim));
  f.box(1, G + 4, 0, width - 2, G + 5, 0, f.cell('paint-ink'));
}

/** A shop that is open: goods in a lit window, a door that stands open and a small room behind it. */
function openShop(f, random, width, depth, style, shop) {
  const [, color, theme] = shop, last = width - 2, left = random.chance(0.5), door = left ? 1 : last - 1, back = Math.min(depth - 2, 7);
  const post = width >= 9 ? 1 : 0, u0 = left ? 3 + post : 1, u1 = left ? last : last - 2 - post, wall = f.cell(theme.wall), wood = f.cell('plank-walnut');
  front(f, width, style);
  f.box(1, G - 1, 1, last, G - 1, back - 1, f.cell(random.pick(FLOORS)));
  f.box(1, G, 1, last, G + 3, back - 1, 0);
  f.box(1, G, back, last, G + 3, back, wall);

  // the window: glass at the outer edge, so that the sill belongs to the counter
  f.box(u0, G + 1, 0, u1, G + 2, 0, f.cell('glass', SHAPE.PANEL, 2));
  f.box(u0, G, 1, u1, G, 1, wood);
  f.box(1, G, 2, last, G + 3, 2, wall);
  f.box(1, G + 3, 1, last, G + 3, 1, f.cell('paint-ink'));
  for (let u = u0; u <= u1; u++) if ((u - u0) % 2 === 0 || u === u1) f.set(u, G + 3, 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  if (post) f.box(left ? 3 : last - 2, G, 1, left ? 3 : last - 2, G + 3, 1, wall);
  const span = u1 - u0 + 1, step = span / 3, scale = Math.round(Math.min(1.2, step / 1.22) * 100) / 100;
  theme.goods.forEach((kind, i) => f.prop('hub:goods', u0 + step * (i + 0.5), G + 1, 0.98, { scale, data: { kind } }));

  // the door, two blocks wide and open, and the room it leads to
  f.box(door, G, 0, door + 1, G + 2, 2, 0);
  f.box(door, G - 1, 0, door + 1, G - 1, 0, f.cell('tread-brass'));
  f.box(door, G + 3, 1, door + 1, G + 3, 2, f.cell('paint-ink'));
  f.prop('hub:door', door + 1, G, 0.02, { data: { color, open: true } });
  const till = left ? [4, last] : [1, last - 3];
  if (back >= 6) {
    f.box(1, G, back - 1, last, G + 1, back - 1, f.cell(theme.stock));
    f.box(till[0], G, back - 2, till[1], G, back - 2, f.cell('enamel-bone'));
    f.prop('hub:goods', (till[0] + till[1] + 1) / 2, G + 1, back - 1.5, { scale: 0.8, data: { kind: theme.goods[random.int(0, 2)] } });
  }
  for (let u = 2; u <= last; u += 3) f.set(u, G + 3, Math.min(4, back - 1), f.cell('lamp-warm', SHAPE.SLAB, 0, true));

  awning(f, u0, u1, color);
  nameOn(f, width, shop);
}

export function shopFront(f, random, { width, depth, style, shop: named, open }) {
  if (open) openShop(f, random, width, depth, style, named ?? ['OPEN LATE', '#ffd27a', PLAIN]); else closedShop(f, random, width, style, named);
}

/** A front door with its lamp: a dark reveal two blocks wide, and hub:door in the middle of it. */
function frontDoor(f, random, u) {
  f.box(u, G, 0, u + 1, G + 2, 0, f.cell('paint-ink'));
  f.prop('hub:door', u + 1, G, -0.01, { data: { color: random.pick(DOORS), open: false } });
}

/** A plain entrance for houses without a shop. */
export function houseDoor(f, random, { width, style }) {
  const door = Math.floor(width / 2) - 1;
  f.box(0, G, 0, width - 1, G, 0, f.cell('granite'));
  f.box(0, G + 4, 0, width - 1, G + 4, 0, f.cell(style.trim));
  for (let u = 1; u < width - 1; u += 2) if (u < door - 1 || u > door + 2) f.box(u, G + 1, 0, u, G + 2, 0, f.cell(windowOf(random())));
  frontDoor(f, random, door);
  f.prop('core:lamp-wall', door - 0.45, G + 1.75, 0); f.prop('core:lamp-wall', door + 2.45, G + 1.75, 0);
}

/** A shop on an avenue: the light is on behind the blinds, the door is locked for the night. */
function closedShop(f, random, width, style, shop) {
  const last = width - 2, left = random.chance(0.5), door = left ? 1 : last - 1, u0 = left ? 4 : 1, u1 = left ? last : last - 3;
  front(f, width, style);
  f.box(u0, G + 1, 0, u1, G + 2, 0, f.cell(random.pick(['window-warm', 'window-rose', 'window-warm', 'shutter'])));
  frontDoor(f, random, door);
  awning(f, u0, u1, shop?.[1] ?? random.pick(Object.keys(AWNINGS)));
  if (shop) nameOn(f, width, [shop[0], shop[1], { ...shop[2], look: shop[2].look === 'board' ? 'enamel' : shop[2].look }]);
}
