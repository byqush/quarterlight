// How a picture may change from one stretch of a surface to the next, so that nobody sees it repeat: [how far apart along u and along v two places
// lie that fit on each other, in metres of the picture; and a kind]. FREE: any place fits. SPAN: only the picture itself. What is not listed stays as it is.
import { LAYERS, SIZE, SPAN } from './voxels-patterns.js';

const FREE = SPAN / SIZE;
export const VARY = { SHIFT: 1, TURN: 2, BANDS: 3, HANGS: 4 };          // TURN: a quarter turn fits too. BANDS: beds of rock that rise and sink. HANGS: starts at the top of a shape
const VARIES = {
  flat: [FREE, FREE, 2], grain: [FREE, FREE, 2], noise: [FREE, FREE, 2], plaster: [FREE, FREE, 2], stone: [FREE, FREE, 2], cobble: [FREE, FREE, 2], marble: [FREE, FREE, 2],
  terrazzo: [FREE, FREE, 2], grass: [FREE, FREE, 2], asphalt: [FREE, FREE, 2], leaves: [FREE, FREE, 2], ice: [FREE, FREE, 2], crystal: [FREE, FREE, 2], shell: [FREE, FREE, 2], soil: [FREE, FREE, 2],
  ore: [FREE, FREE, 2], snow: [FREE, FREE, 1], sand: [FREE, 1 / 6, 1], brushed: [FREE, FREE, 1], strata: [FREE, FREE, 1], log: [FREE, FREE, 1], rubble: [FREE, FREE, 1], bands: [FREE, FREE, 3],
  brick: [0.25, 0.25, 1], tile: [0.25, 0.25, 1], checker: [1, 1, 1], slab: [1, 1, 1], panel: [SPAN, 1, 1], roof: [0.25, 0.5, 1], plate: [1, 1, 1], corrugated: [0.125, FREE, 1], cloth: [1 / 16, 1 / 16, 1], plank: [1, SPAN, 1],
  'grass-side': [FREE, 1, 4],
};
/** For every layer: distance along u, distance along v, kind. */
export const varyOf = layer => VARIES[LAYERS[layer]] ?? [SPAN, SPAN, 0];
