// Tickets, what they buy, the counter where they buy it, and the lit boards with the best lines. Owner: W16.4.
import { PROP, TICKET } from '../ids.js';
import { GAMES } from '../games/index.js';

/**
 * What a run pays. A first evening of small runs brings some 60 to 150 tickets, a good player reaches the limit of the day after an hour.
 *   run        for a run that reaches Ida's first early score (defs/goals.js). Below it 1 to `run`, the closer the more, and nothing else; no points, no tickets
 *   skill, skillMost   as good as Ida's line is worth `skill`, and never more than skillMost
 *   best       the own best was improved                      record             a new top line of the house
 *   won, played   a match against a friend, after versusAfter seconds             day     all tickets of one day together
 */
export const PAY = { run: 5, skill: 24, skillMost: 48, best: 3, record: 60, won: 14, played: 6, versusAfter: 20, day: 400 };

/** The shop the counter opens. */
export const SHOP = 'arcade:prizes';

const wearable = (name, slot, title, blurb, rarity, tickets, colors) => ({
  id: `arcade:${name}`, title, blurb, kind: 'wearable', slot, rarity, stack: 1, tradable: false, icon: 'shirt', color: colors[0],
  data: { colors, sale: false, tickets },              // no price in coins: these are won
});
const keepsake = (name, title, blurb, rarity, tickets, color) => ({
  id: `arcade:${name}`, title, blurb, kind: 'keepsake', rarity, stack: 1, tradable: true, icon: 'gift', color, data: { tickets },
});

/** The goods of the counter, cheapest first. data.tickets is the price. The shapes are in client/scores/keepsakes.js and client/scores/clothes.js. */
export const PRIZES = [
  keepsake('squeaker', 'Rubber pigeon', 'Squeaks once, in B flat, and then thinks about it.', 'common', 20, '#8fb8c9'),
  wearable('paper-crown', 'hat', 'Paper crown', 'Folded from tickets. King until it rains.', 'common', 35, ['#ff4f7b', '#f5ecdd']),
  wearable('rosette', 'neck', 'Rosette for trying', 'Everybody who tries gets one. You had to pay for yours.', 'common', 60, ['#3c6fa8', '#f5ecdd', '#ffd27a']),
  keepsake('last-saucer', 'The seventeenth saucer', 'There were only ever sixteen. Nobody at the counter wants to talk about it.', 'uncommon', 90, '#f5ecdd'),
  keepsake('second-cup', 'Cup for second place', 'There is no first place. Nobody has ever complained.', 'uncommon', 150, '#c0ccd6'),
  wearable('headset', 'hat', 'Operator\'s headset', 'Who is calling, please? It was off the whole time.', 'uncommon', 220, ['#262433', '#ffd27a', '#38d6c4']),
  keepsake('moth-lamp', 'Lamp with a moth', 'They have an arrangement. Please leave it switched on.', 'rare', 320, '#2f8f83'),
  wearable('goldfish', 'held', 'Goldfish to go', 'Painted tin in clear water. It never blinks first.', 'rare', 450, ['#ff7a3d', '#bfe6f2', '#ff4f7b']),
  keepsake('tram-bottle', 'Last tram in a bottle', 'It left on time. That is how it got in there.', 'rare', 650, '#a5322f'),
  wearable('backpack-cabinet', 'back', 'Cabinet to carry', 'Weighs nothing and hums at every kerb. No coin needed.', 'epic', 950, ['#7a2f45', '#ffd27a', '#8ff5df']),
  keepsake('small-hall', 'The Tuppenny, small', 'All the bulbs are in. Hold it to your ear and somebody just missed a tram.', 'epic', 1400, '#6b2040'),
  wearable('house-crown', 'hat', 'Crown of the house', 'Twelve bulbs over a velvet dome. The counter had to order a bigger box.', 'legendary', 2000, ['#6b2040', '#e0a33d', '#ffd27a']),
];

export const ITEMS = [
  { id: TICKET, title: 'Ticket', blurb: 'Pink, perforated and worth exactly what the counter in The Tuppenny says. Every run at a machine there pays a few.', kind: 'ticket', rarity: 'common', stack: 9999, tradable: false, icon: 'ticket', color: '#ff4f7b' },
  ...PRIZES,
];

export const PROPS = [
  {
    id: PROP.counter, title: 'Prize counter', category: 'Games', tags: ['tickets', 'prizes', 'shop'], hidden: true,
    size: [4, 2.6, 1.4], colliders: [{ c: [0, 0.55, 0], h: [2, 0.55, 0.5] }], use: 'Look at the prizes', range: 3.4, data: {}, schema: {},
    light: { rgb: [14, 11, 7], at: [0, 2, 0.75] },
  },
  {
    id: PROP.table, title: 'Table of the best', category: 'Games', tags: ['records', 'scores', 'board'], mount: 'wall',
    size: [2.4, 1.6, 0.16], colliders: 'none', use: 'Read the tables', range: 3.4, data: { game: '' }, schema: { game: ['', ...GAMES.map(g => g.id)] },
    fields: [{ key: 'game', label: 'Game', type: 'choice', options: [{ value: '', label: 'All of them' }, ...GAMES.map(g => ({ value: g.id, label: g.title }))] }],
  },
];
