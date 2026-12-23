import race from './race.js';
import parkour from './parkour.js';
import hold from './hold.js';
import hunt from './hunt.js';
import together from './together.js';

/** The ready-made games, in the order of the shelf. */
export const KITS = [race, parkour, hunt, hold, together];
export const kitById = id => KITS.find(k => k.id === id) ?? null;
