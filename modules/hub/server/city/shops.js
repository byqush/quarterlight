// The ground floor of every house: open shops, shops that are closed for the night, and front doors. facades.js and cabinets.js call these two:
//   shopFront(f, random, { width, depth, style, shop, open })    shop: an entry of SHOPS or null, open: one can see and walk into it
//   houseDoor(f, random, { width, style })                       a house without a shop
// They own the rows G to G + 5 of the house, three blocks of pavement in front of it and seven behind the front. style: { wall, trim, cornice }.
//
// From the pavement inwards: awning over the window (row -1), glass, a counter on which three things stand under a strip of lamps (rows 0 and 1). Five shops have a room behind
// that (rooms.js) and an open door. All others are shut for the night and say so: a dark wall behind the goods, a card on the door. The name hangs above the awning, where nothing covers it.
import { SHAPE, windowOf } from './frame.js';
import { G } from './ground.js';
import { ROOMS, furnish } from './rooms.js';

export const VERSION = 4;

/**
 * Names go around in this order; the ring street comes first. [name, colour, { goods, look, wall }]:
 * goods: three kinds of hub:goods (client/life/goods.js), look: of the sign, wall: behind the window.
 */
export const SHOPS = [
  ['TUBES & VALVES', '#ff7a3d', { goods: ['valves', 'radio', 'horn'], look: 'neon', wall: 'paint-ink' }],
  ['NOODLES', '#ff4f7b', { goods: ['noodle-bowl', 'steamer', 'sauces'], look: 'board', wall: 'velvet-ink' }],
  ['SECOND SUN CAFE', '#ffd27a', { goods: ['coffee-machine', 'cups', 'cake-stand'], look: 'board', wall: 'paint-pine' }],
  ['RECORDS', '#38d6c4', { goods: ['record-crate', 'gramophone', 'record-stand'], look: 'neon', wall: 'velvet-plum' }],
  ['HATS', '#6aa8ff', { goods: ['top-hat', 'sun-hat', 'bowler'], look: 'enamel', wall: 'velvet-ink' }],
  ['LAUNDRY', '#38d6c4', { goods: ['washer', 'towels', 'shirt'], look: 'board', wall: 'paint-harbour' }],
  ['PHOTOS IN 1 HOUR', '#ff4f7b', { goods: ['camera', 'photographs', 'studio-lamp'], look: 'board', wall: 'paint-ink' }],
  ['KEYS CUT', '#ffd27a', { goods: ['hooks', 'padlock', 'grinder'], look: 'enamel', wall: 'velvet-teal' }],
  ['SPARE PARTS', '#ff7a3d', { goods: ['gears', 'spring', 'screw-jars'], look: 'board', wall: 'paint-soot' }],
  ['BAKERY', '#ffd27a', { goods: ['loaves', 'cake', 'baguettes'], look: 'board', wall: 'velvet-teal' }],
  ['MODEL TRAINS', '#38d6c4', { goods: ['engine', 'wagons', 'signal'], look: 'enamel', wall: 'paint-pine' }],
  ['BOOKS', '#6aa8ff', { goods: ['book-pile', 'open-book', 'book-row'], look: 'enamel', wall: 'velvet-plum' }],
  ['BARBER', '#ff4f7b', { goods: ['barber-pole', 'looking-glass', 'tonics'], look: 'neon', wall: 'paint-ink' }],
  ['TEA & TOAST', '#ffd27a', { goods: ['teapot', 'toaster', 'tea-tins'], look: 'board', wall: 'paint-plum' }],
  ['LAMPS', '#ff7a3d', { goods: ['table-lamp', 'lantern', 'globe-lamp'], look: 'neon', wall: 'velvet-ink' }],
  ['FLOWERS', '#ff4f7b', { goods: ['tulips', 'sunflowers', 'roses'], look: 'enamel', wall: 'paint-pine' }],
  ['PINBALL', '#38d6c4', { goods: ['pinball-table', 'steel-balls', 'flippers'], look: 'neon', wall: 'paint-ink' }],
  ['UMBRELLAS', '#6aa8ff', { goods: ['umbrella', 'umbrella-stand', 'parasol'], look: 'enamel', wall: 'velvet-plum' }],
  ['CLOCKS', '#ffd27a', { goods: ['mantel-clock', 'station-clock', 'hourglass'], look: 'board', wall: 'velvet-ink' }],
  ['MAPS', '#38d6c4', { goods: ['globe', 'map-rolls', 'compass'], look: 'enamel', wall: 'velvet-teal' }],
  ['SOUP', '#ff7a3d', { goods: ['soup-pot', 'soup-tins', 'soup-bowl'], look: 'neon', wall: 'paint-ink' }],
  ['BUTTONS', '#ff4f7b', { goods: ['button-jars', 'great-button', 'spools'], look: 'board', wall: 'velvet-teal' }],
];
const PLAIN = { goods: ['screw-jars', 'book-pile', 'mantel-clock'], look: 'board', wall: 'velvet-ink' };
const AWNINGS = { '#ff7a3d': 'awning-red', '#ff4f7b': 'awning-red', '#ffd27a': 'awning-ink', '#38d6c4': 'awning-teal', '#6aa8ff': 'awning-ink' };
const DOORS = ['#a5322f', '#1f6f6a', '#7a4a22', '#2c4a7c', '#8a3a5c', '#b0791f'];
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

/** The goods in the window: a counter behind the glass, three things on it, and a strip of lamps above them. */
function showcase(f, u0, u1, top, goods, most) {
  f.box(u0, G, 1, u1, G, 1, f.cell('plank-walnut'));
  for (let u = u0; u <= u1; u++) if ((u - u0) % 2 === 0 || u === u1) f.set(u, top, 1, f.cell('lamp-warm', SHAPE.SLAB, 0, true));
  const step = (u1 - u0 + 1) / 3, scale = Math.round(Math.min(most, step / 1.22) * 100) / 100;
  goods.forEach((kind, i) => f.prop('hub:goods', u0 + step * (i + 0.5), G + 1, 0.98, { scale, data: { kind } }));
}

/** A shop with a room worth entering: its door stands open, and through the window one looks past the goods into the room (rooms.js). */
function openShop(f, random, width, depth, style, shop) {
  const [name, color, theme] = shop, last = width - 2, left = random.chance(0.5), door = left ? 1 : last - 1, u0 = left ? 4 : 1, u1 = left ? last : last - 3;
  front(f, width, style);
  furnish(f, { width, depth, left, room: name });
  f.box(u0, G + 1, 0, u1, G + 3, 0, f.cell('glass', SHAPE.PANEL, 2));
  showcase(f, u0, u1, G + 4, theme.goods, 0.8);
  f.box(door, G, 0, door + 1, G + 2, 0, 0);
  f.box(door, G - 1, 0, door + 1, G - 1, 0, f.cell('tread-brass'));
  f.prop('hub:door', door + 1, G, 0.02, { data: { color, open: true } });
  awning(f, u0, u1, color);
  nameOn(f, width, shop);
}

/** A shop on the ring street that is shut: the window is lit and full, a dark wall lets the goods shine, and a card hangs on the door. */
function litWindow(f, random, width, style, shop) {
  const [, color, theme] = shop, last = width - 2, left = random.chance(0.5), door = left ? 1 : last - 1;
  const post = width >= 9 ? 1 : 0, u0 = left ? 3 + post : 1, u1 = left ? last : last - 2 - post;
  front(f, width, style);
  f.box(u0, G, 1, u1, G + 2, 1, 0);
  f.box(u0, G, 2, u1, G + 3, 2, f.cell(theme.wall));
  f.box(u0, G + 3, 1, u1, G + 3, 1, f.cell('paint-ink'));
  f.box(u0, G + 1, 0, u1, G + 2, 0, f.cell('glass', SHAPE.PANEL, 2));       // at the outer edge, so that the sill belongs to the counter
  showcase(f, u0, u1, G + 3, theme.goods, 1.2);
  frontDoor(f, random, door, { color, card: true });
  awning(f, u0, u1, color);
  nameOn(f, width, shop);
}

/** open: the shop stands on the ring street. Those with a room (rooms.js) can be entered, the others have a lit window; on the avenues the blinds are down. */
export function shopFront(f, random, { width, depth, style, shop: named, open }) {
  if (!open) closedShop(f, random, width, style, named);
  else if (named && ROOMS[named[0]]) openShop(f, random, width, depth, style, named);
  else litWindow(f, random, width, style, named ?? ['OPEN LATE', '#ffd27a', PLAIN]);
}

/** A front door with its lamp: a dark reveal two blocks wide, and hub:door in the middle of it. */
function frontDoor(f, random, u, data = {}) {
  f.box(u, G, 0, u + 1, G + 2, 0, f.cell('paint-ink'));
  f.prop('hub:door', u + 1, G, -0.01, { data: { color: random.pick(DOORS), open: false, ...data } });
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
  frontDoor(f, random, door, { card: true });
  awning(f, u0, u1, shop?.[1] ?? random.pick(Object.keys(AWNINGS)));
  if (shop) nameOn(f, width, [shop[0], shop[1], { ...shop[2], look: shop[2].look === 'board' ? 'enamel' : shop[2].look }]);
}
