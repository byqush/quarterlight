// The start sign and the table of records, what a race pays, how the way of a ghost travels, and what comes after a race. Owner: W14.4.
import { PROP, RULES } from '../ids.js';
import { clock } from '../track.js';
import { DRIVERS } from './drivers.js';

export const CONTROL_PROPS = [
  { id: PROP.board, title: 'Start sign', category: 'Racing', hidden: true, size: [4.6, 4.2, 0.9], colliders: [{ c: [0, 1.95, -0.05], h: [2.2, 1.95, 0.22] }, { c: [0, 0.55, 0.42], h: [0.34, 0.55, 0.26] }], use: 'Race', range: 5, light: { rgb: [13, 9, 5], at: [0, 2.6, 1.2] }, data: { track: 'mile' } },
  { id: PROP.records, title: 'Best times', category: 'Racing', hidden: true, size: [2.6, 3.2, 0.5], colliders: [{ c: [0, 1.6, 0], h: [1.3, 1.6, 0.2] }], use: 'Best times', range: 4, light: { rgb: [3, 8, 7], at: [0, 1.7, 0.9] }, data: { track: 'mile' } },
];

export const MEDALS = ['gold', 'silver', 'bronze'];
export const MEDAL_NAMES = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

/** Coins on the house tracks: for coming in, for everybody one has beaten (up to three), and once in a lifetime for each medal. */
export const PAYS = { finish: { change: 10, mile: 12 }, beaten: 5, most: 3, medal: { gold: 40, silver: 25, bronze: 15 } };
export const payFor = (track, place, count) => (PAYS.finish[track] ?? 0) + Math.max(0, Math.min(PAYS.most, count - place)) * PAYS.beaten;

/** What somebody reads from the other side of the yard: how a track goes, in one line. */
export const LINES = { change: 'Three laps round the yard', mile: 'One mile, down from the tower' };

// ── the way of a ghost ────────────────────────────────────────────────────
export const STEP = 150;                     // ms between two places
export const LONGEST_WAY = 300000 / STEP;    // whoever takes longer than five minutes leaves no ghost
const WIDTH = 7, PLACE = 40, TURN = 32767;   // numbers per place: x y z in 1/40 m, the four of the turn

/** flat [x, y, z, qx, qy, qz, qw, ...] as a short text. */
export function packPath(flat) {
  const ints = new Int16Array(flat.length), bytes = new Uint8Array(ints.buffer);
  for (let i = 0; i < flat.length; i++) ints[i] = Math.max(-TURN, Math.min(TURN, Math.round(flat[i] * (i % WIDTH < 3 ? PLACE : TURN))));
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
export function unpackPath(text) {
  const s = atob(text), bytes = new Uint8Array(s.length - s.length % (WIDTH * 2));
  for (let i = 0; i < bytes.length; i++) bytes[i] = s.charCodeAt(i);
  const ints = new Int16Array(bytes.buffer), flat = new Float32Array(ints.length);
  for (let i = 0; i < flat.length; i++) flat[i] = ints[i] / (i % WIDTH < 3 ? PLACE : TURN);
  return flat;
}

/** A few letters that change when a track is laid differently: an old ghost would drive through walls, and old times would be about another road. */
export function layoutOf(track) {
  let n = 2166136261;
  const add = v => { n = Math.imul(n ^ Math.round(v), 16777619); };
  add(track.laps); add(track.length);
  for (const g of track.gates) { add(g.x); add(g.y); add(g.z); }
  return (n >>> 0).toString(36);
}

// ── after a race ──────────────────────────────────────────────────────────
export const secondsText = ms => `${(Math.abs(ms) / 1000).toFixed(2)} s`;
export const placeText = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** The question before a race is given up. The driver reads it from drive.js, and control.js puts its answer in the same place. leave, next: what the keys are called; next: '' on a phone, where the card has a button for it. */
export const giveUpText = (leave, next) => `Press ${leave} once more to give up this race. ${next ? `Then ${next} starts it again.` : 'Then you can start it again.'}`;

/** Who has waited in somebody's very first race, or '': whoever is not last because of that shall know it. */
export const keptText = d => { const who = DRIVERS.find(o => o.id === d.kept); return who ? `Your first race here, so ${who.name} waited for you.` : ''; };

/** How the time compares with one's own best. d: RESULT of shared/ids.js. Whoever has stopped for Fen is not told that they were slow. */
export function verdict(d) {
  if (d.helped && d.before && d.ms < d.before) return `You stopped for Fen, and were ${secondsText(d.before - d.ms)} faster than ever.`;
  if (d.helped) return d.chute ? 'You stopped for Fen, and she took you down her chute.' : 'You stopped for Fen. Cart 13 runs again.';
  if (!d.before) return keptText(d) || (d.old ? `The road is new. On the old one your best was ${clock(d.old)}.` : 'Your first time on this road.');
  if (d.ms < d.before) return `${secondsText(d.before - d.ms)} faster than you ever were.`;
  return d.ms === d.before ? 'Exactly your best. Twice.' : `${secondsText(d.ms - d.before)} behind your best.`;
}

/** Where most was lost, in one line, or ''. lost: see lostIn in shared/places.js. */
export function lostText(lost) {
  if (!lost) return '';
  if (!lost.where) return lost.than ? '' : 'Nothing lost in any bend.';
  return `Most lost ${lost.where}: ${(lost.ms / 1000).toFixed(1)} s${lost.than ? ` behind ${MEDAL_NAMES[lost.than].toLowerCase()}` : ''}.`;
}

/**
 * The one next thing: { id: 'again' | 'mile' | 'garage', label, text }. medals: those of the track or null.
 * Gold leads on, everything else is worth another try, and the text says how far away the next medal is.
 */
export function nextOf(d, medals) {
  const again = text => ({ id: 'again', label: 'Again', text });
  if (medals && d.medal === 'gold') {
    return d.track === 'change' ? { id: 'mile', label: 'The Mile', text: 'You are quick enough for the big one: The Unwinding Mile.' } : { id: 'garage', label: 'Garage', text: 'Gold. The cart that did it has earned some paint.' };
  }
  const mine = d.before && d.before < d.ms ? d.before : d.ms, next = medals ? [...MEDALS].reverse().find(m => mine > medals[m]) : null;
  if (!d.before) return again('From now on your ghost drives with you: a pale cart, on your best run.');
  if (next) return again(`${mine < d.ms ? 'Your best is ' : ''}${secondsText(mine - medals[next])} ${mine < d.ms ? 'from' : 'to'} ${MEDAL_NAMES[next].toLowerCase()}. Your ghost knows the way.`);
  return again('Your ghost waits on the grid. Leave it behind.');
}

export const CONTROL_HELP = [{
  id: 'race:race', title: 'Racing somebody', group: 'Playing',
  body: 'Go up to an orange sign in the yard of The Chutes, on foot or in a cart, and press [[interact.use]]. Everybody within 60 metres, everybody who sits in a cart there, and your party, also in other worlds, get a card and join with one key. '
    + `They have ${RULES.open / 1000} seconds. [[race.ready]] says that you need no more time: when all have said so, it starts at once. Alone it starts right away, with drivers of the house beside you.\n\n`
    + `Up to ${RULES.most} people race at a time. Once the first one has finished, the others have ${RULES.after / 1000} seconds.\n\n`
    + 'From your second race on, your ghost drives with you: a pale cart, on your best run. Nobody can touch it, and only you see it.\n\n'
    + 'To give up a race, press [[race.leave]] twice. You stand before its start again, and the card that says so takes you back in.\n\n'
    + `Finishing pays ${PAYS.finish.change} coins on Small Change and ${PAYS.finish.mile} on The Unwinding Mile, ${PAYS.beaten} more for each of up to ${PAYS.most} people behind you (drivers of the house do not count), and every medal pays once. The tables beside the signs show the best times.\n\n`
    + 'On a road that somebody has built, the best times of that world are kept, but nothing is paid.',
}];
