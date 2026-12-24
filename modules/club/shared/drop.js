// The evening in the Float as a pure function of server time. The track is 64 bars long at 120 beats a minute, so everything comes round
// every 128 seconds, in every browser and on the server at the same moment. Only the power of a Drop is decided by people. Frozen: ask the lead.
import { EPOCH } from './beat.js';

export const BPM = 120;
export const BEAT_MS = 500, BAR_MS = 2000, FORM = 64;
export const CYCLE_MS = FORM * BAR_MS;

/** First bar of each part. The track club:float is written to this plan. */
export const PLAN = { groove: 0, thin: 32, heart: 40, drop: 48 };
export const HUSH_MS = BEAT_MS;                // the last beat before the Drop is silent: the room holds its breath
export const LANDING_BARS = 2;                 // gravity comes back gently
const LENGTHS = [8, 10, 12, 14];               // bars without weight

/** power 0..1 -> bars in the air. At full power (1) the floor opens as well. */
export const floatBars = power => LENGTHS[Math.min(3, Math.floor(Math.max(0, power) * 3 + 1e-6))];

/**
 * Where the evening stands. power is that of the Drop of this cycle (STATE.drop when its cycle is the same one, otherwise 0).
 *   cycle, bar 0..63, beat 0..255 inside the cycle, phase 0..1 inside the beat
 *   part   'groove' | 'thin' | 'heart' | 'hush' | 'float' | 'landing'       the end of the track after the landing is groove again
 *   k      0..1 through this part, toDrop  ms until the next Drop, dropAt  server time of the Drop of this cycle, landAt  when the landing begins
 */
export function evening(ms, power = 0, out = {}) {
  const since = ms - EPOCH, cycle = Math.floor(since / CYCLE_MS), t = since - cycle * CYCLE_MS;
  const drop = PLAN.drop * BAR_MS, land = drop + floatBars(power) * BAR_MS, down = land + LANDING_BARS * BAR_MS;
  out.cycle = cycle; out.bar = Math.floor(t / BAR_MS); out.beat = Math.floor(t / BEAT_MS); out.phase = t / BEAT_MS - out.beat;
  out.dropAt = EPOCH + cycle * CYCLE_MS + drop; out.landAt = out.dropAt + land - drop;
  out.toDrop = t < drop ? drop - t : drop - t + CYCLE_MS;
  let from = 0, to = PLAN.thin * BAR_MS;
  if (t < to) out.part = 'groove';
  else if (t < PLAN.heart * BAR_MS) { out.part = 'thin'; from = to; to = PLAN.heart * BAR_MS; }
  else if (t < drop - HUSH_MS) { out.part = 'heart'; from = PLAN.heart * BAR_MS; to = drop - HUSH_MS; }
  else if (t < drop) { out.part = 'hush'; from = drop - HUSH_MS; to = drop; }
  else if (t < land) { out.part = 'float'; from = drop; to = land; }
  else if (t < down) { out.part = 'landing'; from = land; to = down; }
  else { out.part = 'groove'; from = down; to = CYCLE_MS; }
  out.k = to > from ? (t - from) / (to - from) : 0;
  return out;
}

/** What gravity does in a part, for Colliders.zone; null = the usual weight. */
export const zoneOf = part => (part === 'float' ? { gravity: 0, mode: 'zero' } : part === 'landing' ? { gravity: 3, drag: 0.9 } : null);
