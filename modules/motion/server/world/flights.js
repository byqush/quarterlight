// The four flights: where their gates stand, where somebody who falls stands again, and what they are built of. Owner: W03.5.
// All numbers are metres in the world. The landing lies at 64, the ground floor at 8. The shaft is free from x 40 to 104 and z 72 to 136, open to the north.
import { SHAPE } from '../../../../shared/cells.js';

export const FLOOR = 8, LANDING = 64;
export const N = 0, W = Math.PI / 2, S = Math.PI, E = -Math.PI / 2;
/** The yaw of somebody who looks along dx, dz. */
export const towards = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * g(x, y, z, yaw, w, h, floor, back): the middle of the sill, the way the runner looks, the opening. Whoever falls below `floor` before the next gate stands
 * again at `back` (x, y, z, yaw), without one a step behind the gate.
 */
const g = (x, y, z, yaw, w, h, floor, back = null) => ({ x, y, z, yaw, w, h, floor, back: back ?? [x - Math.sin(yaw) * 1.2, y, z - Math.cos(yaw) * 1.2, yaw] });

export const GATES = {
  stairs: [
    g(43, 64, 106, N, 6, 5, 60),
    g(43, 70, 86, N, 6, 4, 66),
    g(47, 72, 74.5, E, 5, 4, 68),
    g(73, 72, 74.5, E, 5, 4, 68),
    g(101, 72, 79, S, 6, 4, 69),
    g(101, 79, 96, S, 6, 4, 75),
    g(101, 84, 116, S, 6, 4, 78),
    g(70, 81, 133, W, 6, 4, 77),
    g(43, 87, 126, N, 6, 4, 83.5),
    g(43, 97, 84, N, 6, 4, 93),
    g(48, 99, 74.5, E, 5, 4, 95),
    g(71, 99, 74.5, E, 5, 4, 95),
    g(89, 111, 75, E, 6, 5, 0),
  ],
  drop: [
    g(72, 64, 111, N, 4, 5, 44, [72, 64, 105.8, N]),
    g(50, 54, 86, 1.2, 8, 7, 34, [47.5, 54, 88, towards(-4, 26)]),
    g(46, 44, 112, S, 8, 7, 25),
    g(72, 35, 129, E, 8, 7, 16),
    g(98, 26, 104, N, 8, 7, 9.5),
    g(80, 46, 79, W, 9, 8, 26),
    g(46, 36, 100, S, 8, 7, 17),
    g(62, 27, 129, E, 8, 7, 9.5),
    g(98, 43, 118, N, 8, 7, 24),
    g(72, 33, 79, W, 8, 7, 13),
    g(46, 22, 104, S, 8, 7, 0, [47, 22, 105, towards(24, 2)]),
    g(72, 8, 104, E, 10, 7, 0),
  ],
  wires: [
    g(92, 64, 114.5, N, 5, 5, 46),
    g(89.5, 55, 57, W, 6, 5, 36),
    g(31, 44, 50, W, 8, 5, 22, [29, 44, 52, S]),
    g(27, 32, 88, S, 16, 16, 19, [33.5, 32, 89, S]),
    g(27, 30, 121, S, 10, 6, 18),
    g(66, 26, 151, E, 6, 5, 12),
    g(114, 20, 150, E, 7, 5, 0, [113.5, 20, 147.6, W]),
    g(84, 8, 116.5, N, 10, 7, 0),
  ],
  hollow: [
    g(102, 64, 106, E, 6, 5, 60, [110.5, 64, 106, E]),
    g(116, 66, 101, N, 13, 8, 60),
    g(116, 78, 107, S, 13, 8, 60),
    g(116, 90, 105, N, 13, 8, 60),
    g(124, 102, 106, E, 16, 7, 60),
    g(132, 90, 107, N, 13, 8, 60),
    g(132, 78, 105, S, 13, 8, 60),
    g(132, 66, 107, N, 13, 8, 46),
    g(124, 53, 105, S, 18, 8, 34),
    g(124, 41, 107, N, 18, 8, 22),
    g(124, 29, 105, S, 18, 8, 0),
    g(107, 14, 106, W, 6, 5, 0),
  ],
};

/** Puts the gates and the places to stand again into the world. */
export function gates(w) {
  for (const [course, list] of Object.entries(GATES)) list.forEach((q, n) => {
    w.prop('motion:gate', q.x, q.y, q.z, { yaw: q.yaw, data: { course, n, last: n === list.length - 1, w: q.w, h: q.h } });
    const [x, y, z, yaw] = q.back;
    w.mark('_back', x, y, z, { course, n, yaw, floor: q.floor });
  });
}

// ── what everything is built of ─────────────────────────────────────────────
export const cellsOf = w => (name, shape = 0, rot = 0, flip = false) => w.block(`core:${name}`, shape, rot, flip);

/**
 * A slab to stand on: worn concrete with a brass edge, brick below, and a console that grows out of the wall it hangs on ('N', 'E', 'S', 'W' or null).
 * x0..x1 and z0..z1 are cells, top is the height of the feet.
 */
export function ledge(w, x0, z0, x1, z1, top, wall = null, { skin = 'concrete-warm', edge = 'tread-brass', body = 'brick-brown', deep = 4 } = {}) {
  const b = cellsOf(w), y = top - 1;
  w.box(x0, y, z0, x1, y, z1, b(edge));
  w.box(x0 + (wall === 'W' ? 0 : 1), y, z0 + (wall === 'N' ? 0 : 1), x1 - (wall === 'E' ? 0 : 1), y, z1 - (wall === 'S' ? 0 : 1), b(skin));
  for (let k = 1; k <= deep; k++) {
    let a = x0, c = z0, d = x1, e = z1;
    const cut = (k - 1) * 2;
    if (wall === 'W') d -= cut; else if (wall === 'E') a += cut; else if (wall === 'N') e -= cut; else if (wall === 'S') c += cut; else if (k > 1) return;
    if (a > d || c > e) return;
    w.box(a, y - k, c, d, y - k, e, b(body));
  }
}

/** Half steps along a lane: `count` of them, one metre each, starting at (x0, z0) and going (dx, dz), from height `from` up or down by half a metre each. */
export function steps(w, x0, z0, x1, z1, dx, dz, count, from, rise) {
  const b = cellsOf(w);
  for (let i = 0; i < count; i++) {
    const top = from + rise * 0.5 * (i + 1), full = Math.floor(top), half = top !== full, a = [x0 + dx * i, z0 + dz * i, x1 + dx * i, z1 + dz * i];
    if (half) w.box(a[0], full, a[1], a[2], full, a[3], b('concrete-warm', SHAPE.SLAB));
    w.box(a[0], full - 1, a[1], a[2], full - 1, a[3], b(half ? 'brick-brown' : 'concrete-warm'));
    w.box(a[0], full - 2, a[1], a[2], full - 2, a[3], b('brick-brown'));
    w.box(a[0], full - 3, a[1], a[2], full - 3, a[3], b('brick-brown'));
  }
}

/** Posts with a cross beam between two heights, along x or z. */
function trestle(w, xs, zs, y0, y1, name = 'steel-dark') {
  const b = cellsOf(w), post = b(name, SHAPE.POST);
  for (const x of xs) for (const z of zs) w.box(x, y0, z, x, y1, z, post);
}

/** Colour names for the parts of a sign that Ida put up. */
const note = (w, x, y, z, yaw, title, text) => w.prop('core:notice-board', x, y, z, { yaw, data: { title, text } });
const lamp = (w, x, y, z, yaw) => w.prop('core:lamp-wall', x, y, z, { yaw });
const ON = { W: Math.PI / 2, E: -Math.PI / 2, S: Math.PI, N: 0 };

/** A band of enamel behind a lane, as in every stairwell somebody had to keep clean. */
function dado(w, wall, a, b0, top) {
  const b = cellsOf(w), put = (y0, y1, c) => {
    if (wall === 'W') w.box(39, y0, a, 39, y1, b0, c); else if (wall === 'E') w.box(104, y0, a, 104, y1, b0, c); else w.box(a, y0, 136, b0, y1, 136, c);
  };
  put(top, top + 1, b('enamel-pine')); put(top + 2, top + 2, b('enamel-paper'));
}

// ── Stairs: once and a half around the shaft, 47 metres up ──────────────────
export function stairs(w) {
  const b = cellsOf(w), cloth = (x, y, z, power, scale = 1.5) => w.prop('motion:trampoline', x, y, z, { scale, data: { power, color: '#ff7a3d' } });

  // west: twelve half steps, a gap, the first edge to pull oneself over
  steps(w, 40, 99, 45, 99, 0, -1, 12, 64, 1);
  ledge(w, 40, 85, 45, 87, 70, 'W');
  ledge(w, 40, 72, 47, 80, 70, 'W');
  w.box(40, 70, 72, 47, 71, 76, b('brick-red')); w.box(40, 71, 72, 47, 71, 76, b('concrete-warm')); w.box(40, 71, 76, 47, 71, 76, b('tread-brass'));
  dado(w, 'W', 72, 80, 70); dado(w, 'W', 85, 87, 70);
  for (const z of [98, 90]) lamp(w, 40, 70.6 - (z - 88) * 0.35, z, ON.W);
  lamp(w, 40, 73.4, 79, ON.W);

  // north: scaffold boards over the open side, two beams too low to walk under, two gaps
  const planks = (x0, x1) => { w.box(x0, 71, 72, x1, 71, 76, b('deck')); w.box(x0, 70, 72, x1, 70, 72, b('steel-dark')); w.box(x0, 70, 76, x1, 70, 76, b('steel-dark')); };
  planks(48, 64); planks(69, 83); planks(88, 97);
  for (const [x0, x1] of [[56, 56], [79, 80]]) {
    w.box(x0, 73, 72, x1, 73, 76, b('hazard', SHAPE.SLAB, 0, true));
    w.box(x0, 74, 71, x1, 75, 77, b('steel-dark'));
    w.box(x0, 72, 71, x1, 73, 71, b('steel-dark')); w.box(x0, 72, 77, x1, 73, 77, b('steel-dark'));
  }
  trestle(w, [50, 64, 69, 78, 98], [71], 44, 70);
  trestle(w, [50, 62, 69, 77], [71, 77], 72, 97);
  for (const x of [50, 62, 69, 77]) for (const y of [71, 84, 97]) w.box(x, y, 71, x, y, 77, b('steel-dark'));
  for (const y of [84, 97]) for (const z of [71, 77]) w.box(50, y, z, 77, y, z, b('steel-dark', SHAPE.SLAB));
  ledge(w, 98, 72, 103, 86, 72, 'E');
  dado(w, 'E', 72, 86, 72);

  // east: a trampoline to the next floor, then a chimney between two walls
  cloth(101, 72, 83.6, 20, 1.4);
  ledge(w, 98, 90, 103, 111, 79, 'E');
  ledge(w, 94, 103, 97, 111, 79, null);
  dado(w, 'E', 90, 111, 79);
  w.box(100, 79, 107, 100, 84, 112, b('enamel-paper')); w.box(100, 85, 107, 100, 85, 112, b('brass', SHAPE.SLAB));     // three metres between the walls: that is what a leg can use
  w.box(94, 79, 112, 103, 82, 112, b('brick-red'));
  w.box(96, 79, 112, 97, 83, 112, b('rungs'));
  ledge(w, 94, 113, 103, 119, 84, 'E'); w.box(94, 83, 112, 103, 83, 112, b('tread-brass')); w.box(96, 83, 112, 97, 83, 112, b('rungs'));
  w.box(94, 84, 120, 103, 85, 121, b('brick-red')); w.box(94, 85, 120, 103, 85, 121, b('concrete-warm')); w.box(94, 85, 120, 103, 85, 120, b('tread-brass'));
  ledge(w, 94, 122, 103, 135, 87, 'E'); w.box(94, 82, 120, 103, 83, 121, b('brick-brown'));
  dado(w, 'E', 113, 119, 84); dado(w, 'E', 122, 135, 87);
  for (const z of [92, 103]) lamp(w, 104, 82, z, ON.E);
  lamp(w, 104, 90.4, 122, ON.E);

  // south, high over the landing: down a ramp for speed, seven metres of nothing, three boxes
  steps(w, 95, 130, 95, 135, -1, 0, 8, 87, -1);
  ledge(w, 82, 130, 87, 135, 83, 'S');
  ledge(w, 60, 130, 74, 135, 81, 'S');
  ledge(w, 54, 130, 59, 135, 83, 'S'); ledge(w, 48, 130, 53, 135, 85, 'S');
  dado(w, 'S', 82, 87, 83); dado(w, 'S', 60, 74, 81); dado(w, 'S', 54, 59, 83); dado(w, 'S', 48, 53, 85);
  for (const x of [85, 64, 51]) lamp(w, x, x === 85 ? 86.4 : x === 64 ? 84.4 : 88.4, 136, ON.S);

  // west again: three trampolines on consoles, and the last edge
  ledge(w, 40, 117, 47, 135, 87, 'W');
  dado(w, 'W', 117, 135, 87);
  cloth(43, 87, 119.6, 18);
  ledge(w, 40, 104, 46, 110, 89, 'W'); cloth(43, 89, 107.5, 18);
  ledge(w, 40, 92, 46, 98, 91, 'W'); cloth(43, 91, 95.6, 20);
  ledge(w, 40, 77, 45, 88, 97, 'W');
  ledge(w, 40, 72, 47, 76, 99, 'W');
  dado(w, 'W', 77, 88, 97); dado(w, 'W', 72, 76, 99);
  lamp(w, 40, 90.4, 130, ON.W); lamp(w, 40, 100.4, 86, ON.W);

  // north, at the height where the money ran out: two beams, and up onto the last boards
  w.box(48, 98, 74, 55, 98, 75, b('steel')); w.box(59, 98, 73, 66, 98, 74, b('steel'));
  w.box(70, 98, 72, 77, 98, 77, b('deck')); w.box(70, 97, 72, 77, 97, 72, b('steel-dark')); w.box(70, 97, 77, 77, 97, 77, b('steel-dark'));
  cloth(74.4, 99, 75, 26);
  w.box(80, 110, 70, 97, 110, 80, b('deck')); w.box(80, 110, 70, 97, 110, 70, b('tread-brass')); w.box(80, 110, 80, 97, 110, 80, b('tread-brass')); w.box(80, 110, 70, 80, 110, 80, b('tread-brass'));
  w.box(80, 109, 70, 97, 109, 70, b('steel-dark')); w.box(80, 109, 80, 97, 109, 80, b('steel-dark'));
  trestle(w, [81, 89, 97], [70], 44, 108); trestle(w, [81, 89, 97], [77], 72, 108);
  for (const x of [81, 89, 97]) { for (const y of [84, 97]) w.box(x, y, 70, x, y, 77, b('steel-dark')); w.box(x, 71, 70, x, 71, 77, b('steel-dark')); w.box(x, 108, 70, x, 108, 80, b('steel-dark')); }
  for (let z = 71; z < 80; z += 2) w.prop('core:fence', 97.6, 111, z + 1, { yaw: Math.PI / 2 });
  for (let x = 82; x < 97; x += 2) w.prop('core:fence', x + 1, 111, 70.4);
  w.prop('core:flag', 96, 111, 71.6);
  w.prop('core:bench', 94, 111, 72, { yaw: 0 });
  note(w, 95.8, 111, 77.5, ON.E, 'The top', 'This is as far as the money went.\nThe quick way down is behind you. Hold jump.\nI. A.');
}

// ── Drop: three times around, on the awning ─────────────────────────────────
export function drop(w) {
  const b = cellsOf(w);
  w.box(70, 63, 104, 73, 63, 113, b('deck')); w.box(70, 62, 106, 70, 62, 113, b('steel-dark')); w.box(73, 62, 106, 73, 62, 113, b('steel-dark'));
  w.box(70, 63, 104, 73, 63, 104, b('hazard'));

  ledge(w, 40, 82, 54, 90, 54, 'W');                       // 1
  ledge(w, 40, 109, 50, 115, 44, 'W');                     // 2
  ledge(w, 69, 125, 75, 135, 35, 'S');                     // 3
  ledge(w, 94, 101, 103, 107, 26, 'E');                    // 4
  ledge(w, 77, 72, 83, 83, 46, 'N');                       // 5, above the first wind
  ledge(w, 40, 97, 50, 103, 36, 'W');                      // 6
  ledge(w, 59, 125, 65, 135, 27, 'S');                     // 7
  ledge(w, 94, 115, 103, 121, 43, 'E');                    // 8, above the second wind
  ledge(w, 69, 72, 75, 83, 33, 'N');                       // 9
  ledge(w, 40, 101, 50, 107, 22, 'W');                     // 10
  for (const [y, z, wall] of [[57, 91, 'W'], [47, 116, 'W'], [39, 96, 'W'], [25, 108, 'W'], [29, 108, 'E'], [46, 122, 'E']]) lamp(w, wall === 'W' ? 40 : 104, y, z, ON[wall]);
  for (const [x, y] of [[76.5, 38], [66.5, 30]]) lamp(w, x, y, 136, ON.S);

  const wind = (x, y, z, height, scale, power, color) => {
    const r = Math.ceil(1.6 * scale);
    w.box(x - r, FLOOR, z - r, x + r, y - 1, z + r, b('brick-soot')); w.box(x - r, y - 1, z - r, x + r, y - 1, z + r, b('tread-brass'));
    w.prop('motion:updraft', x + 0.5, y, z + 0.5, { scale, data: { height, power, color } });
  };
  wind(90, 12, 82, 40, 2, 1.1, '#6aa8ff'); wind(97, 12, 130, 36, 2, 1.1, '#6aa8ff');
  const ring = (x, y, z, to, tilt = 0) => w.prop('motion:ring', x, y, z, { yaw: towards(to[0] - x, to[1] - z), data: { tilt, color: '#ffd27a' } });
  ring(56, 35.4, 121, [72, 129], -8);
  ring(86, 28, 119, [98, 104], -8);
  ring(64, 40, 88, [46, 100], -8);
  ring(86, 34.6, 98, [72, 79], -8);
}

// ── Wires: out through the open side and once around the house ──────────────
export function wires(w) {
  const b = cellsOf(w), rail = (x, y, z, data) => w.prop('motion:rail', x, y, z, { data: { ...data, color: '#ffd27a' } }), wire = (x, y, z, data) => w.prop('motion:wire', x, y, z, { data: { ...data, color: '#ffd27a' } });
  const tower = (x0, z0, x1, z1, top) => {
    ledge(w, x0, z0, x1, z1, top, null, { skin: 'deck', body: 'steel-dark' });
    for (const x of [x0, x1]) for (const z of [z0, z1]) w.box(x, FLOOR, z, x, top - 3, z, b('steel-dark'));
    for (let y = FLOOR + 9; y < top - 4; y += 10) {
      w.box(x0, y, z0, x1, y, z0, b('steel-dark', SHAPE.SLAB)); w.box(x0, y, z1, x1, y, z1, b('steel-dark', SHAPE.SLAB));
      w.box(x0, y, z0, x0, y, z1, b('steel-dark', SHAPE.SLAB)); w.box(x1, y, z0, x1, y, z1, b('steel-dark', SHAPE.SLAB));
    }
  };
  w.box(89, 63, 108, 94, 63, 113, b('deck')); w.box(89, 62, 108, 89, 62, 113, b('steel-dark')); w.box(94, 62, 108, 94, 62, 113, b('steel-dark'));
  rail(92, 64, 109.6, { dx: 0, dy: -8.6, dz: -46, sag: 1.5, bend: 0 });
  tower(84, 51, 98, 64, 55);                               // A
  wire(86, 55, 57, { dx: -52, dy: -10.6, dz: -7, sag: 1.6, bend: 0 });
  tower(20, 43, 36, 57, 44);                               // B
  // beams that reach out of the wall, with a lamp on each: something for the coin to hold on to
  for (const z of [68, 86, 104]) {
    w.box(14, 58, z, 37, 59, z + 1, b('steel-dark')); w.box(14, 57, z, 14, 57, z + 1, b('lamp-sodium')); w.box(26, 57, z, 26, 57, z + 1, b('lamp-sodium'));
    w.box(36, 50, z, 37, 57, z + 1, b('steel-dark'));
  }
  ledge(w, 30, 85, 37, 91, 32, 'E');
  tower(18, 116, 36, 131, 30);                             // C
  rail(28, 30, 128.5, { dx: 33, dy: -4, dz: 22.5, sag: 0, bend: 11 });
  tower(60, 145, 75, 157, 26);                             // D
  wire(72, 26, 151, { dx: 40, dy: -6.2, dz: -1, sag: 1.2, bend: 0 });
  tower(105, 142, 121, 156, 20);                           // E
  rail(106.4, 20, 146, { dx: -22.4, dy: -12, dz: -25, sag: 0, bend: -7 });
  w.box(83, FLOOR, 136, 95, FLOOR + 12, 137, 0);
  w.box(82, FLOOR, 135, 82, FLOOR + 13, 138, b('brick-cream')); w.box(96, FLOOR, 135, 96, FLOOR + 13, 138, b('brick-cream'));
  w.box(82, FLOOR + 13, 135, 96, FLOOR + 14, 138, b('brick-cream')); w.box(84, FLOOR + 13, 134, 94, FLOOR + 13, 134, b('bulbs'));
  note(w, 24.5, 44, 44.6, 0, 'The gap', 'Nothing here to walk on.\nHold the line, swing, let go at the top.\nThe awning works too. It is only slower.\nI. A.');
  note(w, 118, 20, 143.6, 0, 'Nearly', 'Turn around. The last rail goes back inside.\nI. A.');
}

// ── Hollow: a round shaft in which nothing weighs anything ──────────────────
const HX = 124, HZ = 106, HR = 15;
export function hollow(w) {
  const b = cellsOf(w), TOP = 112;
  w.cylinder(HX, FLOOR, HZ, HR + 2, TOP - FLOOR + 4, b('brick-soot'));
  w.cylinder(HX, 14, HZ, HR, TOP - 14, b('enamel-ink'), { hollow: 0 });
  w.cylinder(HX, 14, HZ, HR, TOP - 14, 0);
  for (let y = 24; y < TOP + 4; y += 16) w.cylinder(HX, y, HZ, HR + 3, 1, b('brass'), { hollow: 1 });
  w.cylinder(HX, 13, HZ, HR, 1, b('terrazzo-night'));
  for (let y = 20; y < TOP; y += 12) w.cylinder(HX, y, HZ, HR + 1, 1, b('enamel-plum'), { hollow: 1 });
  // eight lamps on every band, or one would swim in the dark
  for (let y = 20; y < TOP; y += 12) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; w.set(Math.round(HX + Math.cos(a) * (HR + 0.8)), y, Math.round(HZ + Math.sin(a) * (HR + 0.8)), b('lamp-warm')); }
  w.sphere(HX, TOP + 3, HZ, HR + 1, b('copper-old'), { half: true, hollow: 2 });
  w.cylinder(HX, TOP, HZ, HR, 4, 0);
  w.sphere(HX, TOP + 3, HZ, HR - 1, 0, { half: true });

  const inside = (x, z) => Math.hypot(x - HX, z - HZ) <= HR + 0.3;
  /** A floor with a gap at one end, edged with light. side: -1 only the west half, 1 only the east half, 0 all of it. */
  const floor = (y, north, side) => {
    for (let z = HZ - HR; z <= HZ + HR; z++) for (let x = HX - HR; x <= HX + HR; x++) {
      if (!inside(x, z) || (side < 0 && x > HX) || (side > 0 && x < HX)) continue;
      const d = north ? z - (HZ - HR) : HZ + HR - z;
      if (d > 9) w.set(x, y, z, b('steel-dark')); else if (d === 9) w.set(x, y, z, b('neon-violet'));
    }
  };
  w.box(HX, 62, HZ - HR, HX, 100, HZ + HR, b('enamel-dusk')); w.box(HX, 101, HZ - HR, HX, 101, HZ + HR, b('neon-violet'));
  w.box(HX, 62, HZ - HR, HX, 62, HZ + HR, b('brass'));
  floor(76, true, -1); floor(88, false, -1); floor(100, true, -1);
  floor(100, false, 1); floor(88, true, 1); floor(76, false, 1); floor(63, true, 1);
  floor(51, false, 0); floor(39, true, 0); floor(27, false, 0);
  for (let z = HZ - HR; z <= HZ + HR; z++) for (let x = HX - HR; x < HX; x++) if (inside(x, z)) w.set(x, 63, z, b('steel-dark'));       // under the entrance there is nothing to look for
  // round windows of coloured light in the wall, two to a floor
  for (const [y, side] of [[69, 0], [82, 0], [94, 0], [106, 0], [94, 1], [82, 1], [69, 1], [57, 1], [57, 0], [45, 0], [45, 1], [33, 1], [33, 0], [20, 1]]) {
    const x = side ? HX + HR + 1 : HX - 6, z = side ? HZ : HZ + (y % 2 ? -HR - 1 : HR + 1);
    if (side) w.box(x, y - 1, z - 1, x, y + 1, z + 1, b('window-cool')); else w.box(x - 1, y - 1, z, x + 1, y + 1, z, b('window-cool'));
  }
  // in at the height of the landing, out at the bottom
  for (const y of [64, 14]) { w.box(104, y, 103, 110, y + 5, 108, 0); w.box(104, y - 1, 102, 109, y - 1, 109, b('tread-brass')); w.box(103, y, 102, 104, y + 6, 102, b('brass')); w.box(103, y, 109, 104, y + 6, 109, b('brass')); w.box(103, y + 6, 102, 104, y + 6, 109, b('brass')); }
  w.box(109, 63, 102, 112, 63, 109, b('tread-brass'));
  w.box(100, 13, 103, 103, 13, 108, b('tread-brass')); w.box(100, FLOOR, 103, 103, 12, 108, b('brick-brown'));
  steps(w, 99, 103, 99, 108, -1, 0, 12, 14, -1);
  w.prop('motion:gravity', HX + 0.5, 14, HZ + 0.5, { data: { pull: 0, w: 32, h: 96, d: 32, show: false, color: '#d58bff' } });
}
