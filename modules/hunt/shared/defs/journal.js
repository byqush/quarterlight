// Definitions of the journal, the High Board and the gift: things, blocks, items, badges and pages of the handbook. This file is served to browsers: no answers here. Owner: W13.1.
import { PROP } from '../ids.js';

/** What is left with somebody who gave their quarter away. */
export const SETTING = 'hunt:setting';

/** Public fields of a player that everybody's browser sees. */
export const EXTRA = {
  has: 'hunt',                         // ids of the quarters somebody holds; missing: none
  out: 'hunt.out',                     // id of the person they are holding their own quarter out to right now
};

/** Messages of this part alone, server to browser. */
export const TELL = {
  pass: 'hunt.journal.pass',           // to the others in the room: { from, to, at, face } a quarter goes from hand to hand
};

/** Key in the state of a room of the city: [{ initials, name, quarters: [id], finale: bool }], the first is the best. IDA is not in it, she is always there. */
export const BOARD = 'hunt.board';
export const PLACES = 9;               // people on the board under Ida

/** The gift, in metres and milliseconds. Both sides know it, the server decides. */
export const GIFT = { reach: 5, scene: 8000 };

export const PROPS = [
  { id: PROP.board, title: 'The High Board', category: 'Overglass', tags: ['hunt', 'board'], size: [24, 10, 0.4], mount: 'wall', colliders: 'none', hidden: true },
];
export const BLOCKS = [];
export const ITEMS = [
  {
    id: SETTING, title: 'An empty coin case', blurb: 'Your quarter lay in it. Somebody else has it now, and your name is on it for ever.',
    kind: 'keepsake', rarity: 'unique', stack: 1, tradable: false, icon: 'hand-heart', color: '#a2762b',
  },
];
export const HELP = [
  {
    id: 'hunt:journal', title: 'The journal', group: 'The Hunt',
    body: 'Ida Arkwright left things behind, all over this place. Whatever you find is written into the journal: [[panel.hunt.journal]].\n\n'
      + 'On the left stands one next thing, and a button that brings you there. On the right are the quarters, the trials, and what you have found.\n\n'
      + 'There are three trials. You can take them in any order, alone or with a friend beside you. You need no knowledge from outside: whatever helps can be found in this place, if you look closely.',
  },
  {
    id: 'hunt:gift', title: 'The fourth quarter', group: 'The Hunt',
    body: 'Three quarters can be earned. The fourth cannot. Everybody holds exactly one that they can never use themselves, only give away, once.\n\n'
      + '- To give yours, stand beside somebody, press [[interact.use]] and choose Give your quarter. You can have a line engraved.\n'
      + '- The other answers with [[social.yes]] or [[social.no]]. A no costs nothing, and you keep it.\n'
      + '- Your name stays on it for good.\n\n'
      + 'You play alone? Townsfolk hold one, too. A close friend among them can give you theirs.',
  },
  {
    id: 'hunt:board', title: 'The High Board', group: 'The Hunt',
    body: 'It hangs under the terrace of Overglass, across from the great coin. Ida holds the top line, as everywhere. Below her stand the nine people of this server with the most quarters. With the same number, whoever got there first stands higher.\n\n'
      + 'Your three letters are on your card. You can change them there.',
  },
];
