// Who somebody without a name is: a silhouette and warm colours, drawn from one number, so every screen sees the same person. The grey coat with a cap belongs to
// the Collectors alone, therefore no colour in here is grey; a hat or a bag has only about one in three.
import { WEAR } from './bodies.js';
import { hash } from '../../../../shared/rng.js';

/** A number from 0 to 1 that is the same in every browser. */
export const chance = (...of) => (hash(...of) >>> 0) / 4294967296;
const pick = (list, k) => list[Math.floor(k * list.length)];

export const COATS = ['#c9573c', '#e2b064', '#9c3f55', '#dd9430', '#4f8a62', '#2f7f83', '#c06a24', '#b64a73', '#e6cfa2', '#d97a5a', '#3f66a0', '#7a4f94'];
const OTHER = 4;                              // so many further on in the list is a coat of another colour, for two who belong together
export const TROUSERS = ['#2c2b48', '#5b3a2e', '#33466b', '#7a4f3a', '#e0cba4', '#4a2f4f', '#2f5550'];
const SKINS = ['#fbe3d2', '#f6d0b1', '#eab98f', '#dba476', '#c68a5c', '#a86f45', '#8b5636', '#5e3a29'];
const HAIRS = ['#17131c', '#2b1d18', '#6f4326', '#a33a22', '#d8a860', '#efe0bd', '#94572c', '#5a2338'];
export const ACCENTS = ['#ffd27a', '#ff7a3d', '#38d6c4', '#d9483b', '#f5ecdd', '#8a4a2c', '#ff7f9c', '#2f6f73'];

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
/** The LOOK of a number: { outline, coat, wear, tall, wide, paint: [skin, trousers, hair, accent], stride }. paint: hex -> number, see bodies.js. beside: the number of somebody they are with. */
export function lookOf(seed, paint, only = null, beside = null) {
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
  const coat = beside === null ? pick(COATS, k(6)) : COATS[(COATS.indexOf(pick(COATS, chance(beside, 6, 'look'))) + OTHER) % COATS.length], accents = ACCENTS.filter(c => c !== coat);
  look = {
    outline, coat, wear: bits, tall: tall[0] + (tall[1] - tall[0]) * k(7), wide: wide[0] + (wide[1] - wide[0]) * k(8),
    paint: [pick(SKINS, k(9)), pick(TROUSERS, k(10)), pick(HAIRS, k(11)), pick(accents, k(12))].map(paint), accent: pick(accents, k(12)), pitch: small ? 1.45 : 0.78 + k(13) * 0.5,
  };
  if (looks.size > 600) looks.clear();
  looks.set(seed, look);
  return look;
}
