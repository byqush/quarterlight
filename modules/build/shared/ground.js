// The ground under what is built. Hills are smooth because every second step of them is half a block high, and a block that is put on such a half
// would hang half a metre in the air, for blocks stand on a grid. So the half becomes a whole one of the same ground in the same step.
import { SHAPE, cellBoxes, cellFlip, cellNum, cellShape, makeCell } from '../../../shared/cells.js';

const SOFT = new Set(['grass', 'sand', 'snow', 'soft']);
const isEarth = def => def?.category === 'Earth';
/** Does a flower grow in this block? */
export const isSoil = def => isEarth(def) && SOFT.has(def.sound);

/** Half a block of ground with ground below it, as hills have it. A slab of planks or bricks is somebody's floor and stays what it is. */
function isHalf(world, { defs }, x, y, z) {
  const cell = world.get(x, y, z);
  if (cellShape(cell) !== SHAPE.SLAB || cellFlip(cell) || !isEarth(defs?.[cellNum(cell)])) return false;
  const under = y > 0 ? world.get(x, y - 1, z) : 0;
  return cellShape(under) === SHAPE.CUBE && isEarth(defs[cellNum(under)]);
}
/** Does this block touch the bottom of its cell? */
const stands = cell => cell !== 0 && cellBoxes(cell).some(b => b[1] === 0);

/** What has to be filled so that these cells, flat [x, y, z, cell, ...], stand on the ground: a list of the same kind, in the same order, often empty. */
export function groundUnder(world, info, cells) {
  const out = [], [sx, , sz] = world.size, key = (x, y, z) => x + sx * (z + sz * y);
  let named = null;
  for (let i = 0; i < cells.length; i += 4) {
    const x = cells[i], y = cells[i + 1] - 1, z = cells[i + 2];
    if (y < 0 || !stands(cells[i + 3]) || !isHalf(world, info, x, y, z)) continue;
    if (!named) { named = new Set(); for (let k = 0; k < cells.length; k += 4) named.add(key(cells[k], cells[k + 1], cells[k + 2])); }
    if (!named.has(key(x, y, z))) out.push(x, y, z, makeCell(cellNum(world.get(x, y, z))));
  }
  return out;
}
