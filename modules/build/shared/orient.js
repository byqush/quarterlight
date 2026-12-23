// Which way a block faces: when it is placed, when it is turned and when it is seen in a mirror.
import { SHAPE, cellFlip, cellNum, cellRot, cellShape, makeCell } from '../../../shared/cells.js';

const { SLAB, STAIRS, SLOPE, PANEL, PLATE, CORNER } = SHAPE;
const LEANS = new Set([SLAB, STAIRS, SLOPE, PLATE, CORNER]);     // shapes that look different upside down

/** Quarter turn whose slope rises in the direction (dx, dz): 0 +Z, 1 +X, 2 -Z, 3 -X. */
export const facing = (dx, dz) => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 0 : 2);

/**
 * The cell to place. look: direction of the view [x, y, z]. normal: face that was clicked, or null in the open air.
 * height: 0..1, where inside the cell the crosshair rests. turn: quarter turns added by the player. tip: upside down by wish.
 * steps, slopes and corners rise away from the player; panels lie against the wall that was clicked; slabs go to the half that was pointed at.
 */
export function orient(num, shape, { look, normal = null, height = 0, turn = 0, tip = false, def = null }) {
  const [dx, , dz] = look, ahead = facing(dx, dz), side = normal !== null && normal[1] === 0;
  const upper = normal !== null && (normal[1] < 0 || (side && height > 0.5)), flip = LEANS.has(shape) && upper !== tip;
  let rot = 0;
  if (shape === STAIRS || shape === SLOPE) rot = ahead;
  else if (shape === CORNER) rot = dx >= 0 ? (dz >= 0 ? 0 : 1) : dz < 0 ? 2 : 3;
  else if (shape === PANEL) rot = side ? facing(normal[0], normal[2]) : (ahead + 2) & 3;        // on a floor it stands at the far edge
  else if (def?.push) rot = ahead;                                                                // belts carry away from the player
  return makeCell(num, shape, (rot + turn) & 3, flip);
}

/** A cell after a number of quarter turns, in the sense of cells.js: +Z becomes +X. */
export const turnCell = (cell, turns) => (cell === 0 ? 0 : makeCell(cellNum(cell), cellShape(cell), (cellRot(cell) + turns) & 3, cellFlip(cell)));

/** A cell seen in a mirror that swaps the sides of one axis: 'x', 'y' or 'z'. Doing it twice gives the same cell again. */
export function mirrorCell(cell, axis) {
  if (cell === 0) return 0;
  const num = cellNum(cell), shape = cellShape(cell), rot = cellRot(cell), flip = cellFlip(cell);
  if (axis === 'y') return makeCell(num, shape, rot, LEANS.has(shape) ? !flip : flip);
  if (shape === CORNER) return makeCell(num, shape, axis === 'x' ? 3 - rot : rot ^ 1, flip);
  const swap = axis === 'x' ? rot & 1 : !(rot & 1);
  return makeCell(num, shape, swap ? (rot + 2) & 3 : rot, flip);
}
