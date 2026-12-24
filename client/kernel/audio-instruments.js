// The band: melodic patches as plain data, played live for their slow analogue movement, and drums, which are ordinary sounds.
import { sound, midi } from './audio-kit.js';

/**
 * osc    [wave, detune in cents, level, octave shift] for each oscillator
 * a d s r    attack, decay, sustain level, release in seconds
 * cut    lowpass per note: [base Hz, extra Hz at the start, seconds to fall back, resonance]. Left out: only the filter of the strip works
 * fm     [frequency ratio, depth, decay in seconds] pairs that bend the first oscillator: tines, bells, glass
 * vib    [Hz, cents, seconds before it begins]
 * slide  [semitones, seconds]: begins that far beside the note and arrives after so long
 */
export const PATCHES = {
  strings: { osc: [['sawtooth', -8, 0.3, 0], ['sawtooth', 7, 0.3, 0]], a: 0.9, d: 0.5, s: 0.9, r: 1.8 },
  choir: { osc: [['triangle', -5, 0.5, 0], ['sawtooth', 6, 0.12, 0]], a: 1.4, d: 0.5, s: 1, r: 2.4 },
  keys: { osc: [['sine', 0, 0.55, 0]], fm: [[1, 0.9, 0.7], [14, 0.12, 0.08]], a: 0.004, d: 1.6, s: 0.12, r: 0.35 },
  felt: { osc: [['triangle', 0, 0.5, 0], ['sine', 3, 0.25, 1]], a: 0.008, d: 0.9, s: 0, r: 0.4, cut: [700, 900, 0.12, 0.5] },
  bell: { osc: [['sine', 0, 0.4, 0]], fm: [[3.51, 1.1, 0.9]], a: 0.003, d: 2.2, s: 0, r: 0.8 },
  glass: { osc: [['sine', 0, 0.4, 0]], fm: [[2.005, 0.5, 1.4]], a: 0.012, d: 1.3, s: 0, r: 0.6 },
  pluck: { osc: [['sawtooth', 0, 0.45, 0]], a: 0.003, d: 0.28, s: 0, r: 0.12, cut: [420, 2600, 0.11, 3] },
  bass: { osc: [['sawtooth', 0, 0.4, 0], ['sine', 0, 0.55, 0]], a: 0.006, d: 0.5, s: 0.65, r: 0.12, cut: [170, 520, 0.18, 1.2] },
  sub: { osc: [['sine', 0, 0.8, 0], ['triangle', 0, 0.16, 0]], a: 0.03, d: 0.4, s: 0.85, r: 0.3 },
  drive: { osc: [['sawtooth', -5, 0.4, 0], ['square', 4, 0.35, 0]], a: 0.003, d: 0.2, s: 0.45, r: 0.06, cut: [200, 1100, 0.09, 4] },
  lead: { osc: [['triangle', 0, 0.45, 0], ['sawtooth', 6, 0.13, 0]], a: 0.04, d: 0.4, s: 0.75, r: 0.35, vib: [5.1, 9, 0.28] },
  wide: { osc: [['sawtooth', -13, 0.17, 0], ['sawtooth', -5, 0.2, 0], ['sawtooth', 6, 0.2, 0], ['sawtooth', 14, 0.17, 0]], a: 0.12, d: 0.6, s: 0.85, r: 1.2 },
  soar: { osc: [['sawtooth', -8, 0.2, 0], ['sawtooth', 9, 0.2, 0], ['triangle', 0, 0.34, 0]], a: 0.05, d: 0.5, s: 0.8, r: 0.6, vib: [5.3, 11, 0.35] },
  deep: { osc: [['sine', 0, 0.7, 0], ['triangle', 0, 0.3, 0], ['sawtooth', 5, 0.2, 0]], a: 0.005, d: 0.4, s: 0.7, r: 0.09, cut: [150, 460, 0.13, 1.4] },
  pizz: { osc: [['triangle', 0, 0.6, 0], ['sine', 2, 0.3, 1]], a: 0.002, d: 0.3, s: 0, r: 0.12, cut: [500, 1900, 0.06, 0.9] },
  reed: { osc: [['square', 0, 0.16, 0], ['triangle', 3, 0.42, 0]], a: 0.045, d: 0.3, s: 0.8, r: 0.22, vib: [4.7, 7, 0.4], cut: [800, 700, 0.4, 0.7] },
  chip: { osc: [['square', 0, 0.3, 0]], a: 0.002, d: 0.35, s: 0.35, r: 0.05, vib: [6.2, 14, 0.22] },
  blip: { osc: [['square', 0, 0.3, 0]], a: 0.001, d: 0.11, s: 0, r: 0.03 },
  toy: { osc: [['triangle', 0, 0.85, 0], ['square', 0, 0.1, 0]], a: 0.002, d: 0.3, s: 0.7, r: 0.04 },
  rise: { osc: [['sawtooth', -11, 0.2, 0], ['sawtooth', 10, 0.2, 0], ['sawtooth', 0, 0.16, 1]], a: 6, d: 4, s: 1, r: 0.05, slide: [-12, 15] },
  brass: { osc: [['sawtooth', -7, 0.3, 0], ['sawtooth', 8, 0.3, 0]], a: 0.03, d: 0.35, s: 0.7, r: 0.25, cut: [500, 2300, 0.3, 0.9] },
};

/** Plays one note into a node. Everything it creates stops and lets go of itself. */
export function playNote(ctx, to, p, t, note, dur, vel, pan = 0) {
  const f = midi(note), end = t + dur, stop = end + p.r + 0.02, amp = ctx.createGain(), g = amp.gain;
  const reached = Math.min(1, dur / p.a), held = dur > p.a ? p.s + (1 - p.s) * Math.exp(-(dur - p.a) / (p.d / 3)) : reached;
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(vel * reached, t + Math.min(p.a, dur));
  if (dur > p.a) { g.setTargetAtTime(vel * p.s, t + p.a, p.d / 3); g.setValueAtTime(vel * held, end); }
  g.exponentialRampToValueAtTime(Math.max(1e-5, vel * held * 0.002), end + p.r);
  g.linearRampToValueAtTime(0, stop - 0.005);
  let input = amp, side = null, filter = null;
  if (pan) { side = ctx.createStereoPanner(); side.pan.value = pan; amp.connect(side).connect(to); } else amp.connect(to);
  if (p.cut) {
    const [base, more, fall, q] = p.cut, low = base * Math.sqrt(f / 220) + f * 0.6;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.Q.value = q; filter.frequency.automationRate = 'k-rate';
    filter.frequency.setValueAtTime(low + more * (0.35 + 0.65 * vel), t);
    filter.frequency.setTargetAtTime(low, t + 0.01, fall);
    filter.connect(amp);
    input = filter;
  }
  let first = null;
  for (const [type, detune, level, octave] of p.osc) {
    const osc = ctx.createOscillator(), mix = ctx.createGain();
    osc.type = type; osc.detune.value = detune; osc.frequency.value = f * 2 ** octave; mix.gain.value = level;
    if (p.slide) { osc.detune.setValueAtTime(detune + p.slide[0] * 100, t); osc.detune.linearRampToValueAtTime(detune, t + p.slide[1]); }
    osc.connect(mix).connect(input);
    osc.start(t); osc.stop(stop);
    first ??= osc;
    if (p.vib && dur > p.vib[2]) {
      const l = ctx.createOscillator(), depth = ctx.createGain();
      l.frequency.value = p.vib[0]; depth.gain.setValueAtTime(0, t + p.vib[2]); depth.gain.linearRampToValueAtTime(p.vib[1], t + p.vib[2] + 0.3);
      l.connect(depth).connect(osc.detune);
      l.start(t + p.vib[2]); l.stop(stop);
    }
  }
  for (const [ratio, depth, decay] of p.fm ?? []) {
    const m = ctx.createOscillator(), d = ctx.createGain();
    m.frequency.value = f * ratio;
    d.gain.setValueAtTime(f * ratio * depth * (0.4 + 0.6 * vel), t);
    d.gain.setTargetAtTime(0, t, decay / 3);
    m.connect(d).connect(first.frequency);
    m.start(t); m.stop(stop);
  }
  first.onended = () => { amp.disconnect(); side?.disconnect(); filter?.disconnect(); };
}

const drum = (name, d, fn) => sound(`drum:${name}`, { bus: 'music', volume: 1, seconds: 0.5, ...d }, fn);

export default [
  drum('kick', { seconds: 0.55 }, k => {
    const w = k.warm(1.8);
    k.tone({ f: 165, to: 47, glide: 0.07, gain: 0.85, a: 0.001, hold: 0.05, d: 0.36 }, w);
    k.hiss({ type: 'lowpass', f: 2600, gain: 0.16, a: 0.0005, d: 0.012 }, w);
  }),
  drum('softkick', { seconds: 0.45 }, k => {
    k.tone({ f: 105, to: 46, glide: 0.06, gain: 0.8, a: 0.003, d: 0.32 });
    k.hiss({ type: 'lowpass', f: 700, gain: 0.12, a: 0.001, d: 0.03 });
  }),
  drum('snare', { variants: 2, seconds: 0.4 }, k => {
    const w = k.warm(1.6);
    k.tone({ f: 235, to: 172, glide: 0.04, gain: 0.45, a: 0.001, d: 0.13 }, w);
    k.tone({ f: 335, gain: 0.18, a: 0.001, d: 0.07 }, w);
    k.hiss({ f: 2900, q: 0.5, gain: 0.5, a: 0.001, d: 0.2 }, w);
  }),
  drum('brush', { variants: 3, seconds: 0.4 }, k => k.hiss({ f: 2300, to: 3300, q: 0.6, gain: 0.4, a: 0.018, d: 0.2 })),
  drum('rim', { seconds: 0.2 }, k => k.body({ f: 810, modes: [[1, 1, 1], [2.13, 0.5, 0.6], [0.52, 0.5, 0.8]], gain: 0.5, d: 0.05 })),
  drum('clap', { variants: 2, seconds: 0.5 }, k => {
    for (const t of [0, 0.011, 0.023]) k.hiss({ f: 1350, q: 1.1, gain: 0.35, a: 0.001, d: 0.014, t });
    k.hiss({ f: 1500, q: 0.8, gain: 0.5, a: 0.001, d: 0.2, t: 0.032 });
  }),
  drum('hat', { variants: 3, seconds: 0.12 }, k => k.hiss({ type: 'highpass', f: 6800, gain: 0.4, a: 0.0008, d: 0.045 }, k.filter('lowpass', 11500))),
  drum('openhat', { variants: 2, seconds: 0.5 }, k => k.hiss({ type: 'highpass', f: 6200, gain: 0.35, a: 0.001, hold: 0.04, d: 0.26 }, k.filter('lowpass', 11000))),
  drum('shaker', { variants: 4, seconds: 0.16 }, k => k.hiss({ f: 5200, q: 1, gain: 0.35, a: 0.022, d: 0.055 })),
  drum('tom', { seconds: 0.7 }, k => {
    k.tone({ f: 150, to: 92, glide: 0.09, gain: 0.7, a: 0.001, d: 0.42 });
    k.hiss({ type: 'lowpass', f: 1500, gain: 0.14, a: 0.001, d: 0.03 });
  }),
  drum('boom', { seconds: 2.4 }, k => {                                 // the floor under a big moment
    const w = k.warm(1.7);
    k.tone({ f: 118, to: 36, glide: 0.5, gain: 0.8, a: 0.002, hold: 0.1, d: 2 }, w);
    k.hiss({ type: 'lowpass', f: 900, to: 120, glide: 0.7, gain: 0.3, a: 0.001, d: 0.9 }, w);
  }),
  drum('tick', { variants: 3, seconds: 0.1 }, k => k.body({ f: k.vary(1150, 0.08), modes: [[1, 0.8, 1], [2.7, 0.3, 0.4]], gain: 0.4, d: 0.02 })),
  drum('crash', { stereo: true, seconds: 2.6 }, k => {
    const lp = k.filter('lowpass', 9000);
    k.hiss({ type: 'highpass', f: 3800, gain: 0.3, a: 0.002, d: 2.2, pan: -0.5 }, lp); k.hiss({ type: 'highpass', f: 4300, gain: 0.3, a: 0.002, d: 2, pan: 0.5 }, lp);
    k.body({ f: 415, modes: [[1, 0.3, 1], [1.47, 0.3, 0.9], [2.09, 0.25, 0.8], [3.4, 0.2, 0.7]], gain: 0.12, d: 1.2 });
  }),
  drum('swell', { stereo: true, seconds: 4 }, k => {                    // breathes in, and is over exactly 3.9 s after its start
    k.hiss({ f: 500, to: 3800, glide: 3.8, q: 0.9, gain: 0.4, a: 3.75, d: 0.12, pan: -0.4, colour: 'pink' });
    k.hiss({ f: 700, to: 4600, glide: 3.8, q: 0.9, gain: 0.3, a: 3.75, d: 0.12, pan: 0.4, colour: 'pink' });
  }),
  drum('crackle', { loop: true, stereo: true, seconds: 9 }, k => {       // dust on the record
    k.hiss({ type: 'lowpass', f: 2600, gain: 0.05, a: 0.1, colour: 'pink' });
    for (let i = 0; i < 90; i++) {
      const loud = k.rnd();
      k.hiss({ f: 1800 + 3000 * k.rnd(), q: 1.2, gain: 0.08 + 0.5 * loud ** 5, a: 0.0006, d: 0.004 + 0.006 * k.rnd(), t: 9.8 * k.rnd(), pan: k.rnd() * 1.6 - 0.8 });
    }
  }),
];
