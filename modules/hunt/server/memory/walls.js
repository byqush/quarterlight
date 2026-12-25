// What every room of the Repair Shop is built with: a shell of walls, and which way a thing on a wall looks. Owner: W13.3.
import { FLOOR as F } from '../../shared/defs/memory.js';

/** Yaw of a thing on the wall that lies there: its front looks into the room. */
export const NORTH = 0, WEST = Math.PI / 2, SOUTH = Math.PI, EAST = -Math.PI / 2;

/** Walls, floor and ceiling of a room; the numbers are its inside. */
export function shell(w, [x0, z0, x1, z1], h, { floor, wall, low, ceiling }) {
  w.box(x0 - 1, F - 1, z0 - 1, x1 + 1, F - 1, z1 + 1, floor);
  w.hollow(x0 - 1, F, z0 - 1, x1 + 1, F + h, z1 + 1, wall, 0);
  if (low) for (let y = F; y < F + low.length; y++) ring(w, x0 - 1, z0 - 1, x1 + 1, z1 + 1, y, low[y - F]);
  w.box(x0, F, z0, x1, F, z1, 0);                                         // hollow() also closes the bottom
  w.box(x0 - 1, F + h, z0 - 1, x1 + 1, F + h, z1 + 1, ceiling);
}
function ring(w, x0, z0, x1, z1, y, c) {
  w.box(x0, y, z0, x1, y, z0, c); w.box(x0, y, z1, x1, y, z1, c); w.box(x0, y, z0, x0, y, z1, c); w.box(x1, y, z0, x1, y, z1, c);
}
