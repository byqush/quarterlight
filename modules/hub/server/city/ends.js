// Where the avenues end. The west one has its canal and the round window, the east one the terrace. The other two ran into a bare wall: now each of them ends at one lit thing
// that one sees from the ring street and wants to walk to, and that has something to do.
//   south  an open-air screen as wide as the street, with benches before it. It shows what people have made (hub:screen, painted by client/voice/boards.js)
//   north  LOOK BACK: a deck under a ring of bulbs, with two telescopes that point down the whole avenue at the coin
import { Frame, SHAPE } from './frame.js';
import { G } from './ground.js';

export const VERSION = 1;

const WIDE = 16, LEFT = 184;                               // columns 184 to 199: the carriageway and a step of the pavement on each side

/** The last metres of a street, raised to the height of the pavement: a small square on which nobody drives. */
function square(f, deep, floor) {
  f.box(1, G - 1, -deep, WIDE - 2, G - 1, 2, f.cell(floor));
  for (const u of [2, WIDE - 3]) f.set(u, G, -deep, f.cell('barrier', SHAPE.POST));
}

function pictures(w, zEnd) {
  const f = new Frame(w, LEFT + WIDE - 1, zEnd - 4, 2), low = G + 3, high = low + 8, steel = f.cell('steel-dark'), post = f.cell('iron', SHAPE.POST);
  square(f, 14, 'terrazzo-night');
  for (const u of [1, 5, 10, 14]) { f.box(u, G, 1, u, low - 1, 1, post); f.box(u, G, 2, u, high, 2, steel); }
  f.box(1, low, 1, WIDE - 2, high, 1, f.cell('hub:bezel'));
  for (const y of [low - 1, high + 1]) f.box(1, y, 0, WIDE - 2, y, 1, f.cell('bulbs-chase'));
  for (const u of [0, WIDE - 1]) { f.box(u, low - 1, 0, u, high + 1, 1, f.cell('enamel-rose')); f.box(u, low - 1, -1, u, high + 1, -1, f.cell('bulbs')); }
  f.prop('hub:screen', WIDE / 2, low + 0.3, 0.98, { scale: 1.65, data: { show: 'worlds', color: '#38d6c4', n: 0 } });
  f.prop('hub:sign', WIDE / 2, high + 2.1, 0.6, { scale: 1.9, data: { text: 'THE OPEN AIR', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff4f7b' } });
  for (const [i, v] of [-5, -7.4].entries()) for (const u of [4.4, 8, 11.6]) f.prop('core:bench', u, G, v, { yaw: Math.PI, data: { color: i ? '#2f6f6d' : '#a5532f' } });
}

function lookBack(w) {
  const f = new Frame(w, LEFT, 11, 0), deck = G + 2, mid = WIDE / 2, oak = f.cell('plank-walnut'), rail = f.cell('grate-brass', SHAPE.PANEL, 0), back = f.cell('grate-brass', SHAPE.PANEL, 2);
  square(f, 6, 'terrazzo-rose');
  f.box(2, G, 3, WIDE - 3, deck, 8, oak);                                                    // the deck, three metres up, over a dark plinth
  f.box(2, G, 3, WIDE - 3, G, 3, f.cell('granite'));
  for (let i = 0; i < 3; i++) { f.box(5, G + i, i, WIDE - 6, G + i, i, f.cell('plank-walnut', SHAPE.STAIRS, 2)); if (i) f.box(5, G, i, WIDE - 6, G + i - 1, i, f.cell('granite')); }
  for (const u of [4, WIDE - 5]) f.box(u, G, 0, u, G, 2, f.cell('granite'));
  for (const [a, b] of [[2, 4], [WIDE - 5, WIDE - 3]]) f.box(a, deck + 1, 3, b, deck + 1, 3, back);
  f.box(2, deck + 1, 8, WIDE - 3, deck + 1, 8, back);
  for (const [u, turn] of [[2, 1], [WIDE - 3, 3]]) f.box(u, deck + 1, 4, u, deck + 1, 7, f.cell('grate-brass', SHAPE.PANEL, turn));
  // the ring: one walks up into it, and from the far end of the avenue it is a small sun that never sets
  const r = 6.4, cy = deck + 5;
  for (let u = 0; u < WIDE; u++) for (let y = G; y <= cy + 7; y++) {
    const d = Math.hypot(u + 0.5 - mid, y + 0.5 - cy);
    if (d >= r - 0.5 && d < r + 0.5 && y > deck) f.set(u, y, 6, f.cell('bulbs-chase'));
    else if (d >= r + 0.5 && d < r + 1.35 && y > deck) f.set(u, y, 6, f.cell('neon-ember'));
  }
  for (const u of [mid - 2.6, mid + 2.6]) f.prop('core:telescope', u, deck + 1, 4.5, { yaw: Math.PI });
  f.prop('core:bench', mid, deck + 1, 7.2);
  f.prop('hub:sign', mid, cy + 6.1, 5.95, { scale: 1.5, data: { text: 'LOOK BACK', look: 'board', color: '#241a38', back: '#ffd27a', frame: '#ff7a3d' } });
}

export function ends(w) {
  pictures(w, w.size[2] - 1);
  lookBack(w);
}
