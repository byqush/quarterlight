// The table with four lanes. Owner: W17.4.
import { PROP } from '../ids.js';

/** Measures the server and the browser share. Both sides of the table are the same thing turned round: side 0 stands at +Z, side 1 at -Z. */
export const TABLE = {
  size: [2.4, 2.62, 1.4], top: 0.94,
  bed: { x: 0.56, w: 0.98, d: 1.22 },              // the four lanes of a side lie to the right of whoever stands there
  stand: [0.56, 0, 1.13],                          // where the feet of the player are
};
/** Side 0 or 1 as a turn: x and z of the table are multiplied with it. */
export const turnOf = side => (side ? -1 : 1);

export const PROPS = [
  {
    id: PROP.lanes, title: 'Lanes table', category: 'Music', tags: ['music', 'game', 'rhythm', 'beat', 'duel', 'song'], size: TABLE.size, use: 'Play a song', data: {}, schema: {},
    colliders: [{ c: [0, 0.49, 0], h: [1.2, 0.49, 0.7] }, { c: [-1.14, 1.3, 0], h: [0.05, 1.3, 0.05] }, { c: [1.14, 1.3, 0], h: [0.05, 1.3, 0.05] }, { c: [0, 2.36, 0], h: [1.2, 0.25, 0.12] }],
    light: { rgb: [3, 6, 6], at: [0, 1.35, 0] },
  },
];

export const HELP = [
  {
    id: 'club:lanes', title: 'The lanes', group: 'Playing',
    body: 'Play a song with four keys, alone or against somebody. Two tables for it stand in The Float, and you can put one into your own world: it is among the music things. Go up to it and press [[interact.use]]. You put the headphones on, and only you hear the song.\n\n'
      + 'The lights run towards you. When one reaches the bright line, play its lane. The four fields under the lights show how: each carries its key or button, and on a phone you tap the field itself. You can choose other keys in the settings under Keys.\n\n'
      + 'The tune is yours: every light you hit sounds its note, every one you miss leaves a hole. A light with a long tail wants to be held until the tail is gone.\n\n'
      + 'Somebody can stand on the other side and play the same song against you. Each of you chooses a level; a harder one is worth more.\n\n'
      + 'If you hit everything a little late, or wear wireless headphones, open Timing on the table or in the settings under Sound, and tap along for a moment. Then the lights come when you hear them.',
  },
];
