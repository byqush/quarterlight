// What one hears of the machines and of the Pit. Every warning lasts as long as its sign and rises towards the blow, so one can fight with the eyes somewhere else. Owner: W15.3.
// Blows that land and machines that come apart are heard through fight/feel.js.
import { clang, noise, tone } from '../lib.js';

export function defineSounds(app) {
  const add = (name, d, make) => app.audio.define(`arena:${name}`, { bus: 'sfx', volume: 0.6, seconds: 1, near: 6, far: 50, priority: 2, ...d, make });

  // ── signs: the time from the beginning to the blow is that of server/foes/minds.js ──
  add('foe-hit', { caption: 'A meter winds up', seconds: 0.8 }, (ctx, out, at) => {
    for (let i = 0; i < 7; i++) noise(ctx, out, at + i * 0.085, { f: 1700 + i * 160, gain: 0.16 + i * 0.03, d: 0.025, q: 4 });
    tone(ctx, out, at, { f: 150, to: 430, gain: 0.2, a: 0.45, d: 0.22, type: 'triangle' });
  });
  add('foe-spit', { caption: 'A till is about to spit', seconds: 0.9 }, (ctx, out, at) => {
    for (let i = 0; i < 5; i++) tone(ctx, out, at + i * 0.15, { f: 620 * 1.12 ** i, gain: 0.14, d: 0.09, type: 'square' });
    noise(ctx, out, at + 0.72, { f: 900, to: 2600, gain: 0.3, a: 0.08, d: 0.05, q: 2 });
  });
  add('foe-charge', { caption: 'A clamp lines up', seconds: 1.1, volume: 0.75 }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 62, to: 190, gain: 0.34, a: 0.6, d: 0.45, type: 'sawtooth' }); tone(ctx, out, at, { f: 125, to: 385, gain: 0.12, a: 0.6, d: 0.45, type: 'sawtooth' });
    noise(ctx, out, at + 0.6, { f: 500, to: 1900, gain: 0.45, a: 0.3, d: 0.18, q: 0.8 });
  });
  add('foe-slam', { caption: 'A stamp hangs overhead', seconds: 1.1, volume: 0.75 }, (ctx, out, at) => {
    for (const t of [0, 0.24, 0.48]) tone(ctx, out, at + t, { f: 880, to: 840, gain: 0.16, d: 0.12, type: 'triangle' });
    tone(ctx, out, at + 0.68, { f: 1300, to: 190, gain: 0.26, a: 0.02, d: 0.28 });
  });
  add('foe-sweep', { caption: 'A turnstile turns back to swing', seconds: 1.2, volume: 0.8 }, (ctx, out, at) => {
    for (let i = 0; i < 9; i++) clang(ctx, out, at + (i / 9) ** 0.8 * 0.98, { f: 150 + i * 16, gain: 0.13 + i * 0.012, d: 0.12, bright: 0.6 });
    tone(ctx, out, at, { f: 70, to: 130, gain: 0.25, a: 0.7, d: 0.3, type: 'triangle' });
  });

  // ── and what comes at their end ──
  add('foe-did-hit', { caption: '', seconds: 0.3, volume: 0.5 }, (ctx, out, at) => { noise(ctx, out, at, { f: 700, to: 260, gain: 0.5, d: 0.12 }); tone(ctx, out, at, { f: 120, to: 55, gain: 0.45, d: 0.12 }); });
  add('foe-did-spit', { caption: '', seconds: 0.7, volume: 0.6 }, (ctx, out, at) => { for (const t of [0, 0.19, 0.38]) { tone(ctx, out, at + t, { f: 480, to: 150, gain: 0.4, d: 0.09, type: 'triangle' }); clang(ctx, out, at + t, { f: 1500, gain: 0.12, d: 0.14 }); } });
  add('foe-did-charge', { caption: 'A clamp snaps shut', seconds: 0.7, priority: 3 }, (ctx, out, at) => { clang(ctx, out, at, { f: 330, gain: 0.4, d: 0.4 }); tone(ctx, out, at, { f: 110, to: 40, gain: 0.6, d: 0.2 }); noise(ctx, out, at + 0.12, { f: 3000, to: 900, gain: 0.2, d: 0.4, q: 0.7 }); });
  add('foe-did-slam', { caption: 'A stamp comes down', seconds: 0.9, volume: 0.85, priority: 3 }, (ctx, out, at) => { tone(ctx, out, at, { f: 95, to: 30, gain: 0.9, d: 0.38 }); noise(ctx, out, at, { f: 420, to: 120, gain: 0.6, d: 0.22, q: 0.6 }); clang(ctx, out, at + 0.02, { f: 180, gain: 0.2, d: 0.5, bright: 0.5 }); });
  add('foe-did-sweep', { caption: 'Iron bars swing', seconds: 0.8, volume: 0.8, priority: 3 }, (ctx, out, at) => { for (const t of [0, 0.13, 0.28]) noise(ctx, out, at + t, { f: 380, to: 1300, gain: 0.55 - t, a: 0.05, d: 0.1, q: 1 }); clang(ctx, out, at + 0.05, { f: 210, gain: 0.25, d: 0.5 }); });
  add('foe-stun', { caption: 'A machine is out of step', seconds: 0.6 }, (ctx, out, at) => { tone(ctx, out, at, { f: 700, to: 160, gain: 0.25, d: 0.3, type: 'square' }); for (let i = 0; i < 4; i++) noise(ctx, out, at + i * 0.07, { f: 3400, gain: 0.2, d: 0.03, q: 3 }); });
  add('foe-step', { caption: '', seconds: 0.2, volume: 0.22, near: 3, far: 18, priority: 0, yields: 2 }, (ctx, out, at) => { noise(ctx, out, at, { f: 900, to: 400, gain: 0.5, d: 0.04, q: 1.5 }); tone(ctx, out, at, { f: 180, to: 90, gain: 0.35, d: 0.05 }); });
  add('foe-bit', { caption: '', seconds: 0.4, volume: 0.32, near: 4, far: 26, priority: 0, jitter: 0.1, yields: 2 }, (ctx, out, at) => clang(ctx, out, at, { f: 520, gain: 0.35, d: 0.22, bright: 0.8 }));

  // ── the Pit ──
  add('pit-lift', { caption: 'The lift goes down', seconds: 1.9, volume: 0.7 }, (ctx, out, at) => {
    clang(ctx, out, at, { f: 240, gain: 0.4, d: 0.3 }); tone(ctx, out, at + 0.08, { f: 130, to: 52, gain: 0.4, a: 0.1, d: 1.1, type: 'sawtooth' }); noise(ctx, out, at + 0.1, { f: 900, to: 260, gain: 0.35, a: 0.15, d: 1, q: 0.7 });
    clang(ctx, out, at + 1.3, { f: 120, gain: 0.5, d: 0.5, bright: 0.5 });
  });
  add('pit-shutter', { caption: 'Shutters rattle', seconds: 1.2, volume: 0.75, near: 10, far: 70 }, (ctx, out, at) => { for (let i = 0; i < 15; i++) noise(ctx, out, at + i * 0.058, { f: 1100 + (i % 3) * 420, gain: 0.34, d: 0.045, q: 2.4 }); clang(ctx, out, at + 0.9, { f: 160, gain: 0.35, d: 0.3, bright: 0.5 }); });
  add('pit-horn', { caption: 'A horn: the next wave', bus: 'sfx', seconds: 1.4, volume: 0.6 }, (ctx, out, at) => { for (const [f, g] of [[146, 0.32], [185, 0.22], [220, 0.2]]) tone(ctx, out, at, { f, to: f * 0.985, gain: g, a: 0.06, d: 0.95, type: 'sawtooth' }); });
  add('pit-clear', { caption: 'The wave is cleared', seconds: 1.6, volume: 0.65, priority: 3 }, (ctx, out, at) => { [392, 494, 587, 784].forEach((f, i) => { tone(ctx, out, at + i * 0.1, { f, gain: 0.28, d: 0.55, type: 'triangle' }); tone(ctx, out, at + i * 0.1, { f: f * 2, gain: 0.08, d: 0.4 }); }); });
  add('pit-plate', { caption: 'The plate is lit', seconds: 1.4, volume: 0.6, priority: 3 }, (ctx, out, at) => { for (const [f, t] of [[523, 0], [784, 0.16]]) { tone(ctx, out, at + t, { f, gain: 0.3, a: 0.01, d: 1 }); tone(ctx, out, at + t, { f: f * 2.01, gain: 0.08, d: 0.7 }); } });
  add('pit-rise', { caption: 'You are about to go up', seconds: 2, volume: 0.5 }, (ctx, out, at) => tone(ctx, out, at, { f: 196, to: 784, gain: 0.35, a: 1.7, d: 0.25, type: 'triangle' }));
  add('pit-coin', { caption: '', bus: 'ui', seconds: 0.4, volume: 0.5 }, (ctx, out, at) => { tone(ctx, out, at, { f: 1318, gain: 0.25, d: 0.07, type: 'triangle' }); tone(ctx, out, at + 0.06, { f: 1760, gain: 0.25, d: 0.22, type: 'triangle' }); });
  add('pit-won', { caption: 'All ten waves', seconds: 3, volume: 0.7, priority: 3 }, (ctx, out, at) => { [262, 330, 392, 523, 659, 784].forEach((f, i) => { tone(ctx, out, at + i * 0.13, { f, gain: 0.26, d: 1.5 - i * 0.1, type: 'triangle' }); tone(ctx, out, at + i * 0.13, { f: f * 1.005, gain: 0.12, d: 1.2, type: 'sawtooth' }); }); });
}
