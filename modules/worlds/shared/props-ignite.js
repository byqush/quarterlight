// W07.4: the marquee of a world with its coin slot. It says the name of the world it stands in, dark until somebody drops a coin in.

export const IGNITE_PROPS = [
  {
    id: 'worlds:slot', title: 'Marquee with coin slot', category: 'Worlds', tags: ['marquee', 'coin', 'publish', 'sign', 'lamp'],
    size: [4, 4.6, 1.2],
    colliders: [{ c: [0, 0.75, 0], h: [0.45, 0.75, 0.4] }, { c: [-1.7, 1.6, 0], h: [0.12, 1.6, 0.12] }, { c: [1.7, 1.6, 0], h: [0.12, 1.6, 0.12] }, { c: [0, 3.8, 0], h: [2, 0.7, 0.4] }],
    use: 'Look at the marquee', range: 3.4,
    data: { accent: '#ff7a3d' }, schema: { accent: 'color' },
    fields: [{ key: 'accent', label: 'Frame colour', type: 'color' }],
  },
];
