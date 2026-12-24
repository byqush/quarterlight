// Who stands where, so that no block, no brush and no undo ever closes around somebody.
import { BODY, FLAGS } from '../../../shared/constants.js';
import { cellBoxes, cellNum } from '../../../shared/cells.js';
import { HOLLOW_REACH, hollowAt } from '../shared/hollow.js';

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

/** Parts a flat list of cells: { cells, met }, what can be built now and everybody who would be closed in by the rest. Asks nobody who stands somewhere else. */
export function spare(cells, bodies, solid) {
  if (!bodies.length || !cells.length) return { cells, met: [] };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cells.length; i += 4) for (let k = 0; k < 3; k++) { const v = cells[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const near = bodies.filter(b => b.x + 1 > lo[0] && b.x - 1 < hi[0] + 1 && b.z + 1 > lo[2] && b.z - 1 < hi[2] + 1 && b.y + b.height > lo[1] && b.y < hi[1] + 1);
  if (!near.length) return { cells, met: [] };
  const out = [], met = new Set();
  for (let i = 0; i < cells.length; i += 4) {
    const body = bodyIn(cells[i], cells[i + 1], cells[i + 2], cells[i + 3], near, solid);
    if (body) met.add(body); else out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]);
  }
  return { cells: out, met: [...met] };
}

/** Would the room that was left for a body be a hollow without a way out, once these cells are built? They are not in the world yet, so they are asked first. */
export function shutIn(body, cells, world, solid) {
  const from = [body.x, body.y + SKIN, body.z].map(Math.floor), planned = new Map(), near = (v, k) => Math.abs(v - from[k]) <= HOLLOW_REACH;
  for (let i = 0; i < cells.length; i += 4) if (near(cells[i], 0) && near(cells[i + 1], 1) && near(cells[i + 2], 2)) planned.set(`${cells[i]},${cells[i + 1]},${cells[i + 2]}`, cells[i + 3]);
  return hollowAt(from, (x, y, z) => !solid[cellNum(planned.get(`${x},${y},${z}`) ?? world.get(x, y, z))]) !== null;
}

const list = names => (names.length < 3 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and others`);
/** "Bob", "Bob and Cid", "you and Bob". */
export const namesOf = bodies => list([...new Set([...bodies].sort((a, b) => b.me - a.me).map(b => (b.me ? 'you' : b.name)))]);
/** "You are", "Bob is", "Bob and Cid are", for the beginning of a sentence. */
export function areThere(bodies) { const names = namesOf(bodies); return `${names[0].toUpperCase()}${names.slice(1)} ${bodies.length > 1 || bodies[0].me ? 'are' : 'is'}`; }
