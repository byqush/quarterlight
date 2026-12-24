// Where the city writes down what happened. Owner: W12.3. The shapes of the data are agreed with the other parts: add keys, never change or remove one.

/** State of the room besides those in ids.js: [{ id, name, by }] the brightest worlds everybody may enter, for the screens. null when there is none. */
export const WORLDS_STATE = 'hub.worlds';

/** The board of the great sign in metres. One lamp is a quarter of a metre. */
export const SIGN = { w: 52, h: 18, lamp: 0.25 };
/** The tape: how high the paper is, and how fast it runs. */
export const TAPE = { high: 1.2, speed: 1.3 };

export const BLOCKS = [];                 // numbers 846 to 849

export const PROPS = [
  {
    // show: 'news' the latest lines, 'scores' a real high-score table, 'worlds' the brightest worlds with their pictures or names. Scale 1 is 8 x 5 m.
    // n: which line, table or world, counted from 0. Screens side by side get different numbers.
    id: 'hub:screen', title: 'City screen', category: 'Overglass', tags: ['screen', 'text'], size: [8, 5, 0.4], mount: 'wall', colliders: 'none', hidden: true,
    light: { rgb: [7, 6, 5], at: [0, 1.6, 1.4] },
    data: { show: 'news', color: '#ffd27a', n: 0 }, schema: { show: ['news', 'scores', 'worlds'], color: 'color', n: 'int:0..15' },
  },
  { id: 'hub:sign-board', title: 'The great sign', category: 'Overglass', tags: ['sign', 'text'], size: [SIGN.w, SIGN.h, 1.5], mount: 'wall', colliders: 'none', hidden: true },
  {
    // Hangs along x, its middle over the foot of the prop. length: metres between the two posts.
    id: 'hub:tape', title: 'News tape', category: 'Overglass', tags: ['paper', 'text'], size: [24, 1.2, 0.4], colliders: 'none', hidden: true,
    data: { length: 24 }, schema: { length: 'num:4..40' },
  },
];

export const HELP = [
  {
    id: 'hub:news', title: 'What the city says', group: 'Playing',
    body: 'Look up and read what really happened here: a world that was lit, a medal, a record, a wave that was held. It runs over the great sign, the screens on the houses and the paper tapes over the avenues.\n\nOnly public worlds are named. Make a world private, and its line goes away again.',
  },
];
