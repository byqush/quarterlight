// The arms: all numbers of a fight that belong to the hand. Owner: W15.2. The ids are frozen (saved per person), the numbers may be tuned.
//
// Nobody buys or owns an arm: they hang in the rack and are the same for everybody. A person carries one to strike, one to throw and one shield.
// Melee: reach in metres from the middle of the body to the edge of the target, wide = half the angle in degrees, wait = ms until the next one, at = ms from the press
// (light) or from letting go (heavy) until it lands on one's own screen. most: how many it can meet. Shots: see KINDS in shapes.js. push in m/s.
// combo: of `of` quick light blows in a row the last one counts `times` as much.

export const ARMS = {
  lever: {
    id: 'lever', kind: 'melee', title: 'Cabinet lever', blurb: 'Quick. Three in a row, and the third one counts.',
    light: { amount: 16, reach: 2.6, wide: 55, most: 3, push: 4, wait: 380, at: 100, combo: { of: 3, times: 1.75, within: 900 } }, heavy: { amount: 46, reach: 2.8, wide: 60, most: 4, push: 10, wait: 760, at: 120 },
  },
  board: {
    id: 'board', kind: 'melee', title: 'OUT OF ORDER sign', blurb: 'Wide and slow. Clears the space around you.',
    light: { amount: 26, reach: 3.1, wide: 85, most: 6, push: 8, wait: 720, at: 125 }, heavy: { amount: 50, reach: 3.3, wide: 180, most: 8, push: 13, wait: 1100, at: 170 },
  },
  plunger: {
    id: 'plunger', kind: 'melee', title: 'Pinball plunger', blurb: 'Long and narrow. Pull it back and it goes through everything in line.',
    light: { amount: 22, reach: 3.8, wide: 18, most: 2, push: 6, wait: 560, at: 115 }, heavy: { amount: 66, reach: 4.8, wide: 20, most: 8, push: 14, wait: 1000, at: 90 },
  },
  slinger: {
    id: 'slinger', kind: 'shot', title: 'Coin slinger', blurb: 'Flat and fast. Blank coins, nobody loses money.',
    light: { shot: 'coin', amount: 10, wait: 270, at: 40, push: 2 }, heavy: { shot: 'coin', count: 5, spread: 9, amount: 9, wait: 850, at: 50, push: 4 },
  },
  bulb: {
    id: 'bulb', kind: 'shot', title: 'Bulb thrower', blurb: 'A marquee bulb in a high arc. It bursts, so throw it at a crowd.',
    light: { shot: 'bulb', amount: 34, wait: 1100, at: 110, push: 7 }, heavy: { shot: 'bulb', amount: 52, wait: 1600, at: 120, push: 11, power: 1.25 },
  },
  lid: { id: 'lid', kind: 'shield', title: 'Bin lid', blurb: 'Holds nearly everything that comes from the front.', keeps: 0.85, wide: 75, parry: 220, slow: 0.55, throws: 6 },
  bumper: { id: 'bumper', kind: 'shield', title: 'Pinball bumper', blurb: 'Holds half. But put it up in the last moment and they fly.', keeps: 0.5, wide: 90, parry: 300, slow: 0.75, throws: 15 },
};
export const ARM_IDS = Object.keys(ARMS);
export const MELEE_IDS = ['lever', 'board', 'plunger'];
export const SHOT_IDS = ['slinger', 'bulb'];
export const SHIELD_IDS = ['lid', 'bumper'];
export const FIRST = { melee: 'lever', shot: 'slinger', shield: 'lid' };      // what somebody carries who has never chosen

export const HOLD = 350;                   // ms the button is held until the blow becomes the heavy one
export const SWAP = 200;                   // ms until an arm that was just taken into the hand can be used
export const FRESH = 450;                  // ms a shield has to be down before raising it can turn a blow back: hammering the button is no parry
export const REEL = 700;                   // ms somebody whose blow was turned back cannot strike

/** Drawing back for a heavy blow, so that the others see it coming. ask: client { on }. tell: near, except to who does it: { by, arm, on }. */
export const WIND = { ask: 'arena.wind', tell: 'arena.winding', schema: { on: 'bool' } };
/** Public field of a player in a fight: [melee, shot, shield], what they carry. */
export const KIT = 'arena.kit';
/** Kind of entity behind a practice dummy. State: { b: bout, kind: 'dummy', prop, hp, max, act: { n: 'fall' | 'reel' | 'strike', at, until, yaw } }. */
export const DUMMY = { ent: 'arena:dummy', r: 0.42, h: 1.8, hp: 160, title: 'Practice dummy', up: 2300 };

const HAND = [0.24, 1.3];                  // metres to the right and up: where shots leave the body
/** Where a shot starts for a body that stands at x, y, z and looks along yaw. */
export function muzzle(x, y, z, yaw, out = [0, 0, 0]) {
  out[0] = x + Math.cos(yaw) * HAND[0]; out[1] = y + HAND[1]; out[2] = z - Math.sin(yaw) * HAND[0];
  return out;
}

/** The unit direction in which something with this speed and gravity has to be thrown to come down at a place, the flatter of the two ways. Too far away: as far as it goes. */
export function throwAt(from, to, speed, gravity, out = [0, 0, 0]) {
  const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2], flat = Math.hypot(dx, dz);
  if (!gravity || flat < 0.05) { const l = Math.hypot(dx, dy, dz) || 1; out[0] = dx / l; out[1] = dy / l; out[2] = dz / l; return out; }
  const v2 = speed * speed, root = v2 * v2 - gravity * (gravity * flat * flat + 2 * dy * v2);
  const a = root < 0 ? Math.PI / 4 : Math.atan2(v2 - Math.sqrt(root), gravity * flat);
  out[0] = dx / flat * Math.cos(a); out[1] = Math.sin(a); out[2] = dz / flat * Math.cos(a);
  return out;
}

/** The directions of all pieces of one shot: a flat fan, `spread` degrees to each side, with every second piece a little higher. */
export function fan([x, y, z], { count = 1, spread = 0 }) {
  if (count < 2) return [[x, y, z]];
  return Array.from({ length: count }, (_, i) => {
    const a = (i / (count - 1) * 2 - 1) * spread * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), up = y + (i % 2 ? 0.02 : 0), dx = x * c + z * s, dz = z * c - x * s, l = Math.hypot(dx, up, dz) || 1;
    return [dx / l, up / l, dz / l];
  });
}
