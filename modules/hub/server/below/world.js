// Underglass: the machine below the city as a world of its own, one shaft with two floors. Below, pistons lift whoever stands on them; above, five wheels climb around the
// spine like a winding stair; on top is the lever. Whoever falls lands on the floor of the same storey. Unlisted: one gets there through the hatch below the Glass. Owner: W12.5.
import { SHAPE } from '../../../../shared/cells.js';
import { PISTON, PITCH } from '../../shared/defs/below.js';
import { SLUG } from '../../shared/ids.js';
import { smooth } from '../city/coinway.js';
import { drop } from './places.js';

const LO = 44, HI = 83, C = 64;            // the shaft, and its middle
const ONE = 9, TWO = 18, TOP = 27;         // where feet stand: pistons, wheels, lever
const ROOF = 42;
const LIFT = 1.5, HEAD = PISTON.high * LIFT;           // size of a carrying piston, and how high its head is above the rod
const LOW = (PISTON.rest - PISTON.stroke) * LIFT + HEAD, MID = PISTON.rest * LIFT + HEAD;

/** Wheels: angle around the spine in degrees, where feet stand on it, turns in radians a second. */
const WHEELS = [[-20, 19.1, 0.34, '#d9a552'], [35, 20.2, -0.42, '#c8743f'], [90, 21.3, 0.5, '#d9a552'], [145, 22.4, -0.42, '#c8743f'], [200, 23.5, 0.38, '#d9a552']];

export const underglass = {
  id: 'hub:underglass', title: 'Underglass', version: 3, size: [4, 3, 4], hidden: true,
  blurb: 'The machine below the city. Somebody has to oil it.',
  system: { slug: SLUG.below, name: 'Underglass', visibility: 'unlisted' },
  env: { time: 0.5, zenith: '#05060c', horizon: '#120d14', ground: '#040406', sun: '#7f8fc0', sunPower: 0.2, fog: '#0c0a10', fogDensity: 0.004, ambient: 0.3, stars: 0, clouds: 0, wind: [0, 0] },
  rules: { build: 'none', maxPlayers: 30 },
  generate(w) {
    const b = (id, shape = 0, rot = 0, flip = false) => w.block(id.includes(':') ? id : `core:${id}`, shape, rot, flip);
    shaft(w, b);
    pistons(w, b);
    wheels(w, b);
    deck(w, b);
    wayDown(w, b);
    w.spawn(79, ONE + 0.05, 77, Math.PI / 2);
  },
};

const carrier = (w, x, z, feet, offset = 0, beat = 5) => w.prop('hub:piston', x, feet - (feet % 1 ? MID : LOW) + 0.02, z, { scale: LIFT, data: { beat, offset, color: '#c8743f', carry: true } });
const text = (w, x, y, z, yaw, words, color = '#ffd27a') => w.prop('hub:sign', x, y, z, { yaw, data: { text: words, look: 'neon', color, back: '#1b1430', frame: '#ff7a3d' } });

function shaft(w, b) {
  const steel = b('steel-dark'), seam = b('machine-panel'), brass = b('grate-brass'), awake = [b('machine-vent'), b('screen-amber'), b('circuit-ink')], amber = b('neon-amber', SHAPE.POST), teal = b('neon-teal', SHAPE.POST);
  w.box(LO - 2, 0, LO - 2, HI + 2, ROOF + 2, HI + 2, steel);
  for (let y = ONE; y <= ROOF; y++) for (let i = LO; i <= HI; i++) {
    const bay = Math.floor((i - LO) / 4), first = (i - LO) % 4 === 0, row = Math.floor((y - ONE) / 9);
    [[i, LO - 1], [i, HI + 1], [LO - 1, i], [HI + 1, i]].forEach(([x, z], side) => {
      const lit = !first && (bay * 3 + row * 5 + side * 2) % 9 === 0 && (y - ONE) % 9 > 3 && (y - ONE) % 9 < 6;
      w.set(x, y, z, (y - ONE) % 9 === 8 ? brass : lit ? awake[(bay + row + side) % 3] : first ? seam : steel);
    });
  }
  w.box(LO, ONE, LO, HI, ROOF, HI, 0);
  w.box(LO, ONE - 1, LO, HI, ONE - 1, HI, b('tread'));
  // the floor between the storeys: plates with a grating around the spine, so that one hears and sees the other half
  w.box(LO, TWO - 1, LO, HI, TWO - 1, HI, steel);
  w.box(LO + 2, TWO - 1, LO + 2, HI - 2, TWO - 1, HI - 2, b('grate'));
  // the spine
  for (let y = ONE; y < TOP - 1; y++) w.cylinder(C, y, C, y % 6 < 2 ? 3.6 : 3, 1, y % 6 < 2 ? b(y % 12 < 6 ? 'machine-core' : 'machine-coil') : steel);
  // tubes in the corners and lamps under both ceilings
  for (const [x, z, c] of [[LO, LO, teal], [HI, LO, amber], [LO, HI, amber], [HI, HI, teal]]) w.box(x, ONE, z, x, ROOF, z, c);
  for (let i = LO + 5; i < HI; i += 10) for (let k = LO + 5; k < HI; k += 10) { w.set(i, TWO - 2, k, b((i + k) % 20 < 10 ? 'lamp-cool' : 'lamp-warm', SHAPE.SLAB, 0, true)); w.set(i, ROOF, k, b('lamp-warm', SHAPE.SLAB, 0, true)); }
  // idle wheels high up and along the walls: the machine goes on far beyond the reach of anybody
  for (const [x, y, z, yaw, teeth, speed] of [[LO + 0.7, 30, 58, Math.PI / 2, 26, 0.1], [HI + 0.3, 31, 72, Math.PI / 2, 20, -0.14], [55, 30, LO + 0.7, 0, 18, 0.16], [74, 29, HI + 0.3, 0, 24, -0.12], [LO + 0.7, 9.4, 70, Math.PI / 2, 9, 0.3]]) w.prop('hub:gear', x, y, z, { yaw, scale: teeth / 10, data: { teeth, speed, color: '#8d93a3', upright: true } });
  for (const [x, z, teeth, speed, offset] of [[C, C, 30, 0.1, 0], [48, 75, 14, -0.2143, 0.1]]) w.prop('hub:gear', x, 37, z, { scale: teeth / 10, data: { teeth, speed, color: '#d9a552', offset } });
}

/** A ledge of brass gratings: x0, z0, x1, z1, where feet stand, with posts down to the floor. */
function ledge(w, b, x0, z0, x1, z1, feet, floor = ONE) {
  w.box(x0, feet - 1, z0, x1, feet - 1, z1, b('grate-brass'));
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) w.box(x, floor, z, x, feet - 2, z, b('iron', SHAPE.POST));
}

function pistons(w, b) {
  const hazard = b('hazard'), arrow = b('neon-ember');
  w.prop('core:portal', 82.6, ONE, 77, { yaw: -Math.PI / 2, data: { world: SLUG.city, accent: '#ffd27a' } });
  text(w, 71, ONE + 4.4, 74.2, Math.PI / 2, 'TO THE LEVER');
  for (let x = 75; x > 68; x -= 2) w.box(x, ONE - 1, 76, x, ONE - 1, 77, arrow);
  // the first one lifts from the floor to the first ledge
  w.box(64, ONE - 1, 75, 67, ONE - 1, 78, hazard); w.box(65, 1, 76, 66, ONE - 1, 77, 0);
  carrier(w, 66, 77, ONE);
  ledge(w, b, 51, 74, 64, 79, 12);
  drop(w, 16, 60.5, 12, 78.6);
  // two that go up and down in turns, over open air
  w.box(52, ONE, 65, 56, ONE, 74, 0);
  carrier(w, 54, 71.6, 12.3, 0); carrier(w, 54, 67.6, 12.3, 0.5);
  for (const z of [71, 67]) w.box(52, ONE - 1, z - 1, 55, ONE - 1, z + 2, hazard);
  w.box(53, 1, 71, 54, ONE - 1, 72, 0); w.box(53, 1, 67, 54, ONE - 1, 68, 0);
  ledge(w, b, 50, 58, 58, 65, 12);
  // the third to the second ledge, the fourth through the ceiling
  w.box(53, 2, 56, 54, 11, 57, 0); w.box(52, ONE - 1, 55, 55, ONE - 1, 58, hazard); w.box(53, ONE - 1, 56, 54, ONE - 1, 57, 0);
  carrier(w, 54, 57, 12);
  ledge(w, b, 50, 47, 70, 55, 15);
  w.box(53, 14, 56, 54, 14, 57, 0);
  carrier(w, 72, 51, 15);
  w.box(62, TWO - 1, 46, 72, TWO - 1, 56, 0);                                  // open above the ledge, so that one sees where it goes
  w.box(71, ONE - 1, 50, 72, ONE - 1, 51, hazard);
  for (let x = 62; x <= 72; x++) for (const z of [45, 57]) w.set(x, TWO, z, b('glass', SHAPE.PANEL, z < 50 ? 2 : 0));
  for (let z = 46; z <= 56; z++) w.set(61, TWO, z, b('glass', SHAPE.PANEL, 3));
  w.box(56, 14, 51, 60, 14, 51, arrow); w.box(66, 14, 51, 68, 14, 51, arrow);
}

function wheels(w, b) {
  WHEELS.forEach(([deg, feet, speed, color], i) => {
    const a = deg * Math.PI / 180, x = C + Math.cos(a) * 13, z = C + Math.sin(a) * 13;
    w.prop('hub:gear', x, feet - 0.4, z, { scale: 1.6, data: { teeth: 16, speed, color, carry: true, offset: i * 0.3 } });
    w.box(Math.floor(x), TWO, Math.floor(z), Math.floor(x), Math.floor(feet) - 2, Math.floor(z), b('steel-dark'));       // its axle
    w.box(Math.floor(x) - 1, TWO - 1, Math.floor(z) - 1, Math.floor(x) + 1, TWO - 1, Math.floor(z) + 1, b('brass'));
  });
  for (let z = 48; z <= 53; z += 2) w.box(75, TWO - 1, z, 77, TWO - 1, z, b('neon-ember'));
  text(w, 80, TWO + 4.2, 50, -Math.PI / 2 - 0.6, 'ROUND AND UP');
  ledge(w, b, 58, 51, 60, 56, 24, TWO);
  // the last lift
  carrier(w, 62, 55, 24);
  w.box(61, TWO - 1, 54, 62, TWO - 1, 55, b('hazard'));
}

function deck(w, b) {
  const brass = b('brass'), rail = SHAPE.PANEL;
  w.cylinder(C, TOP - 1, C, 8, 1, b('tread-brass')); w.cylinder(C, TOP - 2, C, 5, 1, b('steel-dark'));
  w.box(60, TOP - 1, 53, 63, TOP - 1, 55, 0);
  w.cylinder(C, TOP - 1, C, 3, 1, brass);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; w.set(Math.floor(C + Math.cos(a) * 6), TOP - 1, Math.floor(C + Math.sin(a) * 6), b('lamp-warm')); }
  for (let z = C - 9; z <= C + 8; z++) for (let x = C - 9; x <= C + 8; x++) {              // a sheet of glass wherever the deck ends, except at the lift and at the chute
    if (!w.get(x, TOP - 1, z) || (z < 58 && x > 59 && x < 65) || (x > 69 && Math.abs(z + 0.5 - C) < 1.6)) continue;
    const open = [[0, -1, 0], [-1, 0, 1], [0, 1, 2], [1, 0, 3]].filter(([dx, dz]) => !w.get(x + dx, TOP - 1, z + dz));
    if (open.length) w.set(x, TOP, z, b('glass', open.length > 1 ? SHAPE.POST : rail, open[0][2]));
  }
  w.prop('hub:lever', C, TOP, C, { yaw: 0 });
  w.mark('lever', C, TOP, C);
  drop(w, 33, C, TOP, C + 2.4);
  w.prop('core:portal', C, TOP, C + 6.4, { yaw: Math.PI, data: { world: SLUG.city, accent: '#ff7a3d' } });
}

/** The quick way back to the start: a chute from the deck, over two wheels, along the wall, through the floor. */
function wayDown(w, b) {
  w.box(70, TOP - 1, C - 1, 72, TOP - 1, C, b('conveyor', 0, 1));
  w.box(LO + 8, TWO - 1, 80, HI, TWO - 1, HI, 0); w.box(80, TWO - 1, 77, HI, TWO - 1, HI, 0);
  w.box(LO + 8, TWO - 2, 80, HI, TWO - 2, HI, 0); w.box(80, TWO - 2, 77, HI, TWO - 2, HI, 0);
  const points = smooth([[73.15, 26.82, 64], [76.5, 26.2, 64.3], [80.5, 24.6, 66], [82.3, 23.2, 70], [82.3, 21.3, 75], [81, 19.4, 80], [77, 17.6, 82.2], [70, 14.8, 82.4], [62, 12, 82.4], [55, 10.3, 82.3], [50, 9.9, 81.8]]);
  w.mark('coinway', 71.5, TOP, C, { id: 'spill', name: 'The Spill', points, posts: [] });
}

export const REACH_OF_LIFT = [LOW, LOW + PISTON.stroke * 2 * LIFT], RIM = PITCH * 1.6;       // for the tests: how far a lift goes, the size of a carrying wheel
