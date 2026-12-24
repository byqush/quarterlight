// The Unfinished World in numbers: where the rails run, where they are missing, what stands beside them. The builder of the world and the trial both
// read it, so the coin and the wood can never disagree. No answers here, but no browser gets this file either. Owner: W13.4.
//
// A level is the height at which somebody stands: its floor is the block below. The coin rolls along the middle lane of a bed three wide.
import { SHAPE, cellFlip, cellNum, cellRot, cellShape } from '../../../../shared/cells.js';

/** The four ways, numbered like the turns of a block: 0 south (+Z), 1 east (+X), 2 north (-Z), 3 west (-X). Left of a way is the next number. */
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
export const [SOUTH, EAST, NORTH, WEST] = [0, 1, 2, 3];
export const SIZE = [4, 2, 4];

// Every piece of rails: where it begins, which way, how many cells, and at which of them the bed goes down by one.
const PIECES = [
  { at: [48, 30, 106], dir: NORTH, long: 9, down: [2, 4] },
  { at: [49, 28, 98], dir: EAST, long: 7, down: [] },
  { gap: 1, cells: 5 },
  { at: [61, 28, 98], dir: EAST, long: 17, down: [5, 9, 12] },
  { gap: 2, cells: 8 },
  { at: [81, 23, 93], dir: NORTH, long: 16, down: [4, 8] },
  { at: [80, 21, 78], dir: WEST, long: 31, down: [6, 12, 18, 24] },
  { at: [50, 17, 77], dir: NORTH, long: 8, down: [] },
  { gap: 3, cells: 12 },
  { at: [47, 14, 60], dir: NORTH, long: 17, down: [4, 9] },
];

/** Every cell of the rails: { x, y, z, dir, ramp, s }. s counts cells from the mast, the missing ones included. */
export const WAY = [];
/** The ends of every piece, for whoever wants to know how far along something lies: [x, z, s]. */
export const LINE = [];
{
  let s = 0;
  for (const p of PIECES) {
    if (p.gap) { s += p.cells; continue; }
    const [dx, dz] = DIRS[p.dir];
    let [x, y, z] = p.at;
    LINE.push([x, z, s]);
    for (let i = 0; i < p.long; i++, s++) {
      const ramp = p.down.includes(i);
      WAY.push({ x, y, z, dir: p.dir, ramp, s });
      if (ramp) y--;
      x += dx; z += dz;
    }
    LINE.push([x - dx, z - dz, s - 1]);
  }
}
export const START = WAY[0], HOME = WAY.at(-1);
const byPlace = new Map(WAY.map(c => [`${c.x},${c.z}`, c]));
export const wayAt = (x, z) => byPlace.get(`${x},${z}`) ?? null;

/** Lamps along the rails, the first one hangs on the mast. A coin that was lost starts again at the last lamp it lit. side: the lamp stands two cells left (1) or right (-1). */
export const LAMPS = [[48, 106, 1], [50, 98, -1], [64, 98, -1], [81, 90, 1], [71, 78, 1], [59, 78, 1], [50, 74, -1], [47, 57, 1]].map(([x, z, side], i) => {
  const c = wayAt(x, z), [dx, dz] = DIRS[(c.dir + (side > 0 ? 1 : 3)) % 4];
  return { i, x, y: c.y, z, dir: c.dir, s: c.s, post: [x + dx * 2 + 0.5, c.y, z + dz * 2 + 0.5] };
});

/** What is missing. min and max belong to the frame. lamp: the last one before it. Inside a frame, and only there, people may build.
 * The first two reach down to the ground, so that whoever likes pillars can build pillars. */
export const GAPS = [
  { n: 1, min: [56, 20, 96], max: [60, 30, 100], lamp: 1 },
  { n: 2, min: [78, 15, 94], max: [84, 27, 101], lamp: 2 },
  { n: 3, min: [43, 12, 61], max: [54, 19, 69], lamp: 6 },
];
export const gapAt = (x, y, z) => GAPS.find(({ min, max }) => x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2]) ?? null;
/** The gap whose ground plan a column belongs to, however deep something fell there. */
export const gapOver = (x, z) => GAPS.find(({ min, max }) => x >= min[0] && x <= max[0] && z >= min[2] && z <= max[2]) ?? null;

/** Her own corners: full blocks at the end of the bed, and on the side where it does not go on. */
export const BUFFERS = [[48, 28, 97], [47, 28, 98], [47, 28, 97], [81, 21, 77], [82, 21, 78], [82, 21, 77], [49, 17, 78], [50, 17, 79], [49, 17, 79]];

/** Colour lies on everything up to here before the first coin rolls: she had come this far. */
export const PAINTED = 17;

/**
 * What the coin meets in a cell: 0 nothing, 1 its lower half, 2 its upper half, 3 all of it, 4 + r a ramp that rises towards way r.
 * Any solid block will do, whatever it is made of.
 */
export function codeOf(cell, solid) {
  if (!cell || !solid[cellNum(cell)]) return 0;
  const shape = cellShape(cell), flip = cellFlip(cell);
  if (shape === SHAPE.SLAB || shape === SHAPE.PLATE) return flip ? 2 : 1;
  if ((shape === SHAPE.STAIRS || shape === SHAPE.SLOPE) && !flip) return 4 + cellRot(cell);
  return 3;
}
