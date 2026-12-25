// Who somebody without a name is: a silhouette and warm colours, drawn from one number, so every screen sees the same person. The grey coat with a cap belongs to
// the Collectors alone, therefore no colour in here is grey; a hat or a bag has only about one in three.
import { WEAR } from './bodies.js';
import { CUTS } from './paint.js';
import { hash } from '../../../../shared/rng.js';

/** A number from 0 to 1 that is the same in every browser. */
export const chance = (...of) => (hash(...of) >>> 0) / 4294967296;
const pick = (list, k) => list[Math.floor(k * list.length)];

// Every fourth of them belongs to one of four places that lie beside each other (place: 0 to 3): orange, cream and lilac; the blues; the reds and purple; the greens. So two who
// stand together never wear the same, nor nearly the same. The lamps of the city are orange already: there is one orange coat, only for whoever has place 0 or is on their way,
// and nothing else in the lists comes near it.
export const COATS = ['#d8702a', '#3a5fa8', '#b23c69', '#2a6349', '#ece0c8', '#2c3b78', '#7d2440', '#4c8f5c', '#a994d6', '#1f8088', '#7a4f94', '#86c0a4'];
export const ORANGE = COATS[0], PLACES = 4;
const OTHER = 5;                              // so many further on in the list is a coat of another place, for two who belong together
const DARK = ['#2a2850', '#5a2338', '#1f4f4c'], PALE = ['#f3e4c4', '#eac46e', '#a5dccd', '#f4b9b4'];       // collar, cuffs and hem: dark on a pale coat, pale on a dark one
const SHIRTS = ['#f5ecdd', '#dcc9ee', '#f2d58a', '#bfe3dc', '#33315c'], SHOES = ['#4a2c20', '#1b1726', '#7a3326', '#24504e', '#3b3d6e'];
const HATS = ['#f0e2bd', '#2f8f86', '#b8344a', '#f5ecdd', '#6a4230', '#e58aa2', '#2f6f73', '#3d3b80'];
export const TROUSERS = ['#2c2b48', '#5b3a2e', '#33466b', '#7a4f3a', '#7791c0', '#4a2f4f', '#2f5550'];
const SKINS = ['#fbe3d2', '#f6d0b1', '#eab98f', '#dba476', '#c68a5c', '#a86f45', '#8b5636', '#5e3a29'];
const HAIRS = ['#17131c', '#2b1d18', '#6f4326', '#a33a22', '#d8a860', '#efe0bd', '#94572c', '#5a2338'];
export const ACCENTS = ['#ffd27a', '#ff7a3d', '#38d6c4', '#d9483b'];       // of wings and carts

/** Outlines one tells apart from across the street: { wear, tall, wide }, each as [least, most]. */
export const OUTLINES = {
  long: { wear: [WEAR.coat], tall: [1.0, 1.1], wide: [0.92, 1.0] },                       // tall, in a long coat
  swing: { wear: [WEAR.skirt], tall: [0.93, 1.02], wide: [0.92, 1.02] },                  // a wide skirt
  round: { wear: [], tall: [0.88, 0.95], wide: [1.16, 1.28] },                            // short and broad, in a jacket
  slim: { wear: [], tall: [0.98, 1.1], wide: [0.88, 0.95] },                              // a jacket and long legs
  child: { wear: [], tall: [0.62, 0.7], wide: [0.72, 0.78] },
};
const GROWN = ['long', 'swing', 'round', 'slim'], THIRD = 0.34;

const looks = new Map();
const light = hex => [0.3, 0.59, 0.11].reduce((sum, k, i) => sum + k * parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255, 0);
/**
 * The LOOK of a number: { outline, coat, wear, tall, wide, paint: [skin, trousers, hair, accent], dress: [collar and hem, shirt, shoes], style: how the coat is cut }. paint: hex -> number,
 * see bodies.js. beside: the number of somebody they are with; place: 0 to 3 for whoever stands in a row with others, who all get another one.
 */
export function lookOf(seed, paint, only = null, beside = null, place = null) {
  let look = looks.get(seed);                                    // asked for in every frame, so the number alone is the key: nobody is a child on one day and grown on the next
  if (look) return look;
  const k = n => chance(seed, n, 'look'), outline = only ?? pick(GROWN, k(1)), { wear, tall, wide } = OUTLINES[outline], small = outline === 'child';
  let bits = wear.reduce((a, b) => a + b, 0);
  const head = k(2), hair = k(3), hand = k(4);
  if (small) bits += head < 0.6 ? WEAR.cap : head < 0.8 ? WEAR.bun : 0;
  else if (head < THIRD * 0.55) bits += WEAR.hat; else if (head < THIRD) bits += WEAR.cap;
  else if (hair < 0.12) bits += WEAR.bald + WEAR.beard;
  if (!small && !(bits & WEAR.bald)) bits += hair < 0.45 || outline === 'swing' && hair < 0.7 ? WEAR.long : hair < 0.58 ? (bits & (WEAR.hat | WEAR.cap) ? 0 : WEAR.bun) : outline !== 'swing' && hair < 0.76 ? WEAR.beard : 0;
  if (hand < THIRD) bits += small ? WEAR.pack : pick([WEAR.satchel, WEAR.pack, WEAR.basket], hand / THIRD);
  if (k(5) < 0.3) bits += WEAR.scarf;
  const coat = place !== null ? pick(COATS.filter((_, i) => i % PLACES === place % PLACES), k(6)) : beside === null ? pick(COATS, k(6)) : COATS[(COATS.indexOf(pick(COATS, chance(beside, 6, 'look'))) + OTHER) % COATS.length], accents = HATS.filter(c => Math.abs(light(c) - light(coat)) > 0.12), trims = light(coat) > 0.5 ? DARK : PALE;
  const cuts = outline === 'long' || outline === 'swing' ? [CUTS.collar, CUTS.collar, CUTS.open] : Object.values(CUTS);
  look = {
    outline, coat, wear: bits, tall: tall[0] + (tall[1] - tall[0]) * k(7), wide: wide[0] + (wide[1] - wide[0]) * k(8),
    paint: [pick(SKINS, k(9)), pick(TROUSERS, k(10)), pick(HAIRS, k(11)), pick(accents, k(12))].map(paint), accent: pick(accents, k(12)), dress: [pick(trims, k(14)), pick(SHIRTS.filter(c => Math.abs(light(c) - light(coat)) > 0.15), k(15)), pick(SHOES, k(16))].map(paint), style: pick(cuts, k(17)), pitch: small ? 1.45 : 0.78 + k(13) * 0.5,
  };
  if (looks.size > 600) looks.clear();
  looks.set(seed, look);
  return look;
}
