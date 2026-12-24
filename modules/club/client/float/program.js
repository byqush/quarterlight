// The light of the evening as numbers: what every lamp does at a moment. Pure, no three.js and no page, so the tests can watch a whole evening.
//
// Dark between the beats, so that a beat is an event. With `flashes` off nothing jumps: a slow breath takes the place of the beat, and what one
// part of the evening hands to the next is faded by `Soft`, so that no light changes faster than twice a second.
import { BEAT_MS, PLAN } from '../../shared/drop.js';

const BREATH = 8;                        // beats of one slow breath, four seconds
const HEART_FAR = 14;                    // metres the heartbeat reaches over the floor in the end
const OPEN_IN = 2.6, OPEN_OUT = 3.2;     // seconds in which the floor opens and closes

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const breath = beats => Math.sin(Math.PI * (beats / BREATH % 1)) ** 2;
/** Two thumps close together: a heart, once every two beats. */
const thump = b => { const x = b % 2; return Math.exp(-x * 5.5) + (x > 0.36 ? 0.6 * Math.exp(-(x - 0.36) * 5.5) : 0); };

export const newShow = () => ({
  step: 0,                               // number of the pattern on the floor: changes only while pulse is dark (or on the beat)
  pulse: 0,                              // the beat, 0..1
  groove: 0,                             // how much of it the scattered tiles show
  density: 0,                            // share of the tiles that take part
  wave: 0, waveAt: 0,                    // rings that run inwards, and the ring they are at
  heart: 0, heartFar: 0,                 // the heartbeat in the middle and how far it reaches, metres
  rose: 0,                               // 0 teal, 1 rose
  wash: 0,                               // slow light under the people in the air
  shock: -1,                             // seconds since the Drop while its wave runs, otherwise -1
  open: 0,                               // the floor, 1 = gone
  bulbs: 0,                              // share of the ring that burns
  chase: 0,                              // the bulbs run
  beams: 0, up: 0,                       // the spotlights: strength, and 1 = they look up into the air
  tubes: 0,                              // neon along the edges
  stars: 1,                              // how bright the night is behind the glass
  lift: 0,                               // seconds without weight, for everything that rises with the people
});

/**
 * e: evening() of now with the right power. o: { charge, power, flashes, calm, now }.
 */
export function show(e, o, out) {
  const { flashes, calm } = o, beats = e.beat + e.phase, since = (o.now - e.dropAt) / 1000, left = (e.landAt - o.now) / 1000;
  out.step = flashes ? e.beat : Math.floor(beats / BREATH);
  out.pulse = flashes ? Math.exp(-e.phase * 4.2) * (e.beat % 4 === 0 ? 1 : 0.78) : breath(beats) * 0.7;
  out.groove = out.wave = out.heart = out.wash = out.open = out.chase = out.up = out.rose = 0;
  out.density = 0.2; out.waveAt = 0; out.heartFar = 0; out.shock = -1; out.lift = 0; out.stars = 1;
  out.bulbs = o.charge;
  switch (e.part) {
    case 'groove':
      out.groove = 1; out.density = 0.2 + 0.16 * o.charge;
      out.beams = 0.5 + 0.35 * out.pulse; out.tubes = 0.55 + 0.45 * out.pulse;
      out.rose = 0.22;
      break;
    case 'thin':
      out.groove = 0.45 * (1 - e.k); out.density = 0.12;
      out.wave = flashes ? 0.35 + 0.65 * (1 - e.phase) : 0.5;
      out.waveAt = flashes ? 9 - (beats % 8) * 1.25 : 9 - (beats % 16) * 0.625;
      out.rose = 0.22 + 0.5 * e.k;
      out.beams = 0.5 * (1 - 0.7 * e.k); out.tubes = 0.5 - 0.15 * e.k + 0.15 * out.pulse;
      break;
    case 'heart':
      out.heart = flashes ? thump(beats) : 0.7 * breath(beats);
      out.heartFar = 3 + (HEART_FAR - 3) * e.k;
      out.rose = 1;
      out.beams = 0; out.tubes = 0.18 + 0.4 * out.heart * (0.4 + 0.6 * e.k);
      out.stars = 1 + 0.4 * e.k;
      break;
    case 'hush':                         // nothing at all, only the bulbs that everybody made
      out.beams = 0; out.tubes = 0.03; out.stars = 1.5; if (flashes) out.pulse = 0;
      break;
    case 'float':
    case 'landing': {
      const full = o.power > 0.995, down = e.part === 'landing' ? 1 - e.k : 1;
      out.lift = since;
      out.wash = smooth(0, flashes ? 0.5 : 2.5, since) * down;
      if (flashes) out.pulse *= 0.55;
      out.groove = 0.35 * down; out.density = 0.14;
      out.shock = since < 3 ? since : -1;
      out.open = full ? smooth(0.5, 0.5 + OPEN_IN, since) * smooth(0, OPEN_OUT, left) : 0;
      out.bulbs = o.power * down;
      out.chase = calm || !flashes ? 0 : 1;
      out.beams = (0.75 + 0.25 * out.pulse) * smooth(0, flashes ? 0.25 : 2, since) * (0.45 + 0.55 * down); out.up = smooth(0, 1.6, since) * down;
      out.tubes = 0.7 + 0.3 * out.pulse;
      out.rose = 0.5 + 0.5 * Math.sin(since * 0.45);
      out.stars = 1.35;
      break;
    }
  }
  return out;
}

const FADED = ['groove', 'density', 'wave', 'heart', 'rose', 'wash', 'open', 'bulbs', 'beams', 'up', 'tubes', 'stars'];      // not the pulse: it is a breath already, and dark in the very moment the pattern changes
const SLOW = 1.1;                        // per second

/** Without flashes: every number walks to its goal instead of jumping there. */
export class Soft {
  constructor() { this.is = null; }
  pass(out, dt) {
    if (!this.is) { this.is = {}; for (const key of FADED) this.is[key] = out[key]; }
    const k = 1 - Math.exp(-SLOW * dt);
    for (const key of FADED) out[key] = this.is[key] += (out[key] - this.is[key]) * k;
    out.shock = -1;
    return out;
  }
  forget() { this.is = null; }
}

/** What the lettering around the ring says. o: { charge 0..1, bulbs: how many there are, people: how many flew in this cycle }. */
export function words(e, o) {
  const burning = Math.round(o.charge * o.bulbs), all = `ALL ${o.bulbs} BULBS. WAIT FOR IT.`, beats = Math.ceil(e.toDrop / BEAT_MS);
  switch (e.part) {
    case 'heart': return beats <= 8 ? String(Math.ceil(beats / 2)) : o.charge > 0.995 ? 'ALL OF THEM. HOLD ON TO NOTHING.' : 'EVERYBODY JUMP';
    case 'hush': return '';
    case 'float': return 'LET GO';
    case 'landing': return 'MIND THE FLOOR';
    case 'thin': return burning >= o.bulbs ? all : burning ? `${burning} OF ${o.bulbs} BULBS. LISTEN.` : 'LISTEN';
    default:
      if (o.people && e.bar >= PLAN.drop) return o.people === 1 ? 'THAT WAS YOU. AGAIN?' : `THAT WAS ${o.people} OF YOU. AGAIN?`;
      return burning >= o.bulbs ? all : burning ? `${burning} OF ${o.bulbs} BULBS. JUMP ON THE BEAT` : 'JUMP ON THE BEAT';
  }
}
