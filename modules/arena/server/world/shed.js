// The tool shed with the rack, and the court with the dummies. Owner: W15.2.
// The shed stands in the west and opens to the yard; what hangs in it can be tried on two dummies in front of the door. The court lies in the east: a ring of
// dummies for the hand, two that strike back (each in the middle of an ember square, as far as it reaches), and two high up for whoever throws.
import { PROP } from '../../shared/ids.js';
import { G, PLACE } from '../../shared/plan.js';

export const VERSION = 3;

const EAST = Math.PI / 2, WEST = -Math.PI / 2;      // things look along +z at yaw 0

/** An empty square on the floor, r cells from its middle. */
function square(w, x, z, r, c) {
  w.box(x - r, G - 1, z - r, x + r, G - 1, z - r, c); w.box(x - r, G - 1, z + r, x + r, G - 1, z + r, c);
  w.box(x - r, G - 1, z - r, x - r, G - 1, z + r, c); w.box(x + r, G - 1, z - r, x + r, G - 1, z + r, c);
}

function shed(w, b) {
  const [x0, z0, x1, z1] = PLACE.shed, a = x0 + 12, e = x1 - 8, n = z0 + 7, s = z1 - 7, mid = (n + s + 1) / 2;
  const wall = b('corrugated-teal'), roof = b('corrugated-rust'), post = b('steel-dark'), beam = b('plank-walnut'), line = b('arena:line-bulb');
  w.box(a, G - 1, n, e, G - 1, s, b('deck'));
  w.box(e + 1, G - 1, n, x1, G - 1, s, b('arena:floor-pit'));
  w.box(a, G, n, a, G + 6, s, wall);                                   // the back, and two sides that end before the door
  for (const z of [n, s]) { w.box(a, G, z, e - 3, G + 6, z, wall); w.box(e, G, z, e, G + 7, z, post); w.box(e - 2, G, z, e - 1, G, z, b('arena:bale-ink')); }
  for (let x = a - 1; x <= e + 2; x++) { const up = G + 7 + Math.floor((x - a) / 6); w.box(x, up, n - 1, x, up, s + 1, roof); if (x < e) for (const z of [n, s]) w.box(x, G + 7, z, x, Math.max(G + 7, up - 1), z, wall); }
  w.box(e, G + 8, n, e, G + 9, s, beam);                               // the beam over the door, high enough for the longest arm
  for (let x = a + 5; x < e; x += 6) w.box(x, G + 6, n + 1, x, G + 6, s - 1, beam);
  for (const z of [mid - 5, mid + 4]) { w.set(a + 5, G + 5, Math.floor(z), b('lamp-sodium')); w.set(a + 11, G + 5, Math.floor(z), b('lamp-warm')); }
  // Two lines lead from the door to the rack
  for (const z of [Math.floor(mid) - 3, Math.floor(mid) + 2]) w.box(a + 3, G - 1, z, x1, G - 1, z, line);
  w.prop(PROP.rack, a + 1.7, G, mid, { yaw: EAST, scale: 1.35 });
  // What did not find a hook: bales along the walls, a bench of planks
  for (const [x, z, h, look] of [[a + 1, n + 1, 3, 'rust'], [a + 3, n + 1, 2, 'cream'], [a + 1, s - 2, 2, 'teal'], [a + 3, s - 2, 1, 'red'], [a + 9, n + 1, 1, 'ink']]) w.box(x, G, z, x + 1, G + h - 1, z + 1, b(`arena:bale-${look}`));
  w.box(a + 8, G, s - 1, a + 13, G, s - 1, b('plank-oak'));
  w.prop(PROP.sign, e + 1.5, G + 10, mid, { yaw: EAST, scale: 1.5, data: { title: 'THE SHED', text: 'Take what suits you. It costs nothing.', color: '#ffd27a', arrow: 'down' } });
  for (const z of [mid - 5, mid + 5]) w.prop(PROP.dummy, e + 4, G, z, { yaw: EAST });
}

function court(w, b) {
  const [x0, z0, x1, z1] = PLACE.court, mid = (z0 + z1 + 1) / 2, bale = ['ink', 'rust', 'ink', 'teal', 'ink', 'red'].map(n => b(`arena:bale-${n}`)), line = b('arena:line-bulb'), ember = b('arena:line-ember');
  w.box(x0, G - 1, z0, x1, G - 1, z1, b('arena:floor-pit'));
  for (let x = x0; x <= x1; x += 2) for (const z of [z0, z1 - 1]) w.box(x, G, z, Math.min(x + 1, x1), G, z + 1, bale[(x >> 1) % 6]);
  for (let z = z0; z <= z1; z += 2) { w.box(x1 - 1, G, z, x1, G + 1, Math.min(z + 1, z1), bale[(z >> 1) % 6]); if (Math.abs(z + 1 - mid) > 5) w.box(x0, G, z, x0 + 1, G, Math.min(z + 1, z1), bale[(z + 2 >> 1) % 6]); }
  w.box(x0 + 2, G - 1, z0 + 2, x0 + 2, G - 1, z1 - 2, line);
  // Two that strike, on an ember square: inside of it their pole reaches you
  for (const z of [116, 128]) { square(w, 124, z, 3, ember); w.prop(PROP.dummy, 124.5, G, z + 0.5, { yaw: WEST, data: { hits: 'strikes' } }); }
  for (const z of [115, 119, 125, 129]) w.prop(PROP.dummy, 134.5, G, z + 0.5, { yaw: WEST });
  // Two on a heap, for whoever throws; the line says from where it is an honest shot
  for (const z of [118, 126]) { w.box(142, G, z - 1, 144, G + 2, z + 1, b('arena:bale-rust')); w.box(142, G + 3, z - 1, 144, G + 3, z + 1, b('plank-oak', 'slab')); w.prop(PROP.dummy, 143.5, G + 3.5, z + 0.5, { yaw: WEST }); }
  const steel = b('steel-dark', 'post'), flood = b('arena:flood');
  for (const [x, z] of [[x0 + 14, z0], [x0 + 14, z1], [x1 - 4, z0], [x1 - 4, z1]]) { w.box(x, G, z, x, G + 6, z, steel); w.box(x - 1, G + 7, z, x + 1, G + 7, z, flood); }
  w.prop(PROP.rack, x0 + 7, G, z0 + 2.7, {});
  w.prop(PROP.sign, x0 + 4.5, G, z1 - 4.5, { yaw: WEST, scale: 1.4, data: { title: 'THE COURT', text: 'Hit them. They get up again.', color: '#ffd27a', arrow: 'none' } });
}

export function build(w, b) {
  shed(w, b);
  court(w, b);
}
