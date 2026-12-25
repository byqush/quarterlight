// The marquee of a world is where its visitors arrive and drop their coins. A house over it would be a world without a door, so nothing ready-made is
// set over it or over the few steps in front of it.
import { blockedCells, blocksBox } from '../shared/keepout.js';

export const MARQUEE = 'worlds:slot';
const mine = app => { const world = app.store.get('world'), me = app.store.get('me'); return !!world?.ownerId && world.ownerId === me?.id; };

export const marqueeStays = app => `${mine(app) ? 'Your' : 'The'} marquee stays. The tool "Things" can move it.`;
export const marqueeInTheWay = app => `${mine(app) ? 'Your' : 'The'} marquee is in the way.`;

/** Does something at this corner touch a marquee? clip: with whole, all of its box counts, otherwise only its blocks. except: a box whose marquee comes along, or null. */
export function overMarquee(app, clip, at, { whole = false, except = null } = {}) {
  const size = app.reg.props.get(MARQUEE)?.size;
  if (!size) return false;
  for (const p of app.props.all(MARQUEE)) {
    if (except && p.x >= except.min[0] && p.x <= except.max[0] + 1 && p.y >= except.min[1] && p.y <= except.max[1] + 1 && p.z >= except.min[2] && p.z <= except.max[2] + 1) continue;
    if (whole ? blocksBox(p, size, at, clip.size) : blockedCells(p, size, at, clip)) return true;
  }
  return false;
}
