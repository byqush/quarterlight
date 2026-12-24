// Instruments for builders, and in Overglass the suitcase band and the door of the Float. Owner: W17.5.
//   make/play.js   steps of a sequencer, struck note blocks      make/wired.js   both as gadgets of the no-code logic      make/street.js   the city
// The music itself needs no messages: which step sounds is a function of the server clock (stepAt in shared/defs/make.js).
import { instruments } from './make/play.js';
import { wire } from './make/wired.js';
import { street } from './make/street.js';

export function create({ k }) {
  const hands = instruments(k);
  street(k);
  return { start() { wire(k, hands); } };
}
