// Ambience beds: long seamless stereo loops, plus rare single events (details) so that a place never sounds like a loop.
import { sound, midi } from './audio-kit.js';

const bed = (id, title, d, fn) => sound(`bed:${id}`, { title, bus: 'ambience', volume: 0.5, seconds: 14, loop: true, stereo: true, hz: 24000, bed: true, ...d }, fn);

/** One band of noise that breathes slowly, wide in the stereo field. */
function breath(k, f, q, gain, pan, hz, depth, to) {
  const h = k.hiss({ f, q, gain, pan, a: 0.2, colour: 'pink' }, to);
  k.lfo(h.gain, hz, gain * depth);
  k.lfo(h.filter.frequency, hz * 0.62, f * depth * 0.5);
  return h;
}

export default [
  bed('city', 'City at dusk', { volume: 0.42, details: [{ id: 'far:horn', every: [18, 50] }, { id: 'relay:click', every: [14, 40], volume: 0.3 }] }, k => {
    k.hiss({ type: 'lowpass', f: 190, gain: 0.4, a: 0.2, colour: 'brown' });                       // traffic, far away
    breath(k, 330, 0.7, 0.24, -0.5, 0.07, 0.5); breath(k, 520, 0.8, 0.16, 0.55, 0.11, 0.6);
    const hum = k.filter('lowpass', 420);
    for (const [f, gain, pan] of [[50, 0.05, 0], [100, 0.06, -0.5], [100.5, 0.05, 0.5], [150, 0.02, 0]]) k.tone({ type: 'triangle', f, gain, pan, a: 0.2 }, hum);
    for (let i = 0; i < 5; i++) {                                                                    // cars on a wet street
      const t = 1 + i * 2.6 + k.rnd(), side = k.rnd() < 0.5 ? -0.7 : 0.7;
      k.hiss({ f: 700, to: 420, glide: 2.4, q: 0.8, gain: 0.07 + 0.05 * k.rnd(), a: 1.1, d: 1.6, t, pan: side, colour: 'pink' });
    }
  }),
  bed('wind', 'Wind', { volume: 0.4, details: [{ id: 'far:gust', every: [8, 22] }] }, k => {
    breath(k, 260, 0.8, 0.55, -0.5, 0.08, 0.6); breath(k, 410, 1.1, 0.35, 0.5, 0.13, 0.7); breath(k, 900, 2.2, 0.08, 0, 0.19, 0.8);
  }),
  bed('rain', 'Rain', { volume: 0.5 }, k => {
    k.hiss({ type: 'highpass', f: 1600, gain: 0.12, a: 0.2, pan: -0.5 }); k.hiss({ type: 'highpass', f: 2100, gain: 0.1, a: 0.2, pan: 0.5 });
    k.hiss({ type: 'lowpass', f: 700, gain: 0.13, a: 0.2, colour: 'pink' });
    for (let i = 0; i < 260; i++) {                                                                   // single drops on stone and tin
      const near = k.rnd();
      k.hiss({ f: 1800 + 3600 * k.rnd(), q: 3, gain: 0.05 + 0.2 * near * near, a: 0.001, d: 0.012 + 0.02 * k.rnd(), t: 14.8 * k.rnd(), pan: k.rnd() * 1.8 - 0.9 });
    }
  }),
  bed('night', 'Night insects', { volume: 0.3, details: [{ id: 'far:cricket', every: [1.5, 6] }] }, k => {
    breath(k, 300, 0.7, 0.16, 0, 0.09, 0.5);
    for (let i = 0; i < 6; i++) {                                                                     // each insect has its own pulse and place
      const f = 3100 + 520 * i + 90 * k.rnd(), am = k.filter('bandpass', f, 6), t = k.tone({ f, gain: 0.03, a: 0.3, pan: (i % 2 ? 1 : -1) * (0.3 + 0.1 * i) }, am);
      k.lfo(t.gain, 11 + 2.3 * i, 0.028, 'triangle');
    }
    k.hiss({ f: 5200, q: 2.5, gain: 0.02, a: 0.3 });
  }),
  bed('machine', 'Machine room', { volume: 0.45, tonal: true, seconds: 12, details: [{ id: 'relay:click', every: [0.6, 4], volume: 0.7 }, { id: 'far:drip', every: [9, 28] }] }, k => {
    const lp = k.filter('lowpass', 520, 0.8);
    k.lfo(lp.frequency, 0.25, 90);
    for (const [f, type, gain, pan] of [[36.75, 'sine', 0.12, 0], [73.5, 'triangle', 0.12, -0.3], [73.75, 'triangle', 0.11, 0.3], [110.25, 'sawtooth', 0.07, 0]]) k.tone({ f, type, gain, pan, a: 0.2 }, lp);
    breath(k, 480, 0.9, 0.24, 0.4, 0.25, 0.5); breath(k, 1300, 1.4, 0.08, -0.5, 0.5, 0.4);
    for (let i = 0; i < 26; i++) {                                                                    // a belt with one worn tooth, two strokes a second
      const t = i * 0.5, worn = i % 8 === 3;
      k.body({ f: worn ? 240 : 150, modes: [[1, 1, 1], [2.7, 0.35, 0.5]], gain: worn ? 0.12 : 0.07, d: 0.08, t, pan: worn ? 0.4 : -0.2 });
    }
  }),
  bed('arcade', 'Arcade murmur', { volume: 0.4, details: [{ id: 'far:arcade', every: [1.2, 5] }, { id: 'coin:one', every: [6, 18], volume: 0.12 }] }, k => {
    breath(k, 420, 1.4, 0.3, -0.4, 0.21, 0.6); breath(k, 640, 1.6, 0.24, 0.45, 0.33, 0.7); breath(k, 1150, 2, 0.09, 0, 0.47, 0.8);   // voices without words
    const hum = k.filter('lowpass', 300);
    k.tone({ type: 'triangle', f: 60, gain: 0.05, a: 0.2 }, hum); k.tone({ type: 'triangle', f: 120.5, gain: 0.07, a: 0.2 }, hum);
    const lp = k.filter('lowpass', 900, 0.8, k.hall(1.8, 1, 1200)), notes = [62, 66, 69, 74, 71, 76];
    for (let i = 0; i < 40; i++) {                                                                    // cabinets three rows away
      const t = 14.6 * k.rnd();
      k.tone({ type: 'square', f: midi(notes[i % 6]), gain: 0.012 + 0.012 * k.rnd(), a: 0.004, hold: 0.04, d: 0.08, t, pan: k.rnd() * 1.6 - 0.8 }, lp);
    }
  }),
  bed('under', 'Under water', { volume: 0.5 }, k => {                                                 // heard through the closed filter, so it is made of lows
    breath(k, 110, 0.7, 0.5, -0.3, 0.09, 0.5); breath(k, 210, 1.2, 0.3, 0.35, 0.16, 0.6);
    for (let i = 0; i < 16; i++) {                                                                    // air on its way up, a few bubbles at a time
      const t = 14 * k.rnd(), pan = k.rnd() * 1.4 - 0.7;
      for (let j = 0; j < 5; j++) { const f = 190 + 260 * k.rnd(); k.tone({ f, to: f * 1.7, glide: 0.08, gain: 0.05 + 0.07 * k.rnd(), a: 0.008, d: 0.09, t: t + j * 0.07 + 0.03 * k.rnd(), pan }); }
    }
  }),
  bed('water', 'Water', { volume: 0.4 }, k => {
    breath(k, 420, 0.6, 0.4, -0.45, 0.15, 0.4); breath(k, 760, 0.8, 0.26, 0.45, 0.23, 0.5); breath(k, 1700, 0.9, 0.08, 0, 0.31, 0.6);
    for (let i = 0; i < 90; i++) {
      const f = 380 + 700 * k.rnd();
      k.tone({ f, to: f * (1.3 + 0.7 * k.rnd()), glide: 0.06, gain: 0.02 + 0.05 * k.rnd(), a: 0.006, d: 0.07, t: 14.6 * k.rnd(), pan: k.rnd() * 1.6 - 0.8 });
    }
  }),
];
