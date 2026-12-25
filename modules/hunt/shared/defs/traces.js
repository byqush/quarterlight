// Definitions of Ida's traces, the plaque, the last cabinet: things, blocks, items, badges and pages of the handbook. This file is served to browsers: no answers
// here, and not one line of what Ida wrote. Owner: W13.5.
import { PROP } from '../ids.js';

/** Things of this part that nobody else puts down. Worlds are built with these names, so they never change. */
export const THING = {
  last: 'hunt:last-cabinet',           // rises beside the plaque for whoever holds four quarters { by, id, at, down, name }
  asked: 'hunt:asked-cabinet',         // the same cabinet in the world that came out of it: its screen shows the name of the world
  stone: 'hunt:stone',                 // the stone with both names
  coin: 'hunt:great-coin',             // her coin on the rim of that world, one pane open
  names: 'hunt:names',                 // the marquee with both names below it
  tape: 'hunt:last-tape',              // the recorder beside the bench, with her last tape in it
  stake: 'hunt:stake',                 // a word of hers at one of the first blocks
};
/** Her coin in that world, in metres: its radius, and how high its foot stands. It is sunk into the rim a little, so that it can be large and its open pane still low enough for the sun. */
export const GREAT = { r: 7, lift: -1.05 };
export const COIN = 'hunt:coin';       // the item: Ida's coin, one ever

/** Messages of this part alone. */
export const TRACE = {
  stuck: 'hunt.traces.stuck',          // server to the owner of a lit world: { id, prop, lines } a label sticks on the marquee `prop`
  heard: 'hunt.traces.heard',          // server to somebody whose party has just started a tape beside them: { id, kind, title, text, fresh, prop }
  leave: 'hunt.finale.leave',          // {} steps back from the last cabinet, which goes down again -> {}
  turn: 'hunt.finale.turn',            // server to whoever was waiting for the last cabinet: {} it is free
  done: 'hunt.finale.done',            // server to player after the next arrival: { world, name, place, first, holds, here, tape } what came out of the answer; tape: what Ida says there
  told: 'hunt.finale.told',            // {} her last tape has run to its end, so it need not play at the next visit -> {}
};

/** Key in the state of a room of the city: { id, name } who has Ida's coin, { id: null } while it changes hands. Missing: it is still on the glass. */
export const HOLDER = 'hunt.coin';
/** Key in the state of the world that came out of an answer: { from, line } who gave its owner the fourth quarter, and what they said with it. */
export const GIFT = 'hunt.gift';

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
    id: THING.asked, title: 'Cabinet that asked', category: 'The Hunt', tags: ['ida', 'cabinet'], size: [0.86, 2.02, 0.86], hidden: true,
    colliders: [{ c: [0, 1, 0], h: [0.4, 1, 0.38] }], light: { rgb: [4, 7, 6], at: [0, 1.5, 0.7] },
  },
  {
    id: THING.stone, title: 'Stone with two names', category: 'The Hunt', tags: ['ida', 'stone'], size: [2.3, 0.95, 0.7], hidden: true,
    colliders: [{ c: [0, 0.4, 0], h: [1.15, 0.4, 0.3] }],
  },
  {
    id: THING.coin, title: 'Great coin with an open pane', category: 'The Hunt', tags: ['ida', 'coin', 'window'], size: [14, 13.2, 1.7], hidden: true, light: { rgb: [9, 6, 3], at: [0, 4, 2.4] },
    colliders: [{ c: [0, 1.7, 0], h: [5.2, 1.7, 0.4] }, { c: [-4.6, 0.7, 0], h: [0.75, 0.75, 0.85] }, { c: [4.6, 0.7, 0], h: [0.75, 0.75, 0.85] }, { c: [0, 11.2, 0], h: [4.4, 1.8, 0.3] }, { c: [-5.2, 6.3, 0], h: [1.6, 2.9, 0.3] }, { c: [5.2, 6.3, 0], h: [1.6, 2.9, 0.3] }],
  },
  {
    id: THING.names, title: 'Marquee with two names', category: 'The Hunt', tags: ['ida', 'marquee', 'names'], size: [10.3, 3.1, 0.7], hidden: true, light: { rgb: [12, 8, 5], at: [0, 1.4, 1.6] },
    colliders: [{ c: [0, 1.5, 0], h: [5, 1.5, 0.25] }],
  },
  {
    id: THING.tape, title: 'Tape recorder beside the bench', category: 'The Hunt', tags: ['ida', 'tape'], size: [0.6, 0.76, 0.5], hidden: true, use: 'Play her tape', range: 2.4,
    colliders: [{ c: [0, 0.36, 0], h: [0.27, 0.36, 0.22] }],
  },
  {
    id: THING.stake, title: 'Label at a block', category: 'The Hunt', tags: ['ida', 'label'], size: [1.2, 0.4, 0.2], hidden: true, still: true, colliders: 'none', data: { text: 'START HERE' }, schema: { text: 'string:1..40' },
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
      + 'Walk up to one and press [[interact.use]]. What you have found stays in the journal, [[panel.hunt.journal]], and every tape can be played again there. A tape is heard by everybody of your party who stands around it.\n\n'
      + 'You need none of them to finish a trial. They tell you who she was, and sometimes where it is worth looking.',
  },
  {
    id: 'hunt:plaque', title: 'The plaque and the last cabinet', group: 'The Hunt',
    body: 'At the foot of the great coin stands a plaque with four slots. It shows the quarters you hold, and who has Ida\'s coin. If that person deletes their account, the coin goes to whoever was the first to answer among those who are left.\n\n'
      + 'Four quarters wake the last cabinet. It asks one question. Take your time: you can step back and return whenever you like, and what you wrote is still there.\n\n'
      + 'Your answer becomes a world, open to everybody, with two names on it, and below them the name of whoever gave you the fourth quarter. It belongs to you, and you can build in it at once. What stands there is yours as well: blocks go like any block, and the tool for things takes away the coin, the marquee and the rest. Her last tape lies beside the bench. It plays for whoever has answered, as often as they like.',
  },
];
