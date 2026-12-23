// The dressing mirror as a thing in the world, and what browser and server must agree on in the mirror room.
import { isWorn } from './closet.js';

/** One stands on the terrace of Overglass, wrights can put one into any world. Its front looks towards +Z. */
export const MIRROR = {
  id: 'avatars:mirror', title: 'Dressing mirror', category: 'Furniture', tags: ['mirror', 'wardrobe', 'clothes', 'avatar', 'lamp'],
  size: [2.2, 3, 0.8], colliders: [{ c: [0, 1.5, 0], h: [1.1, 1.5, 0.22] }],
  light: { rgb: [9, 6.8, 4.2], at: [0, 2, 0.9] },
  use: 'Change your look', range: 3.2,
  data: { color: '#a02848' }, schema: { color: 'color' },
  fields: [{ key: 'color', label: 'Frame colour', type: 'color' }],
};

/** Saved outfits everybody has room for, and how long their names may be. */
export const OUTFITS = 6, OUTFIT_NAME = 24;

/** Can this be bought in front of the mirror? Things of which there is only one, and those that are earned elsewhere, cannot. */
export const forSale = def => isWorn(def) && ['wearable', 'gear'].includes(def.kind) && def.price > 0 && !def.data.starter && def.rarity !== 'unique' && def.data.sale !== false;
