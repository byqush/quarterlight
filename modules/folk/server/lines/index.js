// Everything the people of the city can say, and how a line is filled in. The texts lie in north.js and south.js, one record per person:
//
//   first   three ways to introduce themselves; a player hears one of them, once
//   greet   five greetings: two for anybody, one from "Knows your name" on, one for friends, one for whoever was away for days (GREET says which).
//           The second is about Ida: one small thing she did for this person. Nobody says where she is, or that it is sad. (Tam, Dot and Pell tell it to friends.)
//   talk    six pieces of small talk: [what they say, what the player can answer, what they say to that]
//   friend  three things only a friend is told          close   one thing only a close friend is told
//   pals    what they say about the two they stop for    grey    two about the Collectors, true at any time
//   gift    ask (it is offered), liked, plain (it is given), none (the player has nothing to give)
//   given   the player has promised a favour             done    later on, about any favour that has no line of its own; {what} is its title
//   recall  the greeting after something happened: one line per favour, gift ({what} is the thing), brought ({what} is what was carried to them)
//   take    what they say when something is brought: by favour, or other
//   bye     two goodbyes
//
// {name} is the player who listens. No line may be longer than MOST letters, whatever is filled in: test/talk.test.js measures all of them.
import { NORTH } from './north.js';
import { SOUTH } from './south.js';

export const MOST = 160;
export const LINES = { ...NORTH, ...SOUTH };

/** Which greeting is for whom: least friendship, and least days since the last talk. */
export const GREET = [{ from: 0, days: 0 }, { from: 0, days: 0 }, { from: 10, days: 0 }, { from: 35, days: 0 }, { from: 10, days: 3 }];

/** For somebody whom another squad has added and who brought few lines of their own. */
export const PLAIN = { greet: ['Good evening. It is always evening.'], bye: ['Until later.'], done: '{name}. "{what}" is done, and I have not forgotten who did it.', other: 'For me? Put it there. Thank you.' };

/** What is carried in a favour, as people call it later. */
export const CARRIED = { 'folk:juno-bouquet': 'bouquet', 'folk:fitch-round': 'paper', 'folk:imani-tea': 'tea', 'folk:tam-soup': 'soup' };
export const PARCEL = 'parcel';

/** Things people are glad about beside their `likes`: the city sells no maps and no soup, but it sells what makes these fourteen think of them. */
export const FOND = {
  juno: ['chrysanthemum', 'bulb'], osric: ['periscope', 'loupe', 'rocket', 'glass'], lull: ['boat', 'canal'], imani: ['slipper', 'velvet', 'scarf'],
  pell: ['pigeon', 'wing', 'wire'], tam: ['pot', 'tin'], teodor: ['spring', 'horn', 'bell', 'radio', 'tape', 'jukebox'],
};
/** What a friend knows about somebody's taste. */
export const TASTE = {
  odile: 'anything that glows', juno: 'bulbs, and whatever opens like a flower', osric: 'things to look through, things that travel', lull: 'tickets and boats', ansel: 'gears, relays and clockwork',
  imani: 'soft, warm things', pell: 'wire for nests, and anything with wings', coco: 'things to wear, and dye', tam: 'pots and tins', dot: 'tickets and coins', fitch: 'anything made of paper',
  teodor: 'springs, horns and bells', gus: 'paint, brushes and signs', wren: 'gears, bolts and parts',
};

/** Fills in {name} and {what}. The values are put in as they are and never read again as a pattern. */
export const fill = (text, values) => text.replace(/\{(name|what)\}/g, (all, key) => values[key] ?? '');

/** The name of a thing in the middle of a sentence: "The Twice-Struck Coin" -> "Twice-Struck Coin", "Copper wire" -> "copper wire". */
export function inside(title) {
  const t = title.replace(/^The /, '');
  return /^\S+ .*[A-Z]/.test(t) || /^[A-Z][a-z]*-[A-Z]/.test(t) ? t : t[0].toLowerCase() + t.slice(1);
}

/** Cuts a text at the end of a sentence, or else at a word. */
export function cut(text, most = MOST) {
  if (text.length <= most) return text;
  const short = text.slice(0, most), end = Math.max(short.lastIndexOf('. '), short.lastIndexOf('! '), short.lastIndexOf('? '));
  return end > most / 3 ? short.slice(0, end + 1) : `${short.slice(0, short.lastIndexOf(' ', most - 2)).replace(/[,;:. ]+$/, '')}.`;
}
