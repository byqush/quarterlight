// What a cart can look like, what of it costs coins or has to be earned, and the things that stand in the garage and in the city. Owner: W14.3.
// Every cart in The Chutes once stood in front of a shop and rocked for a coin. Somebody cut them loose. They all drive alike.
import { PROP } from '../ids.js';
import { DRIVERS, HOUSE } from './drivers.js';

/** A cart on show at the back wall of the garage, data { body }. Nobody drives it, but one can try its shape on. */
export const SHOWN = 'race:shown';

/**
 * price: coins, 0 = everybody has it, null = nobody can buy it. Then `earn` says what one does for it and `by` is the name the server knows that under:
 * 'house:<id>' the first time ahead of this driver of the house, 'mile' the end of the Mile, 'gold' a gold medal on Small Change, 'first' first place in a race against at least one other person.
 */
export const BODIES = [
  { id: 'bumper', title: 'The Bumper', blurb: 'Took hits for thirty years. Would like to give one back.', price: 0 },
  { id: 'tub', title: 'The Bathtub', blurb: 'Stood outside a plumber’s. The duck was there first.', price: 0 },
  { id: 'teacup', title: 'The Teacup', blurb: 'Left the fairground in the middle of a turn. Still a little dizzy.', price: 0 },
  { id: 'snail', title: 'The Snail', blurb: 'Slow, everybody said. Nobody had ever let it off the plinth.', price: 120 },
  { id: 'swan', title: 'The Swan', blurb: 'Thirty summers outside a ballroom. Does not make way.', price: 240 },
  { id: 'float', title: 'The Milk Float', blurb: 'First on the road every morning. Sees no reason to stop now.', price: null, by: 'mile', earn: 'Reach the end of The Unwinding Mile once.' },
];
export const TRAILS = [
  { id: 'none', title: 'No trail', price: 0 },
  { id: 'steam', title: 'Kettle steam', price: 0 },
  { id: 'bubbles', title: 'Bubbles', price: 60 },
  { id: 'scraps', title: 'Ticket scraps', price: 90 },
  { id: 'change', title: 'Loose change', price: null, by: 'gold', earn: 'Win a gold medal on Small Change.' },
];
export const HORNS = [
  { id: 'honk', title: 'Honk', price: 0 },
  { id: 'bell', title: 'Shop bell', price: 0 },
  { id: 'duck', title: 'Rubber duck', price: 40 },
  { id: 'fog', title: 'Foghorn', price: 80 },
  { id: 'van', title: 'Ice cream van', price: 100 },
  { id: 'fanfare', title: 'Fanfare', price: null, by: 'first', earn: 'Win a race against somebody.' },
  // The horns of the drivers of the house. Whoever has one has come in ahead of its owner: see give in server/garage.js.
  ...DRIVERS.map(d => ({ id: d.id, title: d.hoot, price: null, by: `${HOUSE}${d.id}`, earn: `Come in ahead of ${d.name} once.` })),
];
/** Lacquer for paint and trim, and the lamps. Every colour has a name, and only these are kept. */
export const PAINTS = [['#ff7a3d', 'Ember'], ['#ffd27a', 'Bulb'], ['#ff4f7b', 'Rose'], ['#38d6c4', 'Teal'], ['#6aa8ff', 'Sky'], ['#f5ecdd', 'Paper'], ['#241a38', 'Dusk'], ['#8d8799', 'Ash'],
  ['#b5342e', 'Cherry'], ['#2f6b4f', 'Bottle green'], ['#2c4f86', 'Harbour'], ['#e8a5b6', 'Blossom']];
export const GLOWS = [['#ffd27a', 'Bulb'], ['#ff7a3d', 'Ember'], ['#ff4f7b', 'Rose'], ['#38d6c4', 'Teal'], ['#6aa8ff', 'Sky'], ['#f5ecdd', 'Paper']];

const KINDS = [['body', BODIES], ['trail', TRAILS], ['horn', HORNS]];
/** Everything that is not free, as { id: 'body:<id>' | 'trail:<id>' | 'horn:<id>', kind, title, price, by?, earn? }. */
export const PARTS = KINDS.flatMap(([kind, list]) => list.map(({ id, title, price, by, earn }) => ({ id: `${kind}:${id}`, kind, title, price, ...(by && { by, earn }) })));
const PART = new Map(PARTS.map(p => [p.id, p]));
export const partOf = id => PART.get(id) ?? null;

export const PLAIN = { body: 'bumper', paint: '#ff7a3d', trim: '#f5ecdd', glow: '#ffd27a', trail: 'none', horn: 'honk', number: 7 };

/** What stands on the plinth in the city. All of it is free, because whoever takes this seat without a cart of their own keeps the look. */
export const DISPLAY = { body: 'tub', paint: '#38d6c4', trim: '#f5ecdd', glow: '#ffd27a', trail: 'steam', horn: 'bell', number: 1 };
/** The five that wait in the yard. All free, for the same reason. */
export const ROW_LOOKS = [
  { body: 'teacup', paint: '#e8a5b6', trim: '#b5342e', glow: '#ffd27a' },
  { body: 'bumper', paint: '#6aa8ff', trim: '#f5ecdd', glow: '#ffd27a' },
  { body: 'tub', paint: '#ff7a3d', trim: '#f5ecdd', glow: '#ffd27a' },
  { body: 'bumper', paint: '#b5342e', trim: '#ffd27a', glow: '#ffd27a' },
  { body: 'teacup', paint: '#38d6c4', trim: '#f5ecdd', glow: '#ffd27a' },
].map((look, i) => ({ ...PLAIN, ...look, number: i + 1 }));
/** How each body is shown in the garage and in the pictures of the panel. */
export const SHOWN_LOOKS = {
  bumper: { paint: '#ff7a3d', trim: '#f5ecdd', number: 7 }, tub: { paint: '#38d6c4', trim: '#f5ecdd', number: 22 }, teacup: { paint: '#e8a5b6', trim: '#b5342e', number: 4 },
  snail: { paint: '#2f6b4f', trim: '#ffd27a', number: 60 }, swan: { paint: '#f5ecdd', trim: '#ff7a3d', number: 30 }, float: { paint: '#f5ecdd', trim: '#2c4f86', number: 5 },
};
export const shownLook = body => ({ ...PLAIN, ...SHOWN_LOOKS[body], body });

const known = (list, id, fallback) => (list.some(p => p.id === id) ? id : fallback);
const colour = (list, value, fallback) => { const v = String(value ?? '').toLowerCase(); return list.some(([hex]) => hex === v) ? v : fallback; };
export const nameOf = (list, hex) => list.find(([c]) => c === hex)?.[1] ?? 'Another colour';

/** Any stored or received look made whole: what is unknown, for example from an older version, becomes the plain part. */
export function lookOf(look) {
  const l = look && typeof look === 'object' ? look : {}, n = Math.round(Number(l.number ?? PLAIN.number));
  return {
    body: known(BODIES, l.body, PLAIN.body), paint: colour(PAINTS, l.paint, PLAIN.paint), trim: colour(PAINTS, l.trim, PLAIN.trim), glow: colour(GLOWS, l.glow, PLAIN.glow),
    trail: known(TRAILS, l.trail, PLAIN.trail), horn: known(HORNS, l.horn, PLAIN.horn), number: n >= 0 && n <= 99 ? n : PLAIN.number,
  };
}

/** The parts of a look somebody does not have yet. owned: ids of parts. */
export function missing(look, owned) {
  return KINDS.map(([kind]) => PART.get(`${kind}:${look[kind]}`)).filter(p => p && p.price !== 0 && !owned.includes(p.id));
}

/** The cart of somebody who has never chosen one: always the same for the same person, so that four new people on one grid do not look alike. */
export function firstLook(userId) {
  let n = 7;
  for (const c of String(userId)) n = Math.imul(n ^ c.charCodeAt(0), 0x01000193);
  n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d); n = (n ^ n >>> 13) >>> 0;
  const free = BODIES.filter(b => b.price === 0), paints = [0, 2, 3, 4, 8, 9, 10, 11];
  return { ...PLAIN, body: free[n % free.length].id, paint: PAINTS[paints[(n >>> 4) % paints.length]][0], number: 10 + (n >>> 9) % 90 };
}

export const CART_PROPS = [
  { id: PROP.bay, title: 'Cart bay', category: 'Racing', hidden: true, size: [5.2, 4.4, 5.2], colliders: [{ c: [0, 0.12, 0], h: [1.7, 0.12, 2.4] }, { c: [0, 0.12, 0], h: [2.4, 0.12, 1.7] }, { c: [2.75, 0.7, 1.5], h: [0.3, 0.7, 0.25] }], use: 'Dress up your cart', range: 4.5, light: { rgb: [14, 11, 7], at: [0, 3.6, 1.2] } },
  { id: PROP.display, title: 'Cart on a plinth', category: 'Racing', hidden: true, size: [3.4, 2.8, 3.4], colliders: [{ c: [0, 0.3, 0], h: [1.35, 0.3, 1.35] }, { c: [0, 1.1, 0], h: [0.75, 0.6, 0.75] }], use: 'Take a seat', range: 4.5, light: { rgb: [13, 10, 6], at: [0, 1.4, 1.9] } },
  { id: SHOWN, title: 'Cart on show', category: 'Racing', hidden: true, still: true, size: [3, 4, 3], colliders: [{ c: [0, 0.2, 0], h: [1.35, 0.2, 1.35] }, { c: [0, 0.9, 0], h: [0.75, 0.6, 1.05] }], use: 'Try it on', range: 3.4, light: { rgb: [11, 9, 6], at: [0, 2.9, 1.3] }, data: { body: 'bumper' }, schema: { body: 'id' } },
];

const list = parts => parts.filter(p => p.price !== 0).map(p => `- **${p.title}**: ${p.price === null ? p.earn : `${p.price} coins`}`).join('\n');
export const CART_HELP = [{
  id: 'race:garage', title: 'The garage', group: 'Playing',
  body: 'In The Chutes, behind the place where you arrive, stands the garage. Go up to the turntable and press [[interact.use]] to change the shape, colours, number, trail and horn of your cart. The carts along the back wall can be tried on as well.\n\n'
    + 'Trying things on costs nothing. What you own is saved at once.\n\n'
    + '**All carts drive exactly alike.** Nothing you can buy or earn here makes one faster.\n\n'
    + `What is not free from the start:\n\n${list(PARTS)}`,
}];
