// The yard: ground, heaps of pressed scrap all round, floodlights, the crane, the terrace where one arrives, the lit ways to the three places. Owner: W15.1.
import { G, PIT, PLACE, SIZE, SPAWN, TERRACE } from '../../shared/plan.js';

export const VERSION = 4;

const [W, , D] = SIZE.map(n => n * 32);
const STREET = [40, 44, 119, 124];        // the ground between the places, free of heaps
const TALL = 21;                          // metres, the highest heaps: the crane has to pass over them
const CRANE = { x: 28, z: 28, y: G + 24 };
// Which scrap lies together: most of a heap is one kind, a little is something else. Whole colours read from afar, a chequered heap is only noise.
const KINDS = [['rust', 'rust', 'rust', 'red', 'ink'], ['ink', 'ink', 'ink', 'rust', 'teal'], ['teal', 'teal', 'ink', 'ink', 'cream'], ['red', 'rust', 'red', 'ink', 'cream']];
const FLOODS = [[52, 106, 1, -1], [107, 106, -1, -1], [52, 50, 1, 1], [107, 50, -1, 1]];      // masts at the corners of the Pit: x, z, and the way they lean
const STACKS = [                          // containers at the feet of the heaps: x, z, length along x or z, how many on top of each other, colours
  [42, 137, 'x', 2, ['corrugated-teal', 'corrugated-rust']], [51, 142, 'x', 1, ['corrugated-red']], [101, 137, 'x', 1, ['corrugated-rust']], [103, 142, 'x', 2, ['corrugated-red', 'corrugated-teal']],
  [150, 112, 'z', 2, ['corrugated-rust', 'corrugated-red']], [150, 60, 'z', 1, ['corrugated-teal']], [5, 112, 'z', 2, ['corrugated-red', 'corrugated']], [5, 62, 'z', 1, ['corrugated-rust']],
];

/** Metres from a column to the nearest place, 0 inside one. */
function toPlace(x, z) {
  let best = Infinity;
  for (const [x0, z0, x1, z1] of [...Object.values(PLACE), STREET]) best = Math.min(best, Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)));
  return best;
}

function ground(w, b) {
  const wet = b('hub:asphalt-wet');
  w.box(0, 0, 0, W - 1, G - 2, D - 1, b('concrete-dark'));
  w.box(0, G - 1, 0, W - 1, G - 1, D - 1, b('asphalt-old'));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (w.noise.fbm2(x / 13, z / 13, 3) > 0.16) w.set(x, G - 1, z, wet);
}

/** Bales laid like bricks, higher the farther away they are from where people walk. On top lies what the press has not eaten yet. */
function heaps(w, b) {
  const bales = Object.fromEntries(['rust', 'red', 'teal', 'cream', 'ink'].map(n => [n, b(`arena:bale-${n}`)]));
  const pole = b('iron', 'post'), plate = b('rust', 'plate'), slab = b('rust', 'slab'), tilt = [0, 1, 2, 3].map(r => b('plate-ash', 'slope', r)), screens = [b('screen-amber'), b('screen-static'), b('screen-rose')];
  for (let z = 0; z < D; z += 2) for (let x = 0; x < W; x += 2) {
    const far = toPlace(x + 1, z + 1) - 1.5;
    if (far <= 0) continue;
    const swell = 0.7 + 0.55 * w.noise.fbm2(x / 19 + 5, z / 19, 3), h = Math.min(TALL, far * 1.35 + 1.5) * swell + 2 * w.noise.noise2(x / 6, z / 6);
    const kinds = KINDS[Math.floor((w.noise.noise2(x / 26 + 40, z / 26) * 0.5 + 0.5) * 3.99)];
    let y = 0;
    for (; y < h; y += 2) {
      const row = y >> 1, bx = (x + (row & 1) * 2) >> 2, n = w.noise.noise3(bx * 0.83 + 9, row * 0.71, (z >> 1) * 0.47) * 0.5 + 0.5;
      w.box(x, G + y, z, x + 1, G + y + 1, z + 1, bales[kinds[Math.min(4, Math.floor(n * 6))]]);
      if (row > 0 && row < 5 && w.rng() < 0.012) w.set(x + (w.rng() < 0.5 ? 0 : 1), G + y, z + (w.rng() < 0.5 ? 0 : 1), screens[Math.floor(w.rng() * 3)]);      // a cabinet that has not noticed yet
    }
    if (y === 0) continue;
    const odd = w.rng(), at = G + y;
    if (odd < 0.05) w.box(x, at, z, x, at + 1 + Math.floor(w.rng() * 3), z, pole);
    else if (odd < 0.17) w.set(x + 1, at, z, slab);
    else if (odd < 0.24) w.box(x, at, z, x + 1, at, z + 1, plate);
    else if (odd < 0.3) w.box(x, at, z, x + 1, at, z, tilt[Math.floor(w.rng() * 4)]);
  }
}

/** Containers, 8 x 3 x 3 metres, with an iron edge at both ends. */
function containers(w, b) {
  const edge = b('steel-dark');
  for (const [x, z, way, n, looks] of STACKS) for (let i = 0; i < n; i++) {
    const y = G + i * 3, [dx, dz] = way === 'x' ? [7, 2] : [2, 7], s = i * (way === 'x' ? 1 : 0);
    if (!i) w.box(x, y, z, x + dx, y + n * 3 + 2, z + dz, 0);
    w.box(x + s, y, z, x + dx + s, y + 2, z + dz, b(looks[i]));
    for (const e of [0, 1]) w.box(x + s + (way === 'x' ? e * 7 : 0), y, z + (way === 'z' ? e * 7 : 0), x + s + (way === 'x' ? e * 7 : dx), y + 2, z + (way === 'z' ? e * 7 : dz), edge);
  }
}

function floods(w, b) {
  const steel = b('steel-dark', 'post'), lamp = b('arena:flood'), foot = b('hazard');
  for (const [x, z, dx, dz] of FLOODS) {
    w.set(x, G, z, foot);
    w.box(x, G + 1, z, x, G + 15, z, steel);
    for (let i = 0; i < 3; i++) { w.set(x + dx * i, G + 16, z, lamp); w.set(x, G + 16, z + dz * i, lamp); }
  }
}

/** A tower of steel out of the heaps, on top of it the crane itself, which is a thing and moves. */
function crane(w, b) {
  const { x, y, z } = CRANE, post = b('steel-dark'), bar = b('steel-dark', 'post'), top = b('hazard');
  for (const dx of [-3, 2]) for (const dz of [-3, 2]) w.box(x + dx, G, z + dz, x + dx, y - 2, z + dz, post);
  for (let h = G + 14; h < y - 2; h += 4) for (const s of [-3, 2]) { w.box(x - 2, h, z + s, x + 1, h, z + s, bar); w.box(x + s, h, z - 2, x + s, h, z + 1, bar); }
  w.box(x - 3, y - 1, z - 3, x + 2, y - 1, z + 2, top);
  w.prop('arena:crane', x, y, z);
}

function terrace(w, b) {
  const [x0, z0, x1, z1] = PLACE.terrace, deck = b('grate'), side = b('plate-red'), line = b('hazard'), low = z0 + 8, wall = b('corrugated-rust'), rim = b('steel-dark');
  w.box(x0, G, low, x1, TERRACE - 2, z1, side);
  w.box(x0, TERRACE - 1, low, x1, TERRACE - 1, z1, deck);
  w.box(x0, TERRACE - 1, low, x1, TERRACE - 1, low, line);
  w.box(76, TERRACE - 1, low + 1, 83, TERRACE - 1, z1 - 2, b('tread'));                       // a smooth way from the door to the stairs
  for (const x of [76, 83]) w.box(x, TERRACE - 1, low + 1, x, TERRACE - 1, z1 - 2, b('arena:strip-bulb'));     // with a light on either side, all the way to the lift
  for (let i = 0; i < 6; i++) { const y = G + 2.5 - i * 0.5, z = low - 1 - i; w.box(72, G, z, 87, Math.floor(y) - 1, z, side); const shape = y % 1 ? 'cube' : 'slab'; w.box(72, Math.floor(y), z, 87, Math.floor(y), z, b('tread', shape)); for (const x of [76, 83]) w.set(x, Math.floor(y), z, b('arena:strip-bulb', shape)); }
  // What one sees first: low, so that it hides nothing of the boards, and beside the way, so that nobody walks into it
  w.prop('arena:best', 80.5, TERRACE, low + 0.6);
  for (const [x, s] of [[71.2, 'left'], [90.2, 'right']]) w.prop('arena:wreck', x, TERRACE, low + 1.9, { data: { side: s } });
  w.prop('arena:husk', 75.2, TERRACE, low + 3.4, { yaw: 2.7 }); w.prop('arena:husk', 87.9, TERRACE, low + 2.2, { yaw: 3.5 });
  for (let x = x0 + 1; x < x1; x += 2) if (x < 71 || x > 87) w.prop('core:fence', x + 0.5, TERRACE, low + 0.3);
  for (const x of [x0 + 0.3, x1 + 0.7]) for (let z = low + 1; z < z1 - 1; z += 2) w.prop('core:fence', x, TERRACE, z + 0.5, { yaw: Math.PI / 2 });
  for (const x of [x0 + 1.6, x1 - 0.6]) w.prop('core:lamp-street', x, TERRACE, low + 1.8, { yaw: x < 80 ? 2.4 : -2.4 });      // in the corners: from the door nothing stands before a board
  // the gate one came through: sheet metal between two towers of scrap
  w.box(x0, TERRACE, z1, x1, TERRACE + 7, z1, wall);
  w.box(x0, TERRACE + 8, z1, x1, TERRACE + 8, z1, rim);
  for (const x of [x0, x1 - 3]) for (let y = 0; y < 10; y += 2) w.box(x, TERRACE + y, z1 - 1, x + 3, TERRACE + y + 1, z1, b(`arena:bale-${['rust', 'ink', 'red', 'teal', 'rust'][(y / 2 + x) % 5]}`));
  for (const x of [73, 86]) w.set(x, TERRACE + 5, z1 - 1, b('lamp-sodium'));
}

/** Three lines on the ground, each in the colour of its board, with lamps beside them. Nobody has to read to get there. */
function ways(w, b) {
  const line = (name, points) => {
    const c = b(`arena:line-${name}`);
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      w.box(Math.min(ax, bx), G - 1, Math.min(az, bz), Math.max(ax, bx), G - 1, Math.max(az, bz), c);
    }
  };
  const lamp = (x, z) => w.prop('core:lamp-low', x, G, z);
  for (const x of [76, 83]) w.box(x, G - 1, PLACE.pit[3] + 1, x, G - 1, 125, b('arena:strip-bulb'));
  line('ember', [[74, 125], [74, 121], [51, 121], [51, 77], [49, 77]]);
  line('teal', [[85, 125], [85, 121], [108, 121], [108, 80], [110, 80]]);
  for (const z of [109, 116]) { lamp(75, z); lamp(84.9, z); }
  for (const x of [68, 58]) { lamp(x, 122.6); lamp(159.9 - x, 122.6); }
  for (const z of [114, 102, 92, 82]) { lamp(49.6, z); lamp(110.3, z); }
}

export function build(w, b) {
  ground(w, b);
  heaps(w, b);
  containers(w, b);
  floods(w, b);
  crane(w, b);
  ways(w, b);
  terrace(w, b);
  w.prop('core:portal', SPAWN[0], TERRACE, SPAWN[2] + 7, { yaw: Math.PI, data: { world: 'overglass', accent: '#ffd27a' } });
  // The boards of the Ring and the Lot stand on bales, so that the rail of the terrace hides nothing of them. That of the Pit stands right of the way: on the left the own head would be in front of it.
  w.box(56, G, 118, 63, G + 1, 119, b('arena:bale-rust')); w.box(93, G, 118, 100, G + 1, 119, b('arena:bale-teal'));
  w.prop('arena:sign', 89, G, PIT.z1 + 15, { yaw: -0.12, scale: 1.8, data: { title: 'THE PIT', text: 'Machines come. You go down.', color: '#ffd27a', arrow: 'up' } });
  w.prop('arena:sign', 60, G + 2, 119, { yaw: 0.2, scale: 1.8, data: { title: 'THE RING', text: 'Two people. One light.', color: '#ff7a3d', arrow: 'left' } });
  w.prop('arena:sign', 97, G + 2, 119, { yaw: -0.2, scale: 1.8, data: { title: 'THE LOT', text: 'Two teams. Three lamps.', color: '#38d6c4', arrow: 'right' } });
}
