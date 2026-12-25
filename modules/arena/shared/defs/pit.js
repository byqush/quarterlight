// The lift, the plate, the shutters, and what the handbook says about the Pit. Owner: W15.3.
import { WAVES } from '../foes.js';
import { PROP } from '../ids.js';

/** One of the four shutters in the wall of the Pit. Only the yard has them. */
export const SHUTTER = 'arena:shutter';

export const PROPS = [
  {
    id: PROP.lever, title: 'Lift lever', category: 'Arena', tags: ['arena', 'lift'], hidden: true, size: [1.6, 2.6, 1], colliders: [{ c: [0, 0.5, 0], h: [0.45, 0.5, 0.35] }],
    use: 'Go down into the Pit', range: 3.4, light: { rgb: [15, 9, 4], at: [0, 2.4, 0.4] },
  },
  { id: PROP.plate, title: 'Way out', category: 'Arena', tags: ['arena'], hidden: true, size: [4, 0.1, 4], colliders: 'none' },
  { id: SHUTTER, title: 'Shutter', category: 'Arena', tags: ['arena'], hidden: true, size: [6.4, 3.6, 0.6], colliders: 'none' },
];

export const HELP = [
  {
    id: 'arena:pit', title: 'The Pit', group: 'Playing',
    body: 'Pull the red lever in The Breakers and you are nine metres down. Six seconds later the shutters go up and machines come. There are ten waves. Your party and whoever stands near are asked to go down with you. You can come down at any time, also in the middle of a wave.\n\n'
      + 'Every machine has one lit part. It turns amber, then rose, and a shape on the floor fills. When it is full the blow lands, so be somewhere else.\n\n'
      + '- Meter: walks up and hits.\n- Till: stays away and spits tokens. Keep moving sideways, then run at it.\n- Clamp: draws a line and charges along it. Afterwards it is spent for a moment.\n'
      + '- Stamp: hangs over you and drops. On the ground you can reach it. A shot brings it down too.\n- Turnstile: nothing gets through from the front. Go round it, or wait until it has swung.\n\n'
      + `Every wave you stand through pays ${WAVES.pay} coins, and nothing takes those away again. On top of that every machine that breaks puts coins into your take. After waves 3, 6 and 9 the plate in the middle is lit: stand on it for two seconds and you leave with everything. If your light goes out you are carried out with half of what you had at the last plate, or half of your take when none has been lit yet.\n\n`
      + '[[arena.skip]] says that the pause is long enough. When everybody has said so, the next wave comes. When you are alone, the machines wait while you have the menu or a panel open, two minutes in each wave at most.\n\n'
      + 'Wave 5 is the Magnet, wave 10 the Press. Whoever has cleared wave 5 may start at wave 6. Going down again is always free.',
  },
];
