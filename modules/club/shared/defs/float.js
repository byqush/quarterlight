// What the Float is made of: its measurements, blocks (950 to 979), decorations and lamps for every builder, help. Owner: W17.3.
//
// Measurements are shared, because the generator lays the blocks, the browser draws the smooth parts exactly over them and both sides
// put the same solid boxes into their colliders. Angles run clockwise from the north, seen from above: 0 is the tape machine, 180 the way in.

const DEG = Math.PI / 180;

export const GLOBE = {
  x: 64, z: 64,                          // the middle, in metres
  floor: 40,                             // height of the floor
  y: 54, r: 34,                          // the glass: height of its middle, radius
  disc: 16, rim: 17.4,                   // the lit floor and the chrome around it
  tunnel: { half: 3, from: 94, to: 115, top: 46 },      // half its width, z of both ends, underside of its ceiling
  ring: { y: 50.6, r: 10.6, h: 1.15, bulbs: 96 },
  deck: { x: 64, y: 41, z: 42.4 },
  // Places to stand on and to push off from. y: height of the floor, r: inner edge (they all end at the glass), arcs: angles in degrees.
  // The first has an opening on both sides where the stairs arrive.
  balconies: [
    { y: 47, r: 27, arcs: [[-55, 55], [69, 291]] },
    { y: 57, r: 28.4, arcs: [[28, 152], [208, 332]] },
    { y: 67, r: 25, arcs: [[-52, 52], [128, 232]] },
  ],
  crown: { y: 76, r: 7, to: 10.4 },
  stairs: { r: 23.6, to: 27, low: 101, high: 69 },      // from the floor at `low` up to the first balcony at `high`, on both sides
};

/** Where a place at an angle in degrees and a distance from the middle is: [x, z]. */
export const around = (deg, r) => [GLOBE.x + Math.sin(deg * DEG) * r, GLOBE.z - Math.cos(deg * DEG) * r];
/** The yaw of a thing at that angle which looks at the middle. */
export const inwards = deg => -deg * DEG;
/** Inner radius of the glass at a height. */
export const glassAt = y => Math.sqrt(Math.max(0, GLOBE.r ** 2 - (y - GLOBE.y) ** 2));

/** The hanging ring as boxes for Colliders.set: one can push off from it, and sit on it when the weight comes back. */
export function ringBoxes(parts = 28) {
  const { ring } = GLOBE, half = Math.PI * ring.r / parts + 0.06;
  return Array.from({ length: parts }, (_, i) => {
    const deg = (i + 0.5) / parts * 360, [x, z] = around(deg, ring.r);
    return { c: [x, ring.y, z], h: [half, ring.h / 2, 0.42], yaw: inwards(deg) };
  });
}

// ── blocks ────────────────────────────────────────────────────────────────
const block = (num, name, title, color, color2, more) => ({ id: `club:${name}`, num, title, category: 'Club', tags: ['club', 'dance', 'music'], color, color2, ...more });
const TILE = { pattern: 'tile', rough: 0.06, sound: 'glass' };
const QUILT = { pattern: 'velvet', rough: 1, sound: 'soft' };

export const BLOCKS = [
  block(950, 'floor-night', 'Dance floor, dark', '#141a30', '#2c3658', { ...TILE, light: [6, 6, 9] }),
  block(951, 'floor-teal', 'Dance floor, teal', '#1c8f86', '#0e2b33', { ...TILE, glow: 0.7, light: [2, 10, 9], anim: 'pulse' }),
  block(952, 'floor-rose', 'Dance floor, rose', '#b8375a', '#33121f', { ...TILE, glow: 0.7, light: [11, 3, 5], anim: 'pulse' }),
  block(953, 'floor-bulb', 'Dance floor, warm', '#c08f3f', '#33240f', { ...TILE, glow: 0.7, light: [11, 8, 4], anim: 'pulse' }),
  block(954, 'quilt-night', 'Quilted velvet, midnight', '#1a1f3c', '#0c0f20', QUILT),
  block(955, 'quilt-rose', 'Quilted velvet, rose', '#7a2440', '#3d1022', QUILT),
  block(956, 'smoke-chrome', 'Smoked chrome', '#3b3e4c', '#23252f', { pattern: 'brushed', rough: 0.2, metal: 0.9, sound: 'metal' }),
  block(957, 'stage', 'Stage boards', '#1d1a24', '#0f0d14', { pattern: 'plank', scale: 1.5, rough: 0.45, sound: 'wood' }),
  block(958, 'step-light', 'Step light', '#1a1f3c', '#ffb25a', { pattern: 'vent', scale: 0.5, rough: 0.5, glow: 1.5, light: [9, 5, 2], sound: 'metal' }),
  block(959, 'glow-teal', 'Teal downlight', '#12303a', '#7ff4e6', { pattern: 'lamp', rough: 0.3, glow: 1.4, light: [2, 11, 10], sound: 'glass' }),
  block(960, 'glow-rose', 'Rose downlight', '#3a1424', '#ff8ba6', { pattern: 'lamp', rough: 0.3, glow: 1.4, light: [12, 3, 6], sound: 'glass' }),
];

// ── things ────────────────────────────────────────────────────────────────
const LAMP = { category: 'Lamps', tags: ['lamp', 'light', 'club', 'dance', 'music', 'beat'] };

export const PROPS = [
  {
    id: 'club:lamp-ball', title: 'Mirror ball', ...LAMP, size: [1.1, 3.4, 1.1],
    colliders: [{ c: [0, 0.1, 0], h: [0.36, 0.1, 0.36] }, { c: [0, 1.2, 0], h: [0.06, 1.1, 0.06] }, { c: [0, 2.85, 0], h: [0.42, 0.45, 0.42] }],
    light: { rgb: [9, 9, 12], at: [0, 2.8, 0.7] },
    data: { color: '#f5ecdd' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Sparks', type: 'color' }],
  },
  {
    id: 'club:lamp-beat', title: 'Beat lamp', ...LAMP, size: [0.8, 1.5, 0.8],
    colliders: [{ c: [0, 0.75, 0], h: [0.32, 0.75, 0.32] }],
    data: { color: '#38d6c4', every: 1 }, schema: { color: 'color', every: [1, 2, 4] },
    fields: [
      { key: 'color', label: 'Glass', type: 'color' },
      { key: 'every', label: 'Lights up', type: 'choice', options: [{ value: 1, label: 'on every beat' }, { value: 2, label: 'on every second beat' }, { value: 4, label: 'once a bar' }] },
    ],
  },
  {
    id: 'club:lamp-beam', title: 'Sweeping spotlight', ...LAMP, size: [1, 1.5, 1],
    colliders: [{ c: [0, 0.6, 0], h: [0.4, 0.6, 0.4] }],
    data: { color: '#ff4f7b', tilt: 55, sweep: true }, schema: { color: 'color', tilt: 'int:0..90', sweep: 'bool' },
    fields: [
      { key: 'color', label: 'Light', type: 'color' }, { key: 'tilt', label: 'Points up, degrees', type: 'number', min: 0, max: 90 }, { key: 'sweep', label: 'Moves with the bar', type: 'toggle' },
    ],
  },
  {
    id: 'club:label', title: 'Label tape', category: 'Signs', tags: ['sign', 'text', 'label', 'ida'], size: [2.4, 0.26, 0.05], still: true, mount: 'wall', colliders: 'none',
    data: { text: 'THIS IS A WALL', color: '#1b1e2e' }, schema: { text: 'string:0..48', color: 'color' },
    fields: [{ key: 'text', label: 'Text', type: 'text', max: 48 }, { key: 'color', label: 'Tape', type: 'color' }],
  },
  {
    // The heart of the Float. It is one of a kind, so builders do not find it on the shelf.
    id: 'club:deck', title: 'Tape machine', category: 'Music', tags: ['music', 'tape'], size: [9.2, 6.6, 2.4], hidden: true,
    colliders: [{ c: [0, 3.1, -0.1], h: [4.5, 3.1, 0.95] }],
    light: { rgb: [13, 9, 5], at: [0, 2.6, 2.6] },
  },
  // Two lamps that only hang in the Float. They throw the light by which one sees the people in the air.
  { id: 'club:float-spot', title: 'Ball spotlight', category: 'Lamps', tags: ['lamp'], size: [0.6, 0.6, 0.6], hidden: true, still: true, colliders: 'none', light: { rgb: [10, 9, 11], at: [0, 0, 0] } },
  { id: 'club:float-pendant', title: 'Pendant', category: 'Lamps', tags: ['lamp'], size: [0.5, 0.5, 0.5], hidden: true, still: true, colliders: 'none', light: { rgb: [12, 10, 9], at: [0, 0, 0] } },
];

// ── the handbook ──────────────────────────────────────────────────────────
export const HELP = [
  {
    id: 'club:float', title: 'The Float', group: 'Playing',
    body: 'Dance on the beat, then float. The dance floor lies inside a globe of glass, and every two minutes and eight seconds gravity lets go. Of everybody, at the same moment.\n\n'
      + '- Jump on the beat with [[jump]]. The tile under you lights up when you hit it, and the ring over the floor gains bulbs.\n'
      + '- The more bulbs burn when the music stops, the longer everybody floats: from sixteen seconds up to twenty-eight.\n'
      + '- With a full ring the floor opens as well.\n'
      + '- One person can fill the ring alone. With more people everybody has less to do.\n\n'
      + 'Some people are here every evening. Jump on the beat near them and they answer on the next one. Go up to somebody who is dancing and press [[use]]: you dance the same steps until you move or press it again. Most of them come over for that. The regulars are people of the house. They light no bulbs, and when the floor fills up they make room.\n\n'
      + 'In the air you drift where you look. Close to a balcony, the ring or the glass, press [[jump]] to push off. When the weight comes back it comes back slowly.\n\n'
      + 'You can switch off Flashing light in the settings under Comfort. The lights fade then, and the evening stays the same.\n\n'
      + 'For your own world the shelf has a mirror ball, a lamp that keeps the beat of the music there, a spotlight, four dance floors and a roll of label tape.',
  },
];
