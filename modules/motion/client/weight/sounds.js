// What the coin line and the loss of weight sound like. Everything is made once and replayed. Owner: W03.3.
import { noise, tone } from '../synth.js';

/** A coin that is struck: a few partials that do not fit each other, the high ones gone first. */
function clink(ctx, out, at, f, gain, d) {
  for (const [ratio, level, long] of [[1, 0.5, 1], [1.483, 0.34, 0.8], [2.31, 0.26, 0.55], [3.62, 0.14, 0.3]]) tone(ctx, out, at, { f: f * ratio, gain: gain * level, d: d * long, a: 0.001 });
}

const SOUNDS = {
  // Off the thumb: the nail, and the line that runs after it.
  'coin-throw': [{ volume: 0.4, seconds: 0.42, variants: 3, jitter: 0.05 }, (ctx, out, at) => {
    clink(ctx, out, at, 2350, 0.3, 0.09);
    noise(ctx, out, at, { f: 1100, to: 4200, gain: 0.5, a: 0.03, d: 0.26, q: 1.6 });
  }],
  'coin-bite': [{ volume: 0.62, seconds: 0.7, variants: 3, jitter: 0.03, near: 5, far: 48, caption: 'a coin bites' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 3200, to: 1200, gain: 0.7, d: 0.03, q: 0.7 });
    clink(ctx, out, at, 1720, 0.75, 0.5);
    clink(ctx, out, at + 0.055, 2290, 0.26, 0.3);
    tone(ctx, out, at + 0.01, { f: 148, to: 92, gain: 0.5, d: 0.16 });                  // the line goes tight
    tone(ctx, out, at + 0.02, { f: 330, to: 294, gain: 0.12, d: 0.4, type: 'triangle' });
  }],
  'coin-slip': [{ volume: 0.55, seconds: 0.5, variants: 2, jitter: 0.03, near: 5, far: 40, caption: 'the coin slips off' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 900, to: 500, gain: 0.7, d: 0.07, q: 1.2 });
    tone(ctx, out, at, { f: 620, to: 580, gain: 0.3, d: 0.08, type: 'triangle' });
    noise(ctx, out, at + 0.05, { f: 3800, to: 1500, gain: 0.35, a: 0.02, d: 0.2, q: 3 });
    tone(ctx, out, at + 0.16, { f: 440, to: 415, gain: 0.2, d: 0.16, type: 'triangle' });
  }],
  'coin-go': [{ volume: 0.4, seconds: 0.36, variants: 2, jitter: 0.05 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 210, to: 520, gain: 0.3, d: 0.09, type: 'triangle' });
    noise(ctx, out, at, { f: 900, to: 2600, gain: 0.35, a: 0.03, d: 0.24, q: 0.9 });
  }],
  'coin-leap': [{ volume: 0.5, seconds: 0.45, variants: 2, jitter: 0.04 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 196, to: 640, gain: 0.4, d: 0.14, type: 'triangle' });
    noise(ctx, out, at, { f: 700, to: 3000, gain: 0.5, a: 0.03, d: 0.3, q: 0.8 });
  }],
  'coin-home': [{ volume: 0.3, seconds: 0.3, variants: 3, jitter: 0.05 }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 1000, to: 600, gain: 0.35, d: 0.04, q: 0.8 });
    clink(ctx, out, at + 0.008, 2600, 0.4, 0.14);
  }],
  'coin-bump': [{ volume: 0.6, seconds: 0.35, variants: 3, jitter: 0.06 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 112, to: 58, gain: 0.8, d: 0.17 });
    noise(ctx, out, at, { f: 800, to: 320, gain: 0.6, d: 0.1, q: 0.6 });
  }],
  // One tooth of the winder. How fast the teeth follow each other tells how fast it goes.
  'coin-tooth': [{ volume: 0.2, seconds: 0.08, variants: 4, jitter: 0.06 }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 3600, to: 2400, gain: 0.5, d: 0.016, q: 1.6 });
    tone(ctx, out, at, { f: 1240, to: 1060, gain: 0.2, d: 0.03, type: 'triangle' });
  }],
  weightless: [{ volume: 0.45, seconds: 1.5, caption: 'the floor lets go' }, (ctx, out, at) => {
    for (const [f, t] of [[147, 0], [220, 0.05], [330, 0.11]]) tone(ctx, out, at + t, { f, to: f * 1.5, gain: 0.2, a: 0.16, d: 1.05 });
    noise(ctx, out, at, { f: 400, to: 1500, gain: 0.14, a: 0.3, d: 0.8, q: 0.8 });
  }],
  lighter: [{ volume: 0.36, seconds: 0.9 }, (ctx, out, at) => { for (const [f, t] of [[196, 0], [294, 0.07]]) tone(ctx, out, at + t, { f, to: f * 1.34, gain: 0.26, a: 0.07, d: 0.6 }); }],
  heavier: [{ volume: 0.5, seconds: 0.9 }, (ctx, out, at) => {
    for (const [f, t] of [[196, 0], [131, 0.06]]) tone(ctx, out, at + t, { f, to: f * 0.66, gain: 0.34, a: 0.04, d: 0.55 });
    noise(ctx, out, at, { f: 420, to: 130, gain: 0.3, a: 0.03, d: 0.4, q: 0.6 });
  }],
  push: [{ volume: 0.5, seconds: 0.5, variants: 2, jitter: 0.05 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 130, to: 74, gain: 0.55, d: 0.1 });
    noise(ctx, out, at, { f: 500, to: 1900, gain: 0.45, a: 0.03, d: 0.32, q: 0.8 });
  }],
};

const EFFECTS = {
  'motion:coin-bite': [
    { shape: 'streak', count: 12, color: ['#ffd27a', '#fff2c8'], glow: 2.4, life: [0.18, 0.45], size: [0.011, 0.02], grow: 0.4, speed: [2, 6], cone: 0.5, gravity: 14, drag: 0.9, floor: true, extra: 0.07 },
    { shape: 'ring', count: 1, color: '#ffd27a', glow: 1.3, life: [0.28, 0.28], size: [0.1, 0.1], grow: 4.5, speed: [0, 0] },
    { shape: 'glint', count: 1, color: '#fff2c8', glow: 2.4, life: [0.3, 0.3], size: [0.34, 0.4], speed: [0, 0], extra: 1.4 },
  ],
  'motion:coin-slip': [
    { shape: 'streak', count: 6, color: '#b9b3c4', glow: 0.7, life: [0.14, 0.3], size: [0.01, 0.016], grow: 0.4, speed: [2, 5], cone: 0.3, gravity: 14, drag: 1, extra: 0.06 },
    { shape: 'puff', count: 3, color: '#8d8799', life: [0.3, 0.5], size: [0.08, 0.13], grow: 2, speed: [0.4, 1], cone: 0.6, drag: 3, extra: 0.6 },
  ],
  'motion:coin-go': { shape: 'glint', count: 5, color: '#ffd27a', glow: 1.8, life: [0.25, 0.5], size: [0.05, 0.11], grow: 0.6, speed: [0.3, 1.3], cone: 1, radius: 0.12, gravity: 3, drag: 1.6, extra: 1.6 },
  'motion:push': [
    { shape: 'puff', count: 7, color: 'tint', base: '#cfc6dc', life: [0.35, 0.7], size: [0.1, 0.18], grow: 2.4, speed: [1, 2.6], cone: 0.35, drag: 2.6, extra: 0.6 },
    { shape: 'ring', count: 1, color: '#d9ccf2', glow: 0.5, life: [0.35, 0.35], size: [0.2, 0.2], grow: 4, speed: [0, 0] },
  ],
};

export function defineSounds(app) {
  for (const [id, [d, make]] of Object.entries(SOUNDS)) app.audio.define(`motion:${id}`, { bus: 'sfx', ...d, make });
  for (const [id, spec] of Object.entries(EFFECTS)) app.fx.define(id, spec);
}
