// How far the dancers have charged the coming Drop. Pure: no room, no clock of its own, so the tests can dance through an evening in a millisecond.
// The browser says how well a jump hit the beat. A liar wins a few bulbs for everybody and nothing for himself, so only what cannot be true is refused.
import { grade, timeOf } from '../../shared/beat.js';
import { BPM } from '../../shared/drop.js';

const ALONE = 34;                        // perfect jumps with which one person fills the ring: about a minute of dancing
const TOGETHER = 0.85;                   // below 1: with more people everybody has a little less to do
const STILL_DANCING = 12000;             // ms after a good jump in which somebody counts as a dancer
export const WINDOW = 1500;              // ms a beat may lie away from now: a slow line, no more
const DANCED = new Set(['groove', 'thin', 'heart']);

export class Charge {
  constructor() { this.value = 0; this.last = new Map(); }

  /** How many people have hit a beat lately. */
  dancers(now) {
    let n = 0;
    for (const d of this.last.values()) if (now - d.at < STILL_DANCING) n++;
    return n;
  }

  /**
   * One jump. Returns what it added, or a sentence that says why it does not count.
   * beat counts from EPOCH, off is how many ms the jump missed it, onFloor what the server knows about the place, part from evening().
   */
  jump({ id, beat, off, now, onFloor, part }) {
    if (!onFloor) return 'Only jumps on the lit floor count.';
    if (!DANCED.has(part)) return 'The ring rests until everybody is down again.';
    if (Math.abs(now - timeOf(beat, BPM)) > WINDOW) return 'That jump did not arrive in time. Try the next beat.';
    const before = this.last.get(id);
    if (before && beat <= before.beat) return 'That beat has been counted.';
    const { worth } = grade(off);
    if (worth === 0) return 'That was off the beat.';
    this.last.set(id, { beat, at: now });
    const n = Math.max(1, this.dancers(now)), was = this.value;
    this.value = Math.min(1, was + worth / (ALONE * n ** TOGETHER));
    return this.value - was;
  }

  /** What the Drop gets. The last bulb is not a matter of rounding. */
  power() { return this.value > 0.995 ? 1 : Math.round(this.value * 100) / 100; }
  /** The Drop has happened: the ring is empty again. Which beats were counted stays known. */
  spend() { this.value = 0; }
  forget(id) { this.last.delete(id); }
}
