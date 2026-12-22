// One voxel cell is a uint16:
//   bits 0-9   block number (0 = air, 1..1023 = shared/blocks.js)
//   bits 10-12 shape        (SHAPE below)
//   bits 13-14 rotation     (quarter turns about +Y; at rotation 0 a slope rises towards +Z, 1:+X, 2:-Z, 3:-X)
//   bit  15    flip         (upside down)

export const AIR = 0;
export const SHAPE = { CUBE: 0, SLAB: 1, STAIRS: 2, SLOPE: 3, POST: 4, PANEL: 5, PLATE: 6, CORNER: 7 };
export const SHAPE_NAMES = ['cube', 'slab', 'stairs', 'slope', 'post', 'panel', 'plate', 'corner'];

export const makeCell = (num, shape = 0, rot = 0, flip = 0) =>
  num === 0 ? 0 : (num & 1023) | ((shape & 7) << 10) | ((rot & 3) << 13) | ((flip ? 1 : 0) << 15);
export const cellNum = c => c & 1023;
export const cellShape = c => (c >> 10) & 7;
export const cellRot = c => (c >> 13) & 3;
export const cellFlip = c => (c >> 15) & 1;

// Collision boxes in cell space, [x0,y0,z0,x1,y1,z1], at rotation 0 and not flipped.
const BASE = [
  [[0, 0, 0, 1, 1, 1]],
  [[0, 0, 0, 1, 0.5, 1]],
  [[0, 0, 0, 1, 0.5, 1], [0, 0.5, 0.5, 1, 1, 1]],
  [0, 1, 2, 3].map(i => [0, 0, i * 0.25, 1, (i + 1) * 0.25, 1]),
  [[0.3125, 0, 0.3125, 0.6875, 1, 0.6875]],
  [[0, 0, 0, 1, 1, 0.125]],
  [[0, 0, 0, 1, 0.125, 1]],
  [0, 1, 2, 3].map(i => [i * 0.25, 0, i * 0.25, 1, (i + 1) * 0.25, 1]),
];

/** Rotate a point of the unit cell by quarter turns about the vertical centre line. */
export function rotPoint(x, z, rot) {
  switch (rot & 3) {
    case 1: return [z, 1 - x];
    case 2: return [1 - x, 1 - z];
    case 3: return [1 - z, x];
    default: return [x, z];
  }
}

function rotBox(b, rot, flip) {
  const [ax, az] = rotPoint(b[0], b[2], rot), [bx, bz] = rotPoint(b[3], b[5], rot);
  const y0 = flip ? 1 - b[4] : b[1], y1 = flip ? 1 - b[1] : b[4];
  return [Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz)];
}

const BOXES = Array.from({ length: 64 }, (_, s) =>
  BASE[s & 7].map(b => rotBox(b, (s >> 3) & 3, (s >> 5) & 1)));

/** Collision boxes of a cell, in cell space. Do not mutate the result. */
export const cellBoxes = c => BOXES[c >> 10];

/** True when the cell fills its whole cube, so faces of neighbours are hidden and light is blocked. */
export const isFullShape = c => ((c >> 10) & 7) === 0;
