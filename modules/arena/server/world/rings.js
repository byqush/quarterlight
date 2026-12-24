// The Ring in the west and the Lot in the east. Owner: W15.4.
// The Ring: a stage with ropes under a frame of floodlights, rows of seats on three sides, open towards the yard. The Lot: a fenced field between dead cabinets and containers,
// the same from both ends, with three lamps on its middle line, and a gallery with seats along the side one comes from.
import { MARK, PROP } from '../../shared/ids.js';
import { BOARD_PROP, ROPES } from '../../shared/defs/rings.js';
import { G, PLACE } from '../../shared/plan.js';

export const VERSION = 2;

const RING = { x: 30, z: 74, r: 8 };       // middle cell of the stage and its half size: 17 x 17 cells
/** Where people fight in the Lot, both ends included. The gallery lies west of it. */
export const LOT_FIELD = [117, 41, 147, 103];
const [FX0, FZ0, FX1, FZ1] = LOT_FIELD, MX = (FX0 + FX1) / 2, MZ = (FZ0 + FZ1) / 2;        // 132, 72: the middle cell
const EAST = Math.PI / 2, WEST = -Math.PI / 2;

function ring(w, b) {
  const { x, z, r } = RING, y = G, steel = b('steel-dark'), post = b('steel-dark', 'post'), wood = b('plank-walnut'), floor = b('arena:floor-pit'), bulb = b('arena:line-bulb'), ember = b('arena:line-ember'), teal = b('arena:line-teal');
  const [px0, pz0, px1, pz1] = PLACE.ring;
  w.box(px0, G - 1, pz0, px1, G - 1, pz1, b('asphalt'));
  w.box(px0, G, pz0, px1, G + 13, pz1, 0);
  // the stage: dark skirt with bulbs in it, a rim of steel, the floor with a line for each corner
  w.box(x - r, y, z - r, x + r, y, z + r, steel);
  for (let i = -r + 2; i <= r - 2; i += 4) for (const s of [-r, r]) { w.set(x + i, y, z + s, b('bulbs')); w.set(x + s, y, z + i, b('bulbs')); }
  w.box(x - r + 1, y, z - r + 1, x + r - 1, y, z + r - 1, floor);
  for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const d = Math.hypot(a, c); if (d > 2.6 && d < 3.8) w.set(x + a, y, z + c, bulb); }
  w.box(x - 2, y, z + r - 2, x + 2, y, z + r - 2, ember); w.box(x - 2, y, z - r + 2, x + 2, y, z - r + 2, teal);
  // four masts and a frame of floodlights over it
  const m = r + 2, top = G + 11, lamp = b('lamp-sodium');
  for (const a of [-m, m]) for (const c of [-m, m]) { w.set(x + a, G, z + c, b('hazard')); w.box(x + a, G + 1, z + c, x + a, top - 1, z + c, post); w.set(x + a, top, z + c, steel); }
  for (const s of [-m, m]) { w.box(x - m + 1, top, z + s, x + m - 1, top, z + s, b('grate')); w.box(x + s, top, z - m + 1, x + s, top, z + m - 1, b('grate')); }
  for (const s of [-m + 1, m - 1]) for (const i of [-5, 0, 5]) { for (const [a, c] of [[i, s], [s, i]]) { w.set(x + a, top - 1, z + c, post); w.set(x + a, top - 2, z + c, lamp); } }
  // seats: three steps on three sides
  const step = (x0, z0, x1, z1, h) => { w.box(x0, G, z0, x1, G + h - 1, z1, b('plate-ash')); w.box(x0, G + h - 1, z0, x1, G + h - 1, z1, wood); };
  for (let i = 0; i < 3; i++) {
    const near = r + 4 + i * 2, far = near + 1;
    step(x - far, z - r - 1, x - near, z + r + 1, i + 1);
    step(x - r - 1, z - far, x + r + 1, z - near, i + 1);
    step(x - r - 1, z + near, x + r + 1, z + far, i + 1);
    for (const o of [-6, -2, 2, 6]) {
      const color = i === 1 ? '#2c6b68' : '#a5532f', at = near + 1.1;
      w.prop('core:bench', x + o + 0.5, G + i + 1, z - at + 0.4, { data: { color } });
      w.prop('core:bench', x + o + 0.5, G + i + 1, z + at + 0.6, { yaw: Math.PI, data: { color } });
      if (i < 2 || Math.abs(o) > 5) w.prop('core:bench', x - at + 0.4, G + i + 1, z + o + 0.5, { yaw: EAST, data: { color } });
    }
  }
  w.prop(ROPES, x + 0.5, y + 1, z + 0.5);
  w.prop(BOARD_PROP, x - r - 9 + 0.6, G + 3, z + 0.5, { yaw: EAST, data: { place: 'ring' } });
  w.mark(MARK.ring, x + 0.5, y + 1, z + 0.5);
  w.mark(MARK.ringSpot, x + 0.5, y + 1, z + 5.5, { yaw: 0 }); w.mark(MARK.ringSpot, x + 0.5, y + 1, z - 4.5, { yaw: Math.PI });
  w.mark(MARK.ringOut, x + r + 6.5, G, z + 0.5, { yaw: EAST }); w.mark(MARK.ringCorner, x + r + 5.5, G, z + 3.5);
  w.prop(PROP.corner, x + r + 5.5, G, z + 3.5, { yaw: EAST, data: { place: 'ring' } });
  for (const c of [-9, 10]) w.prop('core:lamp-globe', x + r + 7, G, z + c);
}

/** Everything in the field stands there twice, turned half round the middle: neither side has the better end. */
function field(w, b) {
  const twice = (x0, y0, z0, x1, y1, z1, c, d = c) => { w.box(x0, y0, z0, x1, y1, z1, c); w.box(2 * MX - x1, y0, 2 * MZ - z1, 2 * MX - x0, y1, 2 * MZ - z0, d); };
  const steel = b('steel-dark'), ink = b('enamel-ink');
  const container = (x, z, dx, dz, look) => {
    twice(x, G, z, x + dx, G + 2, z + dz, b(look));
    for (const e of [0, 1]) twice(x + (dx > dz ? e * dx : 0), G, z + (dz > dx ? e * dz : 0), x + (dx > dz ? e * dx : dx), G + 2, z + (dz > dx ? e * dz : dz), steel);
  };
  /** A row of dead cabinets along x: two metres high, a screen in every one, some still lit, bulbs on none. */
  const cabinets = (x, z, n, face) => {
    for (let i = 0; i < n; i++) {
      const body = b(['enamel-rust', 'enamel-ink', 'enamel-pine', 'enamel-plum'][(i + x) % 4]), glass = b(['screen-amber', 'screen-off', 'screen-static', 'screen-off', 'screen-rose'][(i * 2 + z) % 5]);
      twice(x + i, G, z, x + i, G, z + 1, body); twice(x + i, G + 1, z + (face ? 1 : 0), x + i, G + 1, z + (face ? 1 : 0), glass); twice(x + i, G + 1, z + (face ? 0 : 1), x + i, G + 1, z + (face ? 0 : 1), body);
      twice(x + i, G + 2, z, x + i, G + 2, z + 1, ink);
    }
  };
  const bale = (x, z, name, h = 2, l = 2) => twice(x, G, z, x + l - 1, G + h - 1, z + 1, b(`arena:bale-${name}`));

  w.box(FX0, G - 1, FZ0, FX1, G - 1, FZ1, b('arena:floor-pit'));
  // ends in the colour of their side
  twice(FX0, G - 1, FZ1 - 6, FX1, G - 1, FZ1 - 6, b('arena:line-ember'), b('arena:line-teal'));
  for (let x = FX0 + 2; x <= FX1 - 2; x += 4) twice(x, G - 1, FZ1 - 4, x, G - 1, FZ1 - 1, b('arena:line-ember'), b('arena:line-teal'));
  w.box(FX0, G - 1, MZ, FX1, G - 1, MZ, b('arena:line-bulb'));
  // the hill in the middle, one step high
  for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) { const d = Math.hypot(x, z); if (d < 5.3) w.set(MX + x, G, MZ + z, d > 4.3 ? b('hazard') : b('tread')); }
  cabinets(120, 78, 5, true); cabinets(139, 83, 5, false);
  container(134, 77, 7, 2, 'corrugated-teal');
  container(143, 88, 2, 7, 'corrugated-rust');
  container(118, 84, 2, 7, 'corrugated-red');
  bale(126, 82, 'rust', 2, 3); bale(127, 82, 'red', 3, 1); bale(124, 90, 'ink', 1, 2); bale(139, 91, 'cream', 1, 2); bale(138, 93, 'rust', 2, 2);
  // a low wall before each end, so that nobody is shot at the moment they arrive
  bale(126, 95, 'ink', 2, 4); bale(135, 95, 'ink', 2, 4); bale(130, 95, 'rust', 1, 5);
}

function lot(w, b) {
  const [x0, z0, x1, z1] = PLACE.lot, steel = b('steel-dark'), wall = b('corrugated-rust'), rail = b('steel-dark', 'post');
  w.box(x0, G - 1, z0, x1, G - 1, z1, b('asphalt'));
  w.box(x0, G, z0, x1, G + 13, z1, 0);
  field(w, b);
  // the fence: low where the seats are, high towards the heaps
  w.box(FX0 - 1, G, z0, FX0 - 1, G + 2, z1, wall);
  w.box(FX1 + 1, G, z0, FX1 + 1, G + 4, z1, wall);
  for (const z of [z0, z1]) w.box(FX0 - 1, G, z, FX1 + 1, G + 4, z, wall);
  for (const z of [z0, z1]) w.box(FX0 - 1, G + 5, z, FX1 + 1, G + 5, z, b(z === z1 ? 'neon-ember' : 'neon-teal', 'slab'));
  for (let z = z0; z <= z1; z += 8) { w.box(FX0 - 1, G, z, FX0 - 1, G + 2, z, steel); w.box(FX1 + 1, G, z, FX1 + 1, G + 4, z, steel); }
  // floodlights along both sides
  for (const z of [46, 59, 85, 98]) { w.box(FX1 + 1, G + 5, z, FX1 + 1, G + 7, z, rail); w.box(FX1, G + 8, z, FX1 + 1, G + 8, z, b('lamp-sodium')); }
  for (const z of [46, 55, 89, 98]) { w.box(FX0 - 1, G + 3, z, FX0 - 1, G + 7, z, rail); w.box(FX0 - 1, G + 8, z, FX0, G + 8, z, b('lamp-sodium')); }
  // the gallery along the west, over the way in
  const a = 58, c = 86, deck = G + 2;
  w.box(x0, G, a, FX0 - 2, deck - 1, c, b('corrugated-teal'));
  w.box(x0, deck, a, FX0 - 2, deck, c, b('deck'));
  for (let z = a; z <= c; z += 7) w.box(x0, G, z, x0, deck, z, steel);
  w.box(x0, deck, a, x0, deck, c, b('hazard'));
  for (let i = 0; i < 6; i++) {                                              // stairs at both ends, half a metre a step
    const y = deck + 0.5 - i * 0.5, whole = Math.floor(y), cell = y % 1 ? b('tread', 'slab') : null;
    for (const z of [c + 1 + i, a - 1 - i]) { w.box(x0 + 1, G, z, x0 + 4, Math.max(G, whole - 1), z, b('plate-ash')); if (cell) w.box(x0 + 1, whole, z, x0 + 4, whole, z, cell); else w.box(x0 + 1, whole - 1, z, x0 + 4, whole - 1, z, b('tread')); }
  }
  for (let z = a + 1; z < c; z += 2) { w.prop('core:fence', x0 + 0.3, deck + 1, z + 0.5, { yaw: EAST }); w.prop('core:fence', FX0 - 1.3, deck + 1, z + 0.5, { yaw: EAST }); }
  for (let z = a + 3; z < c - 1; z += 4) w.prop('core:bench', x0 + 1.3, deck + 1, z + 0.5, { yaw: EAST, data: { color: '#2c6b68' } });
  w.prop('core:neon', x0 - 0.02, G + 0.9, 76.5, { yaw: WEST, scale: 1.5, data: { text: 'THE LOT', color: '#38d6c4', border: true } });
  for (const z of [70.5, 88]) w.prop('core:lamp-globe', x0 - 1.6, G, z);

  w.prop(BOARD_PROP, FX1 + 1.4, G + 5, MZ + 0.5, { yaw: WEST, scale: 1.25, data: { place: 'lot' } });
  [MZ + 18, MZ, MZ - 18].forEach((z, n) => { const y = n === 1 ? G + 1 : G; w.mark(MARK.lotLamp, MX + 0.5, y, z + 0.5); w.prop(PROP.lamp, MX + 0.5, y, z + 0.5, { data: { n } }); });
  w.mark(MARK.lot, MX + 0.5, G + 1, MZ + 0.5);
  for (let i = 0; i < 8; i++) { const ember = i < 4; w.mark(MARK.lotSpot, MX + 0.5 + [-1.5, 1.5, -5.5, 5.5][i % 4] * (ember ? 1 : -1), G, ember ? FZ1 - 2.5 : FZ0 + 3.5, { yaw: ember ? 0 : Math.PI, side: ember ? 'ember' : 'teal' }); }
  w.mark(MARK.lotOut, x0 - 2.5, G, 84.5, { yaw: WEST }); w.mark(MARK.lotCorner, x0 - 0.7, G, 80.5);
  w.prop(PROP.corner, x0 - 0.7, G, 80.5, { yaw: WEST, data: { place: 'lot' } });
}

export function build(w, b) { ring(w, b); lot(w, b); }
