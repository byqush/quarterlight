// Street Sprint: down Main Street, through two alleys and the back lane, up the station stairs, home over the roofs.
//
//   x  0  2        11        21   25    30   34     40       48        z grows towards the plaza and the entrance
//      W | Main St | block A | al.1 | B | al.2 | C  | Station | E      ground: Main north, alley 1 south, back lane, alley 2 north, Station south
//      W |         |         |      |   |      |    | stairs  | E      roofs:  C north, B south, round the tank on A, over the row house
//      W |  <-- first leg   plaza: stairs down, finish    start | E      and down the red stairs into the finish

const HALF = Math.PI / 2;
const ROOF = 6;                          // feet on the roofs of the blocks
const COPING = 'marble-white';

/** The same "random" number for the same cell, on the server and in the ghost. */
const chance = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
const pane = (x, y, z) => { const c = chance(x, y, z); return c < 0.5 ? 'window-warm' : c < 0.6 ? 'window-cool' : c < 0.67 ? 'window-rose' : 'window-dark'; };

/** A block of houses with a flat roof one can run on. shops: colours of the shop fronts, they change every five metres. */
function block(b, x0, z0, x1, z1, wall, trim, shops) {
  const top = ROOF - 1;
  b.box(x0, 1, z0, x1, top, z1, wall);
  b.box(x0 + 1, top, z0 + 1, x1 - 1, top, z1 - 1, 'concrete-dark');
  const face = (x, z, i) => {
    const m = i % 5, shop = shops[Math.floor(i / 5) % shops.length];
    b.block(x, 1, z, m === 4 ? 'plank-walnut' : 'stone-smooth');
    b.block(x, 2, z, m === 0 ? wall : m === 4 ? 'plank-walnut' : 'window-warm');
    b.block(x, 3, z, shop);
    b.block(x, 4, z, i % 2 ? pane(x, 4, z) : wall);
    b.block(x, top, z, trim);
  };
  for (let z = z0; z <= z1; z++) { face(x0, z, z - z0); face(x1, z, z - z0 + 2); }
  for (let x = x0; x <= x1; x++) { face(x, z0, x - x0 + 1); face(x, z1, x - x0 + 3); }
  // a parapet with a coping: too high to stumble over, low enough to look over
  b.walls(x0, ROOF, z0, x1, ROOF, z1, trim);
  for (let z = z0; z <= z1; z++) for (const x of [x0, x1]) b.block(x, ROOF + 1, z, COPING, 'plate');
  for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) b.block(x, ROOF + 1, z, COPING, 'plate');
}
/** An opening in a parapet. */
const gap = (b, x0, z0, x1, z1) => b.box(x0, ROOF, z0, x1, ROOF + 1, z1, null);

/** One house of the skyline: a front of windows that nobody can enter. */
function house(b, x0, z0, x1, z1, h, wall, trim, front) {
  b.box(x0, 1, z0, x1, h, z1, wall);
  for (let y = 4; y < h; y += 2) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    const i = front === 'x' ? z - z0 : x - x0, n = front === 'x' ? z1 - z0 : x1 - x0;
    if (i > 0 && i < n && i % 2) b.block(x, y, z, pane(x, y, z));
  }
  b.box(x0, 3, z0, x1, 3, z1, trim);
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {                 // the ground floor: a door, and windows on both sides of it
    const i = front === 'x' ? z - z0 : x - x0, n = front === 'x' ? z1 - z0 : x1 - x0, door = n >> 1;
    if (i === door) b.box(x, 1, z, x, 2, z, chance(x0, 1, z0) < 0.5 ? 'plank-teal' : 'plank-walnut'); else if (i > 0 && i < n && (i - door) % 3) b.block(x, 2, z, pane(x, 2, z));
    if (i !== door) b.block(x, 1, z, 'stone-smooth');
  }
  b.box(x0, h, z0, x1, h, z1, trim);
  b.box(x0, h + 1, z0, x1, h + 1, z1, trim, 'slab');
}

/** An arrow of light in the ground. dir: n, s, e, w; half: how far its arms reach. */
function arrow(b, x, y, z, dir, half, id) {
  for (let i = -half; i <= half; i++) {
    const back = Math.abs(i);
    if (dir === 'n') b.block(x + i, y, z + back, id); else if (dir === 's') b.block(x + i, y, z - back, id);
    else if (dir === 'e') b.block(x - back, y, z + i, id); else b.block(x + back, y, z + i, id);
  }
}

function ground(b, w, d) {
  b.box(0, 0, 0, w - 1, 0, d - 1, 'stone-brick-dark');
  // Main Street and Station Street: asphalt between raised pavements
  for (const [x0, x1] of [[2, 10], [40, 47]]) {
    b.box(x0, 0, 2, x1, 0, 38, 'asphalt');
    for (const x of [x0, x0 + 1, x1 - 1, x1]) { b.box(x, 0, 8, x, 0, 38, 'kerb'); b.box(x, 1, 8, x, 1, 38, 'paving', 'plate'); }
  }
  b.box(2, 0, 2, 24, 0, 7, 'asphalt'); b.box(30, 0, 2, 47, 0, 7, 'asphalt');
  for (let z = 10; z < 34; z += 4) { b.box(6, 0, z, 6, 0, z + 1, 'road-white'); b.box(44, 0, z, 44, 0, z + 1, 'road-white'); }
  for (let x = 8; x < 20; x += 4) b.box(x, 0, 5, x + 1, 0, 5, 'road-white');
  b.box(21, 0, 8, 24, 0, 35, 'cobble-dark'); b.box(30, 0, 8, 33, 0, 35, 'cobble-dark'); b.box(21, 0, 33, 33, 0, 35, 'cobble');
  // the plaza
  for (let z = 39; z < d; z++) for (let x = 2; x <= 47; x++) b.block(x, 0, z, (x + z) % 4 === 0 || (x - z + 100) % 4 === 0 ? 'terrazzo-rose' : 'terrazzo-night');
  for (let x = 3; x <= 9; x++) for (const z of [39, 40]) b.block(x, 0, z, x % 2 ? 'road-white' : 'asphalt');
  b.box(23, 0, 44, 27, 0, d - 1, 'carpet-theatre');
  b.box(22, 0, 44, 22, 0, d - 1, 'brass'); b.box(28, 0, 44, 28, 0, d - 1, 'brass');

  const ember = 'neon-ember';
  for (const x of [29, 17]) arrow(b, x, 0, 46, 'w', 2, ember);
  for (const z of [30, 21, 12]) arrow(b, 6, 0, z, 'n', 2, ember);
  arrow(b, 12, 0, 4, 'e', 2, ember); arrow(b, 19, 0, 4, 'e', 2, ember);
  for (const z of [13, 28]) { b.box(22, 0, z, 23, 0, z, ember); b.block(21, 0, z - 1, ember); b.block(24, 0, z - 1, ember); }
  b.block(28, 0, 34, ember); b.block(27, 0, 33, ember); b.block(27, 0, 35, ember);
  for (const z of [28, 14]) { b.box(31, 0, z, 32, 0, z, ember); b.block(30, 0, z + 1, ember); b.block(33, 0, z + 1, ember); }
  arrow(b, 37, 0, 4, 'e', 2, ember);
  for (const z of [15, 26]) arrow(b, 44, 0, z, 's', 2, ember);
}

function skyline(b) {
  const west = [[0, 8, 12, 'brick-soot', 'plaster-dusk'], [9, 17, 9, 'brick-rose', 'brick-cream'], [18, 25, 13, 'brick-ink', 'plaster-rose'], [26, 33, 8, 'plaster-ochre', 'brick-cream'], [34, 42, 11, 'brick-brown', 'plaster-teal'], [43, 51, 6, 'brick-soot', 'plaster-dusk']];
  const east = [[0, 7, 10, 'brick-teal', 'brick-cream'], [8, 15, 13, 'brick-brown', 'plaster-ochre'], [16, 24, 8, 'plaster-rose', 'brick-ink'], [25, 32, 12, 'brick-ink', 'plaster-teal'], [33, 41, 9, 'brick-red', 'brick-cream'], [42, 51, 6, 'brick-teal', 'plaster-dusk']];
  for (const [z0, z1, h, wall, trim] of west) house(b, 0, z0, 1, z1, h, wall, trim, 'x');
  for (const [z0, z1, h, wall, trim] of east) house(b, 48, z0, 49, z1, h, wall, trim, 'x');
  const north = [[2, 9, 10, 'plaster-teal', 'brick-cream'], [10, 18, 13, 'brick-red', 'plaster-dusk'], [19, 24, 9, 'brick-ink', 'brick-cream'], [25, 29, 12, 'brick-soot', 'plaster-rose'], [30, 38, 8, 'brick-ochre', 'brick-ink'], [39, 47, 12, 'brick-rose', 'plaster-dusk']];
  for (const [x0, x1, h, wall, trim] of north) house(b, x0, 0, x1, 1, h, wall, trim, 'z');
}

function blocks(b) {
  block(b, 11, 8, 20, 38, 'brick-ink', 'brick-cream', ['enamel-brick', 'enamel-harbour', 'enamel-mustard', 'enamel-pine', 'enamel-plum', 'enamel-ember']);
  block(b, 25, 2, 29, 32, 'brick-rose', 'plaster-dusk', ['enamel-teal', 'enamel-plum', 'enamel-ember', 'enamel-harbour']);
  block(b, 34, 8, 39, 38, 'brick-brown', 'plaster-teal', ['enamel-mustard', 'enamel-pine', 'enamel-rose', 'enamel-harbour', 'enamel-brick']);
  block(b, 21, 36, 33, 38, 'brick-soot', 'brick-cream', ['enamel-brick', 'enamel-teal', 'enamel-mustard']);
  // Station Street ends at a hoarding, the way on leads up
  b.box(40, 1, 38, 47, 4, 38, 'plank-teal'); b.box(40, 5, 38, 47, 5, 38, 'plank-white', 'slab');
  for (let x = 41; x < 47; x += 2) b.block(x, 3, 38, 'bulbs');
  for (let i = 0; i < 5; i++) {                                    // the station stairs, rising towards the roofs in the west
    b.box(44 - i, 1, 34, 44 - i, i, 37, 'brick-brown');
    if (i === 0) b.box(44, 1, 34, 44, 1, 37, null);
    b.box(44 - i, i + 1, 34, 44 - i, i + 1, 37, i % 2 ? 'marble-white' : 'terrazzo', 'stairs', 3);
  }
  gap(b, 39, 34, 39, 37);
  // the red stairs down to the finish
  for (let i = 0; i < 5; i++) {
    if (i < 4) b.box(22, 1, 39 + i, 28, 4 - i, 39 + i, 'brick-soot');
    b.box(23, 5 - i, 39 + i, 27, 5 - i, 39 + i, 'carpet-theatre', 'stairs', 2);
    for (const x of [22, 28]) { b.block(x, 5 - i, 39 + i, 'brass'); b.block(x, 6 - i, 39 + i, 'bulbs', 'slab'); }
  }
  gap(b, 23, 38, 27, 38);
}

function roofs(b) {
  const sign = 'road-yellow', y = ROOF - 1;
  // bridges, with openings in the parapets
  b.box(30, y, 10, 33, y, 12, 'deck'); gap(b, 29, 10, 29, 12); gap(b, 34, 10, 34, 12);
  b.box(21, y, 28, 24, y, 30, 'deck'); gap(b, 20, 28, 20, 30); gap(b, 25, 28, 25, 30);
  gap(b, 20, 36, 21, 38); b.block(20, ROOF, 38, 'brick-cream'); b.block(21, ROOF, 38, 'brick-cream');
  for (const x of [20, 21]) b.block(x, ROOF + 1, 38, COPING, 'plate');
  b.box(20, y, 37, 21, y, 37, 'concrete-dark');
  gap(b, 22, 36, 28, 36); b.box(22, y, 36, 28, y, 36, 'concrete-dark');                  // a railing instead of the parapet: room for two side by side

  for (const z of [31, 17]) { b.box(36, y, z, 37, y, z, sign); b.block(35, y, z + 1, sign); b.block(38, y, z + 1, sign); }
  b.block(31, y, 11, sign); b.block(32, y, 10, sign); b.block(32, y, 12, sign);
  for (const z of [17, 25]) arrow(b, 27, y, z, 's', 1, sign);
  b.block(22, y, 29, sign); b.block(23, y, 28, sign); b.block(23, y, 30, sign);
  arrow(b, 18, y, 22, 'n', 1, sign); arrow(b, 13, y, 14, 's', 1, sign); arrow(b, 13, y, 27, 's', 1, sign);
  arrow(b, 18, y, 36, 'e', 1, sign); b.block(23, y, 37, sign);

  // cooling machines and skylights to run around
  const cooler = (x, z) => { b.box(x, ROOF, z, x + 1, ROOF, z + 1, 'machine-vent'); b.box(x, ROOF + 1, z, x + 1, ROOF + 1, z + 1, 'grate', 'slab'); };
  cooler(35, 26); cooler(37, 21); cooler(35, 14);
  for (const [x, z] of [[26, 21], [28, 15]]) { b.block(x, ROOF, z, 'lamp-warm'); b.block(x, ROOF + 1, z, 'glass-amber', 'slab'); }
  // block A: a wall of light and the water tank, one runs around them
  b.box(15, ROOF, 13, 16, ROOF, 32, 'brick-ink'); b.box(15, ROOF + 1, 13, 16, ROOF + 1, 32, 'brick-cream', 'plate');
  for (let z = 15; z <= 31; z += 4) b.box(15, ROOF + 1, z, 16, ROOF + 1, z, 'bulbs-teal', 'slab');
  for (const [x, z] of [[14, 20], [17, 20], [14, 23], [17, 23]]) if (x === 14) b.box(15, ROOF + 1, z, 15, ROOF + 2, z, 'steel-dark', 'post'); else b.box(16, ROOF + 1, z, 16, ROOF + 2, z, 'steel-dark', 'post');
  b.box(14, ROOF + 3, 20, 17, ROOF + 6, 23, 'shingle');
  for (const [x, z] of [[14, 20], [17, 20], [14, 23], [17, 23]]) b.box(x, ROOF + 3, z, x, ROOF + 6, z, null);
  b.box(14, ROOF + 7, 21, 17, ROOF + 7, 22, 'copper-old', 'slab'); b.box(15, ROOF + 7, 20, 16, ROOF + 7, 23, 'copper-old', 'slab');
  // who falls into an alley climbs back here
  for (const [x, z] of [[25, 24], [34, 20], [11, 12]]) { b.box(x, 1, z, x, ROOF - 1, z, 'rungs'); b.box(x, ROOF, z, x, ROOF + 1, z, null); }
}

function alleys(b) {
  const cloth = ['cloth-rose', 'cloth-paper', 'cloth-teal', 'cloth-ember', 'cloth-navy'];
  [[21, 11], [21, 17], [21, 23], [30, 17], [30, 23], [30, 29]].forEach(([x0, z], n) => {        // washing between the houses
    for (let i = 0; i < 4; i++) if (chance(x0 + i, 4, z) > 0.25) b.block(x0 + i, 4, z, cloth[(i + n) % 5], 'panel');
  });
  for (const [x, z] of [[24, 15], [21, 26], [33, 26], [30, 11]]) b.block(x, 1, z, 'crate');
  b.block(24, 2, 15, 'crate', 'slab');
}

function furniture(b) {
  const lamp = (x, z, yaw) => b.prop(null, 'core:lamp-street', x, 1.12, z, { yaw });
  for (const z of [30, 18]) { lamp(3.5, z, HALF); lamp(46.5, z, -HALF); }
  for (const [x, z] of [[9.6, 25], [9.6, 14]]) b.prop(null, 'core:tree-plane', x, 1.12, z, { scale: 0.8 });
  for (const [x, z] of [[41, 23], [41, 12]]) b.prop(null, 'core:tree-plane', x, 1.12, z, { scale: 0.75 });
  const wall = (type, x, y, z, yaw, data) => b.prop(null, type, x, y, z, { yaw, data });
  wall('core:neon', 11, 3, 28, -HALF, { text: 'PIE & TEA', color: '#ff4f7b', border: true });
  wall('core:neon', 11, 3, 17.5, -HALF, { text: 'TUBES', color: '#38d6c4', border: true });
  wall('core:neon', 40, 3, 27, HALF, { text: 'NIGHT SHIFT', color: '#6aa8ff', border: true });
  wall('core:neon', 40, 3, 15, HALF, { text: 'LAST BUS', color: '#38d6c4', border: true });
  wall('core:neon', 25, 3, 20, -HALF, { text: 'RUN', color: '#ff7a3d', border: false });
  wall('core:neon', 30, 3, 19, HALF, { text: 'FASTER', color: '#ff7a3d', border: false });
  wall('core:neon', 43.5, 4.6, 37.95, Math.PI, { text: 'UP HERE', color: '#38d6c4', border: true });
  wall('core:awning', 2, 2.6, 13, HALF, { color: '#38d6c4', color2: '#f5ecdd' });
  wall('core:awning', 2, 2.6, 30, HALF, { color: '#ff7a3d', color2: '#f5ecdd' });
  wall('core:awning', 48, 2.6, 21, -HALF, { color: '#ff4f7b', color2: '#f5ecdd' });
  for (const [x, z, yaw] of [[21, 20, HALF], [34, 26, -HALF], [21, 31, HALF], [34, 11.5, -HALF]]) wall('core:lamp-wall', x, 2.7, z, yaw, {});
  wall('core:lamp-wall', 27.5, 2.7, 36, Math.PI, {});
  // railings of the bridges
  for (const z of [9.9, 13.1]) for (const x of [31, 33]) b.prop(null, 'core:fence', x, ROOF, z);
  for (const z of [27.9, 31.1]) for (const x of [22, 24]) b.prop(null, 'core:fence', x, ROOF, z);
  for (const x of [23, 25, 27]) b.prop(null, 'core:fence', x + 0.05, ROOF, 36.12);
  // the plaza
  b.prop(null, 'core:arch', 25.5, 1, 50.4, { data: { text: 'STREET SPRINT', color: '#ff7a3d' } });
  wall('core:marquee', 17, 3.2, 39, 0, { text: 'MAIN STREET', color: '#0d1020', back: '#38d6c4', frame: '#ff7a3d' });
  b.prop(null, 'core:clock', 31, 1, 41, { yaw: -0.1 });
  for (const x of [15.5, 32.5]) b.prop(null, 'core:bench', x, 1, 39.8, { data: { color: '#a5532f' } });
  b.prop(null, 'core:vending', 36.5, 1, 39.6, { data: { text: 'COLD FIZZ', color: '#ff4f7b' } });
  for (const [x, z] of [[45.5, 46], [31, 49], [11.5, 49]]) b.prop(null, 'core:tree-cherry', x, 1, z, { scale: 0.85 });
  for (const [x, z] of [[36.6, 41.8], [19.5, 41.6]]) b.prop(null, 'core:lamp-globe', x, 1, z);
  for (const x of [5, 9, 14, 18, 32, 38, 42, 46]) b.prop(null, 'core:planter', x, 1, 51.3, { data: { color: x % 4 === 1 ? '#ffd27a' : '#ff4f7b' } });
  for (const [x, z, c] of [[12.6, 34.6, '#2f6f8f'], [19.4, 14, '#a5532f']]) b.prop(null, 'core:barrel', x, ROOF, z, { data: { color: c } });
}

function rules(b) {
  b.prop('game', 'logic:game', 39.5, 1, 43, { yaw: 0, data: { title: 'STREET SPRINT', kind: 'run', color: '#ff7a3d' } });
  b.prop('list', 'logic:board', 43, 1.2, 39);
  b.prop('start', 'logic:start', 35, 1, 47.4, { yaw: HALF });
  const gate = (n, x, y, z, yaw, w) => b.prop(`gate${n}`, 'logic:checkpoint', x, y, z, { yaw, data: { n, w } });
  gate(1, 6.5, 1, 35.5, 0, 4.8);
  gate(2, 15, 1, 5, HALF, 5.4);
  gate(3, 23, 1, 21, 0, 3.6);
  gate(4, 32, 1, 21, 0, 3.6);
  gate(5, 44, 1, 10, 0, 4);
  gate(6, 37, ROOF, 32, 0, 3.6);
  gate(7, 27.5, ROOF, 14, 0, 2.8);
  gate(8, 18.5, ROOF, 25, 0, 2.8);
  gate(9, 13.5, ROOF, 18, 0, 2.8);
  b.prop('finish', 'logic:finish', 25.5, 1, 44.8);
}

export default {
  id: 'race', title: 'Street Sprint', icon: 'flag', players: '1 or more', minutes: 2, size: [50, 16, 52],
  blurb: 'Once around the block and home over the roofs. Pass the checkpoints in order and beat your own time.',
  build(b) {
    const [w, , d] = b.size;
    ground(b, w, d);
    skyline(b);
    blocks(b);
    roofs(b);
    alleys(b);
    furniture(b);
    rules(b);
  },
};
