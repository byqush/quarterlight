// Blocks of the yard (925 to 949; 900 to 924 belong to L14), the painted board, the crane, and the first page of the handbook. Owner: W15.1.
// Numbers are saved in worlds: append, never change one. Everybody may use these blocks.
import { PROP } from '../ids.js';

/** The magnet crane over the heaps. Only the yard has one. */
export const CRANE = 'arena:crane';
/** What stands round the way from the door, client/yard/arrival.js: a crushed cabinet with a rose light over it, a broken meter, the board with the best of tonight. */
export const WRECK = 'arena:wreck', HUSK = 'arena:husk', BEST = 'arena:best';

const block = (num, name, title, color, color2, more) => ({ id: `arena:${name}`, num, title, category: 'Breaker yard', tags: ['yard', 'scrap', 'arena'], color, color2, ...more });
const BALE = { pattern: 'rubble', scale: 1, rough: 0.55, metal: 0.35, sound: 'metal' };

export const BLOCKS = [
  block(925, 'bale-rust', 'Pressed scrap, rust', '#7a4630', '#3a2420', BALE),
  block(926, 'bale-red', 'Pressed scrap, red', '#8a2f2a', '#33201f', BALE),
  block(927, 'bale-teal', 'Pressed scrap, teal', '#2c6b68', '#1c2a30', BALE),
  block(928, 'bale-cream', 'Pressed scrap, cream', '#a89878', '#4a4036', BALE),
  block(929, 'bale-ink', 'Pressed scrap, dark', '#34363f', '#1c1d24', BALE),
  block(930, 'floor-pit', 'Oily concrete', '#3d3b40', '#2c2a30', { pattern: 'panel', rough: 0.35, sound: 'stone' }),
  block(931, 'line-bulb', 'Floor line, yellow', '#d9a03a', '#8a6424', { pattern: 'grain', rough: 0.6, glow: 0.25, sound: 'stone' }),
  block(932, 'line-ember', 'Floor line, ember', '#e0653a', '#8a3a22', { pattern: 'grain', rough: 0.6, glow: 0.25, sound: 'stone' }),
  block(933, 'line-teal', 'Floor line, teal', '#2fae9f', '#1c625c', { pattern: 'grain', rough: 0.6, glow: 0.25, sound: 'stone' }),
  block(934, 'flood', 'Floodlight', '#4a4236', '#ffc873', { pattern: 'lamp', rough: 0.3, glow: 2, light: [15, 11, 6], sound: 'glass' }),
  block(935, 'strip-bulb', 'Floor light, yellow', '#ffb84a', '#4a3a22', { pattern: 'neon', rough: 0.4, glow: 1.3, light: [10, 7, 3], sound: 'glass' }),
];

export const PROPS = [
  {
    id: PROP.sign, title: 'Painted board', category: 'Signs', tags: ['sign', 'board', 'arrow'], size: [4, 3.4, 0.8], still: true,
    colliders: [{ c: [0, 1.95, 0], h: [2, 1.2, 0.12] }, { c: [-1.6, 0.4, 0], h: [0.09, 0.4, 0.09] }, { c: [1.6, 0.4, 0], h: [0.09, 0.4, 0.09] }],
    light: { rgb: [14, 10, 6], at: [0, 2.9, 1] },
    data: { title: 'THIS WAY', text: 'Somebody is waiting for you.', color: '#ffd27a', arrow: 'none' },
    schema: { title: 'string:0..22', text: 'string:0..60', color: 'color', arrow: ['none', 'left', 'right', 'up', 'down'] },
    fields: [
      { key: 'title', label: 'Big line', type: 'text', max: 22 }, { key: 'text', label: 'Small line', type: 'text', max: 60 }, { key: 'color', label: 'Paint', type: 'color' },
      { key: 'arrow', label: 'Arrow', type: 'choice', options: [{ value: 'none', label: 'none' }, { value: 'left', label: 'left' }, { value: 'right', label: 'right' }, { value: 'up', label: 'ahead' }, { value: 'down', label: 'down' }] },
    ],
  },
  { id: CRANE, title: 'Magnet crane', category: 'Arena', tags: ['arena', 'crane'], hidden: true, size: [6, 18, 6], colliders: 'none', light: { rgb: [15, 9, 4], at: [0, 11, 0] } },
  { id: WRECK, title: 'Crushed cabinet', category: 'Arena', tags: ['arena', 'scrap'], hidden: true, still: true, size: [2.4, 2.9, 1.6], colliders: [{ c: [0, 0.6, 0.05], h: [0.6, 0.6, 0.5] }], light: { rgb: [11, 2, 5], at: [0, 1.6, 0.7] }, data: { side: 'left' }, schema: { side: ['left', 'right'] } },
  { id: HUSK, title: 'Broken meter', category: 'Arena', tags: ['arena', 'scrap'], hidden: true, still: true, size: [1, 1.1, 1], colliders: [{ c: [0, 0.45, 0], h: [0.35, 0.45, 0.3] }] },
  { id: BEST, title: 'Best of tonight', category: 'Arena', tags: ['arena', 'board'], hidden: true, size: [12.3, 6.8, 0.5], colliders: [{ c: [-5.9, 2, -0.14], h: [0.12, 2, 0.12] }, { c: [5.9, 2, -0.14], h: [0.12, 2, 0.12] }], light: { rgb: [12, 9, 4], at: [0, 5.5, 0.9] } },
];

export const HELP = [
  {
    id: 'arena:start', title: 'The Breakers', group: 'Playing',
    body: 'The yard where Amalgam breaks up old arcades. The machines that do it can be broken as well.\n\nIn a fight you have health, the arm in your hand and a shield.\n\n- [[arena.strike]] strikes or throws.\n'
      + '- A lit shape on the floor shows where a blow will land. When the light reaches its edge, be somewhere else.\n- After six seconds without a hit you begin to heal, but not in the Ring or the Lot.\n'
      + '- Without health you lie down for 20 seconds. A friend can lift you: step close and hold [[interact.use]].\n- Alone, or when nobody comes, your light goes out. You stand up again outside, and going back in is free.\n\n'
      + 'Whoever only watches can put coins into the shield of somebody who fights: look at them and press [[interact.use]].\n\n'
      + 'Stakes in the Ring and the Lot are taken from everybody or from nobody. A person can put 200 coins at stake in a day, and gets them back if the server stops in the middle.\n\n'
      + 'Nobody can be hurt outside of a fight, and nowhere in the city.',
  },
];
