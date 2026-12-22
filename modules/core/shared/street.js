// Street furniture and things to sit on.
// `seats` lists places to sit as [x, y, z, yaw] of the sitter's feet, relative to the prop.
// Props with `mount: 'wall'` have their back at z = 0 and reach out towards +Z.

const SODIUM = [15, 9, 3];
const WARM = [14, 10, 6];

export const STREET = [
  // ── lamps ───────────────────────────────────────────────────────────────
  {
    id: 'core:lamp-street', title: 'Street lamp', category: 'Lamps', tags: ['lamp', 'light', 'sodium', 'street'],
    size: [2, 5.6, 0.6], still: true,
    colliders: [{ c: [0, 2.6, 0], h: [0.12, 2.6, 0.12] }],
    light: { rgb: SODIUM, at: [0, 4.9, 1.1] },
  },
  {
    id: 'core:lamp-globe', title: 'Globe lamp', category: 'Lamps', tags: ['lamp', 'light', 'plaza', 'park'],
    size: [1.6, 4.1, 0.6], still: true,
    colliders: [{ c: [0, 1.9, 0], h: [0.13, 1.9, 0.13] }],
    light: { rgb: WARM, at: [0, 3.6, 0] },
  },
  {
    id: 'core:lamp-low', title: 'Path light', category: 'Lamps', tags: ['lamp', 'light', 'path', 'bollard'],
    size: [0.4, 1.1, 0.4], still: true,
    colliders: [{ c: [0, 0.55, 0], h: [0.15, 0.55, 0.15] }],
    light: { rgb: [10, 7, 4], at: [0, 0.9, 0] },
  },
  {
    id: 'core:lamp-wall', title: 'Wall lamp', category: 'Lamps', tags: ['lamp', 'light', 'wall'],
    size: [0.5, 0.8, 0.8], still: true, mount: 'wall', colliders: 'none',
    light: { rgb: [12, 8, 4], at: [0, 0.3, 0.7] },
  },

  // ── places to sit ───────────────────────────────────────────────────────
  {
    id: 'core:bench', title: 'Bench', category: 'Furniture', tags: ['seat', 'park', 'street'],
    size: [2.2, 0.95, 0.75], still: true,
    colliders: [{ c: [0, 0.24, 0.04], h: [1.05, 0.24, 0.27] }, { c: [0, 0.66, -0.28], h: [1.05, 0.26, 0.07] }],
    use: 'Sit', seats: [[-0.55, 0, 0.12, Math.PI], [0.55, 0, 0.12, Math.PI]],
    data: { color: '#a5532f' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Slats', type: 'color' }],
  },
  {
    id: 'core:chair', title: 'Café chair', category: 'Furniture', tags: ['seat', 'cafe'],
    size: [0.5, 0.92, 0.54], still: true,
    colliders: [{ c: [0, 0.23, 0], h: [0.22, 0.23, 0.22] }, { c: [0, 0.68, -0.22], h: [0.21, 0.22, 0.04] }],
    use: 'Sit', seats: [[0, 0, 0.08, Math.PI]],
    data: { color: '#38d6c4' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Enamel', type: 'color' }],
  },
  {
    id: 'core:table', title: 'Café table', category: 'Furniture', tags: ['table', 'cafe'],
    size: [1, 0.78, 1], still: true,
    colliders: [{ c: [0, 0.74, 0], h: [0.44, 0.04, 0.44] }, { c: [0, 0.35, 0], h: [0.08, 0.35, 0.08] }],
    data: { color: '#f5ecdd' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Table top', type: 'color' }],
  },

  // ── goods and greenery ──────────────────────────────────────────────────
  {
    id: 'core:crate', title: 'Crate', category: 'Street', tags: ['box', 'wood', 'storage'],
    size: [1, 1, 1], still: true, colliders: 'box',
    data: { label: 'PARTS' }, schema: { label: 'string:0..12' },
    fields: [{ key: 'label', label: 'Stencil', type: 'text', max: 12 }],
  },
  {
    id: 'core:barrel', title: 'Barrel', category: 'Street', tags: ['drum', 'metal', 'storage'],
    size: [0.72, 1, 0.72], still: true, colliders: 'box',
    data: { color: '#2f6f8f' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Paint', type: 'color' }],
  },
  {
    id: 'core:planter', title: 'Planter', category: 'Street', tags: ['plant', 'flower', 'terrazzo'],
    size: [1.7, 1.3, 0.8], still: true,
    colliders: [{ c: [0, 0.3, 0], h: [0.8, 0.3, 0.34] }],
    data: { color: '#ffd27a' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Flowers', type: 'color' }],
  },
  {
    id: 'core:fence', title: 'Fence', category: 'Street', tags: ['rail', 'iron', 'border'],
    size: [2, 1.1, 0.16], still: true,
    colliders: [{ c: [0, 0.55, 0], h: [1, 0.55, 0.05] }],
  },

  // ── shop fronts and landmarks ───────────────────────────────────────────
  {
    id: 'core:arch', title: 'Bulb arch', category: 'Street', tags: ['entrance', 'bulbs', 'text', 'lamp'],
    size: [6.4, 5.6, 0.8],
    colliders: [{ c: [-2.9, 2, 0], h: [0.28, 2, 0.34] }, { c: [2.9, 2, 0], h: [0.28, 2, 0.34] }],
    light: { rgb: [13, 10, 6], at: [0, 4.2, 0] },
    data: { text: '', color: '#ff4f7b' }, schema: { text: 'string:0..18', color: 'color' },
    fields: [{ key: 'text', label: 'Text', type: 'text', max: 18 }, { key: 'color', label: 'Paint', type: 'color' }],
  },
  {
    id: 'core:awning', title: 'Awning', category: 'Street', tags: ['shop', 'roof', 'stripes'],
    size: [3, 1, 1.5], still: true, mount: 'wall', colliders: 'none',
    data: { color: '#ff4f7b', color2: '#f5ecdd' }, schema: { color: 'color', color2: 'color' },
    fields: [{ key: 'color', label: 'Stripe', type: 'color' }, { key: 'color2', label: 'Second stripe', type: 'color' }],
  },
  {
    id: 'core:vending', title: 'Vending machine', category: 'Street', tags: ['drink', 'machine', 'lamp'],
    size: [1.1, 2, 0.85],
    colliders: [{ c: [0, 1, 0], h: [0.52, 1, 0.38] }],
    light: { rgb: [6, 11, 12], at: [0, 1.3, 0.8] },
    use: 'Take a drink',
    data: { text: 'COLD FIZZ', color: '#38d6c4' }, schema: { text: 'string:0..12', color: 'color' },
    fields: [{ key: 'text', label: 'Name', type: 'text', max: 12 }, { key: 'color', label: 'Paint', type: 'color' }],
  },
  {
    id: 'core:telescope', title: 'Telescope', category: 'Street', tags: ['view', 'brass', 'lookout'],
    size: [0.7, 1.75, 1.2], still: true,
    colliders: [{ c: [0, 0.7, 0], h: [0.22, 0.7, 0.22] }],
    use: 'Look through',
  },
  {
    id: 'core:flag', title: 'Flag', category: 'Street', tags: ['pole', 'cloth', 'wind'],
    size: [2.4, 6.2, 0.4],
    colliders: [{ c: [0, 3, 0], h: [0.08, 3, 0.08] }],
    data: { color: '#ff7a3d', color2: '#241a38' }, schema: { color: 'color', color2: 'color' },
    fields: [{ key: 'color', label: 'Cloth', type: 'color' }, { key: 'color2', label: 'Coin on it', type: 'color' }],
  },
  {
    id: 'core:fountain', title: 'Fountain', category: 'Street', tags: ['water', 'plaza', 'lamp'],
    size: [5, 3, 5],
    colliders: [
      { c: [0, 0.3, 2.1], h: [1.5, 0.3, 0.28] }, { c: [0, 0.3, -2.1], h: [1.5, 0.3, 0.28] },
      { c: [2.1, 0.3, 0], h: [0.28, 0.3, 1.5] }, { c: [-2.1, 0.3, 0], h: [0.28, 0.3, 1.5] },
      { c: [0, 0.9, 0], h: [0.5, 0.9, 0.5] },
    ],
    light: { rgb: [4, 11, 11], at: [0, 0.9, 1.2] },
  },
  {
    id: 'core:spawn-pad', title: 'Arrival pad', category: 'Doors', tags: ['spawn', 'start', 'coin', 'lamp'],
    size: [3, 0.14, 3],
    colliders: [{ c: [0, 0.06, 0], h: [1.35, 0.06, 1.35] }],
    light: { rgb: [12, 9, 4], at: [0, 0.6, 0] },
  },
];
