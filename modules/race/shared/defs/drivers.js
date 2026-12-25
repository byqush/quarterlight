// The drivers of the house: five people of the city who fill the grid of the two house tracks when few people stand on it. Who they are, what they drive, how they drive and what
// they say. How that becomes a cart on the road: server/control/drivers.js. How one sees them: client/drive/crew.js. Owner: f-drivers.
//
// They are no players: they have no account, stand in no table, pay nobody and are paid by nobody. Their ids begin with HOUSE, which no id of a player does.

import { RULES } from '../ids.js';

export const HOUSE = 'house:';

/**
 * hoot: what their horn is called. strong: who of them is the quick one of an evening, from little to much. temper, read by server/control/drivers.js:
 * lifts: false = never a foot off the pedal, the wall does the braking. gives: true = makes room for whoever comes from behind. sleeps: [from, to] seconds after GO, or null.
 * wild: a drift in every bend. minds: how surely they see a coin or a bob coming, 0..1. knows: from this skill of shared/pilot.js on (the good line begins at 0.8).
 * says: grid = before GO, go = after it, pass = got past a person, passed = the other way round, bump = touched a person, wall, back = was put back onto the road, first and end = at the finish.
 */
export const DRIVERS = [
  {
    id: 'merrin', hoot: 'Merrin’s klaxon', name: 'Merrin Slate', trade: 'Roofer', color: '#d9483b', strong: 0.62,
    temper: { lifts: false, gives: false, sleeps: null, wild: false, minds: 0.35, knows: 0 },
    cart: { body: 'bumper', paint: '#b5342e', trim: '#f5ecdd', glow: '#ff7a3d', trail: 'none', horn: 'merrin', number: 99 },
    look: {
      kind: 'human', build: 'strong', height: 1.02, skin: '#c68a5c', face: { eyes: 'sharp', eyeColor: '#3f6b4a', brows: 'thick', mouth: 'grin', marks: 'stripe', beard: 'none' },
      hair: { style: 'ponytail', color: '#a33a22' }, top: { style: 'tank', color: '#f5ecdd', color2: '#d9483b' }, bottom: { style: 'cargo', color: '#4b3b52', color2: '#ffd27a' },
      shoes: { style: 'boots', color: '#4a2c2a', color2: '#f5ecdd' }, outer: { style: 'none' }, hat: { style: 'hard', color: '#ffd27a', color2: '#d9483b' }, glasses: { style: 'none' },
    },
    says: {
      grid: ['Brakes? I gave mine away.', 'I know one speed.', 'That wall and I have met.'],
      go: ['Hold on to something!'],
      pass: ['Mind the paint!', 'Coming through!', 'Wide load!'],
      passed: ['Go on. I will find you.', 'You lifted. I saw it.'],
      bump: ['That was a hello.', 'Solid. I like it.'],
      wall: ['It was there yesterday, too.', 'Found it.', 'Good wall, that.'],
      back: ['Shorter than a roof.', 'I have fallen off better things.'],
      first: ['Never lifted. Not once.'], end: ['I need a straighter road.', 'Count the walls. I won those.'],
    },
  },
  {
    id: 'tuck', hoot: 'Tuck’s yawn', name: 'Tuck Amory', trade: 'Night porter', color: '#6aa8ff', strong: 0.5,
    temper: { lifts: true, gives: false, sleeps: [1.4, 2.1], wild: false, minds: 0.8, knows: 0 },
    cart: { body: 'tub', paint: '#2c4f86', trim: '#f5ecdd', glow: '#6aa8ff', trail: 'none', horn: 'tuck', number: 40 },
    look: {
      kind: 'human', build: 'round', height: 0.96, skin: '#f6d0b1', face: { eyes: 'sleepy', eyeColor: '#3c6fa8', brows: 'soft', mouth: 'calm', marks: 'none', beard: 'moustache' },
      hair: { style: 'crop', color: '#94572c' }, top: { style: 'shirt', color: '#f5ecdd', color2: '#24344d' }, bottom: { style: 'wide', color: '#24344d', color2: '#ffd27a' },
      shoes: { style: 'loafers', color: '#241f2e', color2: '#f5ecdd' }, outer: { style: 'coat', color: '#24344d', color2: '#ffd27a' }, hat: { style: 'beanie', color: '#6aa8ff', color2: '#f5ecdd' }, glasses: { style: 'none' },
    },
    says: {
      grid: ['Zzz.', 'Zzz. Floor three. Zzz.'],
      go: ['Hm? Is it GO?', 'I was resting my eyes.'],
      pass: ['Good evening.', 'Awake now.'],
      passed: ['Wake me at the finish.', 'Mind the step.'],
      bump: ['Who knocked?', 'Reception is closed.'],
      wall: ['That woke me.', 'Wrong door.', 'Lights out already?'],
      back: ['I dreamt I was flying.'],
      first: ['Did I win? Good night.'], end: ['I would like the key to my room.', 'Same again tomorrow.'],
    },
  },
  {
    id: 'bo', hoot: 'Bo’s sorry', name: 'Bo Larkin', trade: 'Lost property', color: '#ffd27a', strong: 0.28,
    temper: { lifts: true, gives: true, sleeps: null, wild: false, minds: 1, knows: 0 },
    cart: { body: 'snail', paint: '#e8a5b6', trim: '#ffd27a', glow: '#ffd27a', trail: 'none', horn: 'bo', number: 2 },
    look: {
      kind: 'human', build: 'slim', height: 1.04, skin: '#8b5636', face: { eyes: 'round', eyeColor: '#3b2417', brows: 'raised', mouth: 'smile', marks: 'blush', beard: 'none' },
      hair: { style: 'curls', color: '#2b1d18' }, top: { style: 'sweater', color: '#e8a33d', color2: '#f5ecdd' }, bottom: { style: 'jeans', color: '#33466b', color2: '#c98b4a' },
      shoes: { style: 'sneakers', color: '#f5ecdd', color2: '#e8a33d' }, outer: { style: 'scarf', color: '#7a9e7e', color2: '#f5ecdd' }, hat: { style: 'none' }, glasses: { style: 'round', color: '#5b2a3c', color2: '#6aa8ff' },
    },
    says: {
      grid: ['Is this anybody’s place?', 'After you. No, really.', 'Has anybody lost a glove?'],
      go: ['Sorry, was that GO?'],
      pass: ['Sorry! Just passing!', 'Excuse me. Sorry.'],
      passed: ['Oh, well done!', 'There is plenty of room!'],
      bump: ['Sorry! Sorry.', 'My fault! Are you all right?', 'Oh no. Sorry!'],
      wall: ['Sorry, wall.', 'Oh! Were you here first?'],
      back: ['I seem to be lost property.'],
      first: ['Oh. Sorry, everybody.'], end: ['That was lovely. Sorry for the bend.', 'You all drove so nicely.'],
    },
  },
  {
    id: 'sable', hoot: 'Sable’s glass', name: 'Sable Quill', trade: 'Engraver', color: '#8f6bd8', strong: 1,
    temper: { lifts: true, gives: false, sleeps: null, wild: false, minds: 1, knows: 0.8 },
    cart: { body: 'swan', paint: '#241a38', trim: '#ffd27a', glow: '#f5ecdd', trail: 'none', horn: 'sable', number: 11 },
    look: {
      kind: 'human', build: 'slim', height: 1.06, skin: '#5e3a29', face: { eyes: 'lash', eyeColor: '#a8702a', brows: 'thin', mouth: 'calm', marks: 'none', beard: 'none' },
      hair: { style: 'bun', color: '#17131c' }, top: { style: 'long', color: '#1d1a26', color2: '#ffd27a' }, bottom: { style: 'leggings', color: '#1d1a26', color2: '#8f6bd8' },
      shoes: { style: 'boots', color: '#17131c', color2: '#ffd27a' }, outer: { style: 'bomber', color: '#3a2f55', color2: '#ffd27a' }, hat: { style: 'none' }, glasses: { style: 'goggles', color: '#ffd27a', color2: '#8f6bd8' },
    },
    says: {
      grid: ['One line. Drawn once.', 'You leave marks. I read them.'],
      go: [],
      pass: ['Inside. Always inside.', 'Your line was open.'],
      passed: ['Good. Now hold it.', 'Clean. Again.'],
      bump: ['That will need polishing.', 'I had just finished that side.'],
      wall: ['We do not speak of that.', 'The wall moved.', 'I will polish that out.', 'You saw nothing.'],
      back: ['A slip of the hand.'],
      first: ['No corrections.'], end: ['You drove that better than I drew it.', 'I would like to see that again.'],
    },
  },
  {
    id: 'pim', hoot: 'Pim’s entrance', name: 'Pim Okoro', trade: 'Window dresser', color: '#ff4f7b', strong: 0.45,
    temper: { lifts: true, gives: false, sleeps: null, wild: true, minds: 0.7, knows: 0 },
    cart: { body: 'teacup', paint: '#ff4f7b', trim: '#38d6c4', glow: '#ff4f7b', trail: 'scraps', horn: 'pim', number: 77 },
    look: {
      kind: 'human', build: 'medium', height: 0.98, skin: '#6e412b', face: { eyes: 'spark', eyeColor: '#38a89a', brows: 'raised', mouth: 'gap', marks: 'stars', beard: 'none' },
      hair: { style: 'mohawk', color: '#38d6c4' }, top: { style: 'shirt', color: '#ff4f7b', color2: '#ffd27a' }, bottom: { style: 'wide', color: '#f2c94c', color2: '#ff4f7b' },
      shoes: { style: 'platforms', color: '#38d6c4', color2: '#f5ecdd' }, outer: { style: 'vest', color: '#5b2a3c', color2: '#ffd27a' }, hat: { style: 'none' }, glasses: { style: 'stars', color: '#ffd27a', color2: '#ff4f7b' },
    },
    says: {
      grid: ['Is everybody looking?', 'My good side is all of them.', 'Straight on is for trams.'],
      go: ['And we are on!'],
      pass: ['Did you see that?', 'Sideways! Past you!'],
      passed: ['Now you see my back. Also good.', 'Wait, watch this one!'],
      bump: ['Not the sequins!', 'We make a lovely pair.'],
      wall: ['I meant that.', 'Part of the display.'],
      back: ['And again, from the top!'],
      first: ['Flowers to the garage, please.'], end: ['Who won? No matter. Who watched?', 'Ten out of ten. For me.'],
    },
  },
];
const BY = new Map(DRIVERS.map(d => [HOUSE + d.id, d]));
/** The driver with this id ('house:merrin'), or null for everybody else. */
export const driverOf = id => BY.get(id) ?? null;
/** The part somebody has once they have come in ahead of this driver for the first time. */
export const partFor = d => `horn:${d.id}`;

export const DRIVER_HELP = [{
  id: 'race:drivers', title: 'The drivers of the house', group: 'Playing',
  body: `When fewer than ${RULES.full} people stand on the grid of Small Change or The Unwinding Mile, people of the city fill it up. They wear a plate with their trade under the name:\n\n`
    + `${DRIVERS.map(d => `- **${d.name}**, ${d.trade.toLowerCase()}`).join('\n')}\n\n`
    + 'They drive the same carts as everybody, and none of them gets more speed than you can. They drive about as fast as you did the last times: one a little slower, one about the same, one a little faster. Only in your very first race here does the last of them wait for you. You can bump them, and you can sit in their wake.\n\n'
    + 'A person who joins takes the place of one of them, up to the last second before GO. They do not count as people: there are no coins for beating them, and they stand in no table. '
    + 'But come in ahead of one of them for the first time, with any medal, and the horn of that cart is yours. The page of the best times shows whose you have.\n\n'
    + 'You would rather be alone with your ghost? Start the race yourself, and on the grid choose "Send the drivers home", or press [[race.alone]]. That stays so until you ask them back the same way.',
}];
