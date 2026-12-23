// W11.3: the workbench, for every world, and what hangs around the one in the market of Overglass.
import { BENCH } from './recipes.js';

const TOP = { c: [0, 0.48, 0], h: [1.15, 0.48, 0.42] }, WALL = { c: [0, 1.4, -0.4], h: [1.15, 0.46, 0.04] };

export const PROPS = [
  {
    id: BENCH, title: 'Workbench', category: 'Furniture', tags: ['bench', 'make', 'craft', 'tools', 'recipe', 'repair'],
    size: [2.3, 1.95, 0.95], colliders: [TOP, WALL], light: { rgb: [13, 9, 5], at: [-0.35, 1.5, 0.35] },
    still: true, use: 'Make something', range: 3,
  },
  {
    id: 'economy:bench-stall', title: 'The Mending Bench', category: 'Furniture', hidden: true,
    size: [5, 3, 5.4], colliders: 'none', still: true,
  },
];
