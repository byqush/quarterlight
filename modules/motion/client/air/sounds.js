// What flying sounds like: canvas that snaps tight, canvas in the wind, a fan at work, a ring of bulbs. Everything is made once and replayed. Owner: W03.1.
import { band, noise, tone } from '../synth.js';

const LOOP = 2, MORE = 1.2;                                         // seconds; the kernel records a little before and after it
const SOUNDS = {
  'wing-open': [{ volume: 0.75, seconds: 0.7, variants: 3, jitter: 0.04, far: 45, caption: 'canvas snaps open' }, (ctx, out, at) => {
    for (const [t, f, g] of [[0, 900, 0.35], [0.045, 1300, 0.45], [0.085, 1900, 0.9]]) noise(ctx, out, at + t, { f, to: f * 0.45, gain: g, d: 0.07, q: 0.6 });
    tone(ctx, out, at + 0.085, { f: 165, to: 62, gain: 0.75, d: 0.16 });
    noise(ctx, out, at + 0.1, { f: 420, to: 180, gain: 0.5, a: 0.02, d: 0.4, q: 0.5 });
    for (const f of [1240, 2310]) tone(ctx, out, at + 0.075, { f, gain: 0.07, d: 0.16 });                // the brass joints lock
  }],
  'wing-fold': [{ volume: 0.5, seconds: 0.45, variants: 2, jitter: 0.05, far: 30 }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 500, to: 1500, gain: 0.5, a: 0.06, d: 0.12, q: 0.7 });
    noise(ctx, out, at + 0.14, { f: 1100, to: 500, gain: 0.6, d: 0.06, q: 0.7 });
    tone(ctx, out, at + 0.15, { f: 980, gain: 0.09, d: 0.1 });
  }],
  'wing-flap': [{ volume: 0.5, seconds: LOOP, loop: true, far: 38 }, (ctx, out, at) => {
    const all = LOOP + MORE;
    band(ctx, out, at, all, { f: 260, q: 0.7, gain: 0.55, rate: 9, deep: 0.55, wave: 'triangle' });
    band(ctx, out, at, all, { f: 900, q: 0.9, gain: 0.3, rate: 13, deep: 0.8, wave: 'triangle' });
    band(ctx, out, at, all, { f: 2600, q: 0.8, gain: 0.1, rate: 4, deep: 0.5 });
  }],
  updraft: [{ volume: 0.4, seconds: LOOP, loop: true, near: 3, far: 26 }, (ctx, out, at) => {
    const all = LOOP + MORE;
    band(ctx, out, at, all, { f: 180, q: 1.2, gain: 0.8, rate: 12, deep: 0.35 });
    band(ctx, out, at, all, { f: 640, q: 0.7, gain: 0.35, rate: 3, deep: 0.3 });
    for (const [f, gain] of [[74, 0.2], [148, 0.08]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = gain; o.connect(g).connect(out); o.start(at); o.stop(at + all); }
  }],
  ring: [{ volume: 0.7, seconds: 1.1, variants: 2, jitter: 0.02, near: 6, far: 70, caption: 'a ring throws somebody on' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 300, to: 2600, gain: 0.8, a: 0.1, d: 0.42, q: 0.8 });
    tone(ctx, out, at, { f: 110, to: 220, gain: 0.5, a: 0.02, d: 0.3, type: 'triangle' });
    [523.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { tone(ctx, out, at + 0.03 + i * 0.045, { f, gain: 0.2, d: 0.55 }); tone(ctx, out, at + 0.03 + i * 0.045, { f: f * 2.01, gain: 0.05, d: 0.25 }); });
  }],
};

export function sounds(app) {
  for (const [name, [d, make]] of Object.entries(SOUNDS)) app.audio.define(`motion:${name}`, { bus: 'sfx', near: 4, ...d, make });
}
