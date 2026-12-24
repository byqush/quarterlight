// A run for two. The clock of the server counts here, not the messages: its tape follows BEHIND frames after the clock, so that keys from both ends of a slow line
// still arrive before their frame is wound. What comes later than that is moved to the frame the tape has reached, and everybody hears where it really landed.
import { HZ } from '../../shared/sim.js';
import { Tape } from '../../shared/tape.js';

export const BEHIND = 12;                            // frames, a fifth of a second
const AHEAD = 24;                                    // frames a browser may be ahead: clocks are never exact
const KEEP = 6;                                      // a press that comes too late keeps its length up to so many frames

export class Match {
  /** startAt: server ms of frame 0. */
  constructor(game, seed, opts, startAt) {
    this.tape = new Tape(game, seed, opts);
    this.startAt = startAt;
    this.last = [-1, -1];                            // the frame of the newest entry of each side
  }
  get state() { return this.tape.state; }
  get over() { return this.tape.over; }
  /** Nobody can stop the clock in a run for two. */
  get counts() { return true; }
  frameAt(now) { return Math.floor((now - this.startAt) * HZ / 1000); }

  /** One side pressed something, [[frame, keys], ...]. Answers the entries as they stand on the tape now, one for each that came, or null when they are nonsense. */
  take(now, side, keys) {
    const { tape } = this, latest = Math.max(0, this.frameAt(now)) + AHEAD, out = [];
    let before = -1;
    for (const [frame] of keys) { if (frame < before) return null; before = frame; }
    before = -1;
    for (const [frame, held] of keys) {
      const gap = before < 0 ? 1 : Math.max(1, Math.min(KEEP, frame - before));
      const at = Math.max(Math.min(frame, latest), tape.frame, this.last[side] + (this.last[side] < 0 ? 1 : gap));
      if (!tape.push(side, at, held)) return null;
      this.last[side] = at;
      before = frame;
      out.push([side, at, held]);
    }
    return out;
  }

  /** Winds on to where the clock allows. True when the game is over. */
  wind(now) {
    this.tape.advance(this.frameAt(now) - BEHIND);
    return this.tape.over;
  }
}
