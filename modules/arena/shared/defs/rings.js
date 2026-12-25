// The Ring and the Lot: their things, their rules in numbers, and what the handbook says about them. Owner: W15.4.
import { PROP } from '../ids.js';

/** Things only the yard has: the ropes round the Ring, the board that shows a match to everybody who watches. */
export const ROPES = 'arena:ropes', BOARD_PROP = 'arena:scoreboard';

export const STAKES = [0, 10, 25, 50];
export const RULES = {
  size: { ring: 2, lot: 8 },
  count: 5500,                             // ms before the first round: time to read who it is against. And before the next one
  countNext: 3000,
  round: 60000, best: 2, rounds: 5,        // a round of a duel; rounds that win it; rounds at most, draws included
  together: 300,                           // ms within which two falls are one
  between: 3200,                           // ms to look at how a round ended
  match: 240000, extra: 60000,             // the Lot: four minutes, and one more when nobody is ahead: then the next point wins
  to: { teams: 10, lamp: 100, machine: 6 },          // points that win: lights put out, seconds of a held lamp, lights against machines
  back: 4000,                              // ms until somebody who fell stands again
  lost: 15000,                             // ms a broken line may last
  alone: 20000,                            // ms until somebody alone is offered a machine
  gather: 20000,                           // ms the others have to say that they are ready
  ropes: 15,                               // health it costs to go over the ropes
  after: 2600,                             // ms in which everybody still stands there after the end
  result: 15000,                           // ms the boards keep showing it
  pairs: 3,                                // how often a day the same people earn something from each other
  coins: { win: 12, other: 4 },
};
/** A lamp of the Lot: metres within which one turns it, percent per second for one person and for two or more. */
export const LAMP = { r: 4, one: 34, more: 52, back: 14 };

export const PROPS = [
  {
    id: PROP.corner, title: 'Sign-up post', category: 'Arena', tags: ['arena'], hidden: true, size: [1.7, 3.3, 0.9],
    colliders: [{ c: [0, 0.6, 0], h: [0.8, 0.6, 0.4] }, { c: [0, 2, -0.25], h: [0.8, 1.3, 0.12] }], light: { rgb: [14, 10, 5], at: [0, 2.4, 0.9] },
    use: 'Put your name down', range: 3.6, data: { place: 'ring' }, schema: { place: ['ring', 'lot'] },
  },
  { id: PROP.lamp, title: 'Lamp to hold', category: 'Arena', tags: ['arena'], hidden: true, size: [1.6, 5.4, 1.6], colliders: [{ c: [0, 0.25, 0], h: [0.6, 0.25, 0.6] }, { c: [0, 2.6, 0], h: [0.16, 2.6, 0.16] }], data: { n: 0 }, schema: { n: 'int:0..9' } },
  {
    id: ROPES, title: 'Ropes', category: 'Arena', tags: ['arena'], hidden: true, size: [16.4, 2.2, 16.4], light: { rgb: [15, 12, 8], at: [0, 4.5, 0] },
    colliders: [{ c: [0, 0.68, 8], h: [8, 0.68, 0.08] }, { c: [0, 0.68, -8], h: [8, 0.68, 0.08] }, { c: [8, 0.68, 0], h: [0.08, 0.68, 8] }, { c: [-8, 0.68, 0], h: [0.08, 0.68, 8] }],
  },
  { id: BOARD_PROP, title: 'Score board', category: 'Arena', tags: ['arena'], hidden: true, size: [9, 8, 0.8], colliders: [{ c: [-3.6, 1.8, 0], h: [0.2, 1.8, 0.2] }, { c: [3.6, 1.8, 0], h: [0.2, 1.8, 0.2] }], data: { place: 'ring' }, schema: { place: ['ring', 'lot'] } },
];

export const HELP = [
  {
    id: 'arena:ring', title: 'The Ring and the Lot', group: 'Playing',
    body: 'Two places in the breaker yard where people fight people. Follow the ember line to the Ring and the teal line to the Lot. A post stands before each: press [[interact.use]] there and put your name down.\n\n'
      + '**The Ring** is for two. Whoever is first there with two rounds has won. A round lasts a minute at most, then the one with more health takes it. When both fall at once nobody gets it. Going over the ropes costs 15 health.\n\n'
      + '**The Lot** is for two to eight, in two sides that are filled evenly. With an odd number the smaller side gets shields until both are equally strong. Whoever comes with a party stays together where the numbers allow it.\n\n'
      + '- Lights out: ten lights put out win. A friend who is lifted in time does not count.\n- Three lamps: stand close to a lamp and it turns to your colour. Every lamp you hold gives a point a second, a hundred win.\n\n'
      + 'Stakes: 0, 10, 25 or 50 coins. Everybody sees the stake before the start, and it counts only when all have chosen the same. The winners share it. If a match cannot be finished, or ends in a draw, everybody gets it back. Whoever leaves in the middle leaves the stake there. A reload is no leaving: your place is kept for a few seconds.\n\n'
      + 'To fight for coins your name needs a password and 100 coins earned here. The 60 you started with and coins for friends, visitors, hearts or given quarters do not count. Everybody may fight without coins, and a win is a win.\n\n'
      + 'Nobody there? After 20 seconds you are asked whether a machine will do. Against machines there is never a stake, and it does not count as a win.\n\n'
      + 'The same people earn from each other three times a day. After that you fight for the fun of it.',
  },
];
