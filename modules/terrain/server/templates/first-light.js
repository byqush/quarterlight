// The dark city: nine streets of sleeping lamps around a great clock, inside a broken wall, on a rock in black water.
//
// Marks that stay on the server (their names start with "_"):
//   _lamp   x, y, z of the lamp. data { s: street, i: place in the street, whole: false when the line to the next lamp is broken, panes: [x, y, z, ...] windows that wake with it }
//   _clock  data { steps: [[x, y, z, kind, ...], ...] } what lights up at the finale, from the ground to the top. kind 0: a face, 1: a window, 2: a lamp of the square
//   _rest   data { panes } windows no lamp is near to: they wake at the finale
// Marks for everybody: `clock`, where the city is put to sleep.
import { SHAPE } from '../../../../shared/cells.js';
import { FIRST_LIGHT, TEMPLATE } from '../../shared/ids.js';
import { STREETS } from '../../shared/first-light.js';

const C = 128, SIDE = 256, G = 24;                     // the middle, the width, and the height at which feet stand in the south
const WALL = 109, WATER = 15;                          // radius of the city wall, the first dry height above the water
const CANAL = [66, 74], CANAL_WATER = G - 5;
const DECK = { y: G + 14, z0: 162, z1: 166, x0: 43, x1: 213, gap: [125, 131] };
const { SLAB, POST, STAIRS, PLATE } = SHAPE;

const FREE = 0, ROAD = 1, PAVE = 2, SQUARE = 3, CUT = 4, HOUSE = 5, KEEP = 6;

/** road, pave: cells on each side of the middle line. breaks: how far along the street, in cells, the line of lamps is broken. */
const PLAN = [
  { points: [[128, 230], [128, 158]], road: 4, pave: 2, up: 4, every: 10, breaks: [] },
  { points: [[136, 200], [176, 200], [176, 176], [204, 176], [204, 137]], road: 2, pave: 1, up: 3, every: 10, breaks: [66] },
  { points: [[158, 128], [230, 128]], road: 4, pave: 2, up: 4, every: 10, breaks: [22, 50] },
  { points: [[204, 119], [204, 78], [172, 78], [172, 52], [136, 52]], road: 2, pave: 1, up: 3, every: 10, breaks: [40, 92] },
  { points: [[128, 98], [128, 26]], road: 4, pave: 2, up: 4, every: 10, breaks: [20, 48] },
  { points: [[120, 76], [88, 76], [88, 48], [52, 48], [52, 119]], road: 2, pave: 1, up: 3, every: 10, breaks: [50, 110] },
  { points: [[98, 128], [26, 128]], road: 4, pave: 2, up: 4, every: 10, breaks: [28, 52] },
  { points: [[52, 137], [52, 184], [90, 184], [90, 208], [120, 208]], road: 2, pave: 1, up: 3, every: 10, breaks: [74] },
  { points: [[48, 164], [208, 164]], road: 1, pave: 0, up: 3, every: 11, breaks: [80] },
];

/** Metres above G: the north of the city stands on two terraces, and the ways up are half steps. */
function rise(z) {
  if (z >= 92) return 0;
  if (z >= 84) return (92 - z) / 2;
  if (z >= 68) return 4;
  if (z >= 60) return 4 + (68 - z) / 2;
  return 8;
}
const feet = z => G + rise(z);

const STONES = [
  { wall: 'brick-soot', trim: 'stone-brick-dark', roof: 'roof-slate' }, { wall: 'brick-brown', trim: 'kerb', roof: 'roof-slate' }, { wall: 'plaster-dusk', trim: 'stone-brick-dark', roof: 'roof-plum' },
  { wall: 'stone-brick-dark', trim: 'concrete-warm', roof: 'roof-slate' }, { wall: 'brick-red', trim: 'kerb', roof: 'roof-clay' }, { wall: 'plaster-grey', trim: 'concrete-dark', roof: 'roof-slate' },
  { wall: 'brick-ink', trim: 'brass', roof: 'roof-teal' }, { wall: 'plaster-ochre', trim: 'plank-walnut', roof: 'roof-clay' },
];

class City {
  constructor(w) {
    this.w = w;
    this.random = w.rng;
    this.kind = new Uint8Array(SIDE * SIDE);
    this.panes = [];                                   // sleeping windows: [x, y, z]
    this.lamps = [];
    this.b = (name, ...how) => w.block(`core:${name}`, ...how);
    this.asleep = w.block('terrain:lamp-asleep', POST);
  }
  at(x, z) { return x < 0 || z < 0 || x >= SIDE || z >= SIDE ? KEEP : this.kind[x + z * SIDE]; }
  take(x0, z0, x1, z1, kind, over = 0) {
    for (let z = Math.max(0, z0); z <= Math.min(SIDE - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(SIDE - 1, x1); x++) { const i = x + z * SIDE; if (this.kind[i] <= over || kind === ROAD) this.kind[i] = kind; }
  }
  free(x0, z0, x1, z1) {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (this.at(x, z) !== FREE || Math.hypot(x - C, z - C) > WALL - 4) return false;
    return true;
  }
}

// ── the ground ────────────────────────────────────────────────────────────
function plan(city) {
  city.take(CANAL[0], 0, CANAL[1], SIDE - 1, CUT);
  city.take(100, 100, 156, 156, SQUARE, SQUARE);
  // what the Overhead needs: its own strip, and room for the two stairs
  city.take(DECK.x0, DECK.z0 - 1, DECK.x1, DECK.z1 + 1, KEEP);
  city.take(43, 160, 47, 184, KEEP); city.take(209, 144, 213, 168, KEEP);
  PLAN.forEach((s, n) => {
    if (n === 8) return;
    for (const [wide, kind] of [[s.road + s.pave, PAVE], [s.road, ROAD]]) for (let i = 0; i + 1 < s.points.length; i++) {
      const [ax, az] = s.points[i], [bx, bz] = s.points[i + 1];
      const x0 = Math.min(ax, bx) - wide, x1 = Math.max(ax, bx) + wide, z0 = Math.min(az, bz) - wide, z1 = Math.max(az, bz) + wide;
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const k = city.at(x, z); if (k === SQUARE || (kind === PAVE && k === ROAD)) continue; if (x >= 0 && z >= 0 && x < SIDE && z < SIDE) city.kind[x + z * SIDE] = kind; }
    }
  });
}

function ground(city) {
  const { w, b, random } = city, slate = b('slate'), rock = b('basalt'), water = b('water');
  const top = { [ROAD]: ['cobble-dark', 'cobble-dark', 'cobble-dark', 'cobble'], [PAVE]: ['paving-dark', 'paving-dark', 'paving'], [SQUARE]: ['flagstone', 'paving-dark', 'flagstone'], [FREE]: ['dirt', 'gravel', 'grass-dusk', 'moss'], [HOUSE]: ['concrete-dark'], [KEEP]: ['gravel', 'grass-dusk'] };
  for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
    const d = Math.hypot(x - C, z - C), kind = city.at(x, z), n = w.noise.noise2(x / 9, z / 9);
    if (d > WALL + 2 + n * 2) {                                                          // the rock falls into the sea
      const h = Math.floor(G + rise(z) * Math.max(0, 1 - (d - WALL) / 12) - (d - WALL - 2) * (0.75 + n * 0.3));
      if (h > 0) w.box(x, 0, z, x, h - 1, z, rock);
      if (h < WATER) w.box(x, Math.max(0, h), z, x, WATER - 1, z, water);
      continue;
    }
    if (kind === CUT || (x >= CANAL[0] && x <= CANAL[1])) {                              // the canal, under the bridges too
      const edge = x === CANAL[0] || x === CANAL[1];
      w.box(x, 0, z, x, G - 9, z, slate);
      if (edge) { const h = feet(z); w.box(x, G - 8, z, x, Math.floor(h) - 1, z, b('stone-brick-dark')); if (h % 1) w.set(x, Math.floor(h), z, b('stone-brick-dark', SLAB)); } else w.box(x, G - 8, z, x, CANAL_WATER - 1, z, water);
      continue;
    }
    const h = feet(z), full = Math.floor(h), names = top[kind], pick = kind === FREE || kind === KEEP ? names[Math.min(names.length - 1, Math.floor((n * 0.5 + 0.5) * names.length))] : names[random.int(0, names.length - 1)];
    w.box(x, 0, z, x, full - 2, z, slate);
    w.set(x, full - 1, z, h % 1 ? slate : b(pick));
    if (h % 1) w.set(x, full, z, b(pick === 'dirt' || pick === 'gravel' ? 'cobble-moss' : pick, SLAB));
  }
  for (const z of [44, 100, 122, 135, 178, 190, 214]) for (const x of [CANAL[0] + 1, CANAL[1] - 1]) for (let y = CANAL_WATER - 2; y < feet(z); y++) w.set(x, y, z, b('rungs', PLATE === undefined ? 0 : SHAPE.PANEL, x === CANAL[0] + 1 ? 1 : 3));
}

function cityWall(city) {
  const { w, b } = city, stone = b('stone-brick-dark'), moss = b('cobble-moss');
  for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
    const d = Math.hypot(x - C, z - C);
    if (d < WALL - 2 || d > WALL + 1 || (x > CANAL[0] && x < CANAL[1])) continue;
    const a = Math.atan2(z - C, x - C), ruin = w.noise.noise2(Math.cos(a) * 7 + 40, Math.sin(a) * 7) * 8, h = Math.max(1, Math.round(8 + ruin + (d > WALL ? 1 : -1)));
    const y = Math.floor(feet(z));
    w.box(x, y - 3, z, x, y + Math.min(h, 13), z, (x * 7 + z * 3) % 11 === 0 ? moss : stone);
    if (h > 9 && d > WALL && (x + z) % 4 < 2) w.box(x, y + h, z, x, y + h + 1, z, stone);
  }
  // the gate in the south: two towers, and the arch between them still stands
  for (const side of [-1, 1]) {
    const x = C + side * 9;
    w.box(x - 3, G, 232, x + 3, G + 13, 238, stone);
    w.box(x - 2, G + 14, 233, x + 2, G + 14, 237, b('roof-slate'));
    w.set(x, G + 7, 231, b('window-dark')); w.set(x, G + 8, 231, b('window-dark'));
    city.panes.push([x, G + 7, 231], [x, G + 8, 231]);
  }
  for (let x = C - 6; x <= C + 6; x++) { const h = Math.sqrt(Math.max(0, 49 - (x - C) ** 2)); w.box(x, G, 234, x, G + 12, 237, 0); w.box(x, G + Math.floor(3 + h * 0.8), 234, x, G + 11, 237, stone); }
  w.box(C - 6, G - 1, 232, C + 6, G - 1, 240, b('paving-dark'));
}

// ── houses ────────────────────────────────────────────────────────────────
/** Lots on both sides of every street, wherever nothing else stands. */
function houses(city) {
  const { random } = city;
  for (const n of [0, 2, 4, 6, 1, 3, 5, 7]) {
    const s = PLAN[n], off = s.road + s.pave + 1;
    for (let i = 0; i + 1 < s.points.length; i++) {
      const [ax, az] = s.points[i], [bx, bz] = s.points[i + 1], along = ax === bx, from = Math.min(along ? az : ax, along ? bz : bx) - 6, to = Math.max(along ? az : ax, along ? bz : bx) + 6;
      for (const side of [-1, 1]) for (let t = from; t < to - 5;) {
        const wide = random.int(7, 11), deep = random.int(7, 9), near = (along ? ax : az) + side * off, far = near + side * deep;
        const lo = Math.min(near, far), hi = Math.max(near, far), box = along ? [lo, t, hi, t + wide] : [t, lo, t + wide, hi];
        if (!city.free(...box)) { t++; continue; }
        city.take(...box, HOUSE);
        house(city, box, along ? (side < 0 ? 'x+' : 'x-') : (side < 0 ? 'z+' : 'z-'), s.road > 2);
        t += wide + 1 + (random.chance(0.18) ? random.int(2, 4) : 0);
      }
    }
  }
}

/** face: the side towards the street. Every house has lost something: a roof, a corner, or nearly everything. */
function house(city, [x0, z0, x1, z1], face, grand) {
  const { w, b, random } = city, m = random.pick(STONES), wall = b(m.wall), trim = b(m.trim), plank = b('plank-walnut');
  const base = Math.max(Math.floor(feet(z0)), Math.floor(feet(z1))), low = Math.min(Math.floor(feet(z0)), Math.floor(feet(z1))), floors = random.int(2, grand ? 4 : 3), fallen = random.chance(0.16);
  const y1 = base + floors * 4, seed = random() * 90;
  /** Height above which nothing is left. */
  const left = (x, z) => fallen ? base + 1 + Math.max(0, w.noise.noise2(x / 4 + seed, z / 4) * 7 + 1) : y1 + 1 + Math.min(0, w.noise.noise2(x / 6 + seed, z / 6) * 9 + 2.2);
  w.box(x0, low - 1, z0, x1, base - 1, z1, b('concrete-dark'));
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1, corner = (x === x0 || x === x1) && (z === z0 || z === z1), high = Math.min(y1, Math.floor(left(x, z)));
    if (edge) for (let y = base; y <= high; y++) w.set(x, y, z, corner || (y - base) % 4 === 3 ? trim : wall);
    else {
      for (let f = 1; f < floors; f++) if (base + f * 4 - 1 <= high && w.noise.noise2(x / 5 - seed, z / 5 + f * 3) > -0.25) w.set(x, base + f * 4 - 1, z, plank);
      if (high === y1 && !fallen) w.set(x, y1, z, b(m.roof));
      if (fallen && random.chance(0.6)) w.set(x, base, z, random.chance(0.4) ? wall : b('cobble-dark'));
    }
  }
  if (!fallen && random.chance(0.7)) gable(city, [x0, z0, x1, z1], y1 + 1, m, left);
  openings(city, [x0, z0, x1, z1], face, base, floors, left, trim);
}

function gable(city, [x0, z0, x1, z1], y, m, left) {
  const { w, b, random } = city, along = x1 - x0 > z1 - z0, half = (along ? z1 - z0 : x1 - x0) / 2, tiles = b(m.roof);
  for (let k = 0; k <= Math.min(3, half); k++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const d = along ? Math.min(z - z0, z1 - z) : Math.min(x - x0, x1 - x);
    if (d >= k && left(x, z) >= y && !random.chance(0.04)) w.set(x, y + k, z, d === k || k === 3 ? tiles : b(m.wall));
  }
  if (random.chance(0.6)) w.box(x0 + 1, y, z0 + 1, x0 + 1, y + 4, z0 + 1, b('brick-soot'));
}

/** Doors and windows. On the side of the street in pairs, on the back a few. */
function openings(city, [x0, z0, x1, z1], face, base, floors, left, trim) {
  const { w, b, random } = city, dark = b('window-dark'), boards = b('driftwood');
  for (const side of [face, { 'x+': 'x-', 'x-': 'x+', 'z+': 'z-', 'z-': 'z+' }[face]]) {
    const front = side === face, alongX = side[0] === 'z', from = alongX ? x0 : z0, to = alongX ? x1 : z1, at = side === 'x+' ? x1 : side === 'x-' ? x0 : side === 'z+' ? z1 : z0;
    const put = (t, y, cell) => (alongX ? w.set(t, y, at, cell) : w.set(at, y, t, cell)), here = t => (alongX ? [t, at] : [at, t]);
    const door = front && Math.abs(feet(alongX ? at : from) - feet(alongX ? at : to)) < 0.1 ? from + 2 + random.int(0, Math.max(0, to - from - 5)) : -99;
    for (let f = 0; f < floors; f++) for (let t = from + 2; t + 1 <= to - 1; t += 3) {
      const y = base + f * 4 + 1;
      if (f === 0 && t + 1 >= door && t <= door + 1) continue;
      if (!front && !random.chance(0.35)) continue;
      if (y + 1 > left(...here(t)) || y + 1 > left(...here(t + 1))) continue;
      const luck = random(), cell = luck < 0.12 ? 0 : luck < 0.2 ? boards : dark;
      for (const u of [t, t + 1]) for (const v of [y, y + 1]) { put(u, v, cell); if (cell === dark) city.panes.push(alongX ? [u, v, at] : [at, v, u]); }
      if (front && f > 0 && cell === dark) for (const u of [t, t + 1]) put(u, y - 1, trim);
    }
    if (door > 0) { for (const u of [door, door + 1]) for (const v of [base, base + 1, base + 2]) put(u, v, 0); }
  }
}

// ── bridges, the Overhead ─────────────────────────────────────────────────
function bridges(city) {
  const { w, b, random } = city, [a, e] = CANAL;
  // Ferryman's Walk: its middle has fallen into the water
  for (let x = a - 1; x <= e + 1; x++) for (let z = C - 6; z <= C + 6; z++) {
    const from = Math.min(x - a, e - x), broken = 1 + w.noise.noise2(z / 3, 5) * 1.2;
    if (from > broken) continue;
    w.set(x, G - 1, z, b(Math.abs(z - C) > 4 ? 'paving-dark' : 'cobble-dark'));
    if (from < broken - 0.7) w.set(x, G - 2, z, b('stone-brick-dark'));
    if (Math.abs(z - C) === 6) w.set(x, G, z, b('stone-brick-dark'));
  }
  for (const [x, z] of [[69, 124], [70, 125], [71, 130], [69, 131], [70, 131]]) w.box(x, G - 8, z, x, CANAL_WATER - random.int(1, 2), z, b('stone-brick-dark'));
  // the two that still hold
  for (const [z, wide, y, floor] of [[48, 3, Math.floor(feet(48)), 'paving-dark'], [184, 3, G, 'driftwood']]) for (let x = a; x <= e; x++) for (let k = -wide; k <= wide; k++) {
    w.set(x, y - 1, z + k, b(floor));
    if (Math.abs(k) === wide) w.set(x, y, z + k, floor === 'driftwood' ? b('plank-ebony', POST) : b('stone-brick-dark'));
    if (floor !== 'driftwood') { const h = Math.sqrt(Math.max(0, 16 - (x - 70) ** 2)); for (let v = y - 2; v > y - 7 + h; v--) w.set(x, v, z + k, b('stone-brick-dark')); }
  }
}

/** An iron way over the roofs with a hole in the middle. Stairs lead up at both ends. */
function overhead(city) {
  const { w, b } = city, { y, z0, z1, x0, x1, gap } = DECK, iron = b('iron'), deck = b('grate'), rust = b('rust');
  for (let x = x0; x <= x1; x++) {
    if (x >= gap[0] && x <= gap[1]) continue;
    const ragged = Math.min(Math.abs(x - gap[0]), Math.abs(x - gap[1]));
    for (let z = z0; z <= z1; z++) {
      const edge = z === z0 || z === z1;
      if (ragged < 3 && (x * 3 + z * 5) % 4 < 2) continue;
      w.set(x, y - 1, z, edge ? iron : deck);
      if (edge) { w.set(x, y - 2, z, rust); if (ragged > 3 && !(x <= 47 && z === z1) && !(x >= 209 && z === z0)) w.set(x, y, z, b(x % 5 ? 'grate' : 'iron', x % 5 ? SHAPE.PANEL : POST, z === z0 ? 0 : 2)); }
    }
  }
  for (let x = x0 + 4; x <= x1 - 4; x += 14) {
    if (x > gap[0] - 6 && x < gap[1] + 6) continue;
    for (const z of [z0, z1]) if ([FREE, KEEP].includes(city.at(x, z))) { w.box(x, Math.floor(feet(z)) - 1, z, x, y - 3, z, iron); w.box(x - 1, y - 3, z, x + 1, y - 3, z, rust); }
  }
  // what fell down lies on Latch Street
  for (const [x, z, h] of [[124, 163, 0], [125, 163, 1], [126, 164, 1], [127, 164, 0], [131, 166, 0], [132, 165, 1], [133, 165, 0]]) w.box(x, G, z, x, G + h, z, rust);
  const flight = (xa, zFrom, step, rot) => { for (let k = 0; k < 14; k++) { const z = zFrom + k * step; for (let x = xa; x <= xa + 2; x++) { w.box(x, G - 1, z, x, G + k - 1, z, k > 2 ? 0 : b('concrete-dark')); w.set(x, G + k - 1, z, iron); w.set(x, G + k, z, b('steel-dark', STAIRS, rot)); w.box(x, G + k + 1, z, x, G + k + 4, z, 0); } if (k % 6 === 3) for (const x of [xa, xa + 2]) w.box(x, G, z, x, G + k - 2, z, iron); } };
  flight(44, 180, -1, 2);
  flight(210, 148, 1, 0);
  w.box(44, y, 166, 46, y + 1, 166, 0); w.box(210, y, 162, 212, y + 1, 162, 0);
}

// ── the great clock ───────────────────────────────────────────────────────
function clock(city) {
  const { w, b } = city, stone = b('stone-brick-dark'), pale = b('concrete-warm'), brass = b('brass'), ink = b('paint-ink'), dial = w.block('terrain:dial'), dark = b('window-dark'), lit = [];
  const note = (x, y, z, kind) => lit.push([x, y, z, kind]);
  for (let k = 0; k < 3; k++) w.box(C - 12 + k, G + k * 0.5, C - 12 + k, C + 12 - k, G + k * 0.5, C + 12 - k, k === 1 ? b('flagstone', SLAB) : b('flagstone'));
  w.box(C - 12, G, C - 12, C + 12, G, C + 12, b('flagstone', SLAB)); w.box(C - 10, G, C - 10, C + 10, G, C + 10, b('flagstone'));
  const y0 = G + 1;
  w.box(C - 8, y0, C - 8, C + 8, y0 + 9, C + 8, stone);
  w.box(C - 9, y0, C - 9, C + 9, y0 + 1, C + 9, pale); w.box(C - 9, y0 + 10, C - 9, C + 9, y0 + 10, C + 9, pale);
  w.box(C - 7, y0 + 11, C - 7, C + 7, y0 + 33, C + 7, stone);
  w.box(C - 8, y0 + 34, C - 8, C + 8, y0 + 34, C + 8, pale);
  w.box(C - 7, y0 + 35, C - 7, C + 7, y0 + 49, C + 7, stone);
  w.box(C - 8, y0 + 50, C - 8, C + 8, y0 + 50, C + 8, pale);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { w.box(C + sx * 7, y0 + 11, C + sz * 7, C + sx * 7, y0 + 49, C + sz * 7, pale); w.box(C + sx * 8, y0 + 51, C + sz * 8, C + sx * 8, y0 + 53, C + sz * 8, pale); }
  // the belfry: four open arches and a bell
  w.box(C - 6, y0 + 51, C - 6, C + 6, y0 + 57, C + 6, stone); w.box(C - 5, y0 + 51, C - 5, C + 5, y0 + 57, C + 5, 0);
  for (const k of [-3, 0, 3]) for (const s of [-6, 6]) { w.box(C + k - 1, y0 + 52, C + s, C + k + 1, y0 + 55, C + s, k ? 0 : 0); w.box(C + s, y0 + 52, C + k - 1, C + s, y0 + 55, C + k + 1, 0); }
  for (const k of [-5, 5]) for (const s of [-6, 6]) { w.box(C + k, y0 + 51, C + s, C + k, y0 + 57, C + s, pale); w.box(C + s, y0 + 51, C + k, C + s, y0 + 57, C + k, pale); }
  w.sphere(C, y0 + 53, C, 2.4, b('bronze'), { half: true }); w.box(C - 3, y0 + 52, C - 3, C + 3, y0 + 52, C + 3, 0); w.cylinder(C, y0 + 52, C, 3, 1, b('bronze'), { hollow: 1 }); w.box(C, y0 + 56, C, C, y0 + 57, C, brass);
  // the spire
  for (let k = 0; k < 7; k++) { const r = 7 - k; w.box(C - r, y0 + 58 + k, C - r, C + r, y0 + 58 + k, C + r, b(k === 0 ? 'concrete-warm' : 'roof-teal')); }
  w.box(C, y0 + 65, C, C, y0 + 68, C, brass);
  for (const [x, z] of [[-7, -7], [-7, 7], [7, -7], [7, 7]]) { w.box(C + x, y0 + 59, C + z, C + x, y0 + 60, C + z, pale); w.set(C + x, y0 + 61, C + z, dial); note(C + x, y0 + 61, C + z, 0); }
  // four sides
  const sides = [(u, v, out) => [C + u, v, C + 7 + out], (u, v, out) => [C - u, v, C - 7 - out], (u, v, out) => [C + 7 + out, v, C - u], (u, v, out) => [C - 7 - out, v, C + u]];
  for (const at of sides) {
    const put = (u, v, out, cell) => w.set(...at(u, v, out), cell);
    const mid = y0 + 42;
    for (let v = -8; v <= 8; v++) for (let u = -8; u <= 8; u++) {
      const d = Math.hypot(u, v);
      if (d > 7.6) continue;
      if (d > 6.6) { put(u, mid + v, 1, brass); continue; }
      const a = (Math.atan2(u, v) + Math.PI * 2) % (Math.PI * 2), hour = d > 5.3 && Math.abs(Math.sin(a * 6)) < 0.42, quarter = d > 4.4 && (u === 0 || v === 0);
      if (hour || quarter) put(u, mid + v, 1, ink); else { put(u, mid + v, 1, dial); note(...at(u, mid + v, 1), 0); }
    }
    // nine minutes to nine: the hands stand still until somebody wakes them
    for (let k = 0; k <= 5; k++) for (const [turn, long] of [[Math.PI * 2 * 0.85, 5], [Math.PI * 2 * (8.85 / 12), 3]]) if (k <= long) put(Math.round(Math.sin(turn) * k), mid + Math.round(Math.cos(turn) * k), 2, k === 0 ? brass : ink);
    for (let v = y0 + 13; v < y0 + 32; v++) for (const u of [-4, 0, 4]) if ((v - y0 - 13) % 5 < 3) {
      // One window in the tower never went out. It stands at the end of the first look, over Latch Street, and wakes nobody.
      const up = at === sides[0] && u === 0 && v >= y0 + 23 && v < y0 + 26;
      put(u, v, 0, up ? w.block('terrain:window-lit') : dark);
      if (!up) note(...at(u, v, 0), 1);
    }
    for (const u of [-5, -4, 4, 5]) for (const v of [y0 + 4, y0 + 5, y0 + 6]) { put(u, v, 1, dark); note(...at(u, v, 1), 1); }
    for (let u = -7; u <= 7; u += 2) { put(u, y0 + 34, 2, dial); note(...at(u, y0 + 34, 2), 0); }
    for (let u = -2; u <= 2; u++) for (const v of [y0, y0 + 1]) put(u, v, 2, 0);          // the plinth opens for the door
    for (let v = 0; v < 5; v++) for (let u = -2; u <= 2; u++) if (Math.abs(u) < 2 || v < 4) put(u, y0 + v, 1, Math.abs(u) === 2 || v === 4 ? brass : b('plank-ebony'));
  }
  // lamps of the square
  for (let k = 0; k < 12; k++) {
    const a = (k + 0.5) / 12 * Math.PI * 2, x = Math.round(C + Math.sin(a) * 23), z = Math.round(C + Math.cos(a) * 23);
    w.prop('terrain:lamp-post', x + 0.5, G, z + 0.5, { data: { up: 4 } });
    w.set(x, G + 4, z, city.asleep);
    note(x, G + 4, z, 2);
  }
  const steps = [];
  for (const cell of lit) (steps[cell[3] === 2 ? 0 : 1 + Math.floor((cell[1] - G) / 4)] ??= []).push(...cell);
  w.mark('_clock', C + 0.5, G + 1, C + 10.5, { steps: steps.filter(Boolean) });
  w.mark('clock', C + 0.5, G + 1, C + 9.4);
}

// ── lamps ─────────────────────────────────────────────────────────────────
function lamps(city) {
  const { w } = city;
  PLAN.forEach((s, n) => {
    const spots = [], at = [];
    let gone = 0;
    for (let i = 0; i + 1 < s.points.length; i++) {
      const [ax, az] = s.points[i], [bx, bz] = s.points[i + 1], long = Math.abs(bx - ax) + Math.abs(bz - az), dx = Math.sign(bx - ax), dz = Math.sign(bz - az);
      // evenly spread over each straight piece, so that no two corners fight for a lamp
      const count = Math.max(1, Math.round(long / s.every)), step = long / count;
      for (let k = i ? 0.5 : 0.35; k < count; k++) {
        const t = k * step, side = spots.length % 2 ? 1 : -1, out = n === 8 ? 1 : s.road + 1;
        spots.push([Math.round(ax + dx * t - dz * side * out), Math.round(az + dz * t + dx * side * out)]);
        at.push(gone + t);
      }
      gone += long;
    }
    spots.forEach(([x, z], i) => {
      let y = n === 8 ? DECK.y : Math.floor(feet(z));
      if (n !== 8 && feet(z) % 1) y += 1;
      w.box(x, y, z, x, y + s.up + 1, z, 0);
      if (!w.solid[w.get(x, y - 1, z) & 1023]) w.set(x, y - 1, z, w.block('core:stone-brick-dark'));
      w.prop('terrain:lamp-post', x + 0.5, y, z + 0.5, { data: { up: s.up } });
      w.set(x, y + s.up, z, city.asleep);
      const whole = i + 1 < spots.length && !s.breaks.some(d => d >= at[i] && d < at[i + 1]);
      city.lamps.push({ x, y: y + s.up, z, s: n, i, whole, panes: [] });
      if (i + 1 < spots.length && !whole) heap(city, s, n, x, z, spots[i + 1]);
    });
  });
}

/** Where the line is broken something lies in the way, low enough to climb over. */
function heap(city, s, n, x, z, [nx, nz]) {
  if (n === 8 || (n === 6 && x > CANAL[0] - 8 && nx < CANAL[1] + 8)) return;      // there the bridge itself is what is missing
  const { w, b, random } = city, mx = (x + nx) >> 1, mz = (z + nz) >> 1, r = s.road + 1;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const h = Math.round((1 - Math.hypot(i, j) / (r + 0.6)) * 3.2 + random() * 0.9 - 0.4), px = mx + i, pz = mz + j;
    if (h <= 0 || ![ROAD, PAVE].includes(city.at(px, pz))) continue;
    const y = Math.floor(feet(pz));
    w.box(px, y, pz, px, y + h - 1, pz, b(random.pick(['cobble-dark', 'brick-soot', 'stone-brick-dark', 'brick-brown'])));
  }
}

/** Every window belongs to the nearest lamp that can light it without needing more room than its own light takes. */
function wire(city) {
  const { w } = city, rest = [];
  for (const p of city.panes) {
    if ((w.get(...p) & 1023) !== (w.block('core:window-dark') & 1023)) continue;          // something was built over it
    let best = null, least = Infinity;
    for (const l of city.lamps) {
      const dx = Math.abs(l.x - p[0]), dz = Math.abs(l.z - p[2]), dy = p[1] - l.y;
      if (dx > 9 || dz > 9 || dy > 10 || dy < -6 || l.panes.length >= 84) continue;
      const d = dx * dx + dz * dz + dy * dy * 0.5;
      if (d < least) { least = d; best = l; }
    }
    if (best) best.panes.push(...p); else rest.push(...p);
  }
  for (const { x, y, z, s, i, whole, panes } of city.lamps) w.mark('_lamp', x, y, z, { s, i, whole, panes });
  w.mark('_rest', C, G, C, { panes: rest.slice(0, 3 * 700) });
}

// ── small things ──────────────────────────────────────────────────────────
function things(city) {
  const { w, b, random } = city;
  // names at both ends of every street
  const sign = (n, x, y, z, yaw) => w.prop('terrain:street-sign', x + 0.5, y, z + 0.5, { yaw, data: { text: STREETS[n].name.toUpperCase() } });
  sign(0, C + 6, G, 228, 0); sign(0, C + 6, G, 157, Math.PI);
  sign(1, 136, G, 196, -Math.PI / 2); sign(1, 200, G, 137, Math.PI);
  sign(2, 158, G, C + 6, -Math.PI / 2); sign(2, 228, G, C + 6, Math.PI / 2);
  sign(3, 200, G, 119, 0); sign(3, 137, G + 8, 48, -Math.PI / 2);
  sign(4, C + 6, G, 98, 0); sign(4, C + 6, G + 8, 30, Math.PI);
  sign(5, 119, G + 4, 72, Math.PI / 2); sign(5, 56, G, 119, 0);
  sign(6, 98, G, C + 6, Math.PI / 2); sign(6, 28, G, C + 6, -Math.PI / 2);
  sign(7, 56, G, 137, Math.PI); sign(7, 119, G, 204, Math.PI / 2);
  sign(8, 48, G, 181, 0); sign(8, 209, G, 146, Math.PI);

  // what people left behind
  for (let n = 0; n < 420; n++) {
    const x = random.int(24, 231), z = random.int(24, 231), kind = city.at(x, z), y = w.top(x, z);
    if (Math.hypot(x - C, z - C) > WALL - 6 || y > feet(z) + 0.6 || y < feet(z) - 0.1) continue;
    const luck = random();
    if (kind === PAVE && luck < 0.5) w.prop(random.pick(['core:crate', 'core:barrel', 'core:bench', 'core:planter']), x + 0.5, y, z + 0.5, { yaw: random.int(0, 3) * Math.PI / 2, ...(luck < 0.1 ? { data: { label: random.pick(['LAMP OIL', 'WICKS', 'GLASS', 'CANDLES']) } } : {}) });
    else if (kind === FREE && luck < 0.55) w.prop('core:rock', x + 0.5, y, z + 0.5, { yaw: random() * 6, scale: 0.7 + random() });
    else if (kind === FREE && luck < 0.8) deadTree(w, b, random, x, y, z);
  }
  // the arrival: the way home, one lamp that never went out, and what somebody wrote down
  w.prop('core:portal', C + 0.5, G, 236.5, { yaw: Math.PI, data: { world: 'overglass', accent: '#ffd27a' } });
  w.prop('core:lamp-low', C - 3.5, G, 233.5);
  w.prop('core:notice-board', C + 4.2, G, 229.5, { yaw: -0.5, data: { title: 'TO WHOEVER COMES', text: 'The lamps are not broken. They are asleep.\nYou carry three sparks. Set one beside a lamp and it will wake the next.\nNine streets, then the clock.' } });
}

function deadTree(w, b, random, x, y, z) {
  const log = b('log-ebony'), high = random.int(3, 6);
  w.box(x, y, z, x, y + high, z, log);
  for (let k = 0; k < 4; k++) { const a = random() * 6.28, r = random.int(1, 3); w.line([x, y + high - k % 2, z], [x + Math.cos(a) * r, y + high + random.int(0, 2), z + Math.sin(a) * r], 0, log); }
}

/** The night, and what the sky turns to when the city is awake: the last quarter of daylight. Low over the roofs the night is a cold blue, so that whoever arrives sees a city and not nothing; the streets stay dark. */
export const NIGHT = {
  time: 0.6, cycle: 0, zenith: '#101e50', horizon: '#7090d0', ground: '#06070f', sun: '#8fa4e8', sunPower: 0.55, ambient: 0.18, fog: '#060a18', fogDensity: 0.0062,
  stars: 1.5, clouds: 0.1, weather: 'clear', wind: [0.3, 0.1], bloom: 1.15, music: 'music:memory', ambience: 'wind',
};
export const DUSK = {
  time: 18.9, cycle: 0, zenith: '#131a45', horizon: '#ff8a5c', ground: '#1b1530', sun: '#ffb27a', sunPower: 0.9, ambient: 0.5, fog: '#3a2746', fogDensity: 0.0036,
  stars: 1, clouds: 0.35, weather: 'clear', wind: [0.6, 0.2], bloom: 1.1, music: 'music:dusk', ambience: 'city',
};

export const firstLight = {
  id: TEMPLATE.firstLight, title: FIRST_LIGHT.name, version: 4, size: FIRST_LIGHT.size, hidden: true,
  blurb: 'A dark city, nine streets of sleeping lamps, and three sparks in your hand.',
  system: { slug: FIRST_LIGHT.slug, name: FIRST_LIGHT.name },
  env: NIGHT,
  rules: { build: 'none', maxPlayers: 24 },
  generate(w) {
    const city = new City(w);
    plan(city);
    ground(city);
    houses(city);
    cityWall(city);
    bridges(city);
    overhead(city);
    clock(city);
    lamps(city);
    wire(city);
    things(city);
    w.spawn(C + 0.5, G, 230.5, 0);
  },
};
