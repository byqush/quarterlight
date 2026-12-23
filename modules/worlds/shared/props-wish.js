// W07.1: the cabinet at which worlds are wished for, and the guest book.
// Sizes in metres, front towards +Z, as everywhere.

export const WISH_PROPS = [
  {
    id: 'worlds:wish', title: 'World maker', category: 'Worlds', tags: ['create', 'cabinet', 'arcade', 'lamp'],
    size: [3.2, 4.4, 2.2], hidden: true,
    colliders: [{ c: [0, 1.5, -0.2], h: [1, 1.5, 0.7] }],
    light: { rgb: [13, 10, 5], at: [0, 2.6, 1.4] },
    use: 'Make a world', range: 4,
  },
  {
    id: 'worlds:guest-book', title: 'Guest book', category: 'Worlds', tags: ['book', 'sign', 'visitors', 'lectern'],
    size: [0.9, 1.3, 0.7], still: true,
    colliders: [{ c: [0, 0.55, 0], h: [0.35, 0.55, 0.28] }],
    use: 'Open the guest book', range: 3,
  },
];
