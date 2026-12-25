// One key means one thing at one spot. The key that loosens the bolts and pulls the cord also leads through the door beside them, so after something has succeeded it rests
// for a moment before it means the next thing, and while it rests it has no sign either. No picture and no request here, so the tests can ask it. Owner: L19.
import { REACH, sees } from '../../shared/raid.js';

const NEAR = 4.5;                             // metres: a door takes the key from 3.4, and whoever has gone farther away wants something else
/** ms. hold: so long nothing at all takes the key; until: after that the next bolt or bag may have it, but nothing else. */
export const REST = {
  door: { hold: 1700, until: 3000 },          // the last bolt of a hood is out: the colour comes back, and that is what one stays for
  cable: { hold: 1700, until: 1700 },         // the same at a cable of the great evening, where no door is
  bag: { hold: 700, until: 3000 },            // the cord is open
  gone: { hold: 0, until: 2500 },             // he has walked off or turned just before the press
};

export function createRest() {
  let kind = '', since = 0, x = 0, z = 0;
  return {
    /** no: the Collector it is about. */
    no: null,
    begin(what, t, atX, atZ, no = null) { kind = what; since = t; x = atX; z = atZ; this.no = no; },
    /** Was it his cord the key was for, and not only his face? */
    cord: false,
    /** A Collector has the key at this moment. That never cuts the rest of a door or a bag short. */
    had(cord, t, atX, atZ, no) { if (kind && kind !== 'gone') return; this.begin('gone', t, atX, atZ, no); this.cord = cord; },
    clear() { kind = ''; },
    get kind() { return kind; },
    /** For somebody at px, pz: 'all' nothing takes the key, 'rest' only the next bolt or bag, '' it is free. */
    state(t, px, pz) {
      if (!kind) return '';
      if (t - since >= REST[kind].until || Math.hypot(px - x, pz - z) > NEAR) { kind = ''; return ''; }
      return t - since < REST[kind].hold ? 'all' : 'rest';
    },
  };
}

/**
 * What can be done at the meter at mx, mz from where somebody stands who is at x, z: { man, bolts, cord }. man: somebody with a bag stands there, within r metres of it;
 * bolts: nobody would stop a hand on them; cord: there is one who does not see who comes. men: [{ leg, figure: { pose } }].
 */
export function chances(men, mx, mz, r, x, z) {
  const out = { man: false, bolts: true, cord: false };
  for (const { leg, figure: { pose: p } } of men) {
    if (!leg.bag || !p.there || Math.hypot(p.x - mx, p.z - mz) > r) continue;
    const seen = sees(leg.yaw, p.x, p.z, x, z);
    out.man = true;
    if (!seen) out.cord = true; else if (!leg.busy) out.bolts = false;
  }
  return out;
}

const GUARD = 6;                              // metres round a meter in which a man with a bag guards it
/** What the line of a raid says to somebody at x, z. at: the meter near by, or null. It never asks for a bolt the key does not reach from there: then it says where to stand. */
export function advice(men, at, x, z) {
  const list = [...men], can = at && chances(list, at[0], at[2], GUARD, x, z), close = at && Math.hypot(at[0] - x, at[2] - z) < REACH.bolt;
  if (can && !list.some(({ leg, figure: { pose: p } }) => leg.bag && Math.hypot(p.x - at[0], p.z - at[2]) < GUARD)) return close ? 'Nobody guards this meter any more. Loosen its bolts.' : 'Nobody guards this meter any more. Go up to it, beside the door.';
  if (can?.bolts && can.cord) return close ? 'He is looking away. Pull the cord of his bag, or loosen the bolts.' : 'He is looking away. Go up to him from behind and pull the cord of his bag.';
  return 'When he turns to the meter, pull the cord of his bag from behind. Then loosen the bolts.';
}
