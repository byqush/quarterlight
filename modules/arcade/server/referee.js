// Believes nothing: plays every run again from its keys and looks at the clock. Frozen: ask the lead.
//
// A score is never sent by a browser. A browser says which keys were held from which step on, while the game is going on, and this tape decides what that is
// worth. Nobody can be ahead of the clock, so a run cannot be worked out in advance and sent in at once. Whoever slows the game down by more than PAUSE_MS
// may play on, but the run does not count. A page that was out of sight stood still, which is no slowness: that time is only added up in `waited`, and
// cabinets.js ends the run when it was more than REST_MS. It is known by its silence and by going on where it stopped, and it is given RESTS times: a page
// that says nothing for two seconds and has played more than one of them was slow, and from rest to rest nobody gets through a run in slow motion.
import { HZ } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';

const EARLY_MS = 400;                                // how far a browser may be ahead: clocks and lines are never exact
export const PAUSE_MS = 15000;                       // how much slower than the clock a run may be altogether, the count at its beginning included
export const REST_MS = 120000;                     // how long a run may stand still altogether
const STILL_MS = 2000;                               // a browser that plays says something five times a second: after such a silence it was not playing
const MOVED = HZ, RESTS = 8;                         // the most steps in its first word after that, twelve are usual, and how many such rests a run has
const MOST_STEPS = 10 * HZ;                          // steps in one message, so that no message costs more than a few milliseconds

export class Referee {
  constructor(game, seed, opts, now) {
    this.tape = new Tape(game, seed, opts);
    this.since = now;                                // server ms at which frame 0 could be played at the earliest
    this.behind = 0;                                 // ms this run has lost against the clock at most, the standing still not included
    this.waited = 0; this.rests = 0;                 // ms it has stood still, and how often
    this.lag = 0; this.heard = now;                  // ms it was behind the clock when it was heard last, and when that was
  }
  get state() { return this.tape.state; }
  get over() { return this.tape.over; }
  /** Whether this run may stand on a table. */
  get counts() { return this.behind <= PAUSE_MS; }
  /** The last frame that can have been played by now. */
  latest(now) { return Math.max(0, Math.floor((now - this.since + EARLY_MS) * HZ / 1000)); }

  /**
   * One side says: up to frame `upto` these were all my keys, [[frame, keys], ...]. Winds the tape on and answers null, or a word why not: 'early', 'late', 'long', 'keys'.
   * Only for runs of one player: with two, each entry goes through tape.push and the server winds the tape by its own clock.
   */
  take(now, upto, keys, side = 0) {
    const { tape } = this;
    if (tape.over) return null;                      // whatever still comes in was sent before the browser knew
    if (!Number.isInteger(upto) || upto < tape.frame) return 'late';
    if (upto > this.latest(now)) return 'early';
    if (upto - tape.frame > MOST_STEPS) return 'long';
    let last = tape.frame;
    for (const [frame] of keys) { if (!(frame >= last && frame <= upto)) return 'keys'; last = frame + 1; }       // one change in a step, more nobody can make
    for (const [frame, held] of keys) if (!tape.push(side, frame, held)) return 'keys';
    const before = tape.frame;
    tape.advance(upto);
    const lag = now - this.since - tape.frame * 1000 / HZ;
    if (now - this.heard > STILL_MS && tape.frame - before <= MOVED && this.rests < RESTS) { this.rests++; this.waited += Math.max(0, lag - this.lag); }
    this.lag = lag; this.heard = now;
    this.behind = Math.max(this.behind, lag - this.waited);
    return null;
  }
}
