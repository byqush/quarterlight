// Over the Roofs: up with the lift, over the sweeper, across the canyon and round again, always a little higher.
//
//   x 0  2 3         12     17        25     31        39 40     z grows towards the plaza and the entrance, feet at
//     W |               z 2..5  C  12            T  22     | E    C: checkpoint 2, shutter, launch pad     T: finish, teleporter down
//     W |  tiles   |        |              |     platform  | E
//     W |  B  11   |        |  D  16       |     H  18     | E    B: checkpoint 1, plate and door
//     W |  platform|        |  floor turns |  two that turn| E
//     W |  A  10   | front  |  E  16    platform G  18     | E    A: start, sweeper      E: checkpoint 3   G: a quicker sweeper
//     W |  lift      plaza 1                                | E
//
// Whatever is lit leads on: teal bulbs show the edge one jumps from, ember lines the way. A fall zone fills the street below.

const HALF = Math.PI / 2;
const EMBER = '#ff7a3d', TEAL = '#38d6c4', ROSE = '#ff4f7b', BULB = '#ffd27a', SKY = '#6aa8ff';
const FEET = { a: 10, b: 11, c: 12, d: 16, e: 16, g: 18, h: 18, t: 22 };

/** The same "random" number for the same cell, on the server and in the ghost. */
const chance = (x, y, z) => { const n = Math.sin(x * 91.7 + y * 233.3 + z * 57.1) * 24634.6345; return n - Math.floor(n); };
const pane = (x, y, z) => { const c = chance(x, y, z); return c < 0.42 ? 'window-warm' : c < 0.54 ? 'window-cool' : c < 0.62 ? 'window-rose' : 'window-dark'; };

/** Windows in every second cell of the side of a box that lies between two corners. */
function windows(b, x0, z0, x1, z1, y0, y1) {
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const i = x1 > x0 ? x - x0 : z - z0, n = x1 > x0 ? x1 - x0 : z1 - z0;
    if (i > 0 && i < n && i % 2) b.block(x, y, z, pane(x, y, z));
  }
}
/** A house whose roof one runs on: dark walls full of windows, a bright band under a dark roof. */
function house(b, x0, z0, x1, z1, feet, wall, trim) {
  const top = feet - 1;
  b.box(x0, 1, z0, x1, top, z1, wall);
  for (const [xa, za, xb, zb] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) windows(b, xa, za, xb, zb, 3, top - 2);
  b.walls(x0, top, z0, x1, top, z1, trim);
  b.box(x0 + 1, top, z0 + 1, x1 - 1, top, z1 - 1, 'concrete-dark');
}
/** A row of bulbs in the edge of a roof: from here one jumps, or here one lands. */
const edge = (b, x0, z0, x1, z1, feet, id = 'bulbs-teal') => b.box(x0, feet - 1, z0, x1, feet - 1, z1, id);
/** A parapet, knee-high, where nobody should go over by accident. */
const parapet = (b, x0, z0, x1, z1, feet, id) => { b.box(x0, feet, z0, x1, feet, z1, id); b.box(x0, feet + 1, z0, x1, feet + 1, z1, 'marble-white', 'plate'); };
/** An arrow of light in a roof. dir: n (-Z), s, e. */
function arrow(b, x, z, dir, feet, id = 'neon-ember') {
  for (let i = -1; i <= 1; i++) { const k = Math.abs(i); if (dir === 'n') b.block(x + i, feet - 1, z + k, id); else if (dir === 's') b.block(x + i, feet - 1, z - k, id); else b.block(x - k, feet - 1, z + i, id); }
}

function skyline(b, w, d) {
  const side = (x0, x1, face, list) => { for (const [z0, z1, h, wall, trim] of list) { b.box(x0, 1, z0, x1, h, z1, wall); windows(b, face, z0, face, z1, 3, h - 1); b.box(x0, h, z0, x1, h, z1, trim); b.box(x0, h + 1, z0, x1, h + 1, z1, trim, 'slab'); } };
  side(0, 1, 1, [[0, 6, 22, 'brick-ink', 'plaster-dusk'], [7, 13, 17, 'brick-rose', 'brick-cream'], [14, 22, 20, 'brick-soot', 'plaster-teal'], [23, 30, 15, 'brick-brown', 'plaster-ochre'], [31, 39, 18, 'brick-ink', 'plaster-rose'], [40, d - 1, 7, 'brick-rose', 'brick-cream']]);
  side(w - 2, w - 1, w - 2, [[0, 8, 26, 'brick-teal', 'brick-cream'], [9, 17, 21, 'brick-ink', 'plaster-rose'], [18, 26, 25, 'brick-soot', 'plaster-dusk'], [27, 34, 20, 'brick-brown', 'plaster-teal'], [35, 39, 24, 'brick-ink', 'brick-cream'], [40, d - 1, 7, 'brick-teal', 'plaster-dusk']]);
  for (const [x0, x1, h, wall, trim] of [[2, 8, 19, 'plaster-teal', 'brick-cream'], [9, 14, 23, 'brick-soot', 'plaster-rose'], [15, 20, 18, 'brick-red', 'plaster-dusk'], [21, 26, 21, 'brick-ink', 'brick-cream'], [27, 33, 25, 'brick-rose', 'plaster-teal'], [34, w - 3, 27, 'brick-soot', 'plaster-ochre']]) {
    b.box(x0, 1, 0, x1, h, 1, wall); windows(b, x0, 1, x1, 1, 13, h - 1); b.box(x0, h, 0, x1, h, 1, trim); b.box(x0, h + 1, 0, x1, h + 1, 1, trim, 'slab');
  }
}

/** The street at the bottom, seen from above: wet asphalt, lamps, a taxi rank of light. */
function street(b, w, d) {
  b.box(0, 0, 0, w - 1, 0, d - 1, 'asphalt');
  for (let z = 3; z < 38; z += 4) b.box(14, 0, z, 14, 0, z + 1, 'road-white');
  for (const x of [12, 16]) b.box(x, 0, 6, x, 0, 38, 'neon-rose');
  for (const z of [9, 26]) b.box(3, 0, z, 11, 0, z, 'neon-teal');
  for (let z = 7; z < 38; z += 4) b.box(28, 0, z, 28, 0, z + 1, 'road-white');
  for (const x of [26, 30]) b.box(x, 0, 6, x, 0, 38, 'neon-teal');
  b.box(17, 0, 7, 24, 0, 8, 'neon-ember'); b.box(17, 0, 23, 24, 0, 23, 'neon-ember'); b.box(31, 0, 23, 38, 0, 23, 'neon-rose'); b.box(31, 0, 10, 38, 0, 10, 'neon-ember');
  for (let z = 40; z < d; z++) for (let x = 2; x < w - 2; x++) b.block(x, 0, z, (x + z) % 4 === 0 || (x - z + 100) % 4 === 0 ? 'terrazzo-rose' : 'terrazzo-night');
  b.box(19, 0, 40, 22, 0, d - 1, 'carpet-theatre');
  for (const x of [18, 23]) b.box(x, 0, 40, x, 0, d - 1, 'brass');
}

function houses(b) {
  const { a, b: two, c, d, e, g, h, t } = FEET;
  house(b, 3, 31, 11, 39, a, 'brick-ink', 'brick-cream');
  house(b, 3, 14, 11, 21, two, 'brick-rose', 'plaster-dusk');
  house(b, 3, 2, 24, 5, c, 'brick-brown', 'plaster-teal');
  house(b, 17, 10, 24, 18, d, 'brick-soot', 'plaster-rose');
  house(b, 17, 28, 24, 39, e, 'brick-ink', 'brick-cream');
  house(b, 31, 29, 38, 39, g, 'brick-teal', 'brick-cream');
  house(b, 31, 12, 38, 17, h, 'brick-brown', 'plaster-ochre');
  house(b, 31, 2, 38, 8, t, 'brick-soot', 'plaster-rose');
  // The front between the houses hides the street behind it.
  b.box(2, 1, 39, 2, a, 39, 'brick-soot'); b.box(39, 1, 39, 39, g - 1, 39, 'brick-soot');
  b.box(25, 1, 38, 30, 12, 39, 'brick-red'); windows(b, 25, 39, 30, 39, 5, 10); b.box(25, 12, 38, 30, 12, 39, 'brass'); b.box(25, 13, 38, 30, 13, 39, 'brass', 'slab');
  b.box(26, 1, 39, 29, 2, 39, 'window-rose'); b.box(25, 3, 39, 30, 3, 39, 'enamel-mustard');
  b.box(12, 1, 38, 16, 13, 39, 'brick-soot'); windows(b, 12, 39, 16, 39, 7, 9); b.box(12, 13, 38, 16, 13, 39, 'brass'); b.box(12, 14, 38, 16, 14, 39, 'brass', 'slab');
  b.box(13, 1, 39, 15, 3, 39, 'enamel-ember'); b.box(14, 1, 39, 14, 2, 39, 'window-warm'); b.box(12, 4, 39, 16, 4, 39, 'bulbs-chase');
  for (const [x0, x1] of [[3, 5], [9, 11], [18, 23], [32, 37]]) { b.box(x0, 2, 39, x1, 2, 39, 'window-warm'); b.box(x0, 1, 39, x1, 1, 39, 'enamel-ink'); b.box(x0, 3, 39, x1, 3, 39, x0 < 12 ? 'enamel-teal' : 'enamel-plum'); }
  b.box(6, 1, 39, 8, a - 1, 39, 'enamel-ink');                     // behind the lift
  for (const x of [5, 9]) b.box(x, 4, 39, x, a - 1, 39, 'bulbs');
}

function roofA(b) {
  const y = FEET.a;
  parapet(b, 3, 39, 5, 39, y, 'brick-ink'); parapet(b, 9, 39, 11, 39, y, 'brick-ink');
  parapet(b, 3, 31, 3, 38, y, 'brick-ink');
  edge(b, 4, 31, 11, 31, y); arrow(b, 7, 35, 'n', y);
  b.prop('lift', 'logic:lift', 7.5, 1, 41.5, { data: { rise: y - 1.3, speed: 4, color: BULB } });
  b.prop('start', 'logic:start', 7.6, y, 38.2);
  // The arm leaves a quiet metre at the edge, where one waits for the platform, and nobody slips by at the sides.
  b.prop('arm', 'logic:spinner', 8, y, 34.8, { data: { length: 2.6, seconds: 4, color: ROSE } });
  for (const x of [4, 11]) b.box(x, y, 34, x, y, 35, 'machine-vent').box(x, y + 1, 34, x, y + 1, 35, 'grate', 'slab');
  b.prop('ferry', 'logic:platform', 7.5, y - 0.4, 29.4, { data: { dx: 0, dy: 1, dz: -5.8, w: 2.6, d: 2.6, seconds: 2.4, wait: 0.9, color: EMBER } });
}

/** A plate that remembers for four seconds, and a door across the roof: step on it and run. */
function roofB(b) {
  const y = FEET.b;
  edge(b, 4, 21, 10, 21, y); edge(b, 4, 14, 10, 14, y);
  parapet(b, 3, 18, 3, 21, y, 'brick-rose'); parapet(b, 11, 18, 11, 21, y, 'brick-rose');
  b.box(3, y, 17, 11, y + 3, 17, 'brick-ink').box(3, y + 4, 17, 11, y + 4, 17, 'brass', 'slab').box(6, y, 17, 8, y + 2, 17, null);
  for (const x of [4, 10]) b.block(x, y + 1, 17, 'window-cool');
  b.prop('one', 'logic:checkpoint', 7.5, y, 20.6, { data: { n: 1, w: 6 } });
  b.prop('plate', 'logic:plate', 9.6, y, 19, { data: { color: TEAL } });
  b.prop('keep', 'logic:memory', 4.7, y, 18.4).prop('later', 'logic:delay', 5.6, y, 18.4, { data: { seconds: 4 } });
  b.prop('door', 'logic:door', 7.5, y, 17.5, { data: { w: 3, h: 3, hand: false, color: TEAL } });
  b.wire('plate.stepped', 'keep.on').wire('plate.stepped', 'later.cancel').wire('plate.left', 'later.in').wire('later.out', 'keep.off').wire('keep.state', 'door.open');
  // Three tiles, from side to side. The one in the middle keeps its own time.
  const tile = (x, up, z, data) => b.prop(null, 'logic:phase', x, y + up - 0.4, z, { data: { color: SKY, ...data } });
  tile(6.2, 0.2, 12.4, { on: 0.9, off: 1.6 });
  tile(9, 0.5, 10, { kind: 'beat', on: 2.2, off: 1.3 });
  tile(6.2, 0.8, 7.6, { on: 0.9, off: 1.6 });
}

function roofC(b) {
  const y = FEET.c;
  edge(b, 4, 5, 9, 5, y); arrow(b, 11, 4, 'e', y); arrow(b, 17, 4, 'e', y);
  parapet(b, 3, 2, 3, 4, y, 'brick-brown');
  b.prop('two', 'logic:checkpoint', 8.6, y, 4, { yaw: -HALF, data: { n: 2, w: 3.8 } });
  // The shutter hangs in a fin that reaches out over the street, so that nobody jumps around it.
  b.box(13, y, 2, 13, y + 4, 6, 'enamel-ink').box(13, y + 5, 2, 13, y + 5, 6, 'brass', 'slab').box(13, y, 3, 13, y + 2, 4, null).box(13, y - 1, 6, 13, y - 1, 6, 'enamel-ink');
  b.prop('shutter', 'logic:shutter', 13.5, y, 4, { yaw: -HALF, data: { w: 2, h: 3, hand: false, color: EMBER } });
  b.prop('eye', 'logic:zone', 13, y, 4, { data: { w: 7, h: 3, d: 4 } }).wire('eye.inside', 'shutter.open');
  b.box(19, y - 1, 5, 22, y - 1, 5, 'bulbs-teal');
  b.prop('pad', 'logic:launch', 21, y, 4, { yaw: Math.PI, data: { up: 17, ahead: 10, color: TEAL } });
}

/** Where the pad throws people, a floor that turns, and the last checkpoint. */
function middle(b) {
  const { d: y } = FEET;
  edge(b, 18, 10, 23, 10, y); edge(b, 18, 18, 23, 18, y); arrow(b, 20, 14, 's', y);
  b.prop('wheel', 'logic:spinner', 21, y - 0.3, 23.5, { data: { kind: 'disc', length: 3.3, seconds: 5, color: ROSE } });
  edge(b, 18, 28, 23, 28, y); edge(b, 24, 32, 24, 36, y); arrow(b, 22, 34, 'e', y);
  b.prop('three', 'logic:checkpoint', 21, y, 30.6, { yaw: Math.PI, data: { n: 3, w: 6 } });
  parapet(b, 17, 39, 24, 39, y, 'brick-ink'); parapet(b, 17, 32, 17, 38, y, 'brick-ink');
}

/** The way home is the highest: a quicker sweeper, two floors that turn against each other, a last ride up. */
function east(b) {
  const { e, g, h, t } = FEET, x = 35;
  b.prop('ferry2', 'logic:platform', 26.5, e - 0.4, 34.5, { data: { dx: 3, dy: g - e, dz: 0, w: 2.4, d: 2.4, seconds: 2, wait: 0.9, color: EMBER } });
  edge(b, 31, 32, 31, 36, g); edge(b, 32, 29, 37, 29, g); arrow(b, x, 34, 'n', g);
  parapet(b, 31, 39, 38, 39, g, 'brick-teal'); parapet(b, 38, 29, 38, 38, g, 'brick-teal');
  b.prop('arm2', 'logic:spinner', 34.6, g, 33.2, { data: { length: 2.4, seconds: 2.8, back: true, color: TEAL } });
  b.prop('cog1', 'logic:spinner', x, g - 0.3, 26, { data: { kind: 'disc', length: 2.1, seconds: 4, color: BULB } });
  b.prop('cog2', 'logic:spinner', x, g - 0.3, 20.7, { data: { kind: 'disc', length: 2.1, seconds: 4, back: true, color: TEAL } });
  edge(b, 32, 17, 37, 17, h); edge(b, 32, 12, 37, 12, h); arrow(b, x, 14, 'n', h);
  b.prop('ferry3', 'logic:platform', x, h - 0.4, 10.5, { data: { dx: 0, dy: t - h, dz: 0, w: 2.6, d: 2.6, seconds: 2, wait: 1, color: EMBER } });
  edge(b, 32, 8, 37, 8, t);
  b.prop('finish', 'logic:finish', x, t, 6.6);
  parapet(b, 31, 2, 31, 7, t, 'brick-soot'); parapet(b, 38, 2, 38, 7, t, 'brick-soot');
  b.prop('down', 'logic:telepad', x, t, 3.6, { data: { color: BULB } }).prop('home', 'logic:telepad', 11.8, 1, 43.6, { data: { color: BULB } }).wire('down.sent', 'home.arrive');
  b.prop('left', 'logic:confetti', 32.7, t, 4, { yaw: -HALF / 2 }).prop('right', 'logic:confetti', 37.3, t, 4, { yaw: HALF / 2 });
  b.wire('finish.finished', 'left.fire').wire('finish.finished', 'right.fire');
}

/** Tanks, vents, signs: what stands on roofs. Nothing of it is in the way. */
function clutter(b) {
  const { a, b: two, c, d, e, g, h, t } = FEET;
  b.box(4, two, 15, 4, two, 15, 'machine-vent').box(10, two, 15, 10, two, 15, 'machine-vent');
  b.box(23, c, 2, 24, c + 1, 2, 'machine-vent').block(16, c, 2, 'lamp-warm').block(10, c, 2, 'lamp-warm');
  b.block(17, d, 17, 'lamp-warm').block(24, d, 17, 'lamp-warm').block(17, e, 29, 'lamp-warm').block(24, e, 29, 'lamp-warm').block(11, a, 32, 'lamp-warm');
  for (const x of [17, 24]) b.box(x, d, 11, x, d + 1, 11, 'steel-dark', 'post');
  const wall = (type, x, y, z, yaw, data, scale = 1) => b.prop(null, type, x, y, z, { yaw, data, scale });
  wall('core:neon', 10.1, two + 2.2, 18.02, 0, { text: 'STEP, RUN', color: TEAL, border: true }, 0.52);
  wall('core:neon', 9, 15, 2.02, 0, { text: 'DO NOT LOOK DOWN', color: ROSE, border: true });
  wall('core:neon', 18.4, 14.6, 2.02, 0, { text: 'FLY', color: TEAL, border: true });
  wall('core:neon', 2.02, 13, 27, HALF, { text: 'WIDER THAN IT LOOKS', color: EMBER, border: true });
  b.block(37, g, 38, 'lamp-warm').block(38, h, 12, 'lamp-warm').block(31, h, 12, 'lamp-warm').block(32, t, 2, 'lamp-warm').block(37, t, 2, 'lamp-warm');
  b.box(31, h, 15, 31, h, 16, 'machine-vent');
  wall('core:neon', 39.98, 21, 23.5, -HALF, { text: 'ROUND WE GO', color: ROSE, border: true });
  wall('core:neon', 35, 19.4, 9.02, 0, { text: 'ONE MORE', color: TEAL, border: true });
  wall('core:marquee', 21, 10.5, 40.02, 0, { text: 'OVER THE ROOFS', back: BULB, frame: EMBER });
}

function plaza(b, d) {
  b.prop(null, 'core:arch', 21, 1, d - 1.6, { data: { text: 'OVER THE ROOFS', color: EMBER } });
  b.prop('game', 'logic:game', 16.4, 1, 43, { data: { title: 'OVER THE ROOFS', kind: 'run', color: EMBER } });
  b.prop(null, 'logic:board', 14.5, 5, 40.02);
  b.prop(null, 'core:notice-board', 4, 1, 44.6, { yaw: 0.5, data: { title: 'HOW IT GOES', text: 'The lift takes you up. Your clock starts under the first line.\n\nThree checkpoints. If you fall, you are back at the last one.' } });
  b.prop(null, 'core:lamp-globe', 4, 1, 41.2).prop(null, 'core:lamp-globe', 24.6, 1, 41.4).prop(null, 'core:lamp-globe', 37.6, 1, 41.4);
  b.prop(null, 'core:bench', 28, 1, 41, {}).prop(null, 'core:vending', 31.2, 1, 40.6, { data: { text: 'COLD FIZZ', color: TEAL } }).prop(null, 'core:bench', 34.5, 1, 41, {}).prop(null, 'core:tree-cherry', 35, 1, 45, { scale: 0.85 });
  for (const x of [5, 12, 30, 37]) b.prop(null, 'core:planter', x, 1, d - 0.9, { data: { color: x < 14 ? ROSE : BULB } });
}

export default {
  id: 'parkour', title: 'Over the Roofs', icon: 'move', players: '1 or more', minutes: 3, size: [42, 30, 48],
  blurb: 'Moving platforms, fading tiles, a long way down. Falling costs you only seconds.',
  build(b) {
    const [w, , d] = b.size;
    street(b, w, d);
    skyline(b, w, d);
    houses(b);
    roofA(b);
    roofB(b);
    roofC(b);
    middle(b);
    east(b);
    clutter(b);
    plaza(b, d);
    b.prop('fall', 'logic:reset', 21, 1, 20.5, { data: { w: 38, h: 3, d: 37 } });
  },
};
