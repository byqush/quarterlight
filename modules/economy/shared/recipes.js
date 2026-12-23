// W11.3: what the workbench can make, and what comes out again when something is taken apart. The same on both sides.
//
// Two rules keep the bench honest, and the test walks through all of it to make sure:
//   1. every thing has at most one recipe, and no recipe needs, directly or by a detour, what it makes;
//   2. taking a toy apart gives back at most half of what went into it, rounded down.
// So whatever somebody makes and takes apart in turn, it only ever gets less.

const id = name => `economy:${name}`;
/** recipe('rocket', 2, { spring: 1 }, 'words') makes two rockets out of one spring. */
const recipe = (name, qty, parts, hint, group) => ({ id: name, group, hint, makes: { item: id(name), qty }, from: Object.entries(parts).map(([part, n]) => ({ item: id(part), qty: n })) });

export const GROUPS = [
  { id: 'toys', title: 'Toys' },
  { id: 'parts', title: 'Better parts' },
  { id: 'artifacts', title: 'Artifacts' },
];

const TOYS = [
  recipe('sparkler', 3, { 'copper-wire': 2, 'marquee-bulb': 1 }, 'Straighten the wire. Grind the bulb. Do not breathe in.', 'toys'),
  recipe('popper', 2, { spring: 1, velvet: 1 }, 'The velvet becomes the confetti. The spring becomes the surprise.', 'toys'),
  recipe('bubble-tin', 2, { 'glass-tube': 1, 'copper-wire': 1, spring: 1 }, 'The ring has to be round. Everything else is soap.', 'toys'),
  recipe('rocket', 2, { 'copper-wire': 2, spring: 1, 'glass-tube': 1 }, 'Pointed end up. It says so on the other end.', 'toys'),
  recipe('smoke-tin', 2, { velvet: 1, 'glass-tube': 1 }, 'Leave the lid open a finger wide, or it is only a tin.', 'toys'),
  recipe('sky-lantern', 2, { 'marquee-bulb': 2, velvet: 1 }, 'Lighter than it looks, once it is lit.', 'toys'),
  recipe('chrysanthemum', 2, { rocket: 2, 'neon-flask': 1, 'marquee-bulb': 2 }, 'Two rockets that agreed on something bigger.', 'toys'),
  recipe('pocket-horn', 1, { 'brass-gear': 3, relay: 1, velvet: 1 }, 'The velvet is for the neighbours. It does not help.', 'toys'),
];

const PARTS = [
  recipe('spring', 3, { 'copper-wire': 3 }, 'Around a pencil, eleven times.', 'parts'),
  recipe('marquee-bulb', 2, { 'glass-tube': 1, 'copper-wire': 1 }, 'Blow, twist, and think of a name to light.', 'parts'),
  recipe('brass-gear', 1, { 'copper-wire': 1, spring: 1 }, 'Twenty-four teeth. Count them twice.', 'parts'),
  recipe('relay', 1, { 'copper-wire': 2, spring: 1 }, 'When it clicks, it is done.', 'parts'),
  recipe('neon-flask', 1, { 'glass-tube': 2, 'marquee-bulb': 1 }, 'Fill slowly. Compliment it.', 'parts'),
  recipe('prism', 1, { 'glass-tube': 4, 'brass-gear': 1 }, 'Three sides, all of them right.', 'parts'),
  recipe('blank-coin', 1, { 'brass-gear': 6, relay: 2, velvet: 1 }, 'Six gears of brass, melted flat and polished until nothing is on it.', 'parts'),
];

const ARTIFACTS = [
  recipe('twice-struck-coin', 1, { 'blank-coin': 2, prism: 2, relay: 6, 'brass-gear': 6 }, 'Strike it. Turn it over. Strike it again, as hard.', 'artifacts'),
  recipe('lamplighters-match', 1, { 'marquee-bulb': 24, 'neon-flask': 6, prism: 3, 'copper-wire': 12, velvet: 4 }, 'Twenty-four lamps in one match. It remembers all of them.', 'artifacts'),
  // The long, hard goal: a lamp for every day of the year, and two artifacts that are gone afterwards.
  recipe('second-dawn', 1, { 'marquee-bulb': 365, prism: 40, 'neon-flask': 30, 'blank-coin': 24, 'sky-lantern': 40, chrysanthemum: 12, 'lamplighters-match': 1, 'twice-struck-coin': 1 },
    'A bulb for every day of the year. The coin decides which side is morning. The match does the rest.', 'artifacts'),
];

export const RECIPES = [...TOYS, ...PARTS, ...ARTIFACTS];

const byId = new Map(RECIPES.map(r => [r.id, r])), byItem = new Map(RECIPES.map(r => [r.makes.item, r]));
export const recipeById = name => byId.get(name) ?? null;
/** How a thing is made, or null when the bench does not know it. */
export const recipeOf = itemId => byItem.get(itemId) ?? null;

export const MOST_AT_ONCE = 20;                  // times a recipe can be made with one press
export const BENCH_REACH = 5;                    // metres between a person and the middle of a bench
export const BENCH = 'economy:bench';

/** How often a recipe can be made with what somebody has. count: item id -> pieces. left: how many of an artifact can still be made. */
export function timesPossible(r, count, left = Infinity) {
  let times = r.group === 'artifacts' ? 1 : MOST_AT_ONCE;
  for (const { item, qty } of r.from) times = Math.min(times, Math.floor(count(item) / qty));
  return Math.min(times, left);
}

/** What taking so many pieces apart gives back: [{ item, qty }], empty when nothing can be saved. Null for what cannot be taken apart. */
export function saved(itemId, pieces) {
  const r = recipeOf(itemId);
  if (r?.group !== 'toys') return null;
  return r.from.map(({ item, qty }) => ({ item, qty: Math.floor(qty * pieces / r.makes.qty / 2) })).filter(p => p.qty > 0);
}

/** The smallest number of pieces that is worth taking apart. */
export function fewestToSave(itemId) {
  const r = recipeOf(itemId);
  return r?.group === 'toys' ? Math.min(...r.from.map(({ qty }) => Math.ceil(2 * r.makes.qty / qty))) : null;
}
