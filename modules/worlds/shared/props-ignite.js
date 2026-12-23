// W07.4: the marquee of a world with its coin slot. It says the name of the world it stands in, dark until somebody drops a coin in.
// It has no `use`: the browser part offers its own prompt, because what E does depends on who asks and whether it is lit.

export const IGNITE_PROPS = [
  {
    id: 'worlds:slot', title: 'Marquee with coin slot', category: 'Worlds', tags: ['marquee', 'coin', 'publish', 'sign', 'lamp'],
    size: [4.1, 5, 1.2],
    colliders: [{ c: [0, 0.8, 0], h: [0.4, 0.8, 0.34] }, { c: [-1.75, 1.6, 0], h: [0.16, 1.6, 0.16] }, { c: [1.75, 1.6, 0], h: [0.16, 1.6, 0.16] }, { c: [0, 3.8, 0], h: [2, 0.7, 0.3] }],
    data: { accent: '#ff7a3d' }, schema: { accent: 'color' },
    fields: [{ key: 'accent', label: 'Frame colour', type: 'color' }],
  },
];
