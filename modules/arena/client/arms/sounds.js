// The sounds of the arms, all made by code. Owner: W15.2. What becomes of a blow (held, turned back, broken) is heard from fight/feel.js; here is the hand.
import { clang, noise, tone } from '../lib.js';

export function defineSounds(app) {
  const add = (name, d, make) => app.audio.define(`arena:arm-${name}`, { bus: 'sfx', volume: 0.6, seconds: 0.4, near: 4, far: 40, caption: '', ...d, make });
  // ── through the air ──
  add('lever', { seconds: 0.25 }, (c, o, at) => { noise(c, o, at, { f: 900, to: 2600, gain: 0.8, a: 0.05, d: 0.1, q: 1.4 }); tone(c, o, at, { f: 210, to: 120, gain: 0.18, a: 0.03, d: 0.1 }); });
  add('board', { seconds: 0.45 }, (c, o, at) => { noise(c, o, at, { f: 260, to: 900, gain: 1, a: 0.11, d: 0.22, q: 0.8 }); noise(c, o, at + 0.05, { f: 90, gain: 0.7, a: 0.08, d: 0.2, q: 3 }); });
  add('plunger', { seconds: 0.4 }, (c, o, at) => { noise(c, o, at, { f: 1800, to: 700, gain: 0.5, a: 0.03, d: 0.1, q: 1.6 }); for (let i = 0; i < 5; i++) tone(c, o, at + 0.07 + i * 0.032, { f: 1150 - i * 90, gain: 0.15 * (1 - i * 0.17), d: 0.05, type: 'triangle' }); });
  add('heavy', { seconds: 0.55, volume: 0.7 }, (c, o, at) => { noise(c, o, at, { f: 300, to: 1500, gain: 1, a: 0.08, d: 0.24, q: 0.9 }); tone(c, o, at, { f: 160, to: 60, gain: 0.5, a: 0.04, d: 0.26 }); });
  // ── leaving the hand ──
  add('slinger', { seconds: 0.3 }, (c, o, at) => { tone(c, o, at, { f: 320, to: 120, gain: 0.5, d: 0.05, type: 'triangle' }); tone(c, o, at + 0.004, { f: 3150, gain: 0.22, d: 0.14 }); tone(c, o, at + 0.004, { f: 4720, gain: 0.12, d: 0.1 }); noise(c, o, at, { f: 3800, gain: 0.35, d: 0.03 }); });
  add('fan', { seconds: 0.5, volume: 0.7 }, (c, o, at) => { for (let i = 0; i < 5; i++) { const t = at + i * 0.014; tone(c, o, t, { f: 340, to: 110, gain: 0.35, d: 0.06, type: 'triangle' }); tone(c, o, t, { f: 2700 + i * 340, gain: 0.14, d: 0.24 }); } noise(c, o, at, { f: 2600, to: 900, gain: 0.5, d: 0.09 }); });
  add('bulb', { seconds: 0.4 }, (c, o, at) => { noise(c, o, at, { f: 420, to: 1100, gain: 0.8, a: 0.07, d: 0.14, q: 1 }); tone(c, o, at + 0.03, { f: 1900, to: 2500, gain: 0.1, a: 0.04, d: 0.18 }); });
  add('burst', { seconds: 0.7, volume: 0.75, near: 6, far: 60, caption: 'A bulb bursts' }, (c, o, at) => {
    noise(c, o, at, { f: 900, to: 160, gain: 1, d: 0.26, q: 0.6 }); tone(c, o, at, { f: 150, to: 45, gain: 0.8, d: 0.22 });
    for (let i = 0; i < 9; i++) tone(c, o, at + 0.02 + Math.random() * 0.3, { f: 2400 + Math.random() * 3600, gain: 0.09, d: 0.05 + Math.random() * 0.08 });
  });
  add('ping', { seconds: 0.25, volume: 0.45, near: 3, far: 30 }, (c, o, at) => { tone(c, o, at, { f: 2900 + Math.random() * 900, gain: 0.35, d: 0.16 }); noise(c, o, at, { f: 4200, gain: 0.3, d: 0.02 }); });
  // ── one's own blow, felt before the server has answered ──
  add('hit', { seconds: 0.2, volume: 0.7 }, (c, o, at) => { tone(c, o, at, { f: 230, to: 70, gain: 0.9, d: 0.09 }); noise(c, o, at, { f: 1300, to: 500, gain: 0.7, d: 0.05 }); });
  add('hit-heavy', { seconds: 0.35, volume: 0.8 }, (c, o, at) => { tone(c, o, at, { f: 170, to: 42, gain: 1, d: 0.2 }); noise(c, o, at, { f: 900, to: 240, gain: 0.9, d: 0.11, q: 0.7 }); });
  // ── in the hand ──
  add('full', { seconds: 0.25, volume: 0.5 }, (c, o, at) => { tone(c, o, at, { f: 880, gain: 0.35, d: 0.09, type: 'triangle' }); tone(c, o, at + 0.045, { f: 1320, gain: 0.35, d: 0.14, type: 'triangle' }); });
  add('swap', { seconds: 0.3, volume: 0.5 }, (c, o, at) => { noise(c, o, at, { f: 1500, to: 700, gain: 0.5, a: 0.03, d: 0.07 }); clang(c, o, at + 0.09, { f: 620, gain: 0.14, d: 0.12, bright: 0.6 }); });
  add('shield-up', { seconds: 0.3, volume: 0.5 }, (c, o, at) => { noise(c, o, at, { f: 500, to: 1200, gain: 0.5, a: 0.03, d: 0.08 }); clang(c, o, at + 0.05, { f: 300, gain: 0.18, d: 0.18, bright: 0.4 }); });
  add('wait', { seconds: 0.15, volume: 0.35 }, (c, o, at) => { tone(c, o, at, { f: 190, to: 150, gain: 0.5, d: 0.07, type: 'triangle' }); });
  add('take', { seconds: 0.5, volume: 0.6 }, (c, o, at) => { clang(c, o, at, { f: 520, gain: 0.22, d: 0.25, bright: 0.7 }); tone(c, o, at + 0.08, { f: 660, gain: 0.25, d: 0.12, type: 'triangle' }); tone(c, o, at + 0.16, { f: 990, gain: 0.25, d: 0.2, type: 'triangle' }); });
  // ── the dummy ──
  add('spring', { seconds: 0.7, volume: 0.5, near: 3, far: 30 }, (c, o, at) => { for (let i = 0; i < 7; i++) tone(c, o, at + i * 0.06, { f: 240 - i * 9 + (i % 2) * 46, gain: 0.3 * 0.78 ** i, d: 0.08, type: 'triangle' }); });
  add('fall', { seconds: 0.6, volume: 0.65, near: 4, far: 40, caption: 'A dummy falls over' }, (c, o, at) => { noise(c, o, at + 0.16, { f: 240, to: 90, gain: 1, d: 0.2, q: 0.7 }); tone(c, o, at + 0.16, { f: 110, to: 48, gain: 0.7, d: 0.18 }); clang(c, o, at + 0.2, { f: 190, gain: 0.2, d: 0.3, bright: 0.4 }); });
}
