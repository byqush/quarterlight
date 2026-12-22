// Doors, signs and boards: the props that carry words.
// Sizes and colliders are in metres, relative to the centre of the prop's base. The front looks towards +Z.

export const SIGNS = [
  {
    id: 'core:portal', title: 'Doorway', category: 'Doors', tags: ['door', 'portal', 'travel', 'marquee'],
    size: [3.8, 5.3, 1.4],
    colliders: [
      { c: [-1.5, 1.75, 0], h: [0.3, 1.75, 0.4] },
      { c: [1.5, 1.75, 0], h: [0.3, 1.75, 0.4] },
      { c: [0, 4.3, 0], h: [1.85, 0.8, 0.6] },
    ],
    use: 'Step through', range: 3.4,
    data: { world: '', accent: '#ff7a3d' },
    schema: { world: 'string:0..64', accent: 'color' },
    fields: [
      { key: 'world', label: 'Leads to', type: 'world' },
      { key: 'accent', label: 'Frame colour', type: 'color' },
    ],
  },
  {
    id: 'core:marquee', title: 'Marquee sign', category: 'Signs', tags: ['sign', 'text', 'bulbs', 'lamp'],
    size: [4.4, 1.5, 0.5],
    mount: 'wall', colliders: [{ c: [0, 0.75, 0.2], h: [2.2, 0.75, 0.2] }],
    light: { rgb: [13, 10, 5], at: [0, 0.7, 0.8] },
    data: { text: 'OPEN LATE', color: '#0d1020', back: '#ffd27a', frame: '#ff4f7b' },
    schema: { text: 'string:0..24', color: 'color', back: 'color', frame: 'color' },
    fields: [
      { key: 'text', label: 'Text', type: 'text', max: 24 },
      { key: 'color', label: 'Letters', type: 'color' },
      { key: 'back', label: 'Light box', type: 'color' },
      { key: 'frame', label: 'Frame', type: 'color' },
    ],
  },
  {
    id: 'core:neon', title: 'Neon sign', category: 'Signs', tags: ['sign', 'text', 'tube', 'lamp'],
    size: [3.4, 1.1, 0.25], mount: 'wall',
    colliders: 'none',
    data: { text: 'COME IN', color: '#ff4f7b', border: true },
    schema: { text: 'string:0..20', color: 'color', border: 'bool' },
    fields: [
      { key: 'text', label: 'Text', type: 'text', max: 20 },
      { key: 'color', label: 'Colour', type: 'color' },
      { key: 'border', label: 'Tube around it', type: 'toggle' },
    ],
  },
  {
    id: 'core:notice-board', title: 'Notice board', category: 'Signs', tags: ['sign', 'text', 'paper', 'notes'],
    size: [2.2, 2.3, 0.4], still: true,
    colliders: [{ c: [0, 1.2, 0], h: [1.05, 1.1, 0.12] }],
    data: { title: 'NOTICES', text: 'Pin something up. Somebody will read it.' },
    schema: { title: 'string:0..24', text: 'text:0..280' },
    fields: [
      { key: 'title', label: 'Heading', type: 'text', max: 24 },
      { key: 'text', label: 'Notice', type: 'text', max: 280 },
    ],
  },
  {
    id: 'core:clock', title: 'Street clock', category: 'Street', tags: ['time', 'clock', 'lamp'],
    size: [1.2, 4.3, 0.7],
    colliders: [{ c: [0, 1.6, 0], h: [0.16, 1.6, 0.16] }, { c: [0, 3.6, 0], h: [0.6, 0.6, 0.24] }],
    light: { rgb: [9, 8, 6], at: [0, 3.6, 0.6] },
  },
];
