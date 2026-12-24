// One way to finish the world, for the tests and for journeys that run in Node: import it, never copy it. It must not reach a browser. Owner: W13.4.
import { makeCell } from '../../../../shared/cells.js';

const PLYWOOD = makeCell(162);
const row = (x0, x1, y, z) => { const out = []; for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) out.push(x, y, z, PLYWOOD); return out; };
const line = (x, y, z0, z1) => { const out = []; for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) out.push(x, y, z, PLYWOOD); return out; };

/** Flat [x, y, z, cell, ...] for each of the three frames, in the order of the way. */
export const SOLUTION = [
  row(56, 60, 27, 98),
  [...row(78, 81, 24, 98), 82, 25, 98, PLYWOOD, ...line(81, 24, 97, 94)],
  [...line(50, 16, 69, 67), ...row(47, 49, 16, 67), 46, 17, 67, PLYWOOD, ...line(47, 16, 66, 61)],
];
