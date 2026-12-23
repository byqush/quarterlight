// What a Raising leaves behind. The server sets the stone when a building stands; nobody can place or rewrite one by hand.
export const RAISING_PROPS = [
  {
    id: 'build:cornerstone', title: 'Cornerstone', category: 'Signs', tags: ['names', 'stone', 'raising'], hidden: true, still: true,
    size: [1.5, 1.45, 0.7], colliders: [{ c: [0, 0.14, 0], h: [0.75, 0.14, 0.35] }, { c: [0, 0.8, -0.05], h: [0.6, 0.6, 0.2] }],
    light: { rgb: [9, 7, 4], at: [0, 0.9, 0.7] },
    use: 'Read the names',
    data: { title: '', names: [], more: 0, blocks: 0, at: 0 },
  },
];
