// What rails and wires sound like: steel under a shoe, a pulley on a cable. Everything is made once and replayed. Owner: W03.2.
import { band, noise, tone } from '../synth.js';

/** Struck steel: partials that do not fit each other. */
function steel(ctx, out, at, f, gain, d) {
  for (const [ratio, level, long] of [[1, 0.6, 1], [2.76, 0.4, 0.7], [5.4, 0.24, 0.45], [8.93, 0.12, 0.25]]) tone(ctx, out, at, { f: f * ratio, gain: gain * level, d: d * long, a: 0.001 });
}

const LOOP = 2.4;                                                   // seconds; the bench records half a second before and after it
const SOUNDS = {
  'rail-on': [{ volume: 0.62, seconds: 0.8, variants: 3, jitter: 0.04, far: 50, caption: 'shoes hit a rail' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 2600, to: 900, gain: 0.7, d: 0.05, q: 0.7 });
    steel(ctx, out, at, 412, 0.6, 0.55);
    tone(ctx, out, at, { f: 140, to: 70, gain: 0.5, d: 0.12 });
  }],
  'wire-on': [{ volume: 0.6, seconds: 0.9, variants: 3, jitter: 0.04, far: 50, caption: 'a pulley bites' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 3400, to: 1500, gain: 0.6, d: 0.03, q: 0.8 });
    steel(ctx, out, at + 0.012, 690, 0.34, 0.3);
    tone(ctx, out, at + 0.03, { f: 104, to: 78, gain: 0.55, d: 0.42, type: 'triangle' });       // the cable takes the weight
    tone(ctx, out, at + 0.03, { f: 208, to: 160, gain: 0.2, d: 0.5 });
  }],
  'line-off': [{ volume: 0.42, seconds: 0.5, variants: 2, jitter: 0.05, far: 30 }, (ctx, out, at) => {
    steel(ctx, out, at, 620, 0.3, 0.22);
    noise(ctx, out, at + 0.02, { f: 700, to: 2300, gain: 0.45, a: 0.05, d: 0.26, q: 0.8 });
  }],
  'line-bump': [{ volume: 0.7, seconds: 0.5, far: 40, caption: 'somebody hits a wall' }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 120, to: 46, gain: 0.9, d: 0.2 });
    noise(ctx, out, at, { f: 500, to: 200, gain: 0.6, d: 0.12, q: 0.6 });
  }],
  'rail-ride': [{ volume: 0.5, seconds: LOOP, loop: true, far: 42, caption: 'steel sings' }, (ctx, out, at) => {
    const all = LOOP + 1.2;
    band(ctx, out, at, all, { f: 310, q: 5, gain: 0.7, rate: 11, deep: 0.25 });
    band(ctx, out, at, all, { f: 1480, q: 9, gain: 0.8, rate: 17, deep: 0.4 });
    band(ctx, out, at, all, { f: 3900, q: 3, gain: 0.22, rate: 29, deep: 0.6 });
  }],
  'wire-ride': [{ volume: 0.46, seconds: LOOP, loop: true, far: 42, caption: 'a pulley whirrs' }, (ctx, out, at) => {
    const all = LOOP + 1.2;
    band(ctx, out, at, all, { f: 520, q: 12, gain: 1, rate: 23, deep: 0.7 });
    band(ctx, out, at, all, { f: 1040, q: 14, gain: 0.6, rate: 23, deep: 0.7 });
    band(ctx, out, at, all, { f: 2600, q: 2, gain: 0.14 });
  }],
};

export function sounds(app) {
  for (const [name, [d, make]] of Object.entries(SOUNDS)) app.audio.define(`motion:${name}`, { bus: 'sfx', near: 4, ...d, make });
}
