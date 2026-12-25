// What makes the hall of the Repair Shop a workshop that somebody left for a minute: work in progress and the light over it. It belongs to no riddle: nothing here is
// a clock, a tray with cups, a chair, a lamp of hers or a coin. Served to browsers. Owner: W13.3.
const thing = (id, title, size, more = {}) => ({ id: `hunt:${id}`, title, category: 'Repair Shop', tags: ['ida', 'workshop'], size, still: true, hidden: true, colliders: 'none', ...more });
const words = { text: 'string:1..64' };

export const PROPS = [
  thing('set', 'Radio with its back open', [1.9, 0.62, 0.5]),
  thing('beam', 'Light over the bench', [3.2, 2.4, 3.2], { still: false }),
  thing('sorting', 'Sorting table', [3, 1.45, 0.86], { colliders: [{ c: [0, 0.42, 0], h: [1.5, 0.42, 0.43] }, { c: [1.12, 1.06, 0], h: [0.3, 0.24, 0.3] }], light: { rgb: [2, 8, 5], at: [1.1, 1.2, 0.8] } }),
  thing('next-sign', 'Sign with one letter missing', [3.1, 1.75, 0.8], { colliders: [{ c: [0, 0.4, 0], h: [1.5, 0.4, 0.36] }, { c: [-0.4, 1.2, -0.16], h: [1.1, 0.45, 0.12] }], light: { rgb: [10, 7, 3], at: [-0.4, 1.3, 0.9] } }),
  thing('patient', 'Cabinet lying on trestles', [1.2, 1.32, 2.1], { colliders: [{ c: [0, 0.62, 0], h: [0.44, 0.62, 1] }] }),
  thing('trolley', 'Trolley with parts', [1.1, 1.1, 0.62], { colliders: [{ c: [0, 0.5, 0], h: [0.52, 0.5, 0.29] }] }),
  thing('sheet', 'Something under a sheet', [1.2, 1.95, 1.2], { colliders: [{ c: [0, 0.92, 0], h: [0.48, 0.92, 0.46] }], data: { text: 'NOTHING UNDER HERE' }, schema: words }),
  thing('ladder', 'Ladder', [0.62, 2.75, 0.9], { colliders: [{ c: [0, 1.2, 0.5], h: [0.28, 1.2, 0.34] }], data: { text: 'THIRD STEP IS OPTIMISTIC' }, schema: words }),
  thing('pegs', 'Pegs beside the door', [1.4, 1.2, 0.24], { mount: 'wall', data: { text: 'COAT. OUT WITH ME.' }, schema: words }),
  thing('window-seat', 'Seat in the window', [3.9, 0.95, 0.9], { use: 'Sit by the window', range: 2.8, light: { rgb: [6, 5, 8], at: [0, 1.3, 0.5] }, seats: [[-0.95, 0, 0.18, Math.PI], [0.95, 0, 0.18, Math.PI]] }),
  thing('mat', 'Doormat', [1.7, 0.03, 0.8]),
];
