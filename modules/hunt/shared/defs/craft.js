// Definitions of the Unfinished World and Craft: things, blocks, items, badges and pages of the handbook. This file is served to browsers: no answers here. Owner: W13.4.

export const STATE = { run: 'hunt.craft', way: 'hunt.craft.way' };      // keys in the state of the room, see server/craft.js
export const THING = { lever: 'hunt:go-lever', lamp: 'hunt:toy-lamp', sign: 'hunt:toy-sign', frame: 'hunt:gap-frame', broom: 'hunt:gap-broom', crate: 'hunt:wood-crate', front: 'hunt:playhouse', mast: 'hunt:toy-mast' };
export const COIN_R = 0.52;                // metres: a coin as big as a wheel
export const NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19];      // the lamps climb a scale, in half tones

const common = { category: 'Machines', tags: ['ida'], hidden: true };

export const PROPS = [
  { ...common, id: THING.lever, title: 'Lever', size: [0.9, 1.5, 0.7], colliders: 'box', use: 'Let the coin go', range: 3.6, data: { gap: 0 }, schema: { gap: 'int:0..3' } },
  { ...common, id: THING.lamp, title: 'Toy lamp', size: [0.7, 3, 0.7], colliders: [{ c: [0, 1.4, 0], h: [0.1, 1.4, 0.1] }], data: { i: 0, s: 0 }, schema: { i: 'int:0..20', s: 'int:0..400' } },
  { ...common, id: THING.sign, title: 'Sign on a stake', category: 'Signs', size: [2.4, 1.5, 0.2], still: true, colliders: 'none', data: { text: 'GO ON THEN' }, schema: { text: 'string:1..64' } },
  { ...common, id: THING.frame, title: 'What is missing', size: [12, 8, 12], colliders: 'none', data: { n: 1, box: [5, 6, 5] }, schema: { n: 'int:1..3', box: { list: 'num:1..32', min: 3, max: 3 } } },
  { ...common, id: THING.broom, title: 'Broom', size: [0.6, 1.5, 0.5], colliders: 'none', use: 'Clear the frame', range: 1.8, data: { gap: 1 }, schema: { gap: 'int:1..3' } },
  { ...common, id: THING.crate, title: 'Crate of wood', size: [1.5, 1.1, 1.1], colliders: 'box', use: 'Start building', data: { gap: 1 }, schema: { gap: 'int:1..3' } },
  { ...common, id: THING.mast, title: 'Mast', size: [1.2, 12, 1.2], colliders: [{ c: [0, 6, 0], h: [0.25, 6, 0.25] }] },
  {
    ...common, id: THING.front, title: 'Marquee without a name', category: 'Signs', size: [24, 9, 1.6], mount: 'wall', colliders: 'none',
    data: { lit: false, by: '' }, schema: { lit: 'bool', by: 'string:0..200' },
  },
];

/**
 * Bare wood that knows its colour: everything here looks like plywood until the coin has been past, then `paint` lies on it (client/craft/paint.js).
 * gloss: varnish. shine: a window with somebody at home.
 */
const bare = (num, name, paint, more = {}) => ({
  id: `hunt:${name}`, num, title: 'Bare wood', category: 'Wood', color: '#c3a173', color2: '#a88353', pattern: 'strata', scale: 0.5, rough: 0.85, sound: 'wood', hidden: true, paint, ...more,
});
export const BLOCKS = [
  bare(880, 'toy-meadow', '#6d9148'),
  bare(881, 'toy-wood', '#2f6650'),
  bare(882, 'toy-road', '#dcc598'),
  bare(883, 'toy-brick', '#b8432f'),
  bare(884, 'toy-cream', '#efdcb6'),
  bare(885, 'toy-roof', '#2a7d78'),
  bare(886, 'toy-slate', '#343a63'),
  bare(887, 'toy-yellow', '#e6a637'),
  bare(888, 'toy-sea', '#1f6a8c', { gloss: true }),
  bare(889, 'toy-window', '#ffcb70', { shine: true }),
];
export const ITEMS = [];
export const HELP = [
  {
    id: 'hunt:craft', title: 'The Unfinished World', group: 'The Hunt',
    body: 'Behind the small door in the Repair Shop lies a world that Ida never finished. A coin has to get home, and the way is missing in three places.\n\n'
      + 'Pull the lever and watch where the coin stops. Then press [[build.toggle]] and build inside the lit frame, with any blocks you like. A coin that was lost starts again at the last lamp it passed.\n\n'
      + 'What you built stays, also when you leave. Whoever comes along can build with you, and everybody whose blocks carry the coin earns the quarter.',
  },
];
