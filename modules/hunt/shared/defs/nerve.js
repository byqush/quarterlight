// Definitions of Nerve and the shut chute: things, blocks and the plan of the place, the same numbers for the world, the rules and the picture.
// This file is served to browsers: no answers here. Owner: W13.2.
import { PROP } from '../ids.js';

export const THING = {
  clock: 'hunt:nerve-clock',           // Amalgam's clock, always in a hurry
  exit: 'hunt:nerve-exit',             // a very loud way out: sign, bulbs, arrows on the floor
  meter: 'hunt:nerve-meter',           // a grey cabinet with a slot
};
/** Room state of a round. walk: { plate: server ms of its last shake }, meter: see server/nerve/meter.js. */
export const STATE = { walk: 'hunt.walk', meter: 'hunt.nerve' };
/** Messages of this part only. */
export const NERVE = {
  lamp: 'hunt.nerve.lamp',             // C > S {} > { on } does the lamp at the hatch burn for me
  lid: 'hunt.nerve.lid',               // S > C { id } this lid swings open
  press: 'hunt.nerve.press',           // C > S {} > {} the button of the meter
  words: 'hunt.nerve.words',           // S > C { text } Ida says something here and now
  told: 'hunt.nerve.told',             // S > C { text } how it went for me
};

/** Everything stands on whole cells; a place in the middle of cell 48 is 48.5. Heights are where the feet are. */
export const SITE = {
  walkY: 30, netY: 21, upY: 33,        // the walk, the net below it, the rooms after it
  spawn: [24.5, 30, 90.5, -Math.PI / 2],
  shaft: { x: 48, z: 90, r: 20 },
  landing: { x0: 46, x1: 50, z0: 88, z1: 92 },
  round: { x: 48, z: 56, r: 9 },
  dark: { x0: 46, x1: 50, from: 46, to: 23 },     // the passage runs from z = from down to z = to
  hall: { x: 48, z: 14, r: 8, h: 9 },
  meter: [48.5, 33, 9.1, 0], big: 1.25,      // the cabinet and its scale
  door: { x: 58.9, z: 14.5, yaw: -Math.PI / 2 },
  shutter: { x: 57, z0: 12, z1: 16, y0: 33, y1: 38 },
};
export const PLATE = 2.84;             // metres along one side
export const PLATE_THICK = 0.22;
/** The plates in the order in which one meets them. turn: how the writing lies. */
export const PLATES = [
  ...[32.5, 35.5, 38.5, 41.5, 44.5].map(x => ({ x, z: 90.5, turn: -Math.PI / 2 })),
  ...[86.5, 83.5, 80.5, 77.5, 74.5].map(z => ({ x: 48.5, z, turn: 0 })),
];
export const SHAKE = { rattle: 320, gone: 4000 };       // ms a plate rattles, and stays away
/** 0 still, 1 rattles, 2 is gone. at: its last shake. */
export function plateAt(at, now) {
  const t = now - (at ?? -1e9);
  return t < 0 || t >= SHAKE.rattle + SHAKE.gone ? 0 : t < SHAKE.rattle ? 1 : 2;
}
export const plateBox = p => ({ c: [p.x, SITE.walkY - PLATE_THICK / 2, p.z], h: [1.5, PLATE_THICK / 2, 1.5] });

/** Lamps in the floor of the dark passage, from the arch inwards. */
export const LAMPS = Array.from({ length: 12 }, (_, i) => 44 - i * 1.85);
export const RINGS = 10;
export const STEP = 2000;              // ms of one number
export const REACH = 4;                // metres from the meter to press its button

const ENDS = { hidden: true, category: 'Signs' };
export const PROPS = [
  {
    ...ENDS, id: PROP.hatch, title: 'The Shut Chute', tags: ['ida', 'chute'], size: [4, 4.1, 2.4], use: 'Open the hatch', range: 3.8,
    colliders: [{ c: [0, 1.9, -0.6], h: [1.75, 1.9, 0.8] }, { c: [2.15, 1.3, -0.2], h: [0.16, 1.3, 0.16] }],
  },
  { ...ENDS, id: THING.clock, title: 'Clock in a hurry', tags: ['amalgam', 'clock'], size: [5, 7, 0.6], mount: 'wall', colliders: 'none', light: { rgb: [9, 9, 13], at: [0, 4, 2] } },
  { ...ENDS, id: THING.exit, title: 'A loud way out', tags: ['amalgam', 'sign'], size: [6, 7, 1], mount: 'wall', colliders: 'none', light: { rgb: [15, 5, 8], at: [0, 4.4, 3] } },
  { ...ENDS, id: THING.meter, title: 'A meter', tags: ['amalgam', 'cabinet'], size: [2.8, 3.6, 2], colliders: [{ c: [0, 1.6, 0.1], h: [1.05, 1.6, 0.7] }] },
];
export const BLOCKS = [
  {
    id: 'hunt:net', num: 855, title: 'Safety net', category: 'Special', hidden: true, color: '#c9853f', color2: '#3a2216', pattern: 'grid', scale: 1,
    rough: 0.9, glow: 0.5, light: [7, 4, 1], sound: 'soft', bounce: 0.28,
  },
];
export const ITEMS = [];
export const HELP = [
  {
    id: 'hunt:nerve', title: 'The Shut Chute', group: 'The Hunt',
    body: 'In the yard of The Chutes stands a hatch with a sign: out of order. Beside it is a lamp, and it is lit for some people and not for others. It has to do with how they ride the Mile.\n\n'
      + 'Behind the hatch you go on foot. If you fall, you land in a net and climb back up, as often as you like.\n\n'
      + 'Friends who stand beside you can come along. They earn the quarter as well if the lamp is lit for them, too, and they go all the way with you.',
  },
];
