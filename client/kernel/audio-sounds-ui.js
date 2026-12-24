// Built-in sounds, part one: the interface, coins, machines and the big moments.
// Everything is tuned around D, the key of the city, so a chime never argues with the music.
import { sound, midi } from './audio-kit.js';

const D4 = 62, A4 = 69, D5 = 74, E5 = 76, FS5 = 78, A5 = 81, B5 = 83, D6 = 86;
const COIN = [[1, 0.9, 1], [1.48, 0.55, 0.75], [2.11, 0.4, 0.55], [2.58, 0.22, 0.4], [3.42, 0.12, 0.25]];
const LATCH = [[1, 1, 1], [2.71, 0.45, 0.5], [5.3, 0.2, 0.3]];

/** An electric-piano tine: round body, a short bright strike. */
function tine(k, note, t, gain, d, to) {
  const f = midi(note);
  k.tone({ f, gain, a: 0.003, d, t }, to);
  k.tone({ f: f * 2, gain: gain * 0.22, a: 0.002, d: d * 0.5, t }, to);
  k.tone({ f: f * 5.03, gain: gain * 0.1, a: 0.001, d: 0.09, t }, to);
}
/** Two detuned saws whose filter opens and closes: a small analogue brass section. */
function brass(k, note, t, gain, hold, d, to, bright = 2400) {
  const f = midi(note), lp = k.filter('lowpass', 300, 0.9, to), at = k.at + t;
  lp.frequency.setValueAtTime(f * 1.2, at);
  lp.frequency.exponentialRampToValueAtTime(bright, at + 0.09);
  lp.frequency.exponentialRampToValueAtTime(f * 1.5, at + 0.09 + hold + d);
  for (const detune of [-8, 7]) k.tone({ type: 'sawtooth', f, detune, gain: gain * 0.5, a: 0.025, hold, d, t }, lp);
}
function latch(k, t, f, gain) {
  k.hiss({ f: k.vary(2100, 0.1), q: 1.1, gain: gain * 0.7, a: 0.0006, d: 0.016, t });
  k.body({ f: k.vary(f), modes: LATCH, gain, d: 0.055, t });
}

const ui = [
  sound('ui:hover', { bus: 'ui', volume: 0.16, seconds: 0.1, variants: 2, jitter: 0.03 }, k => {
    k.body({ f: k.vary(620), modes: [[1, 1, 1], [2.4, 0.25, 0.5]], gain: 0.4, d: 0.035 });
    k.hiss({ f: 1900, q: 1, gain: 0.12, a: 0.001, d: 0.012 });
  }),
  sound('ui:click', { bus: 'ui', yields: 3, volume: 0.4, seconds: 0.18, variants: 3, jitter: 0.02 }, k => {
    latch(k, 0, 250, 0.6);
    latch(k, 0.055, 340, 0.2);
  }),
  sound('ui:tab', { bus: 'ui', yields: 2, volume: 0.32, seconds: 0.2, variants: 2, jitter: 0.02 }, k => {
    latch(k, 0, 410, 0.4);
    k.hiss({ f: 700, to: 1700, q: 0.8, gain: 0.1, a: 0.02, d: 0.07 });
  }),
  sound('ui:open', { bus: 'ui', volume: 0.42, seconds: 0.55 }, k => {
    latch(k, 0, 210, 0.35);
    k.hiss({ type: 'lowpass', f: 350, to: 1900, gain: 0.16, a: 0.06, d: 0.16 });
    tine(k, D5, 0.03, 0.2, 0.3); tine(k, A5, 0.09, 0.16, 0.38);
  }),
  sound('ui:close', { bus: 'ui', volume: 0.36, seconds: 0.45 }, k => {
    k.hiss({ type: 'lowpass', f: 1700, to: 300, gain: 0.15, a: 0.02, d: 0.15 });
    tine(k, A4, 0, 0.16, 0.22); tine(k, D4, 0.06, 0.2, 0.28);
    latch(k, 0.11, 190, 0.3);
  }),
  sound('ui:confirm', { bus: 'ui', yields: 2, volume: 0.55, seconds: 0.8 }, k => {
    latch(k, 0, 260, 0.3);
    tine(k, D5, 0.01, 0.26, 0.45); tine(k, FS5, 0.08, 0.24, 0.5); tine(k, A5, 0.15, 0.26, 0.6);
  }),
  sound('ui:error', { bus: 'ui', volume: 0.5, seconds: 0.5 }, k => {
    const lp = k.filter('lowpass', 900, 0.8, k.warm(2.2));
    for (const [t, n] of [[0, 50], [0.13, 49]]) {
      k.tone({ type: 'triangle', f: midi(n), gain: 0.5, a: 0.004, hold: 0.05, d: 0.12, t }, lp);
      k.tone({ type: 'sawtooth', f: midi(n) * 1.006, gain: 0.18, a: 0.004, hold: 0.05, d: 0.1, t }, lp);
      latch(k, t, 170, 0.25);
    }
  }),
  sound('ui:type', { bus: 'ui', volume: 0.22, seconds: 0.09, variants: 5, jitter: 0.05 }, k => {
    k.hiss({ f: k.vary(2600, 0.15), q: 1.3, gain: 0.3, a: 0.0005, d: 0.011 });
    k.body({ f: k.vary(480, 0.12), modes: LATCH, gain: 0.35, d: 0.03, t: 0.002 });
  }),
  sound('ui:notice', { bus: 'ui', yields: 1, volume: 0.42, seconds: 0.8 }, k => {
    tine(k, A5, 0, 0.25, 0.4); tine(k, E5, 0.1, 0.2, 0.55);
  }),
];

function clink(k, t, f, gain, d, to) {
  k.body({ f, modes: COIN, gain, d, t }, to);
  k.hiss({ f: 5200, q: 0.8, gain: gain * 0.35, a: 0.0005, d: 0.01, t }, to);
}
const coins = [
  sound('coin:one', { bus: 'sfx', volume: 0.42, seconds: 0.75, variants: 4, jitter: 0.03 }, k => {
    const soft = k.filter('lowpass', 8500);
    const f = k.vary(2050, 0.05);
    clink(k, 0, f, 0.4, 0.3, soft);
    clink(k, 0.07, f * 1.335, 0.5, 0.6, soft);
  }),
  sound('coin:many', { bus: 'sfx', volume: 0.6, seconds: 1.3, variants: 2, jitter: 0.02 }, k => {
    const soft = k.filter('lowpass', 8000);
    k.grains(22, 0.85, t => clink(k, t, k.vary(2200, 0.22), 0.12 + 0.16 * k.rnd(), 0.18 + 0.2 * k.rnd(), soft));
    k.body({ f: 260, modes: [[1, 1, 1], [1.8, 0.5, 0.6]], gain: 0.2, d: 0.12, t: 0.02 });
  }),
  sound('coin:insert', { bus: 'sfx', volume: 0.65, seconds: 1.2 }, k => {
    const soft = k.filter('lowpass', 7500);
    k.hiss({ f: 1900, to: 3400, q: 2.4, gain: 0.2, a: 0.03, d: 0.1 });                 // slides into the slot
    for (const [t, f] of [[0.13, 1750], [0.2, 2140], [0.255, 1600]]) clink(k, t, k.vary(f), 0.22, 0.12, soft);
    k.body({ f: 145, modes: LATCH, gain: 0.7, d: 0.11, t: 0.33 });                      // lands in the box
    clink(k, 0.335, 1480, 0.18, 0.2, soft);
    latch(k, 0.42, 330, 0.35);                                                          // the relay takes it
    tine(k, D5, 0.44, 0.14, 0.4); tine(k, D6, 0.5, 0.1, 0.5);
  }),
];

const machines = [
  sound('relay:click', { bus: 'sfx', volume: 0.4, seconds: 0.16, variants: 4, jitter: 0.05 }, k => {
    latch(k, 0, 380, 0.5);
    latch(k, 0.018 + 0.012 * k.rnd(), 520, 0.28);
    k.tone({ f: 1900, gain: 0.05, a: 0.001, d: 0.06 });
  }),
  sound('switch:flip', { bus: 'sfx', volume: 0.5, seconds: 0.25, variants: 2, jitter: 0.03 }, k => {
    k.hiss({ f: 900, q: 1.5, gain: 0.14, a: 0.01, d: 0.02 });
    latch(k, 0.03, 175, 0.8);
    latch(k, 0.05, 310, 0.35);
  }),
  sound('door:open', { bus: 'sfx', volume: 0.55, seconds: 0.9, variants: 2, jitter: 0.04 }, k => {
    latch(k, 0, 230, 0.5);
    k.hiss({ type: 'lowpass', f: 260, to: 1100, gain: 0.3, a: 0.12, d: 0.4, t: 0.06, colour: 'pink' });
    k.tone({ type: 'triangle', f: 78, to: 118, gain: 0.16, a: 0.08, d: 0.45, t: 0.05, vib: [23, 40] });
    k.body({ f: 120, modes: LATCH, gain: 0.35, d: 0.14, t: 0.5 });
  }),
  sound('door:close', { bus: 'sfx', volume: 0.6, seconds: 0.8, variants: 2, jitter: 0.04 }, k => {
    k.hiss({ type: 'lowpass', f: 1000, to: 280, gain: 0.26, a: 0.05, d: 0.25, colour: 'pink' });
    k.body({ f: 88, modes: LATCH, gain: 0.9, d: 0.22, t: 0.26 });
    latch(k, 0.33, 260, 0.35);
  }),
  sound('tape:click', { bus: 'sfx', volume: 0.5, seconds: 0.5 }, k => {
    latch(k, 0, 150, 0.8);
    latch(k, 0.035, 290, 0.4);
    k.hiss({ f: 2600, q: 0.5, gain: 0.035, a: 0.03, d: 0.4, t: 0.05 });
    k.tone({ type: 'triangle', f: 34, to: 88, gain: 0.12, a: 0.05, d: 0.3, t: 0.05 });   // the reels pick up speed
  }),
  sound('machine:loop', { bus: 'sfx', volume: 0.5, seconds: 4, loop: true, tonal: true, near: 3, far: 26 }, k => {
    const lp = k.filter('lowpass', 1100, 0.6, k.warm(1.4));
    k.tone({ type: 'sawtooth', f: 50, gain: 0.16 }, lp); k.tone({ type: 'triangle', f: 100.25, gain: 0.2 }, lp); k.tone({ f: 150, gain: 0.07 }, lp);
    const belt = k.hiss({ f: 700, q: 0.8, gain: 0.09, colour: 'pink' }); k.lfo(belt.gain, 2, 0.04);
    for (let i = 0; i < 10; i++) {                                                        // ten strokes, periodic with the loop
      const t = i * 0.5;
      k.body({ f: i % 2 ? 210 : 165, modes: LATCH, gain: 0.3, d: 0.09, t: t + 0.05 });
      k.hiss({ f: 1500, q: 1, gain: 0.1, a: 0.004, d: 0.07, t: t + 0.27 });
    }
  }),
  sound('neon:buzz', { bus: 'sfx', volume: 0.26, seconds: 4, loop: true, tonal: true, near: 1.5, far: 14 }, k => {
    const lp = k.filter('lowpass', 1500, 0.5), bp = k.filter('peaking', 720, 1.2, lp);
    bp.gain.value = 9;
    k.tone({ type: 'sawtooth', f: 100, gain: 0.12 }, bp); k.tone({ type: 'sawtooth', f: 100.5, gain: 0.1 }, bp); k.tone({ f: 50, gain: 0.06 }, lp);
    const fizz = k.hiss({ f: 3200, q: 1.5, gain: 0.02 }); k.lfo(fizz.gain, 25, 0.012);
  }),
];

const moments = [
  sound('portal:hum', { bus: 'sfx', volume: 0.5, seconds: 8, loop: true, tonal: true, stereo: true, near: 3, far: 22 }, k => {
    const lp = k.filter('lowpass', 620, 1.1);
    k.lfo(lp.frequency, 0.25, 260);
    for (const [n, g, pan] of [[38, 0.3, 0], [45, 0.2, -0.4], [50, 0.16, 0.4], [57, 0.07, 0]]) {
      const f = Math.round(midi(n) * 8) / 8;
      k.tone({ type: 'triangle', f, gain: g, pan }, lp); k.tone({ type: 'sawtooth', f: f + 0.25, gain: g * 0.22, pan: -pan }, lp);
    }
    const air = k.hiss({ f: 900, q: 3, gain: 0.05, colour: 'pink' }); k.lfo(air.filter.frequency, 0.125, 380);
  }),
  sound('portal:warp', { bus: 'sfx', volume: 0.9, seconds: 2.6, stereo: true, priority: 3, duck: { to: 0.35, ms: 1500 } }, k => {
    const room = k.hall(1.6, 0.5, 3000), lp = k.filter('lowpass', 250, 2.2, room);
    lp.frequency.setValueAtTime(220, k.at);
    lp.frequency.exponentialRampToValueAtTime(4200, k.at + 0.75);
    lp.frequency.exponentialRampToValueAtTime(160, k.at + 1.9);
    for (const [n, pan] of [[38, 0], [45, -0.6], [50, 0.6], [54, -0.3]]) {
      k.tone({ type: 'sawtooth', f: midi(n), to: midi(n + 12), glide: 0.9, gain: 0.14, a: 0.35, hold: 0.35, d: 0.9, pan }, lp);
    }
    k.hiss({ f: 300, to: 3600, glide: 0.8, q: 1.2, gain: 0.4, a: 0.6, d: 0.9, colour: 'pink' }, room);
    k.tone({ f: 120, to: 34, gain: 0.8, a: 0.004, d: 0.9, t: 0.8 });
    for (const [i, n] of [D5, A5, D6].entries()) tine(k, n, 0.82 + i * 0.07, 0.1, 0.9, room);
  }),
  sound('marquee:ignite', { bus: 'sfx', volume: 0.95, seconds: 3.2, stereo: true, priority: 3, far: 90, duck: { to: 0.4, ms: 1900 } }, k => {
    const room = k.hall(1.9, 0.4, 3600);
    k.body({ f: 95, modes: LATCH, gain: 0.8, d: 0.25 });                                   // the big switch
    for (const [i, t] of [0.12, 0.17, 0.27, 0.31].entries()) k.hiss({ f: 3800, q: 0.9, gain: 0.2 + i * 0.03, a: 0.001, d: 0.035, t });
    for (let i = 0; i < 16; i++) latch(k, 0.42 + i * 0.045, 320 + i * 22, 0.13);            // bulbs, one after another
    for (const [i, n] of [50, 57, 62, 66, 69, 74].entries()) brass(k, n, 0.42 + i * 0.07, 0.17, 0.75, 1.1, room, 2600);
    k.tone({ type: 'triangle', f: midi(38), gain: 0.32, a: 0.05, hold: 0.8, d: 1.1, t: 0.42 }, room);
    for (const [i, n] of [D5, FS5, A5, D6].entries()) tine(k, n, 1.05 + i * 0.08, 0.1, 1.1, room);
  }),
  sound('game:success', { bus: 'sfx', volume: 0.65, seconds: 1.5, stereo: true }, k => {
    const room = k.hall(1, 0.3);
    for (const [i, n] of [D5, FS5, A5, D6].entries()) tine(k, n, i * 0.085, 0.24, 0.55 + i * 0.12, room);
    k.tone({ type: 'triangle', f: midi(D4), gain: 0.2, a: 0.01, d: 0.8 }, room);
  }),
  sound('game:fail', { bus: 'sfx', volume: 0.6, seconds: 1.3 }, k => {
    const lp = k.filter('lowpass', 1300, 0.8);
    for (const [i, n] of [57, 55, 53, 50].entries()) {
      k.tone({ type: 'triangle', f: midi(n), to: midi(n - 0.35), gain: 0.34, a: 0.01, hold: 0.06, d: i === 3 ? 0.55 : 0.14, t: i * 0.15 }, lp);
      k.tone({ type: 'sawtooth', f: midi(n - 12), gain: 0.1, a: 0.01, hold: 0.06, d: i === 3 ? 0.5 : 0.12, t: i * 0.15 }, lp);
    }
  }),
  sound('game:levelup', { bus: 'sfx', volume: 0.8, seconds: 2.2, stereo: true, priority: 2, duck: { to: 0.5, ms: 1200 } }, k => {
    const room = k.hall(1.4, 0.35);
    for (const [i, n] of [62, 66, 69, 74, 78].entries()) brass(k, n, i * 0.09, 0.2, i === 4 ? 0.4 : 0.12, 0.6, room, 3000);
    for (const [i, n] of [D5, A5, D6, 90].entries()) tine(k, n, 0.45 + i * 0.07, 0.13, 0.8, room);
    k.tone({ f: midi(38), gain: 0.4, a: 0.01, d: 1, t: 0.36 }, room);
  }),
  sound('game:quarter', { bus: 'sfx', volume: 1, seconds: 6, stereo: true, priority: 5, far: 400, duck: { to: 0.15, ms: 4300 } }, k => {
    const room = k.hall(2.4, 0.55, 3200), soft = k.filter('lowpass', 7000, 0.7, room);
    for (let i = 0; i < 9; i++) {                                                          // a coin spins down on glass ...
      const t = 1.15 * (1 - (1 - i / 9) ** 0.55);
      clink(k, t, 1500 + i * 45, 0.13 + i * 0.012, 0.5, soft);
    }
    clink(k, 1.3, 1480, 0.35, 1.6, soft);                                                  // ... and lies still
    k.tone({ f: midi(26), gain: 0.55, a: 0.02, d: 3, t: 1.3 });
    for (const [i, n] of [38, 50, 57, 62, 66, 69, 76].entries()) brass(k, n, 1.35 + i * 0.12, 0.14, 1.6, 2, room, 1900);
    for (const [i, n] of [D5, E5, A5, B5, D6, 88, 93].entries()) tine(k, n, 2.1 + i * 0.17, 0.09, 1.6, room);
  }),
  sound('count:beep', { bus: 'sfx', volume: 0.55, seconds: 0.5, priority: 2 }, k => {
    latch(k, 0, 300, 0.25);
    tine(k, A4, 0, 0.4, 0.3);
    k.tone({ type: 'triangle', f: midi(57), gain: 0.25, a: 0.004, hold: 0.06, d: 0.2 });
  }),
  sound('count:go', { bus: 'sfx', volume: 0.8, seconds: 1.3, stereo: true, priority: 2 }, k => {
    const room = k.hall(0.9, 0.25);
    for (const n of [62, 69, 74, 81]) brass(k, n, 0, 0.22, 0.25, 0.7, room, 3600);
    tine(k, A5, 0, 0.3, 0.7, room);
    k.tone({ f: 130, to: 48, gain: 0.5, a: 0.002, d: 0.35 });
  }),
];

export default [...ui, ...coins, ...machines, ...moments];
