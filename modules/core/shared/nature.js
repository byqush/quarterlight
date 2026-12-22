// Trees, bushes and stones. Only trunks and stones are solid, so nobody gets stuck in leaves.

const trunk = (r, h) => [{ c: [0, h / 2, 0], h: [r, h / 2, r] }];

export const NATURE = [
  {
    id: 'core:tree-plane', title: 'Plane tree', category: 'Nature', tags: ['tree', 'street', 'green'],
    size: [4.8, 6.8, 4.8], still: true, colliders: trunk(0.24, 3),
  },
  {
    id: 'core:tree-pine', title: 'Pine', category: 'Nature', tags: ['tree', 'snow', 'evergreen'],
    size: [3.8, 8.2, 3.8], still: true, colliders: trunk(0.24, 2.4),
    data: { snow: false }, schema: { snow: 'bool' },
    fields: [{ key: 'snow', label: 'Snow on the branches', type: 'toggle' }],
  },
  {
    id: 'core:tree-birch', title: 'Birch', category: 'Nature', tags: ['tree', 'white', 'yellow'],
    size: [3.4, 7.4, 3.4], still: true, colliders: trunk(0.18, 3.2),
  },
  {
    id: 'core:tree-cherry', title: 'Cherry in blossom', category: 'Nature', tags: ['tree', 'pink', 'flower'],
    size: [5.4, 5.2, 5.4], still: true, colliders: trunk(0.26, 2),
  },
  {
    id: 'core:bush', title: 'Round bush', category: 'Nature', tags: ['bush', 'green', 'hedge'],
    size: [1.6, 1.1, 1.6], still: true, colliders: 'none',
  },
  {
    id: 'core:bush-flower', title: 'Flowering bush', category: 'Nature', tags: ['bush', 'flower', 'garden'],
    size: [1.5, 1.2, 1.5], still: true, colliders: 'none',
    data: { color: '#ff4f7b' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Flowers', type: 'color' }],
  },
  {
    id: 'core:rock', title: 'Boulder', category: 'Nature', tags: ['stone', 'rock'],
    size: [2, 1.3, 1.7], still: true,
    colliders: [{ c: [0, 0.45, 0], h: [0.8, 0.45, 0.65] }, { c: [-0.1, 1, 0], h: [0.45, 0.2, 0.4] }],
    data: { color: '#6d6878' }, schema: { color: 'color' },
    fields: [{ key: 'color', label: 'Stone', type: 'color' }],
  },
];
