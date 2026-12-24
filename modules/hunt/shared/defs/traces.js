// Definitions of Ida's traces, the plaque, the last cabinet: things, blocks, items, badges and pages of the handbook. This file is served to browsers: no answers
// here, and not one line of what Ida wrote. Owner: W13.5.
import { PROP } from '../ids.js';

/** Things of this part that nobody else puts down. Worlds are built with these names, so they never change. */
export const THING = {
  last: 'hunt:last-cabinet',           // rises beside the plaque for whoever holds four quarters { by, id, at, down, name }
  asked: 'hunt:asked-cabinet',         // the same cabinet in the world that came out of it: its screen shows the name of the world
  stone: 'hunt:stone',                 // the stone with both names
};
export const COIN = 'hunt:coin';       // the item: Ida's coin, one ever

/** Messages of this part alone. */
export const TRACE = {
  stuck: 'hunt.traces.stuck',          // server to the owner of a lit world: { id, prop, lines } a label sticks on the marquee `prop`
  leave: 'hunt.finale.leave',          // {} steps back from the last cabinet, which goes down again -> {}
  turn: 'hunt.finale.turn',            // server to whoever was waiting for the last cabinet: {} it is free
  done: 'hunt.finale.done',            // server to player after the next arrival: { world, name, place, first, holds, here } what came out of the answer
};

/** Key in the state of a room of the city: { id, name } who has Ida's coin, { id: null } while it changes hands. Missing: it is still on the glass. */
export const HOLDER = 'hunt.coin';

/** The plaque in metres, seen from its front: where the slots are, and where the cabinet comes up through the floor. Both sides know it. */
export const PLAQUE = { wide: 3, foot: 0.16, plate: [-0.68, 1.5, 1.4], slots: [-0.525, -0.175, 0.175, 0.525], slotY: 1.13, hatch: 0.86, depth: 0.99 };

/** The last cabinet, in milliseconds after `at`. The server puts it down, the browsers of everybody in the city move it by the same clock. */
export const SHOW = { first: 900, each: 1350, rise: 6700, up: 9000, ask: 10300, sink: 1700, leave: 5200 };
export const REACH = 7;                // metres from the plaque: farther away nobody answers a question

export const PROPS = [
  {
    id: PROP.machine, title: 'Answering machine', category: 'The Hunt', tags: ['ida', 'tape', 'telephone'], size: [0.62, 1.32, 0.52], hidden: true, use: 'Listen', range: 3,
    colliders: [{ c: [0, 0.5, 0], h: [0.1, 0.5, 0.1] }, { c: [0, 1.05, 0], h: [0.28, 0.16, 0.22] }], data: { trace: 'first', tag: 'NOT BROKEN. LEAVE ON.' }, schema: { trace: 'string:1..24', tag: 'string:1..40' },
  },
  {
    id: PROP.note, title: 'Something Ida wrote', category: 'The Hunt', tags: ['ida', 'note', 'label'], size: [0.66, 1.3, 0.4], hidden: true, use: 'Read', range: 3,
    colliders: [{ c: [0, 0.5, 0], h: [0.12, 0.5, 0.12] }], data: { trace: '', kind: 'note', tag: 'NOT LOST. LEFT.' }, schema: { trace: 'string:0..24', kind: ['note', 'label'], tag: 'string:1..40' },
  },
  {
    id: PROP.plaque, title: 'The plaque under the great coin', category: 'The Hunt', tags: ['ida', 'plaque', 'slots'], size: [3, 1.72, 1], hidden: true, use: 'Look at the four slots', range: 2.6,
    colliders: [{ c: [0, 0.08, 0], h: [1.5, 0.08, 0.5] }, { c: [-0.68, 0.94, -0.2], h: [0.8, 0.78, 0.12] }],
  },
  {
    id: THING.last, title: 'The last cabinet', category: 'The Hunt', tags: ['ida', 'cabinet'], size: [0.86, 2.02, 0.86], hidden: true, colliders: 'none',
    data: { by: '', id: '', at: 0, down: 0, name: '' }, schema: { by: 'string:0..40', id: 'string:0..64', at: 'num', down: 'num', name: 'string:0..40' },
  },
  {
    id: THING.asked, title: 'The cabinet that asked', category: 'The Hunt', tags: ['ida', 'cabinet'], size: [0.86, 2.02, 0.86], hidden: true,
    colliders: [{ c: [0, 1, 0], h: [0.4, 1, 0.38] }], light: { rgb: [4, 7, 6], at: [0, 1.5, 0.7] },
  },
  {
    id: THING.stone, title: 'The stone with two names', category: 'The Hunt', tags: ['ida', 'stone'], size: [2.3, 0.95, 0.7], hidden: true,
    colliders: [{ c: [0, 0.4, 0], h: [1.15, 0.4, 0.3] }],
  },
];

export const BLOCKS = [];

export const ITEMS = [
  {
    id: COIN, title: "Ida's coin", kind: 'keepsake', rarity: 'unique', stack: 1, tradable: true, icon: 'coins', color: '#ffd27a',
    blurb: 'It lay on the glass and said that she had the next game. There is one on this server. Whoever holds it has their name on the plaque, and may pass it on.',
  },
];

export const HELP = [
  {
    id: 'hunt:traces', title: 'What Ida left behind', group: 'The Hunt',
    body: 'Tapes, notes and labels lie about in many worlds, each at a place where somebody might stop to look. The first is the answering machine on the terrace of Overglass.\n\n'
      + 'Walk up to one and press [[interact.use]]. What you have found stays in the journal, [[panel.hunt.journal]], and every tape can be played again there.\n\n'
      + 'You need none of them to finish a trial. They tell you who she was, and sometimes where it is worth looking.',
  },
  {
    id: 'hunt:plaque', title: 'The plaque and the last cabinet', group: 'The Hunt',
    body: 'At the foot of the great coin stands a plaque with four slots. It shows the quarters you hold, and who has Ida\'s coin. If that person deletes their account, the coin goes to whoever was the first to answer among those who are left.\n\n'
      + 'Four quarters wake the last cabinet. It asks one question. Take your time: you can step back and return whenever you like, and what you wrote is still there.\n\n'
      + 'Your answer becomes a world, open to everybody, with two names on it. It belongs to you, and you can build in it at once.',
  },
];
