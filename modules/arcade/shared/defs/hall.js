// What only the hall has: decorations, the broken cabinet and its missing parts. Owner: W16.5.
//
// Nothing in here says where a part lies or what the secret line is called: a browser can read this file. Both stand in server/hall/.
import { PROP } from '../ids.js';
import { CABINET } from './cabinets.js';

/** What the broken cabinet lacks. The words Ida left with it come from the server. */
export const PARTS = [
  { id: 'fuse', title: 'Fuse' },
  { id: 'belt', title: 'Drive belt' },
  { id: 'lever', title: 'Lever' },
];
export const partOf = id => PARTS.find(p => p.id === id) ?? null;

/** Decorations. They stand in the saved hall, so the names stay. */
export const DECO = {
  label: 'arcade:label',                              // data { text, tone }: Ida's label printer, or a brass plate
  bulbs: 'arcade:bulbs',                              // the great board of bulbs over the counter
  lustre: 'arcade:lustre',                            // a ring of bulbs on a chain
  settee: 'arcade:settee',                            // a round velvet seat for four
  broom: 'arcade:broom',                              // the door of a cupboard that does not close
};

/** The board of bulbs: how many, and how far apart in metres. */
export const BULBS = { cols: 100, rows: 20, step: 0.122 };

/** Asked by a browser that has come into the hall: { parts: [id], mended, rode }. */
export const MINE = 'arcade.mine';
/** Metres within which somebody can take a part, and stand at the broken cabinet. The server measures as well. */
export const REACH = { part: 3, broken: 3.6, friends: 6 };

export const PUNCHED = 'arcade:punched';

export const ITEMS = [
  { id: PUNCHED, title: 'Ticket, Line 0', blurb: 'Punched ten times. Valid for as long as you like.', kind: 'keepsake', rarity: 'rare', stack: 1, tradable: false, icon: 'ticket-check', color: '#38d6c4' },
];

const deco = (id, title, more) => ({ id, title, category: 'Games', hidden: true, colliders: 'none', ...more });

/** The frame of a doorway of the module core, which draws this one as well. */
const DOORWAY = [{ c: [-1.5, 1.75, 0], h: [0.3, 1.75, 0.4] }, { c: [1.5, 1.75, 0], h: [0.3, 1.75, 0.4] }, { c: [0, 4.3, 0], h: [1.85, 0.8, 0.6] }];

export const PROPS = [
  // Neither has a `use`: who may do what depends on the person, so client/hall/broken.js puts up prompts of its own.
  { id: PROP.broken, title: 'Cabinet, out of order', category: 'Games', hidden: true, size: [CABINET.w, CABINET.h, CABINET.d], colliders: [{ c: [0, CABINET.h / 2, -0.05], h: [CABINET.w / 2, CABINET.h / 2, CABINET.d / 2 - 0.05] }], range: 2.8, data: {}, schema: {} },
  { id: PROP.part, title: 'Machine part', category: 'Games', hidden: true, size: [0.5, 0.4, 0.5], colliders: 'none', range: 2.2, data: { part: 'fuse' }, schema: { part: PARTS.map(p => p.id) } },
  deco(PROP.exit, 'The way out', { size: [3.8, 5.3, 1.4], colliders: DOORWAY, use: 'Step out into the city', range: 3.4, data: {}, schema: {} }),
  deco(DECO.label, 'Label', { size: [2, 0.3, 0.05], mount: 'wall', data: { text: '', tone: 'tape' }, schema: { text: 'string:0..60', tone: ['tape', 'paper', 'brass'] } }),
  deco(DECO.bulbs, 'Board of bulbs', { size: [BULBS.cols * BULBS.step + 0.5, BULBS.rows * BULBS.step + 0.5, 0.3], mount: 'wall', light: { rgb: [9, 7, 4], at: [0, 1, 1.5] } }),
  deco(DECO.lustre, 'Ring of bulbs', { size: [3.4, 4, 3.4], light: { rgb: [14, 11, 6], at: [0, 0, 0] } }),
  deco(DECO.settee, 'Round settee', {
    size: [2.6, 1.5, 2.6], use: 'Sit', range: 2.4, data: { color: '#7e1f2e' }, schema: { color: 'color' },
    colliders: [{ c: [0, 0.24, 0], h: [0.92, 0.24, 0.92] }, { c: [0, 0.6, 0], h: [0.42, 0.6, 0.42] }],
    seats: [0, 1, 2, 3].map(i => [Math.sin(i * Math.PI / 2) * 0.84, 0, Math.cos(i * Math.PI / 2) * 0.84, i * Math.PI / 2 + Math.PI]),
  }),
  deco(DECO.broom, 'Broom cupboard', { size: [1.2, 2.1, 1.2] }),
];
