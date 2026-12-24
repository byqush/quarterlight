// W07.1: the cabinet at which worlds are wished for, and the guest book.
// Sizes in metres, front towards +Z, as everywhere.

export const WISH_PROPS = [
  {
    id: 'worlds:wish', title: 'Make a world', category: 'Worlds', tags: ['create', 'cabinet', 'arcade', 'lamp'],
    size: [2.7, 4.2, 2.3], hidden: true,
    colliders: [{ c: [0, 1.6, -0.15], h: [1.2, 1.6, 0.9] }, { c: [0, 3.7, 0], h: [1.35, 0.5, 1.05] }],
    light: { rgb: [13, 10, 5], at: [0, 2.4, 1.4] },
    use: 'Make a world', range: 4,
  },
  {
    id: 'worlds:guest-book', title: 'Guest book', category: 'Worlds', tags: ['book', 'sign', 'visitors', 'lectern', 'lamp'],
    size: [0.9, 1.5, 0.7], still: true,
    colliders: [{ c: [0, 0.55, 0], h: [0.38, 0.55, 0.28] }],
    light: { rgb: [7, 5, 3], at: [0, 1.4, 0.3] },
    use: 'Open the guest book', range: 3,
    data: { cover: '#96233f' }, schema: { cover: 'color' },
    fields: [{ key: 'cover', label: 'Colour of the cover', type: 'color' }],
  },
];
