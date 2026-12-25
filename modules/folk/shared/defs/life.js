// Pigeons, cats, moths and passers-by, for the city and for the shelf of every builder. Owner: W19.4.
// Worlds are saved with the names of these things and of their settings: never change one.
import { PROP } from '../ids.js';

/** Coats of cats: the colour that is mixed into the drawing of the fur. The names are saved. */
export const COATS = { ink: '#3a3648', ginger: '#d8935f', ash: '#a9a4b4', cream: '#f3e6cf', brown: '#8a6248' };
const COAT_NAMES = [['ink', 'Ink'], ['ginger', 'Ginger'], ['ash', 'Ash'], ['cream', 'Cream'], ['brown', 'Brown']].map(([value, label]) => ({ value, label }));

/** State of the room in the city: the ways of the passers-by, { doors: [[x, y, z, yaw]], ways: [{ p: [[x, y, z], ...] }] }. A way begins and ends at a door. */
export const WAYS = 'folk.ways';
/** The same for people who stay somewhere: { busker | queue | bowl | game | stop0 .. stop3: [[x, y, z], ...] }, from a door to the place. */
export const VISITS = 'folk.visits';
/** Who jumps off the terrace, and when: { n: their number, at: the moment, from: when the one before them jumped }, server time in ms. */
export const CUE = 'folk.cue';
/** For two degrees of a crowd on the terrace: since when there is one (ms), or since when there is none any more (the same, less than 0). 0: there was none. */
export const FULL = 'folk.full';
/** Browser to server: somebody has arrived on the terrace and can see it now. {} -> {} */
export const LOOKS = 'folk.looks';

/** Where the ring line stops, in degrees around the Glass: STOPS of modules/hub/shared/tram.js, which a module may not import. A test compares the two. */
export const TRAM = [{ deg: 22 }, { deg: 112 }, { deg: 202 }, { deg: 292 }];
export const GRAIN_MS = 24000;                // how long a handful lies there
export const FLOCK = [3, 24], REACH = [2, 12], SWARM = [2, 16], CROWD = [1, 10], STREET = [8, 60];       // least and most of every setting

export const PROPS = [
  {
    id: PROP.pigeons, title: 'Pigeons', category: 'Nature', tags: ['bird', 'animal', 'flock', 'crumbs', 'city', 'life'], size: [0.5, 0.12, 0.5], colliders: 'none', still: true,
    data: { count: 9, reach: 4 }, schema: { count: `int:${FLOCK.join('..')}`, reach: `num:${REACH.join('..')}` },
    fields: [{ key: 'count', label: 'How many', type: 'number', min: FLOCK[0], max: FLOCK[1] }, { key: 'reach', label: 'How far they stroll, in metres', type: 'number', min: REACH[0], max: REACH[1] }],
  },
  {
    id: PROP.cat, title: 'Cat with a cushion', category: 'Nature', tags: ['animal', 'pet', 'kitten', 'cushion', 'life'], size: [0.7, 0.2, 0.7], colliders: 'none', still: true,
    data: { coat: 'ginger', cushion: '#a8325a', reach: 6 }, schema: { coat: Object.keys(COATS), cushion: 'color', reach: `num:${REACH.join('..')}` },
    fields: [{ key: 'coat', label: 'Coat', type: 'choice', options: COAT_NAMES }, { key: 'cushion', label: 'Cushion', type: 'color' }, { key: 'reach', label: 'How far it strolls, in metres', type: 'number', min: REACH[0], max: REACH[1] }],
  },
  {
    id: PROP.moths, title: 'Moths', category: 'Nature', tags: ['insect', 'lamp', 'night', 'animal', 'life'], size: [0.24, 0.3, 0.24], colliders: 'none', still: true,
    data: { count: 6, color: '#ffe2b0' }, schema: { count: `int:${SWARM.join('..')}`, color: 'color' },
    fields: [{ key: 'count', label: 'How many', type: 'number', min: SWARM[0], max: SWARM[1] }, { key: 'color', label: 'Colour of their wings', type: 'color' }],
  },
  {
    id: PROP.passers, title: 'Passers-by', category: 'Street', tags: ['people', 'crowd', 'walk', 'city', 'life'], size: [0.8, 0.05, 0.8], colliders: 'none', still: true,
    data: { count: 4, length: 24 }, schema: { count: `int:${CROWD.join('..')}`, length: `num:${STREET.join('..')}` },
    fields: [{ key: 'count', label: 'How many', type: 'number', min: CROWD[0], max: CROWD[1] }, { key: 'length', label: 'How far they walk, in metres', type: 'number', min: STREET[0], max: STREET[1] }],
  },
  {
    id: PROP.grain, title: 'Grain box', category: 'Nature', tags: ['pigeon', 'bird', 'feed', 'life'], size: [0.62, 0.95, 0.5], use: 'Throw some grain', range: 3,
    data: { thrown: 0 }, schema: { thrown: 'num:0..100000000000000' },          // server time of the last handful
  },
  // Juno tells about it, so it lies before her. Nothing for the shelf: a crack somebody may put anywhere is only a crack.
  { id: PROP.crack, title: 'Crack with a label', category: 'Street', tags: ['ida', 'label'], size: [0.7, 0.03, 1.76], colliders: 'none', hidden: true, data: {}, schema: {} },
];

export const HELP = [
  {
    id: 'folk:life', title: 'Small life in the streets', group: 'The city',
    body: `**Pigeons** stay on the ground for whoever walks and go up when somebody runs. A handful from the grain box brings them back.

**Cats** run from hurry. Come slowly, and one will let you stroke it with [[interact.use]].

**Passers-by** have no names over their heads. They live here, somewhere behind the doors. Go up to one and press [[interact.use]]: most of them know something useful about the place, and some of them show you where it is. They make room when you come, and when many visitors are about there are fewer of them.

Some of them spend the evening next door: at the machines of The Tuppenny, at the edge of the yard of The Chutes, and above the Pit of The Breakers. A machine where one of them plays is yours as soon as you walk up to it.

All of it can live in your own world, too: look for *Pigeons*, *Cat with a cushion*, *Moths*, *Passers-by* and *Grain box* among the things to place.

- Moths circle the nearest lamp within four metres. Without one they circle their jar.
- Passers-by walk away from their brass plate in the direction it points, and keep to the ground they find there.`,
  },
];
