// Who builds where in the world "The Chutes", so that garage, tracks and signs fit together although different people make them. Owner: L14, frozen.
// The front of a prop looks towards +Z at yaw 0; a person or a cart with yaw 0 looks towards -Z.

export const SIZE = [16, 5, 16];             // chunks: 512 x 160 x 512 m
export const G = 12;                         // the feet stand on y = 12 in the yard and the garage; the top layer of ground is y = 11

/** Everything inside belongs to W14.3: the garage in the south, the yard for driving about before it. No road enters it. Everything else belongs to W14.2. */
export const YARD = { x0: 196, x1: 316, z0: 372, z1: 476 };
/** People arrive here, looking north over the yard at the tracks. The garage door is behind them. */
export const SPAWN = [256, G, 432, 0];
/** Five carts stand here in a row across the yard, right in front of whoever arrives, noses to the north. */
export const ROW = { x: 256, z: 421, by: 5, count: 5 };
/** The signs that start a race, and beside each its table of records. They look south at the people. */
export const BOARDS = [
  { track: 'change', x: 247, z: 408, yaw: 0, records: { x: 239, z: 408, yaw: 0.25 } },
  { track: 'mile', x: 265, z: 408, yaw: 0, records: { x: 273, z: 408, yaw: -0.25 } },
];
/** The door back to the city, inside the garage opening and seen from the spawn when one turns round. The bay with the turntable stands opposite. */
export const DOOR = { x: 240, z: 446, yaw: Math.PI };
export const BAY = { x: 272, z: 456, yaw: Math.PI };

/**
 * The start and finish straight of Small Change runs from west to east (towards +X) along this line in front of the yard, with its line at x = 256; the last straight of the Mile runs
 * beside it, farther from the yard, and ends at x = 330 or before. So everybody in the yard sees every finish.
 */
export const FRONT = { z: 356, x: 256, mile: 338, y: G + 0.2 };
