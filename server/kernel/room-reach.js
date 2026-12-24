// Could somebody have walked from here to there? Asked when a browser wishes for a place: after a journey, or when it comes back after a broken line.
//
// The body goes from cell to cell. It falls as far as it likes, but it only rises where there is something under it, no higher than a jump. So walls
// need a way around them, a closed room stays closed, and a roof needs stairs. Doors and other things are no blocks and do not count.
import { isWall } from './room-move.js';

const MOST = 6000;                       // cells that are looked at. A way that exists is found long before, and a way that does not costs two milliseconds
const HALF = 32;                         // cells around the wished place that can be remembered, to each side
const SAME = 0.6;                        // metres between two places that are one
const seen = new Uint32Array((HALF * 2) ** 3);
let round = 0;

/** from, to: the feet, [x, y, z]. */
export function reaches(room, from, to) {
  if (Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) <= SAME) return true;
  const { voxels } = room, { solid } = voxels.info;
  const tx = Math.floor(to[0]), ty = Math.floor(to[1] + 0.05), tz = Math.floor(to[2]);
  const open = (x, y, z) => !isWall(voxels.get(x, y, z), solid) && !isWall(voxels.get(x, y + 1, z), solid);
  if (!open(tx, ty, tz)) return false;
  if (++round > 0xfffffff0) { seen.fill(0); round = 1; }

  const piles = [];                      // cells to go on from, by their distance to the goal
  let best = Infinity;
  const visit = (x, y, z) => {
    const dx = x - tx, dy = y - ty, dz = z - tz;
    if (Math.abs(dx) >= HALF || Math.abs(dy) >= HALF || Math.abs(dz) >= HALF) return;
    const key = dx + HALF + ((dz + HALF) + (dy + HALF) * HALF * 2) * HALF * 2;
    if (seen[key] === round) return;
    seen[key] = round;
    const far = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
    (piles[far] ??= []).push(x, y, z);
    if (far < best) best = far;
  };
  visit(Math.floor(from[0]), Math.floor(from[1] + 0.05), Math.floor(from[2]));
  for (let n = 0; n < MOST; n++) {
    while (best < piles.length && !piles[best]?.length) best++;
    if (best >= piles.length) return false;
    const pile = piles[best], z = pile.pop(), y = pile.pop(), x = pile.pop();
    if (best === 0) return true;
    if (open(x + 1, y, z)) visit(x + 1, y, z);
    if (open(x - 1, y, z)) visit(x - 1, y, z);
    if (open(x, y, z + 1)) visit(x, y, z + 1);
    if (open(x, y, z - 1)) visit(x, y, z - 1);
    if (open(x, y - 1, z)) visit(x, y - 1, z);
    // Something to stand on, to stand in (stairs, water, a climbing plant), or a jump above it.
    if ((voxels.get(x, y, z) || voxels.get(x, y - 1, z) || voxels.get(x, y - 2, z)) && open(x, y + 1, z)) visit(x, y + 1, z);
  }
  return false;
}
