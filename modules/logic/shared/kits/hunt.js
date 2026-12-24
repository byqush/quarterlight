// Stray Sparks: the yard behind an old change office. Two containers, a water tank on stilts, a back corridor, a fire escape, a garden
// that has been let go, and in the middle the one coin nobody could carry away. Every way up is stairs or crates of one metre, so
// everybody reaches every spark; the high ones are farther and count for more. test/wiring.test.js walks to each of them.

const FACE = { AWAY: 0, RIGHT: 1, FRONT: 2, LEFT: 3 };      // where stairs rise to, as the plan is drawn: +Z, +X, -Z, -X
const TEAL = '#38d6c4', ROSE = '#ff4f7b';

/** One spark in the middle of a cell. High ones wait for the next game, the common ones roll back in for whoever comes later. */
const spark = (b, x, y, z, points = 1) => b.prop(null, 'logic:pickup', x + 0.5, y, z + 0.5, { data: points === 1 ? { back: 25 } : { points, color: points === 2 ? TEAL : ROSE } });

function ground(b, w, d) {
  b.box(0, 0, 0, w - 1, 0, d - 1, 'cobble-dark');
  b.box(13, 0, 19, 18, 0, d - 1, 'paving').box(12, 0, 19, 12, 0, d - 1, 'kerb').box(19, 0, 19, 19, 0, d - 1, 'kerb');
  b.box(9, 0, 12, 22, 0, 19, 'paving-dark');
  b.box(1, 0, 20, 10, 0, 30, 'grass-dusk').box(5, 0, 20, 6, 0, 24, 'gravel');
}

function walls(b) {
  for (const x of [0, 31]) b.box(x, 1, 0, x, 3, 31, 'brick-soot').box(x, 4, 0, x, 4, 31, 'concrete-dark', 'slab');
  for (const [x0, x1] of [[1, 10], [21, 30]]) b.box(x0, 1, 31, x1, 2, 31, 'brick-soot').box(x0, 3, 31, x1, 3, 31, 'concrete-dark', 'slab');
  for (const x of [11, 20]) b.box(x, 1, 31, x, 4, 31, 'brick-red').block(x, 5, 31, 'lamp-warm');
  b.prop(null, 'core:arch', 16, 1, 31.5, { data: { text: 'STRAY SPARKS', color: '#ffd27a' } });
}

/** The change office at the back, with a corridor from door to door and a fire escape in front of it. */
function office(b) {
  b.box(4, 1, 0, 27, 9, 3, null);
  b.box(4, 1, 0, 27, 9, 0, 'brick-brown').box(4, 1, 1, 4, 9, 2, 'brick-red').box(27, 1, 1, 27, 9, 2, 'brick-red').box(4, 1, 3, 27, 8, 3, 'brick-red');
  b.box(5, 0, 1, 26, 0, 2, 'floor-diner').box(5, 4, 1, 26, 4, 2, 'plank-walnut').box(5, 9, 1, 26, 9, 2, 'concrete-dark');
  b.box(4, 1, 3, 27, 1, 3, 'brick-soot').box(4, 8, 3, 27, 8, 3, 'bulbs-chase').box(4, 9, 3, 27, 9, 3, 'concrete-warm');
  for (const x of [7, 19]) b.box(x, 1, 3, x + 1, 3, 3, null).box(x, 4, 3, x + 1, 4, 3, 'concrete-warm');
  for (const [x, id] of [[5, 'window-warm'], [9, 'window-dark'], [21, 'window-rose'], [25, 'window-warm']]) b.box(x, 6, 3, x + 1, 7, 3, id);
  for (const x of [11, 23]) b.box(x, 2, 3, x + 1, 2, 3, 'window-warm');
  for (const x of [6, 13, 20, 25]) b.block(x, 4, 1, 'lamp-candle');
  b.prop(null, 'core:neon', 16, 6.35, 4.02, { data: { text: 'SPARKS', color: '#ff7a3d' } });
  b.prop(null, 'core:lamp-wall', 16, 2.4, 4.02);

  b.box(9, 4, 4, 21, 4, 5, 'tread');
  for (const [x, y] of [[25, 1], [24, 2], [23, 3], [22, 4]]) { b.box(x, y, 4, x, y, 5, 'tread', 'stairs', FACE.LEFT); if (y > 1) b.box(x, y - 1, 4, x, y - 1, 5, 'steel-dark'); }
  b.box(11, 5, 5, 21, 5, 5, 'grate', 'panel', 2);
  for (const x of [12, 18]) b.box(x, 1, 5, x, 3, 5, 'steel-dark', 'post');
}

/** Two containers: the lower one is open towards the yard, the upper one lies across it and can be walked through and over. */
function containers(b) {
  b.box(2, 1, 8, 5, 2, 18, 'corrugated-red').box(3, 1, 9, 4, 2, 18, null).box(2, 3, 8, 5, 3, 18, 'corrugated-red').box(3, 0, 9, 4, 0, 18, 'plywood');
  b.box(2, 4, 8, 10, 5, 11, 'corrugated-teal').box(6, 3, 8, 10, 3, 11, 'corrugated-teal').box(3, 4, 9, 10, 5, 10, null).box(2, 6, 8, 10, 6, 11, 'corrugated-teal');
  b.box(3, 4, 11, 4, 5, 11, null).block(6, 6, 9, 'lamp-candle').block(4, 3, 14, 'lamp-candle');
  for (const z of [8, 11]) b.box(10, 1, z, 10, 2, z, 'steel-dark', 'post');
  b.box(6, 1, 16, 6, 1, 16, 'crate').box(6, 1, 15, 6, 2, 15, 'crate').block(7, 1, 15, 'crate');
  // from the fire escape up to the roof of the upper one
  b.box(9, 4, 6, 10, 4, 7, 'tread').box(9, 5, 7, 10, 5, 7, 'steel-dark').box(9, 5, 6, 10, 5, 6, 'tread', 'stairs', FACE.AWAY).box(9, 6, 7, 10, 6, 7, 'tread', 'stairs', FACE.AWAY);
  b.box(10, 1, 7, 10, 3, 7, 'steel-dark', 'post');
}

/** The water tank, on a deck one can stand on and hide under. */
function tank(b) {
  b.box(25, 3, 9, 30, 3, 14, 'deck');
  for (const x of [25, 30]) for (const z of [9, 14]) b.box(x, 1, z, x, 2, z, 'log-walnut', 'post');
  for (const [z, y] of [[17, 1], [16, 2], [15, 3]]) { b.box(26, y, z, 27, y, z, 'plank-walnut', 'stairs', FACE.FRONT); if (y > 1) b.box(26, y - 1, z, 27, y - 1, z, 'log-walnut'); }
  for (let y = 4; y <= 8; y++) for (let x = 27; x <= 30; x++) for (let z = 9; z <= 12; z++) {
    if ((x === 27 || x === 30) && (z === 9 || z === 12)) continue;
    b.block(x, y, z, y === 4 || y === 8 ? 'steel-dark' : 'plank-red');
  }
  b.box(28, 9, 10, 29, 9, 11, 'copper-old', 'slab');
  b.box(25, 4, 9, 25, 4, 14, 'grate', 'panel', 1).block(28, 3, 12, 'lamp-candle');
}

function coin(b) {
  b.box(11, 1, 14, 20, 1, 18, 'stone-smooth', 'slab').box(12, 1, 15, 19, 1, 17, 'stone-brick');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const r = Math.hypot(x - 3.5, y - 3.5), slot = (x === 3 || x === 4) && y > 1 && y < 6;
    if (r < 4) b.block(12 + x, 2 + y, 16, slot ? 'bulbs' : r > 3.1 ? 'gold' : 'bronze');
  }
}

/** A concrete pipe to run through, the change booth, and the garden behind its hedges. */
function corners(b) {
  b.box(20, 1, 8, 22, 3, 13, 'concrete').box(21, 1, 8, 21, 2, 13, null).block(21, 3, 11, 'lamp-candle');
  b.box(20, 3, 13, 22, 3, 13, 'hazard').box(20, 3, 8, 22, 3, 8, 'hazard');
  b.block(23, 1, 13, 'crate').box(23, 1, 12, 23, 2, 12, 'crate');

  b.box(22, 1, 22, 27, 4, 26, 'enamel-teal').box(23, 1, 23, 26, 4, 25, null).box(22, 1, 22, 27, 1, 26, 'enamel-ink').box(23, 1, 23, 26, 1, 25, null);
  b.box(24, 1, 22, 25, 3, 22, null).box(23, 0, 23, 26, 0, 25, 'floor-arcade').box(22, 5, 22, 27, 5, 26, 'enamel-paper', 'slab').box(23, 5, 23, 26, 5, 25, 'lamp-paper', 'slab');
  b.box(22, 4, 26, 27, 4, 26, 'enamel-ember').box(22, 2, 24, 22, 3, 24, 'window-warm');
  b.prop('board', 'logic:board', 25, 1.15, 27.02);

  b.box(2, 1, 20, 4, 2, 20, 'hedge').box(7, 1, 20, 10, 2, 20, 'hedge').box(10, 1, 21, 10, 2, 24, 'hedge').box(10, 1, 27, 10, 2, 30, 'hedge').box(1, 1, 25, 6, 2, 25, 'hedge').block(6, 1, 26, 'hedge');
  b.prop(null, 'core:tree-plane', 8, 1, 23).prop(null, 'core:bench', 8.4, 1, 29.6, { yaw: Math.PI }).prop(null, 'core:bush-flower', 1.9, 1, 23.9).prop(null, 'core:lamp-low', 6.5, 1, 24.4);

  b.box(1, 1, 1, 1, 2, 1, 'crate').block(2, 1, 1, 'crate').block(1, 1, 2, 'crate');
  b.prop(null, 'core:barrel', 3.4, 1, 6.6).prop(null, 'core:vending', 29.4, 1, 0.7, { data: { text: 'TONIC', color: '#38d6c4' } });
  b.prop(null, 'core:barrel', 30.3, 1, 21.6).prop(null, 'core:barrel', 29.4, 1, 21.3).prop(null, 'core:crate', 30.2, 1, 26.4).prop(null, 'core:barrel', 27.6, 1, 9.8).prop(null, 'core:barrel', 26.7, 1, 10.4);
}

function lights(b) {
  b.prop(null, 'core:lamp-globe', 11.5, 1, 21.5).prop(null, 'core:lamp-globe', 20.5, 1, 21.5).prop(null, 'core:lamp-street', 8.3, 1, 18.6).prop(null, 'core:lamp-low', 29.7, 1, 19.4).prop(null, 'core:lamp-low', 28.6, 1, 4.6);
}

function sparks(b) {
  spark(b, 13, 1.5, 18); spark(b, 17, 2, 15);                                                            // the big coin, before and behind
  spark(b, 5, 1, 1); spark(b, 14, 1, 2); spark(b, 25, 1, 1); spark(b, 16, 1, 5);                         // corridor and under the fire escape
  spark(b, 29, 1, 3); spark(b, 1, 1, 13); spark(b, 3, 1, 9); spark(b, 8, 1, 9);                          // behind and in the containers
  spark(b, 3, 1, 22); spark(b, 2, 1, 27); spark(b, 8, 1, 27);                                            // the garden
  spark(b, 23, 1, 23); spark(b, 26, 1, 20); spark(b, 29, 1, 28);                                         // the booth
  spark(b, 29, 1, 10); spark(b, 21, 1, 10); spark(b, 24, 1, 15); spark(b, 10, 1, 13);
  spark(b, 1, 3, 1, 2); spark(b, 4, 4, 17, 2); spark(b, 21, 4, 9, 2); spark(b, 26, 4, 9, 2); spark(b, 30, 4, 13, 2); spark(b, 20, 5, 4, 2); spark(b, 13, 5, 4, 2);
  spark(b, 9, 4, 9, 3); spark(b, 3, 7, 9, 3); spark(b, 7, 7, 10, 3);                                     // the upper container, inside and on top
}

export default {
  id: 'hunt', title: 'Stray Sparks', icon: 'sparkles', players: '1 to 12', minutes: 2, size: [32, 12, 32],
  blurb: 'Sparks have rolled into every corner of the yard. Ninety seconds, and the high ones count for more.',
  build(b) {
    const [w, , d] = b.size;
    ground(b, w, d);
    walls(b);
    office(b);
    containers(b);
    tank(b);
    coin(b);
    corners(b);
    lights(b);
    sparks(b);
    // The rules, and three wires that show what wires are for.
    b.prop('game', 'logic:game', 20.5, 1, 28.5, { data: { title: 'STRAY SPARKS', kind: 'round', seconds: 90, color: '#38d6c4' } });
    b.prop('horn', 'logic:chime', 21.8, 1, 28.4, { data: { sound: 'horn' } });
    b.prop('left', 'logic:confetti', 11.5, 1.5, 16.5).prop('right', 'logic:confetti', 20.5, 1.5, 16.5);
    b.prop('lamp', 'logic:lamp', 12.5, 2, 17.5).prop('light', 'logic:lamp', 19.5, 2, 17.5);
    b.wire('game.started', 'horn.play').wire('game.won', 'left.fire').wire('game.won', 'right.fire').wire('game.running', 'lamp.light').wire('game.running', 'light.light');
  },
};
