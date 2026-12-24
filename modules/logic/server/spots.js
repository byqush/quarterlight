// Where somebody stands who is brought to a point: exactly there, or beside whoever stands there already. Two bodies never end up inside each other.
import { BODY } from '../../../shared/constants.js';

const WIDE = 0.75;                       // metres between two people who arrive side by side
const NEAR = 0.6;                        // closer than that is inside each other
const STEP = 0.5;                        // so far below the feet there has to be ground, as at the point itself
// right, left, behind, in front, the corners, and a second row: as seen by whoever arrives
const ASIDE = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, 1]];

function taken(room, x, y, z, self) {
  for (const p of room.players.values()) if (p !== self && Math.abs(p.y - y) < BODY.height && (p.x - x) ** 2 + (p.z - z) ** 2 < NEAR * NEAR) return true;
  return false;
}

/** A free place at { x, y, z, yaw } or right beside it. When there is none, the point itself. */
export function beside(room, at, self = null) {
  const s = Math.sin(at.yaw ?? 0), c = Math.cos(at.yaw ?? 0);
  for (const [side, back] of ASIDE) {
    const x = at.x + (side * c + back * s) * WIDE, z = at.z + (back * c - side * s) * WIDE;
    if (taken(room, x, at.y, z, self)) continue;
    if (!side && !back) return at;
    if (room.space.fits(x, at.y + 0.02, z) && !room.space.fits(x, at.y - STEP, z)) return { ...at, x, z };
  }
  return at;
}
