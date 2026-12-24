// Built-in sounds, part two: everything a body does in a world. Steps, landings, blocks, air, water, fights, crowds, engines.
import { sound, midi } from './audio-kit.js';

// What each surface of BlockDef.sound is made of.
//   thump  low push of the weight [Hz, level]          strike  the noise of the contact [filter Hz, Q, level, seconds]
//   f, modes, ring   the material's own voice          grit    loose grains per event, their Hz and length
const MATERIALS = {
  stone: { thump: [118, 0.3], strike: [1500, 0.7, 0.55, 0.045], f: 330, modes: [[1, 0.5, 1], [2.32, 0.3, 0.6], [4.15, 0.16, 0.4]], ring: 0.06, grit: [5, 2300, 0.018] },
  wood: { thump: [125, 0.26], strike: [950, 0.8, 0.28, 0.03], f: 185, modes: [[1, 0.8, 1], [2.76, 0.4, 0.7], [5.4, 0.18, 0.4]], ring: 0.12, grit: [2, 1400, 0.014] },
  metal: { thump: [90, 0.3], strike: [3000, 0.9, 0.2, 0.02], f: 390, modes: [[1, 0.5, 1], [1.51, 0.4, 0.85], [2.74, 0.3, 0.6], [4.1, 0.18, 0.4], [5.43, 0.1, 0.3]], ring: 0.42, grit: [1, 4200, 0.01] },
  glass: { thump: [140, 0.2], strike: [4200, 0.8, 0.16, 0.014], f: 1180, modes: [[1, 0.5, 1], [2.32, 0.35, 0.7], [3.85, 0.2, 0.5], [5.6, 0.1, 0.35]], ring: 0.28, grit: [2, 5400, 0.012] },
  soft: { thump: [90, 0.5], strike: [520, 0.5, 0.6, 0.09], f: 0, modes: [], ring: 0, grit: [0, 0, 0] },
  grass: { thump: [95, 0.1], strike: [2500, 0.5, 0.34, 0.09], f: 0, modes: [], ring: 0, grit: [9, 3800, 0.016] },
  sand: { thump: [90, 0.11], strike: [1500, 0.5, 0.4, 0.11], f: 0, modes: [], ring: 0, grit: [14, 2600, 0.014] },
  snow: { thump: [100, 0.13], strike: [800, 0.7, 0.4, 0.09], f: 0, modes: [], ring: 0, grit: [18, 1250, 0.02] },
  water: { thump: [95, 0.2], strike: [1100, 0.5, 0.34, 0.13], f: 0, modes: [], ring: 0, grit: [0, 0, 0], drops: 4 },
  neon: { thump: [120, 0.25], strike: [3400, 0.9, 0.16, 0.016], f: 740, modes: [[1, 0.5, 1], [2.01, 0.3, 0.7], [3.02, 0.2, 0.5]], ring: 0.2, grit: [1, 4800, 0.012], spark: true },
};
// How hard, how long and how bright each action drives the same material.
const ACTIONS = {
  step: { volume: 0.3, seconds: 0.35, variants: 5, power: 0.7, thump: 0.75, pitch: 1, ring: 0.45, grit: 1, span: 0.09, far: 26 },
  land: { volume: 0.55, seconds: 0.6, variants: 2, power: 1, thump: 1.7, pitch: 0.82, ring: 0.8, grit: 2, span: 0.14, far: 36 },
  place: { volume: 0.5, seconds: 0.6, variants: 4, power: 1, thump: 0.8, pitch: 1.12, ring: 1, grit: 0.6, span: 0.05, far: 36 },
  break: { volume: 0.6, seconds: 0.95, variants: 4, power: 1, thump: 0.8, pitch: 0.94, ring: 0.7, grit: 4, span: 0.38, far: 40 },
};

/** A bubble: a sine that rises as the air escapes. */
const drop = (k, t, f, gain) => k.tone({ f, to: f * (1.5 + k.rnd()), glide: 0.07, gain, a: 0.004, d: 0.075, t });

function contact(k, m, a, t = 0) {
  const [low, push] = m.thump, [f, q, level, d] = m.strike;
  k.tone({ f: k.vary(low * 1.5), to: low * 0.72, glide: 0.07, gain: push * a.thump, a: 0.002, d: 0.1 + 0.04 * a.thump, t });
  k.hiss({ f: k.vary(f * a.pitch, 0.18), q, gain: level * a.power, a: d > 0.06 ? 0.012 : 0.001, d: d * (0.8 + a.ring * 0.5), t });
  if (m.f) k.body({ f: k.vary(m.f * a.pitch, 0.09), modes: m.modes, gain: 0.42 * a.power, d: m.ring * a.ring, t });
}

function surface(kind, action) {
  const m = MATERIALS[kind], a = ACTIONS[action];
  return sound(`${action}:${kind}`, { bus: 'sfx', volume: a.volume, seconds: a.seconds, variants: a.variants, jitter: 0.05, near: 2.5, far: a.far, priority: action === 'step' ? 0 : 1 }, k => {
    contact(k, m, a);
    if (action === 'step') contact(k, m, { ...a, power: a.power * 0.35, thump: 0.2, ring: a.ring * 0.5 }, 0.055 + k.rnd() * 0.02);       // heel, then toe
    if (action === 'land') contact(k, m, { ...a, power: 0.5, thump: 0.8 }, 0.035);
    if (action === 'place') k.body({ f: k.vary(210), modes: [[1, 1, 1], [2.6, 0.3, 0.5]], gain: 0.22, d: 0.05 });                        // it snaps into the grid
    const [count, hz, length] = m.grit;
    k.grains(Math.round(count * a.grit), a.span, t => k.hiss({ f: k.vary(hz, 0.35), q: 1.6, gain: (0.08 + 0.14 * k.rnd()) * a.power, a: 0.0012, d: length * (0.7 + k.rnd()), t }));
    if (action === 'break' && m.f) {                                                                                                     // pieces of the material itself
      k.grains(kind === 'glass' || kind === 'neon' ? 13 : 5, 0.42, t => k.body({ f: k.vary(m.f * (1.2 + 1.3 * k.rnd()), 0.2), modes: m.modes.slice(0, 3), gain: 0.1 + 0.1 * k.rnd(), d: m.ring * 0.45, t: t + 0.02 }));
    }
    if (m.drops) k.grains(m.drops * (action === 'step' ? 1 : 2), a.span + 0.08, t => drop(k, t + 0.02, k.vary(620, 0.35), 0.16));
    if (m.spark) k.tone({ type: 'sawtooth', f: 100, gain: 0.09 * a.power, a: 0.002, d: 0.07 }, k.filter('bandpass', 1500, 1.4));
  });
}
const surfaces = Object.keys(ACTIONS).flatMap(a => Object.keys(MATERIALS).map(m => surface(m, a)));

const motion = [
  sound('move:jump', { bus: 'sfx', volume: 0.28, seconds: 0.35, variants: 3, jitter: 0.05, far: 22 }, k => {
    k.hiss({ type: 'bandpass', f: 500, to: 1300, q: 0.7, gain: 0.3, a: 0.02, d: 0.13, colour: 'pink' });
    k.tone({ f: k.vary(120), to: 190, glide: 0.1, gain: 0.3, a: 0.004, d: 0.12 });
  }),
  sound('move:glide', { bus: 'sfx', volume: 0.5, seconds: 7, loop: true, hz: 32000, stereo: true, far: 24 }, k => {
    const low = k.hiss({ f: 380, q: 0.7, gain: 0.5, colour: 'pink', pan: -0.4 }), mid = k.hiss({ f: 850, q: 1.6, gain: 0.2, colour: 'pink', pan: 0.45 });
    k.lfo(low.filter.frequency, 0.31, 130); k.lfo(mid.filter.frequency, 0.47, 320); k.lfo(low.gain, 5.3, 0.06); k.lfo(mid.gain, 7.1, 0.05);
  }),
  sound('move:splash', { bus: 'sfx', volume: 0.7, seconds: 1.3, variants: 2, jitter: 0.05, far: 40 }, k => {
    k.tone({ f: 150, to: 60, gain: 0.5, a: 0.003, d: 0.2 });
    k.hiss({ type: 'lowpass', f: 3600, to: 500, gain: 0.45, a: 0.008, d: 0.55 });
    k.grains(16, 0.85, t => drop(k, t + 0.08, k.vary(560, 0.45), 0.13));
  }),
  sound('move:swim', { bus: 'sfx', volume: 0.34, seconds: 0.9, variants: 3, jitter: 0.06, far: 22 }, k => {
    k.hiss({ f: 380, to: 900, q: 0.6, gain: 0.4, a: 0.14, d: 0.4, colour: 'pink' });
    k.grains(5, 0.5, t => drop(k, t + 0.12, k.vary(430, 0.4), 0.1));
  }),
];

const fights = [
  sound('fight:hit', { bus: 'sfx', volume: 0.6, seconds: 0.35, variants: 3, jitter: 0.05, priority: 2 }, k => {
    const w = k.warm(2.4);
    k.tone({ f: 210, to: 62, glide: 0.08, gain: 0.7, a: 0.001, d: 0.14 }, w);
    k.hiss({ f: k.vary(1300), q: 0.7, gain: 0.5, a: 0.0008, d: 0.05 }, w);
    k.body({ f: k.vary(430), modes: [[1, 1, 1], [1.7, 0.5, 0.6]], gain: 0.2, d: 0.08 });
  }),
  sound('fight:shield', { bus: 'sfx', volume: 0.55, seconds: 0.8, variants: 2, jitter: 0.03, priority: 2 }, k => {
    k.body({ f: k.vary(520), modes: [[1, 0.8, 1], [1.5, 0.6, 0.8], [2.24, 0.4, 0.6], [3.1, 0.2, 0.4]], gain: 0.4, d: 0.45 });
    k.tone({ type: 'triangle', f: 330, to: 660, glide: 0.12, gain: 0.18, a: 0.004, d: 0.25, vib: [31, 60] });
    k.hiss({ f: 2800, to: 1200, q: 1, gain: 0.16, a: 0.002, d: 0.12 });
  }),
  sound('fight:hurt', { bus: 'sfx', volume: 0.6, seconds: 0.5, variants: 2, jitter: 0.04, priority: 3 }, k => {
    const w = k.warm(2, k.filter('lowpass', 1500));
    k.tone({ type: 'triangle', f: 260, to: 120, glide: 0.2, gain: 0.5, a: 0.003, d: 0.26, vib: [28, 70] }, w);
    k.tone({ f: 90, to: 48, gain: 0.6, a: 0.002, d: 0.22 }, w);
    k.hiss({ f: 800, q: 0.6, gain: 0.3, a: 0.001, d: 0.07 }, w);
  }),
  sound('fight:down', { bus: 'sfx', volume: 0.75, seconds: 1.7, priority: 4, duck: { to: 0.4, ms: 900 } }, k => {
    const lp = k.filter('lowpass', 2200, 1.5, k.warm(1.6));
    lp.frequency.setValueAtTime(2200, k.at); lp.frequency.exponentialRampToValueAtTime(140, k.at + 1.3);
    for (const n of [50, 57, 62.12]) k.tone({ type: 'sawtooth', f: midi(n), to: midi(n - 17), glide: 1.2, gain: 0.2, a: 0.004, hold: 0.2, d: 1 }, lp);   // the power goes
    k.tone({ f: 110, to: 32, gain: 0.7, a: 0.002, d: 0.6 });
    k.hiss({ f: 3200, q: 1, gain: 0.16, a: 0.001, d: 0.05 });
  }),
  sound('fight:respawn', { bus: 'sfx', volume: 0.7, seconds: 1.7, stereo: true, priority: 3 }, k => {
    const room = k.hall(1.1, 0.4), lp = k.filter('lowpass', 200, 1.5, room);
    lp.frequency.setValueAtTime(180, k.at); lp.frequency.exponentialRampToValueAtTime(3200, k.at + 0.6); lp.frequency.exponentialRampToValueAtTime(500, k.at + 1.4);
    for (const n of [38, 50, 57]) k.tone({ type: 'sawtooth', f: midi(n - 12), to: midi(n), glide: 0.45, gain: 0.2, a: 0.1, hold: 0.35, d: 0.7 }, lp);
    for (const [i, n] of [74, 81, 86].entries()) k.tone({ f: midi(n), gain: 0.14, a: 0.003, d: 0.6, t: 0.5 + i * 0.07 }, room);
  }),
];

const places = [
  sound('crowd:cheer', { bus: 'sfx', volume: 0.75, seconds: 4.2, stereo: true, variants: 2, near: 8, far: 90, priority: 2 }, k => {
    const room = k.hall(1.3, 0.4, 2600);
    for (const [f, q, gain, pan] of [[620, 1.4, 0.4, -0.4], [1150, 1.8, 0.34, 0.4], [2500, 1.2, 0.12, 0]]) {   // the vowel of many throats
      const h = k.hiss({ f, q, gain, a: 0.35, hold: 0.9, d: 2, pan, colour: 'pink' }, room);
      k.lfo(h.gain, 6 + 4 * k.rnd(), gain * 0.3);
    }
    for (let i = 0; i < 9; i++) {                                                                                 // a few single voices
      const f = 230 + 260 * k.rnd(), t = 0.1 + 0.8 * k.rnd();
      k.tone({ type: 'sawtooth', f, to: f * (1.15 + 0.3 * k.rnd()), glide: 0.5, gain: 0.05, a: 0.12, hold: 0.5, d: 0.9, t, vib: [5 + 2 * k.rnd(), 35], pan: k.rnd() * 1.4 - 0.7 }, k.filter('bandpass', 900 + 500 * k.rnd(), 1.5, room));
    }
    k.grains(70, 2.6, t => k.hiss({ f: k.vary(1500, 0.4), q: 1.2, gain: 0.05 + 0.07 * k.rnd(), a: 0.001, d: 0.03, t: t + 0.1, pan: k.rnd() * 1.6 - 0.8 }, room));
  }),
  sound('engine:loop', { bus: 'sfx', volume: 0.55, seconds: 2, loop: true, tonal: true, near: 4, far: 60 }, k => {
    const lp = k.filter('lowpass', 1900, 1.1), w = k.warm(2.6, lp);
    k.tone({ type: 'sawtooth', f: 55, gain: 0.3 }, w); k.tone({ type: 'sawtooth', f: 55.5, gain: 0.25 }, w);
    k.tone({ type: 'triangle', f: 110, gain: 0.25 }, w); k.tone({ f: 27.5, gain: 0.15 }, w);
    const air = k.hiss({ f: 900, q: 0.8, gain: 0.1, colour: 'pink' }, lp); k.lfo(air.gain, 27.5, 0.07);
    k.tone({ type: 'triangle', f: 440, gain: 0.025, vib: [6, 8] }, lp);                                           // a dynamo singing along
  }),
  sound('far:horn', { bus: 'ambience', volume: 0.3, seconds: 4.5, variants: 2, stereo: true, jitter: 0.06 }, k => {
    const room = k.hall(3, 1.4, 900), lp = k.filter('lowpass', 480, 0.7, room);
    for (const n of [50, 54.05, 57]) k.tone({ type: 'sawtooth', f: midi(n), gain: 0.16, a: 0.18, hold: 0.5 + 0.3 * k.rnd(), d: 0.7 }, lp);
  }),
  sound('far:cricket', { bus: 'ambience', volume: 0.12, seconds: 0.9, variants: 4, jitter: 0.08 }, k => {
    const f = k.vary(3900, 0.12), beats = 3 + Math.floor(k.rnd() * 3);
    for (let i = 0; i < beats; i++) for (let j = 0; j < 3; j++) k.tone({ f: f * (1 - j * 0.01), gain: 0.3, a: 0.006, d: 0.022, t: i * 0.16 + j * 0.026 });
  }),
  sound('far:drip', { bus: 'ambience', volume: 0.16, seconds: 1.8, variants: 3, stereo: true, jitter: 0.1 }, k => {
    const room = k.hall(1.6, 0.9, 2400);
    k.tone({ f: k.vary(760, 0.25), to: 1500, glide: 0.05, gain: 0.3, a: 0.002, d: 0.06 }, room);
    k.tone({ f: k.vary(1300, 0.2), to: 1900, glide: 0.04, gain: 0.12, a: 0.002, d: 0.05, t: 0.06 }, room);
  }),
  sound('far:arcade', { soon: true, bus: 'ambience', volume: 0.14, seconds: 2.6, variants: 3, stereo: true, jitter: 0.02 }, k => {
    const room = k.hall(1.8, 1.2, 1500), lp = k.filter('lowpass', 1500, 0.8, room), scale = [62, 64, 66, 69, 71, 74, 76, 78];
    const steps = 5 + Math.floor(k.rnd() * 5), pace = 0.07 + 0.05 * k.rnd();
    let i = Math.floor(k.rnd() * 5);
    for (let s = 0; s < steps; s++) {
      k.tone({ type: 'square', f: midi(scale[i]), gain: 0.1, a: 0.003, hold: pace * 0.4, d: 0.05, t: s * pace }, lp);
      i = Math.min(7, Math.max(0, i + Math.floor(k.rnd() * 4) - 1));
    }
  }),
  sound('far:gust', { bus: 'ambience', volume: 0.3, seconds: 5, variants: 2, hz: 24000, stereo: true, jitter: 0.1 }, k => {
    k.hiss({ f: 240, to: 620, glide: 2, q: 1.1, gain: 0.5, a: 1.8, d: 2.8, colour: 'pink', pan: -0.4 });
    k.hiss({ f: 420, to: 900, glide: 2.4, q: 2.5, gain: 0.2, a: 2, d: 2.6, colour: 'pink', pan: 0.5 });
  }),
];

export default [...surfaces, ...motion, ...fights, ...places];
