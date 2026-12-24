// Small machines that follow you, and the lost things they find. Owner: W19.3. The ids of the kinds are saved: never change one.
import { PET_SLOT, PROP } from '../ids.js';

/** kind -> title, one sentence, the name it answers to until it gets a better one, price in coins and in brass bolts. The first one is a gift of Wren Tully, whichever it is. */
export const PETS = {
  mutt: { title: 'Tin mutt', name: 'Rivet', blurb: 'Wound up once, long ago. Nobody has found the key, or the need.', coins: 240, bolts: 6 },
  moth: { title: 'Lamp moth', name: 'Flicker', blurb: 'Carries its own lamp, so that it always has one to circle.', coins: 240, bolts: 6 },
  kettle: { title: 'Kettle cat', name: 'Simmer', blurb: 'Purrs at 96 degrees. Whistles at strangers it likes.', coins: 240, bolts: 6 },
  radio: { title: 'Walking radio', name: 'Static', blurb: 'Two legs, one station. Taps its foot when there is music.', coins: 320, bolts: 8 },
  crab: { title: 'Till crab', name: 'Change', blurb: 'Was a cash drawer. Walks sideways out of habit, gives everything back.', coins: 320, bolts: 8 },
  kite: { title: 'Paper kite', name: 'Detour', blurb: 'Folded from an old map. Always knows where up is.', coins: 320, bolts: 8 },
};
export const petItem = kind => `folk:pet-${kind}`;
export const kindOf = item => (item?.startsWith('folk:pet-') ? item.slice(9) : null);
export const NAME_MOST = 16;

/** Things people of the city have lost. note: one sentence, written on or about it. owner: a person of people.js, who is glad to have it back. */
export const LOST = [
  { id: 'folk:lost-bulb', title: 'Burnt-out bulb', owner: 'odile', color: '#d8c9a8', note: 'Burned for eleven years over the tram stop; somebody climbed up for it the night it stopped.' },
  { id: 'folk:lost-weed', title: 'Pressed dandelion', owner: 'juno', color: '#e8c64a', note: 'Between two pages of a price list: a flower that nobody planted.' },
  { id: 'folk:lost-ticket', title: 'Unused ticket', owner: 'osric', color: '#d9a06a', note: 'One way, window seat, paid in full and never punched.' },
  { id: 'folk:lost-whistle', title: 'Ferry whistle', owner: 'lull', color: '#c99a45', note: 'Scratched into the brass: "two long means I am coming back".' },
  { id: 'folk:lost-hand', title: 'Minute hand', owner: 'ansel', color: '#5b6070', note: 'Filed a hair too short, for a customer who hated saying goodbye.' },
  { id: 'folk:lost-drawing', title: 'Crayon drawing', owner: 'imani', color: '#f5ecdd', note: 'A tall nurse, a small bed, an enormous moon, and a thumbprint for a signature.' },
  { id: 'folk:lost-ring', title: 'Pigeon ring', owner: 'pell', color: '#c9804a', note: 'Stamped with a 1, and the clasp was opened gently, by hand.' },
  { id: 'folk:lost-spoon', title: 'Bent spoon', owner: 'tam', color: '#a9b0bd', note: 'Bent by a customer who begged for the recipe and was given the spoon.' },
  { id: 'folk:lost-token', title: 'Scratched token', owner: 'dot', color: '#ffc24d', note: 'One side says BEST OF THREE?, the other, in a different hand, BEST OF FIVE.' },
  { id: 'folk:lost-headline', title: 'Unprinted headline', owner: 'fitch', color: '#e9e3d3', note: 'GOOD NEWS, it says, and below it the whole page is empty, ready for when it comes.' },
  { id: 'folk:lost-peg', title: 'Tuning peg', owner: 'teodor', color: '#6b3a28', note: 'Worn smooth on one side by a thumb that was never quite satisfied.' },
  { id: 'folk:lost-brush', title: 'Brush with three hairs', owner: 'gus', color: '#ff7a3d', note: 'Its last letter was the N in OPEN, and it was put down for good.' },
];
export const lostOf = id => LOST.find(l => l.id === id) ?? null;
export const FINDS_A_DAY = 5;
export const FIND_REACH = 3.2;                // metres from which a lost thing can be picked up
export const BENCH_REACH = 6;                 // metres from the bench within which Wren hands something over

export const ITEMS = [
  ...Object.entries(PETS).map(([kind, p]) => ({
    id: petItem(kind), title: p.title, blurb: p.blurb, kind: 'pet', slot: PET_SLOT, rarity: 'rare', stack: 1, tradable: false, data: { kind },
  })),
  ...LOST.map(l => ({ id: l.id, title: l.title, blurb: l.note, kind: 'keepsake', rarity: 'uncommon', stack: 1, tradable: false, color: l.color, data: { owner: l.owner } })),
];

export const PROPS = [
  {
    id: PROP.bench, title: 'Bench of small machines', category: 'Overglass', hidden: true, size: [2.2, 2.35, 0.9], use: 'Meet the small machines', range: 3,
    colliders: [{ c: [0, 0.45, 0], h: [1.05, 0.45, 0.36] }], light: { rgb: [13, 10, 6], at: [0, 1.7, 0.3] },
  },
];

export const HELP = [
  {
    id: 'folk:pets', title: 'Small machines that follow you', group: 'The city',
    body: `Wren Tully, the mechanic, has a bench of small machines in Overglass. The first one is a gift. The others cost coins, or brass bolts from the meters of the Collectors.

- Your companion goes through every door with you, and everybody sees it with its name. It steps aside while you ride, fight or fly fast, and is back when you stand on your feet.
- Look down at one and press [[interact.use]] to stroke it. You can stroke those of other people, too.
- When you walk about, it sometimes stops and pulls you to a thing somebody in the city has lost. It finds up to ${FINDS_A_DAY} a day.
- Keep what you find, or talk to its owner and give it back.
- At the bench you can give it another name, send it home, or let another one come along. In your bag you can do the last two anywhere.`,
  },
];
