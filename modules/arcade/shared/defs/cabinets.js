// The two cabinets. Owner: W16.1. Frozen are the ids, data.game, the outer sizes and the place where a player stands: the hall is built around them.
// They have no `use` here: what E does depends on who plays, so client/cabinets.js puts up a prompt of its own.
import { DOUBLES, PROP } from '../ids.js';
import { GAMES } from '../games/index.js';

/** Metres, relative to the middle of the base; the front looks towards +Z. stand: where the feet of a player are, one per side. */
export const CABINET = { w: 0.95, h: 2.05, d: 1.0, stand: [[0, 0.95]] };
export const DOUBLE = { w: 1.6, h: 2.05, d: 1.0, stand: [[-0.38, 0.95], [0.38, 0.95]] };
export const sizeOf = type => (type === PROP.double ? DOUBLE : CABINET);
/** Things can be built up to ten times as large. Every distance to a machine is meant for one of ordinary size and grows with it; beside a small one a person stays as large as they are. */
export const growth = prop => Math.max(1, prop.scale || 1);

const forOne = GAMES.filter(g => !DOUBLES.includes(g.id)), forTwo = GAMES.filter(g => DOUBLES.includes(g.id));
const machine = (id, title, size, games, more) => ({
  id, title, category: 'Games', tags: ['cabinet', 'arcade', 'game', 'play', 'machine'],
  size: [size.w, size.h, size.d], colliders: [{ c: [0, size.h / 2, -0.05], h: [size.w / 2, size.h / 2, size.d / 2 - 0.05] }],
  data: { game: games[0].id }, schema: { game: games.map(g => g.id) },
  fields: [{ key: 'game', label: 'Game', type: 'choice', options: games.map(g => ({ value: g.id, label: g.title })) }],
  light: { rgb: [5, 6, 8], at: [0, 1.4, 0.8] }, ...more,
});

export const PROPS = [
  machine(PROP.cabinet, 'Cabinet', CABINET, forOne),
  machine(PROP.double, 'Cabinet for two', DOUBLE, forTwo),
];
