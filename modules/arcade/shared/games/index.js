// The eight games of the hall, in the order in which they stand there. Frozen: ask the lead.
//
// A game: { id, title, color, color2, line, controls, players, mode, longest, ida, start(seed, opts), step(s, keys, keys2), demo(s, side) }
//   line      the rule in one line. No key is named in it
//   controls  { move: 'x' | 'y' | 'xy', a: 'Drive', b: '...' }: which keys it uses and what they do there. Everything else is dead. hold: true when a is
//             held, not pressed: then the press that begins the run counts in it already
//   players   2: a friend can step in. mode 'versus' or 'together'. opts.players says how many there are; alone the game plays the other side itself
//   longest   seconds after which a run is over whatever happens
//   ida       the score of Ida's line. A good player beats it after an evening, nobody by accident
//   demo      the keys of a player who is not there, for a machine that plays by itself. It must not change s
import tram from './tram.js';
import rings from './rings.js';
import coin from './coin.js';
import saucers from './saucers.js';
import lamps from './lamps.js';
import flaps from './flaps.js';
import watch from './watch.js';
import wires from './wires.js';

export const GAMES = [tram, rings, coin, saucers, lamps, flaps, watch, wires];
export const gameOf = id => GAMES.find(g => g.id === id) ?? null;
