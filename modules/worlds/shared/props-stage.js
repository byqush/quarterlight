// W07.5: props that the six worlds of the house use, and the measures of their sets: the template builds with them, the server
// checks with them and the browser draws with them, so nothing can drift apart. Metres, front of a prop towards +Z.

export const STAGE_PROPS = [
  {
    id: 'worlds:seat', title: 'Plush seat', category: 'Furniture', tags: ['chair', 'cinema', 'velvet', 'sit', 'bus'],
    size: [0.74, 1.14, 0.8], still: true,
    colliders: [{ c: [0, 0.24, 0.02], h: [0.36, 0.24, 0.34] }, { c: [0, 0.62, -0.3], h: [0.36, 0.5, 0.08] }],
    use: 'Sit', seats: [[0, 0.04, 0.12, Math.PI]], range: 2.4,
    data: { color: '#8f2138' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Colour of the plush', type: 'color' }],
  },
  {
    id: 'worlds:bookcase', title: 'Bookcase', category: 'Furniture', tags: ['books', 'shelf', 'library', 'wood'],
    size: [2, 2.9, 0.46], still: true,
    colliders: [{ c: [0, 1.45, 0], h: [1, 1.45, 0.22] }],
    data: { color: '#96233f' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Colour most books have', type: 'color' }],
  },
  {
    id: 'worlds:reading-lamp', title: 'Reading lamp', category: 'Lights', tags: ['lamp', 'desk', 'brass', 'library'],
    size: [0.42, 0.56, 0.32], still: true, colliders: [],
    light: { rgb: [12, 9, 5], at: [0, 0.4, 0.05] },
    data: { color: '#2f7a5c' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Colour of the shade', type: 'color' }],
  },
  {
    id: 'worlds:model-table', title: 'Table of the model room', category: 'Furniture', tags: ['table'], hidden: true,
    size: [4.5, 0.95, 4.5], still: true,
    colliders: [{ c: [0, 0.86, 0], h: [2.25, 0.09, 2.25] }, { c: [0, 0.4, 0], h: [0.7, 0.4, 0.7] }],
  },
];

// ── the picture house ─────────────────────────────────────────────────────
/** film: the box in which there is no colour. screen: the hole in the wall one walks through, its plane is z. booth: where the light comes from. */
export const PICTURE = {
  screen: { x0: 21, x1: 43, y0: 5, y1: 14, z: 32.5 },
  film: { min: [5, 1, 0], max: [59, 30, 32.5] },
  booth: [32, 14.6, 61],
  stalls: { front: 38, back: 52, top: 8 },
};
/** Where feet stand between the front of the stalls and the doors: one half step down for each row. */
export const stallsAt = z => (z >= PICTURE.stalls.back ? PICTURE.stalls.top : Math.max(4, PICTURE.stalls.top - 0.5 * Math.ceil((PICTURE.stalls.back - z) / 2)));

// ── once round the clock ──────────────────────────────────────────────────
export const CLOCK = { x: 32.5, y: 4, z: 32.5, still: 2.9, face: 14 };
/** Twelve is towards -Z, and the hand turns as on every clock seen from above. 0..12 */
export function hourAt(x, z) {
  const a = Math.atan2(x - CLOCK.x, CLOCK.z - z) / (Math.PI * 2);
  return (a < 0 ? a + 1 : a) * 12;
}

// ── the model room ────────────────────────────────────────────────────────
/** One metre of the room is an eighth on the table, and somebody has put the model down the other way round, so one looks oneself in the face. floor is the middle of the room's floor, table the middle of the table top. */
export const MODEL = { times: 8, floor: [32, 12, 32], table: [32, 12.95, 32], half: 15, wall: 19 };

// ── desire lines ──────────────────────────────────────────────────────────
export const LINES = {
  size: 96,
  /** Steps on one cell from which it looks like stage 1, 2, 3, 4. */
  steps: [1, 2, 4, 8],
  /** Ground blocks of the stages; stage 0 is the untouched white. All are green on their sides too, so that a step in the ground shows no earth. */
  ground: ['paint-paper', 'leaves-frost', 'leaves-spring', 'moss', 'hedge'],
  pond: [73, 50, 6.5], hill: [48, 34], door: [48, 90],
  /** Somebody was here before: their line of flowers leads from the gate past the place where one arrives, and ends a few steps further on. */
  walked: [[47, 87], [47, 86], [48, 85], [48, 84], [49, 83], [49, 82], [49, 81], [49, 80], [49, 79], [49, 78], [49, 77], [49, 76]],
};
const swell = (x, z, cx, cz, r, h) => { const d = Math.min(1, Math.hypot(x - cx, z - cz) / r); return h * (1 - d * d) ** 2; };
/** Height on which feet stand in the middle of cell (x, z), in half steps. */
export function linesFeet(x, z) {
  const h = 6 + Math.sin(x * 0.083 + 1) * 0.55 + Math.sin(z * 0.071 + x * 0.03) * 0.6 + swell(x, z, ...LINES.hill, 24, 5) + swell(x, z, 14, 20, 20, 3.4) + swell(x, z, 86, 18, 22, 4.2);
  const flat = swell(x, z, ...LINES.pond.slice(0, 2), 13, 1), door = swell(x, z, ...LINES.door, 13, 1);
  return Math.round((h * (1 - Math.max(flat, door)) + 6 * Math.max(flat, door)) * 2) / 2;
}
/** Whether anything can grow there: not in the pond, not under the door. */
export function linesGrow(x, z) {
  const [px, pz, r] = LINES.pond;
  return x >= 1 && z >= 1 && x < LINES.size - 1 && z < LINES.size - 1 && Math.hypot(x - px, z - pz) > r + 0.9 && !(Math.abs(x + 0.5 - LINES.door[0]) < 3 && z >= 88);
}

// ── the night bus ─────────────────────────────────────────────────────────
/** The inside of the bus, and how it drives: the same second is the same street corner for everybody on board. */
export const BUS = { x0: 30, x1: 35, y: 8, top: 11, z0: 22, z1: 40, road: 6.9 };
/** Metres driven at server time t (ms). It never stops, but it breathes: slower at the corners, faster on the straight. */
export function busWay(t) {
  const s = t / 1000;
  return s * 11 + Math.sin(s * 0.21) * 9 + Math.sin(s * 0.083 + 2) * 14;
}
export const busSpeed = t => { const s = t / 1000; return 11 + Math.cos(s * 0.21) * 1.89 + Math.cos(s * 0.083 + 2) * 1.16; };

// ── the light library ─────────────────────────────────────────────────────
/** y: the floor, g: what things weigh from there up, hole: radius of the opening in the middle. Every floor but the first is reached by jumping. */
export const LIBRARY = {
  x: 32.5, z: 32.5, r: 15,
  floors: [{ y: 3, g: 24, hole: 0 }, { y: 9, g: 11, hole: 6 }, { y: 14, g: 5, hole: 7.5 }, { y: 20, g: 3, hole: 9 }, { y: 30, g: 2.3, hole: 10 }],
  dome: 36, roof: 62,
};
/** The zones of lighter air, for ColliderSet.zone: [id, box, physics]. */
export const libraryZones = () => LIBRARY.floors.slice(1).map((f, i, list) => {
  const top = list[i + 1]?.y ?? LIBRARY.roof;
  return [`worlds-stage-floor-${i + 1}`, { c: [LIBRARY.x, (f.y + top) / 2, LIBRARY.z], h: [LIBRARY.r + 3, (top - f.y) / 2, LIBRARY.r + 3] }, { gravity: f.g }];
});
