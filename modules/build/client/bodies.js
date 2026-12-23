// Who stands where, so that no block, no brush and no undo ever closes around somebody.
import { BODY, FLAGS } from '../../../shared/constants.js';
import { cellBoxes, cellNum } from '../../../shared/cells.js';

const SKIN = 0.02;                  // standing on a block is not standing in it
const LATE = 0.08;                  // friends are seen a moment late, so they get a little more room, in metres

/** Everybody in the world as { me, name, x, y, z, half, height }: the feet, half the width and the height. */
export function bodiesNow(app) {
  return app.players.all().map(v => {
    const p = v.me ? app.player : v, low = v.me ? p.crouching : (v.flags & FLAGS.CROUCH) !== 0;
    return { me: v.me, name: v.name, x: p.x, y: p.y, z: p.z, half: BODY.width / 2 + (v.me ? 0 : LATE), height: low ? BODY.crouch : BODY.height };
  });
}

/** Would this cell, at this place, reach into the body? */
export function touches(x, y, z, cell, body) {
  if (Math.abs(x + 0.5 - body.x) > 0.5 + body.half || Math.abs(z + 0.5 - body.z) > 0.5 + body.half || y >= body.y + body.height || y + 1 <= body.y) return false;
  for (const b of cellBoxes(cell)) {
    if (x + b[3] > body.x - body.half + SKIN && x + b[0] < body.x + body.half - SKIN && z + b[5] > body.z - body.half + SKIN && z + b[2] < body.z + body.half - SKIN
      && y + b[4] > body.y + SKIN && y + b[1] < body.y + body.height - SKIN) return true;
  }
  return false;
}

/** The first body this cell would close in, or null. solid: table by block number, blocks one can walk through close nobody in. */
export function bodyIn(x, y, z, cell, bodies, solid) {
  if (cell === 0 || !solid[cellNum(cell)]) return null;
  for (let i = 0; i < bodies.length; i++) if (touches(x, y, z, cell, bodies[i])) return bodies[i];
  return null;
}
