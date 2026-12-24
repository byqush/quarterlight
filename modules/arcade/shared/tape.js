// A run as it is played, checked and watched: a game, a seed and the keys. Frozen: ask the lead.
//
// Player, server and everybody who watches hold a tape of the same run and wind it forward. An entry [side, frame, keys] means: from step `frame` on,
// this side holds these keys. Step n leads from frame n to frame n + 1.
import { ALL_KEYS, HZ, copy } from './sim.js';

const MOST_KEYS = 40000;                             // more changes than anybody can make in the longest run

export class Tape {
  /** opts: { players: 1 or 2, ... } is handed to the game and has to be the same everywhere. */
  constructor(game, seed, opts = {}) {
    this.game = game; this.seed = seed >>> 0; this.opts = opts;
    this.state = game.start(this.seed, opts);
    this.frame = 0;
    this.held = [0, 0];
    this.keys = [];                                  // every entry, in the order of the frames
    this.next = 0;                                   // the first entry that is not in force yet
  }
  get over() { return this.state.over; }

  /** Writes one entry. False when it is nonsense or comes too late: the past cannot be changed. */
  push(side, frame, keys) {
    if ((side !== 0 && side !== 1) || !Number.isInteger(frame) || !Number.isInteger(keys) || keys < 0 || keys > ALL_KEYS || frame < this.frame || this.keys.length >= MOST_KEYS) return false;
    let i = this.keys.length;
    while (i > this.next && this.keys[i - 1][1] > frame) i--;
    this.keys.splice(i, 0, [side, frame, keys]);
    return true;
  }

  step() {
    if (this.state.over) return;
    while (this.next < this.keys.length && this.keys[this.next][1] <= this.frame) { const [side, , keys] = this.keys[this.next++]; this.held[side] = keys; }
    this.state.ev.length = 0;
    this.game.step(this.state, this.held[0], this.held[1]);
    this.frame++;
    if (this.frame >= this.game.longest * HZ) this.state.over = true;
  }

  /** Winds forward to a frame, or to the end of the game. onStep(state) runs after every step: its ev says what happened. */
  advance(frame, onStep = null) {
    while (this.frame < frame && !this.state.over) { this.step(); onStep?.(this.state); }
    return this.state;
  }

  /** A second tape that goes its own way from here, to guess what comes next. */
  fork() {
    const t = Object.create(Tape.prototype);
    t.game = this.game; t.seed = this.seed; t.opts = this.opts; t.frame = this.frame; t.next = this.next;
    t.state = copy(this.state); t.held = [...this.held]; t.keys = this.keys.slice();
    return t;
  }
}
