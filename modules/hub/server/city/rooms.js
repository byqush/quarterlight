// The five shops one can walk into. Each is a room with one idea that one sees from the pavement, through the window and through the open door: a sky of lamps, a wall of
// sleeves, the whole ring line on a table, walls of books, a second sun. All other shops keep their lit window and hang a card on the door (shops.js).
//
// A room thinks in its own terms, so it does not matter on which side the door is: k counts metres from the wall beside the door, v goes into the house, y counts from the floor.
// k 0 to 2 is the way in and stays free down to v = 4. Three rows deep behind the front the shop window begins; what stands here is what one sees behind the goods.
import { SHAPE } from './frame.js';
import { G } from './ground.js';

export const VERSION = 2;
export const HEAD = 5;                                     // metres from the floor to the ceiling
const DEEP = 11;                                           // the wall at the back; a house is never less than 13 deep
const DOOR = Math.PI / 2;

class Room {
  constructor(f, { width, depth, left }) { this.f = f; this.left = left; this.last = width - 2; this.n = width - 2; this.back = Math.min(depth - 2, DEEP); }
  /** Cells from (k0, y0, v0) to (k1, y1, v1), the last ones included. */
  box(k0, y0, v0, k1, y1, v1, id, shape = 0, flip = false) { const u = k => (this.left ? 1 + k : this.last - k); this.f.box(u(k0), G + y0, v0, u(k1), G + y1, v1, this.f.cell(id, shape, 0, flip)); }
  /** A thing at a point. looks: 'street', 'door' (towards the wall beside the door), 'in' (away from that wall), or an angle. */
  prop(type, k, y, v, looks = 'street', opts = {}) {
    const side = this.left ? -DOOR : DOOR, yaw = looks === 'door' ? side : looks === 'in' ? -side : looks === 'street' ? 0 : looks;
    this.f.prop(type, this.left ? 1 + k : this.last + 1 - k, G + y, v, { yaw, ...opts });
  }
  goods(kind, k, y, v, looks, scale = 1) { this.prop('hub:goods', k, y, v, looks, { scale, data: { kind } }); }
  sign(text, k, y, v, looks, scale, data) { this.prop('hub:sign', k, y, v, looks, { scale, data: { text, inside: true, ...data } }); }
  /** Where somebody stands behind the till, on a step, or one would see no more than a hat; server/rooms.js says who. */
  keeper(name, k, v) {
    this.box(Math.floor(k - 0.9), 0, Math.floor(v), Math.floor(k + 0.9), 0, Math.floor(v), 'plank-ebony', SHAPE.SLAB);
    this.f.mark(`shop-${name}`, this.left ? 1 + k : this.last + 1 - k, v, { w: 1, h: 2, d: 1 }, false, 0.5);
  }
  /** Lamps under the ceiling, few of them: the things in the room shall shine. */
  lamps(id, spots) { for (const [k, v] of spots) this.box(k, HEAD - 1, v, k, HEAD - 1, v, id, SHAPE.SLAB, true); }
}

const BOARD = { look: 'enamel', color: '#241a38', back: '#ffe2b0', frame: '#2f6f6d' };

/** Hester Lamb: a low sky of lamps, no two beside each other the same. */
function lamps(r) {
  const { n, back } = r, till = back - 3, kinds = ['lamp-globe', 'lamp-shade', 'lamp-paper', 'lamp-star'], stock = ['table-lamp', 'lantern', 'globe-lamp'];
  let i = 0;
  for (let v = 3.2; v < till - 0.6; v += 1.55) for (let k = 2.5 + (i % 2) * 0.7; k < n - 1.4; k += 1.6, i++) r.goods(kinds[i % 4], k, 2.35 + (i * 7 % 5) * 0.34, v);
  r.box(3, 0, till, n - 1, 0, till, 'plank-ebony');
  r.box(n - 1, 0, 3, n - 1, 0, till - 1, 'plank-cherry');
  r.box(1, 1, back - 1, n - 1, 1, back - 1, 'plank-cherry', SHAPE.SLAB);
  for (let v = 3.7, j = 0; v < till - 0.8; v += 1.35, j++) r.goods(stock[j % 3], n - 0.5, 1, v, 'door', 0.9);
  for (let k = 1.9, j = 1; k < n - 0.6; k += 1.4, j++) r.goods(stock[j % 3], k, 1.5, back - 0.45, 'street', 0.85);
  r.goods('till', n - 1.6, 1, till + 0.5);
  r.sign('TESTED TWICE', 0.03, 2, 6, 'in', 0.62, { look: 'neon', color: '#ffd27a', back: '#141726', frame: '#ff7a3d' });
  r.lamps('lamp-warm', [[1, 4], [n - 2, till]]);
  r.keeper('lamps', (3 + n) / 2 - 0.4, back - 1.5);
}

/** Suki Brandt: crates to flip through, sleeves up to the ceiling, a gramophone that is never off. */
function records(r) {
  const { n, back } = r, till = back - 3;
  r.box(n - 1, 0, 3, n - 1, 0, till - 2, 'plank-walnut');
  for (let v = 3.6; v < till - 1.4; v += 1.15) r.goods('record-crate', n - 0.5, 1, v, 'door', 0.95);
  for (let v = 4.8, j = 0; v < back - 0.6; v += 1.75, j++) r.goods(j % 2 ? 'sleeves-b' : 'sleeves-a', 0.02, 1, v, 'in');
  for (let v = 4, j = 1; v < till - 1; v += 1.75, j++) r.goods(j % 2 ? 'sleeves-b' : 'sleeves-a', n - 0.02, 2.6, v, 'door');
  for (let k = 1.1, j = 0; k < n; k += 1.75, j++) r.goods(j % 2 ? 'sleeves-a' : 'sleeves-b', k, 1, back - 0.02);
  r.box(2, 0, till, n - 1, 0, till, 'plank-walnut');
  r.goods('gramophone', n - 1.5, 1, till + 0.5);
  r.goods('till', 2.45, 1, till + 0.5, 'street', 0.8);
  r.sign('SIDE B', n / 2, 3.15, back - 0.03, 'street', 0.85, { look: 'neon', color: '#38d6c4', back: '#141726', frame: '#ff4f7b' });
  r.goods('rug', 2.6, 0, 5.6, 'in', 1);
  r.lamps('lamp-warm', [[1, 3], [n - 2, 5], [2, 7]]);
  r.keeper('records', (2 + n) / 2 - 0.4, back - 1.5);
}

/** Mo Calloway: the ring line on a table. The three cars on it are where the real ones are (client/life/rooms.js). */
function trains(r) {
  const { n, back, f } = r, till = back - 3, k = Math.max(3, Math.round((n + 1) / 2)), stock = ['engine', 'wagons', 'signal'];
  r.box(k - 1, 0, 4, k, 0, 5, 'plank-walnut');
  r.goods('city-table', k, 1, 5, -f.dir * Math.PI / 2);                 // north on the table is north in the city
  r.goods('lamp-shade', k, 2.7, 5, 'street', 1.25);
  if (n > 7) { r.box(n - 1, 0, 2, n - 1, 0, till - 1, 'crate'); for (let v = 2.8, j = 0; v < till - 0.6; v += 1.5, j++) r.goods(stock[j % 3], n - 0.5, 1, v, 'door', 0.9); }
  r.box(3, 0, till, n - 1, 0, till, 'plank-oak');
  r.box(1, 1, back - 1, n - 1, 1, back - 1, 'plank-oak', SHAPE.SLAB); r.box(1, 3, back - 1, n - 1, 3, back - 1, 'plank-oak', SHAPE.SLAB);
  for (const [y, from] of [[1.5, 0], [3.5, 1]]) for (let i = 0, x = 1.8; x < n - 0.6; x += 1.45, i++) r.goods(stock[(i + from) % 3], x, y, back - 0.5, 'street', 0.85);
  r.goods('till', n - 1.6, 1, till + 0.5, 'street', 0.9);
  r.sign('THE WHOLE RING LINE', 0.03, 1.9, 6.4, 'in', 0.75, BOARD);
  r.lamps('lamp-warm', [[1, 3], [n - 2, 3], [k, 7]]);
  r.keeper('trains', (3 + n) / 2 - 0.4, back - 1.5);
}

/** Abel Nye: three walls of books, a ladder, and two chairs with a lamp for whoever forgets to buy. */
function books(r) {
  const { n, back } = r, till = back - 4;
  r.box(0, 0, 4, 0, 3, back - 1, 'books-old'); r.box(n - 1, 0, 2, n - 1, 3, back - 1, 'books'); r.box(0, 0, back - 1, n - 1, 3, back - 1, 'books');
  r.box(0, 4, back - 1, n - 1, 4, back - 1, 'plank-walnut');
  r.box(3, 0, till, n - 2, 0, till, 'plank-walnut');
  r.goods('till', n - 1.7, 1, till + 0.5, 'street', 0.9); r.goods('book-pile', 3.7, 1, till + 0.5, 'street', 0.8);
  r.goods('ladder', n - 1.03, 0, till + 1.9, 'door');
  const k = Math.max(3.2, n - 3.1);
  r.goods('rug', k, 0, 4.1);
  r.prop('core:table', k, 0, 4.1, 'street', { data: { color: '#8a5a34' } }); r.goods('table-lamp', k, 0.78, 4.1, 'street', 0.6);
  r.prop('core:chair', k - 0.95, 0, 4.1, 'in', { data: { color: '#a5322f' } }); r.prop('core:chair', k + 0.95, 0, 4.1, 'door', { data: { color: '#2f6f6d' } });
  r.sign('READ FIRST, PAY LATER', n / 2, 3.98, back - 1.03, 'street', 0.66, BOARD);
  r.lamps('lamp-warm', [[1, 3], [n - 3, 6], [2, back - 3]]);
  r.keeper('books', (3 + n) / 2 - 0.9, back - 2.2);
}

/** The Second Sun Cafe: nobody behind the bar, seats for six, and the sun that gave it its name on the wall at the back. */
function cafe(r) {
  const { n, back } = r, bar = n - 1, k = Math.max(2.9, n - 3.5);
  r.goods('second-sun', n / 2 - 0.3, 0.7, back - 0.02);
  r.box(bar, 0, 3, bar, 0, back - 3, 'plank-walnut');
  ['coffee-machine', 'cake-stand', 'cups', 'teapot'].forEach((kind, i) => { const v = 3.7 + i * 1.3; if (v < back - 2.3) r.goods(kind, n - 0.5, 1, v, 'door', 0.85); });
  r.box(bar, 2, 3, bar, 2, back - 3, 'plank-walnut', SHAPE.SLAB, true);
  for (let v = 3.8, i = 0; v < back - 2.4; v += 1.3, i++) r.goods(i % 2 ? 'cups' : 'tea-tins', n - 0.5, 3, v, 'door', 0.8);
  [[k, 4.5, '#ff7a3d'], [1.55, 6.7, '#38d6c4'], [k, 8.8, '#ffd27a']].forEach(([x, v, color]) => {
    r.prop('core:table', x, 0, v);
    r.prop('core:chair', x - 0.85, 0, v, 'in', { data: { color } }); r.prop('core:chair', x + 0.85, 0, v, 'door', { data: { color } });
  });
  r.goods('lamp-paper', k, 2.6, 4.5); r.goods('lamp-paper', 1.55, 2.6, 6.7);
  r.prop('core:vending', n - 0.45, 0, back - 1, 'door', { data: { text: 'HOT COFFEE', color: '#ff7a3d' } });      // the sign means it: here one does help oneself
  r.sign('HELP YOURSELF', 0.03, 2, 7.2, 'in', 0.66, BOARD);
  r.lamps('lamp-warm', [[1, 3], [bar - 1, 5]]);
}

/** By the name over the door. wall: the one at the back, sides: paint, because these are the outer walls of the house as well and an alley may run past them. */
export const ROOMS = {
  LAMPS: { build: lamps, floor: 'herringbone-dark', wall: 'velvet-ink', sides: 'paint-ink', ceiling: 'paint-ink' },
  RECORDS: { build: records, floor: 'parquet', wall: 'velvet-plum', sides: 'paint-plum', ceiling: 'paint-ink' },
  'MODEL TRAINS': { build: trains, floor: 'plank-oak', wall: 'paint-pine', sides: 'paint-pine', ceiling: 'tin-ceiling' },
  BOOKS: { build: books, floor: 'herringbone', wall: 'velvet-teal', sides: 'paint-harbour', ceiling: 'plank-walnut' },
  'SECOND SUN CAFE': { build: cafe, floor: 'floor-diner', wall: 'paint-plum', sides: 'paint-plum', ceiling: 'plank-walnut' },
};

/** Makes the room behind an open shop. The front (row 0) and the counter in its window (row 1) are shops.js's own. */
export function furnish(f, { width, depth, left, room }) {
  const { build, floor, wall, sides, ceiling } = ROOMS[room], r = new Room(f, { width, depth, left }), { last, back } = r;
  for (const u of [0, width - 1]) f.box(u, G, 1, u, G + HEAD - 1, back - 1, f.cell(sides));
  f.box(1, G, back, last, G + HEAD - 1, back, f.cell(wall));
  f.box(1, G + HEAD, 1, last, G + HEAD, back - 1, f.cell(ceiling));
  f.box(1, G - 1, 1, last, G - 1, back - 1, f.cell(floor));
  f.box(1, G, 1, last, G + HEAD - 1, back - 1, 0);
  build(r);
}
