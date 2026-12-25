// The Unfinished World: a toy landscape on her workbench, as large as a town for somebody who stands in it. Not served to browsers. Owner: W13.4.
//
// Everything that belongs to the landscape is made of the bare wood of shared/defs/craft.js, which knows the colour it will have one day. The bench and the
// tools around it are finished: they are simply very large. From the arrival one looks north over the whole run, down to the dark marquee.
import { THING } from '../../shared/defs/craft.js';
import { SLUG } from '../../shared/ids.js';
import { BUFFERS, DIRS, GAPS, HOME, LAMPS, SIZE, WAY, EAST, SOUTH, WEST, gapOver, wayAt } from './plan.js';

const LAND = { x0: 20, x1: 104, z0: 27, z1: 125 }, BENCH = 5;       // the board the landscape stands on, and the level of the bench
const HARBOUR = { x0: 24, x1: 68, z0: 61, z1: 69 }, WATER = 7;
const TOP = { x: 52, y: 36, z: 116, r: 8 };                         // where one arrives: on two books, so close to their edge that the whole run lies below
const BOOKS = { x0: 44, x1: 59, z0: 109, z1: 121 };
const FRONT = { x0: 34, x1: 60, z: 43 };                            // the front of the picture house, its slot is the end of the rails

const PADS = [[52, 94, 55, 96, 28], [73, 94, 77, 96, 25], [51, 73, 58, 76, 17]];        // level ground beside the rails for the levers: x, z, x, z, level

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** Straight lines between [at, value] points. */
function along(points, at) {
  if (at <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, u] = points[i - 1], [b, v] = points[i];
    if (at <= b) return u + (v - u) * (at - a) / (b - a);
  }
  return points.at(-1)[1];
}
const FALL_LINE = [[27, 10], [44, 12], [54, 13], [60, 14], [71, 16.5], [79, 17.5], [84, 20], [90, 23.5], [98, 27], [106, 29], [125, 30]];

/** The level of the ground, before it is rounded. */
function ground(w, x, z) {
  if (x >= HARBOUR.x0 && x <= HARBOUR.x1 && z >= HARBOUR.z0 && z <= HARBOUR.z1) return WATER;
  let y = along(FALL_LINE, z) + w.noise.fbm2(x * 0.045, z * 0.045, 3) * 3;
  if (x > 84) y -= (x - 84) * 0.28;
  if (x < 36) y += Math.min(3, (36 - x) * 0.16);
  y = Math.max(y, TOP.y - Math.max(0, Math.hypot(x - TOP.x, z - TOP.z) - TOP.r) * 0.92);
  // The bed of the rails: banks and cuttings, never steeper than one can walk.
  let near = 99, level = 0;
  for (const c of WAY) { const d = Math.max(Math.abs(c.x - x), Math.abs(c.z - z)); if (d < near) { near = d; level = c.y; } }
  if (near <= 1) return level;
  if (x >= BOOKS.x0 && x <= BOOKS.x1 && z >= BOOKS.z0) return Math.max(y, TOP.y - Math.max(0, z - 122) * 0.92);
  for (const [x0, z0, x1, z1, flat] of PADS) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return flat;
  y = clamp(y, level - (near - 1) * 1.05, level + (near - 1) * 0.8);
  if (z < BOOKS.z0 && z > 90) y = Math.min(y, 30 + Math.max(0, BOOKS.x0 - x, x - BOOKS.x1) * 0.8);
  return y;
}

/** Two ravines, sawn right through the wood. One can walk out of both, the long way round; the short way are the rungs. */
function sawn(x, z, y) {
  if (x >= 56 && x <= 60 && z >= 86 && z <= 107) return Math.min(y, z > 98 ? 20 : 20 + Math.max(0, 90 - z));
  if (x >= 78 && z >= 94 && z <= 103) return Math.min(y, 15 + Math.max(0, x - 85));
  return y;
}

function landscape(w) {
  const wood = w.block('hunt:toy-meadow'), road = w.block('hunt:toy-road'), sea = w.block('hunt:toy-sea'), core = w.block('core:plywood'), quay = w.block('hunt:toy-cream');
  const level = new Map(), at = (x, z) => level.get(x * 512 + z) ?? BENCH;
  for (let x = LAND.x0; x <= LAND.x1; x++) for (let z = LAND.z0; z <= LAND.z1; z++) {
    const wave = Math.round(Math.sin(x * 0.33) * 1.2 + Math.sin(z * 0.27 + 1) * 1.2);
    if (x < LAND.x0 + 1 + wave || x > LAND.x1 - 1 + wave || z < LAND.z0 + 1 || z > LAND.z1) continue;
    const c = wayAt(x, z), y = c ? c.y : Math.round(sawn(x, z, ground(w, x, z)));
    level.set(x * 512 + z, y);
    const sunk = x >= HARBOUR.x0 && x <= HARBOUR.x1 && z >= HARBOUR.z0 && z <= HARBOUR.z1;
    w.box(x, BENCH, z, x, y - 2, z, core);
    w.set(x, y - 1, z, sunk ? sea : wood);
    if (!sunk && (z === HARBOUR.z0 - 1 || z === HARBOUR.z1 + 1) && x >= HARBOUR.x0 && x <= HARBOUR.x1) w.box(x, WATER - 1, z, x, y - 1, z, quay);
  }
  // Edges of the land show the layers it was glued from; the walls of the harbour and of the two cuts are bare like everything else.
  for (const [key, y] of level) {
    const x = Math.floor(key / 512), z = key % 512, low = Math.min(at(x - 1, z), at(x + 1, z), at(x, z - 1), at(x, z + 1));
    for (let k = Math.max(BENCH, low - 1); k < y - 1; k++) if (w.get(x, k, z) === core && k >= low) w.set(x, k, z, (y - k) % 4 === 3 ? w.block('hunt:toy-road') : wood);
  }
  // the bed of the rails, three wide, with ramps the whole width
  for (const c of WAY) {
    const [dx, dz] = DIRS[(c.dir + 1) % 4], slope = w.block('hunt:toy-road', 'slope', (c.dir + 2) % 4);
    for (const side of [-1, 0, 1]) {
      const x = c.x + dx * side, z = c.z + dz * side;
      if (side && (wayAt(x, z) || gapOver(x, z))) continue;
      const y = c.y;
      w.box(x, y, z, x, y + 3, z, 0);
      w.box(x, y - 3, z, x, y - 2, z, core);
      w.set(x, y - 1, z, c.ramp ? slope : road);
      level.set(x * 512 + z, y);
    }
  }
  const buffer = w.block('hunt:toy-yellow'), red = w.block('hunt:toy-brick');
  BUFFERS.forEach(([x, y, z], i) => { w.set(x, y, z, i % 3 === 2 ? red : buffer); w.set(x, y - 1, z, road); });
  return at;
}

/** Behind each gap two posts stand left and right of the rails: only the middle lane leads on. */
function gates(w) {
  const red = w.block('hunt:toy-brick'), cap = w.block('hunt:toy-cream');
  for (const [x, z, y, top, across] of [[61, 98, 28, 31, 'z'], [81, 93, 23, 28, 'x'], [47, 60, 14, 19, 'x']]) {
    for (const s of [-1, 1]) {
      const px = across === 'x' ? x + s : x, pz = across === 'z' ? z + s : z;
      w.box(px, y - 1, pz, px, top - 1, pz, red);
      w.set(px, top, pz, cap);
    }
  }
}

function house(w, at, x, z, wide, deep, high, wall, roof) {
  const b = w.block(`hunt:toy-${wall}`), pane = w.block('hunt:toy-window'), top = w.block(`hunt:toy-${roof}`), x1 = x + wide - 1, z1 = z + deep - 1;
  let y = 99;
  for (let i = x; i <= x1; i++) for (let k = z; k <= z1; k++) y = Math.min(y, at(i, k));
  w.box(x, y - 1, z, x1, y + high - 1, z1, b);
  for (let f = 0; f * 3 + 1 < high; f++) {
    for (let i = x + 1; i < x1; i += 2) { w.set(i, y + 1 + f * 3, z1, pane); w.set(i, y + 1 + f * 3, z, pane); }
    for (let k = z + 1; k < z1; k += 2) { w.set(x, y + 1 + f * 3, k, pane); w.set(x1, y + 1 + f * 3, k, pane); }
  }
  // a pitched roof, its ridge along x, half a block of eaves on both sides
  const rise = w.block(`hunt:toy-${roof}`, 'slope', 2), fall = w.block(`hunt:toy-${roof}`, 'slope', 0);
  for (let i = 0; i <= (deep + 1) / 2; i++) {
    const a = z - 1 + i, c = z1 + 1 - i, h = y + high + i - 1;
    if (a > c) break;
    if (a === c) { w.box(x, h, a, x1, h, a, w.block(`hunt:toy-${roof}`, 'slab')); break; }
    w.box(x, h, a, x1, h, a, fall); w.box(x, h, c, x1, h, c, rise);
    if (a + 1 <= c - 1) w.box(x, h, a + 1, x1, h, c - 1, b);
  }
  w.box(x1 - 1, y + high, z + 1, x1 - 1, y + high + Math.ceil(deep / 2) + 1, z + 1, top);
}

function tree(w, at, x, z, tall) {
  const y = at(x, z), wood = w.block('hunt:toy-wood'), stem = w.block('core:plywood');
  if (y <= BENCH) return;
  w.box(x, y, z, x, y + 1, z, stem);
  for (let i = 0; i < tall; i++) {
    const r = i === tall - 1 ? 0 : (tall - i) % 2 && tall > 3 ? 1 : i === 0 ? 1 : 0;
    w.box(x - r, y + 1 + i, z, x + r, y + 1 + i, z, wood); w.box(x, y + 1 + i, z - r, x, y + 1 + i, z + r, wood);
  }
}

function village(w, at) {
  const HOUSES = [
    [25, 82, 6, 5, 5, 'cream', 'roof'], [33, 85, 5, 5, 4, 'brick', 'slate'], [26, 91, 5, 5, 4, 'brick', 'roof'], [35, 93, 5, 5, 4, 'cream', 'brick'],
    [88, 80, 6, 5, 5, 'cream', 'brick'], [96, 84, 5, 5, 4, 'brick', 'slate'], [88, 70, 5, 5, 5, 'brick', 'roof'], [95, 73, 6, 5, 4, 'cream', 'slate'], [87, 89, 5, 4, 4, 'cream', 'roof'],
    [66, 43, 6, 6, 8, 'brick', 'slate'], [74, 45, 5, 5, 5, 'cream', 'roof'], [81, 42, 6, 6, 8, 'cream', 'brick'], [90, 46, 5, 5, 5, 'brick', 'roof'], [70, 55, 5, 4, 4, 'cream', 'slate'], [79, 54, 6, 5, 5, 'brick', 'roof'], [89, 58, 5, 5, 5, 'cream', 'brick'],
    [24, 46, 6, 5, 5, 'cream', 'brick'], [24, 36, 5, 5, 5, 'brick', 'slate'], [72, 33, 6, 5, 5, 'cream', 'roof'], [84, 32, 5, 5, 4, 'brick', 'slate'],
  ];
  const taken = [];
  for (const [x, z, wide, deep, high, wall, roof] of HOUSES) { house(w, at, x, z, wide, deep, high, wall, roof); taken.push([x - 2, z - 3, x + wide + 1, z + deep + 2]); }
  // Trees wherever they do not stand in the view of the rails from the arrival.
  for (let n = 0, set = 0; n < 900 && set < 74; n++) {
    const x = w.rng.int(LAND.x0 + 4, LAND.x1 - 5), z = w.rng.int(LAND.z0 + 3, LAND.z1 - 4), y = at(x, z);
    if (y <= WATER || taken.some(([a, b, c, d]) => x >= a && x <= c && z >= b && z <= d) || gapOver(x, z)) continue;
    if (WAY.some(c => Math.abs(c.x - x) < 4 && Math.abs(c.z - z) < 4) || Math.hypot(x - TOP.x, z - TOP.z) < 13) continue;
    if (z > 70 && z < 114 && x > 40 && x < 86) continue;
    if (z > 38 && z < 61 && x > FRONT.x0 - 4 && x < FRONT.x1 + 4) continue;
    if (x >= 55 && x <= 61 && z > 84) continue;
    tree(w, at, x, z, w.rng.int(3, 6));
    taken.push([x - 1, z - 1, x + 1, z + 1]);
    set++;
  }
}

/** A steamer in the harbour. Its funnel stands right in the way, and it stays there: with a hole through it, because somebody left the hatch open. */
function steamer(w) {
  const hull = w.block('hunt:toy-slate'), band = w.block('hunt:toy-yellow'), deck = w.block('hunt:toy-cream'), red = w.block('hunt:toy-brick'), pane = w.block('hunt:toy-window');
  for (let x = 30; x <= 63; x++) {
    const bow = x > 59 ? x - 59 : 0, stern = x < 32 ? 32 - x : 0, a = 62 + Math.max(bow >> 1, stern), b = 68 - Math.max(bow >> 1, stern);
    w.box(x, WATER, a, x, WATER + 2 + (x > 57 ? 1 : 0), b, hull);
    w.box(x, WATER + 2, a, x, WATER + 2, b, x % 4 === 0 ? hull : band);
    w.box(x, WATER + 2, a + 1, x, WATER + 2, b - 1, deck);
  }
  w.box(33, WATER + 3, 63, 41, WATER + 5, 67, deck); w.box(32, WATER + 6, 62, 42, WATER + 6, 68, hull);
  for (let x = 34; x <= 40; x += 2) { w.set(x, WATER + 4, 67, pane); w.set(x, WATER + 4, 63, pane); }
  w.box(56, WATER + 3, 64, 58, WATER + 3, 66, band);
  // the funnel: brick, a ring of cream, a dark crown, and the way through it one block wide
  w.box(49, WATER + 2, 64, 51, 21, 66, red); w.box(49, 18, 64, 51, 18, 66, deck); w.box(49, 21, 64, 51, 21, 66, hull);
  w.box(50, 15, 64, 50, 15, 66, 0);
}

/** The picture house at the end of the rails. Its marquee is dark until the coin is in. */
function playhouse(w) {
  const { x0, x1, z } = FRONT, y = HOME.y, wall = w.block('hunt:toy-cream'), trim = w.block('hunt:toy-yellow'), roof = w.block('hunt:toy-roof'), brick = w.block('hunt:toy-brick'), pane = w.block('hunt:toy-window'), night = w.block('core:paint-ink');
  w.box(x0, y - 2, 32, x1, y + 14, z, wall);
  for (const x of [x0, x1]) w.box(x, y, z + 1, x, y + 16, z + 1, brick);
  w.box(x0, y + 15, 32, x1, y + 15, z, roof); w.box(x0 + 5, y + 16, 34, x1 - 5, y + 17, z, wall); w.box(x0 + 5, y + 18, 34, x1 - 5, y + 18, z, roof);
  w.box(x0 + 10, y + 19, 36, x1 - 10, y + 20, z, wall); w.box(x0 + 10, y + 21, 36, x1 - 10, y + 21, z, trim);
  w.box(x0, y, z, x1, y, z, brick);
  // the slot: the coin runs into the dark between two yellow jambs
  w.box(HOME.x - 2, y, z, HOME.x + 2, y + 4, z, trim); w.box(HOME.x - 1, y, 38, HOME.x + 1, y + 3, z, 0); w.box(HOME.x - 1, y, 37, HOME.x + 1, y + 3, 37, night);
  for (const s of [-1, 1]) for (let i = 5; i <= 11; i += 3) { w.box(HOME.x + s * i, y + 2, z, HOME.x + s * (i + 1), y + 3, z, pane); }
}

/** Two books under the hill: covers of cloth, pages of cream, a ribbon between them. One arrives at the edge of the upper one. */
function books(w) {
  const { x0, x1, z0, z1 } = BOOKS, page = w.block('core:paint-paper'), line = w.block('core:plank-birch');
  [[30, 'core:enamel-pine', 1], [33, 'core:enamel-brick', 0]].forEach(([y, cloth, out]) => {
    const cover = w.block(cloth);
    w.box(x0 - out, y, z0, x1 + out, y, z1, cover); w.box(x0 - out + 1, y + 1, z0, x1 + out, y + 1, z1, page); w.box(x0 - out, y + 2, z0, x1 + out, y + 2, z1, cover);
    w.box(x0 - out, y, z0, x0 - out, y + 2, z1, cover);
    for (let x = x0 + 2; x < x1; x += 5) w.set(x, y + 1, z0, line);
  });
}

/** The bench, a pencil, tins of paint, a ruler, her lamp, and the window she worked at: four panes. */
function bench(w) {
  const plank = w.block('core:plank-walnut'), edge = w.block('core:plank-ebony');
  w.box(2, 1, 2, 125, BENCH - 1, 125, plank); w.box(2, 1, 125, 125, BENCH - 1, 125, edge); w.box(2, 1, 2, 2, BENCH - 1, 125, edge); w.box(125, 1, 2, 125, BENCH - 1, 125, edge);

  // the window
  const frame = w.block('core:plank-white'), sill = w.block('core:plank-birch');
  w.box(8, BENCH, 8, 98, 8, 14, sill);
  for (const x of [8, 51, 94]) w.box(x, 9, 9, x + 4, 62, 12, frame);
  for (const y of [9, 33, 59]) w.box(8, y, 9, 98, y + 3, 12, frame);

  // three tins, each with the colour that ran down its side
  const tin = w.block('core:steel-brushed'), rim = w.block('core:chrome'), label = w.block('core:paint-paper');
  for (const [x, z, r, h, paint, drop] of [[115, 48, 8, 26, 'rose', 9], [114, 68, 7, 20, 'teal', 7], [113, 30, 7, 23, 'bulb', 12]]) {
    const colour = w.block(`core:enamel-${paint}`);
    w.cylinder(x, BENCH, z, r, h, tin); w.cylinder(x, BENCH + 5, z, r, h - 11, label);
    w.cylinder(x, BENCH + h, z, r, 1, rim, { hollow: 1 }); w.cylinder(x, BENCH + h - 1, z, r - 1, 2, colour);
    for (let a = 0; a < 7; a++) {
      const angle = Math.PI * (0.6 + a * 0.13), px = Math.round(x + Math.cos(angle) * r), pz = Math.round(z + Math.sin(angle) * r), long = drop - Math.abs(a - 3) * 2 + (a % 2) * 2;
      if (long > 0) w.box(px, BENCH + h - long, pz, px, BENCH + h, pz, colour);
    }
  }
  // the brush across the rose tin, still wet
  w.line([108, BENCH + 27, 58], [121, BENCH + 36, 34], 0.9, w.block('core:enamel-brick')); w.line([106, BENCH + 26, 62], [108, BENCH + 27, 58], 1.4, rim); w.line([103, BENCH + 24, 67], [106, BENCH + 26, 62], 1.7, w.block('core:enamel-rose'));

  // a pencil as long as a tram, lying where she put it down
  const lead = w.block('core:paint-soot'), cut = w.block('core:plank-birch');
  w.line([116, BENCH + 2, 80], [109, BENCH + 2, 117], 2.2, w.block('core:enamel-mustard')); w.line([116, BENCH + 2, 80], [116.7, BENCH + 2, 76], 1.6, cut); w.line([116.7, BENCH + 2, 76], [117.2, BENCH + 1, 73], 0.7, lead);
  w.line([109, BENCH + 2, 117], [108.7, BENCH + 2, 119], 2.4, w.block('core:brass')); w.line([108.7, BENCH + 2, 119], [108.2, BENCH + 2, 122], 2.2, w.block('core:paint-blush'));

  // the ruler, with a stroke for every metre: it leans on the land and is the way back up
  const rule = w.block('core:plank-pine'), ink = w.block('core:paint-soot');
  w.box(8, BENCH, 24, 13, BENCH, 118, rule);
  for (let z = 24; z <= 118; z++) w.box(8, BENCH, z, z % 10 === 4 ? 11 : z % 5 === 4 ? 10 : 8, BENCH, z, ink);

  // her lamp, bent over the work
  const iron = w.block('core:enamel-pine'), brass = w.block('core:brass'), bulb = w.block('core:lamp-warm');
  w.cylinder(13, BENCH, 18, 6, 2, iron); w.line([13, BENCH + 2, 18], [15, 40, 34], 1, brass); w.sphere(15, 40, 34, 2, iron); w.line([15, 40, 34], [27, 56, 52], 1, brass);
  for (let i = 0; i < 6; i++) w.cylinder(29, 55 - i, 55, 2 + i, 1, iron, { hollow: 1 });
  w.cylinder(29, 51, 55, 4, 1, bulb); w.cylinder(29, 56, 55, 2, 2, brass);
}

/** Steps from the bench back up to the land, on the west side. */
function stairs(w, at) {
  const z = 77, high = at(LAND.x0 + 3, z), step = w.block('core:plank-pine', 'slope', EAST);
  for (let i = 0; i < high - BENCH; i++) {
    const x = LAND.x0 + 2 - (high - BENCH) + i;
    if (x < 3) continue;
    w.box(x, BENCH + i, z - 1, x, BENCH + i, z + 1, step);
    if (i) w.box(x, BENCH, z - 1, x, BENCH + i - 1, z + 1, w.block('core:plank-pine'));
  }
}

/** Rungs out of the two cuts and out of the harbour, each up to the place where that gap is worked on. They stand beside the frames, so no coin meets them. */
export const RUNGS = [{ x: 56, z: 94, wall: WEST }, { x: 56, z: 95, wall: WEST }, { x: 78, z: 102, wall: WEST }, { x: 78, z: 103, wall: WEST }, { x: 56, z: 69, wall: SOUTH }, { x: 57, z: 69, wall: SOUTH }];
function rungs(w, at) {
  for (const { x, z, wall } of RUNGS) {
    const [dx, dz] = DIRS[wall];
    w.box(x, at(x, z), z, x, at(x + dx, z + dz) - 1, z, w.block('core:rungs', 'panel', (wall + 2) % 4));
  }
}

function things(w, at) {
  const put = (type, x, z, yaw = 0, data = {}, y = at(Math.floor(x), Math.floor(z))) => w.prop(type, x, y, z, { yaw, data });
  const W = -Math.PI / 2, N = Math.PI;
  for (const l of LAMPS) if (l.i) { const [x, y, z] = l.post; w.prop(THING.lamp, x, at(Math.floor(x), Math.floor(z)) || y, z, { data: { i: l.i, s: l.s } }); }
  put(THING.mast, 43.7, 106.3);

  // the arrival: the lever right in front, the whole run behind it
  put(THING.lever, 52.4, 110.1, 0, { gap: 0 });
  put('core:portal', 59.5, 118.5, W, { world: SLUG.shop, accent: '#ff4f7b' });

  // one place to work at every gap: wood, a broom, a word of hers and a lever, so that nobody has to climb back up for every try
  put(THING.sign, 53.5, 101.5, N + 0.2, { text: 'IT ONLY KNOWS HOW TO ROLL' }); put(THING.crate, 51.5, 101.4, N + 0.2, { gap: 1 }); put(THING.broom, 52.6, 95.1, 0, { gap: 1 }); put(THING.lever, 54.2, 95.2, 0, { gap: 1 });
  put(THING.sign, 73.4, 101.5, N - 0.1, { text: 'IT TURNS WHEN IT HAS TO' }); put(THING.crate, 75.5, 101.4, N - 0.2, { gap: 2 }); put(THING.broom, 71.6, 101.3, 0, { gap: 2 }); put(THING.lever, 75.5, 95.2, 0, { gap: 2 });
  put(THING.sign, 54.5, 73.6, 0.1, { text: 'I COULD NOT DECIDE. YOU DO IT.' }); put(THING.crate, 57.2, 73.5, -0.2, { gap: 3 }); put(THING.broom, 46.3, 73.4, 0, { gap: 3 }); put(THING.lever, 52.7, 75.5, 0, { gap: 3 });
  for (const { n, min, max } of GAPS) {
    const box = max.map((v, i) => v - min[i] + 1);
    w.prop(THING.frame, min[0] + box[0] / 2, min[1], min[2] + box[2] / 2, { data: { n, box } });
  }

  // the end: the marquee, and the way home
  w.prop(THING.front, HOME.x + 0.5, HOME.y + 5.4, FRONT.z + 1, { data: { lit: false, by: '' } });
  w.prop('core:portal', 62.6, at(62, 48), 48.5, { yaw: W, data: { world: SLUG.shop, accent: '#ff4f7b' } });
}

export const unfinished = {
  id: 'hunt:unfinished', title: 'The Unfinished World', version: 4, size: SIZE, hidden: true,
  blurb: 'She left it like this on purpose.',
  system: { slug: SLUG.unfinished, name: 'The Unfinished World', visibility: 'unlisted' },
  env: { time: 17.9, clouds: 0.25, fogDensity: 0.0022, stars: 0.35 }, rules: { build: 'everyone' },
  generate(w) {
    bench(w);
    const at = landscape(w);
    village(w, at);
    steamer(w);
    playhouse(w);
    gates(w);
    stairs(w, at);
    books(w);
    rungs(w, at);
    things(w, at);
    w.spawn(50.2, TOP.y, 111, 0);
    w.mark('home', HOME.x + 5.5, HOME.y, HOME.z + 3.5, { yaw: 0 });
  },
};
