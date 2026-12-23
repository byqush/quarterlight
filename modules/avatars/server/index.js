import { createCloset } from './closet.js';
import { createOutfits } from './outfits.js';
import { placeMirrors } from './mirror.js';
import { createEmotes } from './emotes.js';
import { createDyes } from './dyes.js';
import { createGear } from './gear.js';

export default {
  setup(k) {
    const closet = createCloset(k);
    createOutfits(k, closet);
    placeMirrors(k);
    createEmotes(k);
    createDyes(k, closet);
    createGear(k, closet);
    // look: the complete avatar value of somebody, clothes included. dress: change plain parts and clothes in one go.
    k.provide('avatars', { look: userId => k.users.get(userId)?.avatar ?? null, worn: closet.worn, dress: closet.dress });
  },
};
