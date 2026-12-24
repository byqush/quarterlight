// What the shut chute sounds like: enamel that shakes, a clock in a hurry, a machine that insists. Every sound is made here, none is a recording. Owner: W13.2.

function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.003, d = 0.2, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + a + d + 0.02);
}
function hiss(ctx, out, at, { f, to = f, gain = 0.3, a = 0.004, d = 0.2, q = 0.8 }) {
  const n = Math.ceil(ctx.sampleRate * (a + d + 0.02)), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}
/** A struck sheet of enamelled steel. */
const sheet = (ctx, out, at, f, gain, d) => { for (const [ratio, level, long] of [[1, 0.5, 1], [1.73, 0.3, 0.7], [2.41, 0.22, 0.5], [3.9, 0.12, 0.3]]) tone(ctx, out, at, { f: f * ratio, to: f * ratio * 0.985, gain: gain * level, d: d * long }); };
const relay = (ctx, out, at, gain) => { hiss(ctx, out, at, { f: 3200, to: 1500, gain, d: 0.025, q: 1.4 }); tone(ctx, out, at, { f: 420, to: 180, gain: gain * 0.7, d: 0.04, type: 'triangle' }); };

const SOUNDS = {
  rattle: [{ volume: 0.5, seconds: 0.5, variants: 3, jitter: 0.05, near: 4, far: 40, caption: 'a plate rattles' }, (c, o, at) => { for (let i = 0; i < 8; i++) sheet(c, o, at + i * 0.05, 310 + (i % 3) * 34, 0.34, 0.09); }],
  drop: [{ volume: 0.55, seconds: 1.5, variants: 2, near: 4, far: 50, caption: 'a plate drops away' }, (c, o, at) => { relay(c, o, at, 0.5); hiss(c, o, at, { f: 900, to: 200, gain: 0.2, a: 0.1, d: 0.6 }); sheet(c, o, at + 0.72, 190, 0.6, 0.7); }],
  home: [{ volume: 0.3, seconds: 0.6, variants: 2, near: 4, far: 34, caption: '' }, (c, o, at) => { sheet(c, o, at, 392, 0.4, 0.3); relay(c, o, at + 0.05, 0.4); }],
  bulb: [{ volume: 0.4, seconds: 0.8, variants: 2, near: 5, far: 34, caption: 'a lamp comes on' }, (c, o, at) => { relay(c, o, at, 0.6); tone(c, o, at + 0.03, { f: 523.25, gain: 0.2, a: 0.02, d: 0.6 }); tone(c, o, at + 0.03, { f: 1046.5, gain: 0.07, a: 0.02, d: 0.35 }); }],
  hurry: [{ volume: 0.34, seconds: 2, loop: true, bus: 'sfx', near: 8, far: 46, caption: 'a clock in a hurry' }, (c, o, at) => {
    for (let i = 0; i < 12; i++) { const t = at + i / 6; hiss(c, o, t, { f: i % 2 ? 2100 : 2700, gain: 0.5, d: 0.02, q: 3 }); tone(c, o, t, { f: i % 2 ? 520 : 690, gain: 0.16, d: 0.03, type: 'triangle' }); }
  }],
  hum: [{ volume: 0.4, seconds: 2, loop: true, bus: 'sfx', near: 6, far: 30, caption: 'the meter hums' }, (c, o, at) => {
    for (const [f, gain, type] of [[55, 0.4, 'sawtooth'], [110, 0.18, 'sawtooth'], [110.5, 0.16, 'square'], [220, 0.06, 'sawtooth']]) {
      const osc = c.createOscillator(), g = c.createGain(), low = c.createBiquadFilter();
      osc.type = type; osc.frequency.value = f; g.gain.value = gain; low.type = 'lowpass'; low.frequency.value = 520;
      osc.connect(low).connect(g).connect(o); osc.start(at); osc.stop(at + 2);
    }
  }],
  tick: [{ volume: 0.5, seconds: 0.7, near: 6, far: 40, caption: 'a number goes by' }, (c, o, at) => { relay(c, o, at, 0.8); tone(c, o, at, { f: 330, gain: 0.35, d: 0.45, type: 'square' }); tone(c, o, at, { f: 165, gain: 0.35, d: 0.5, type: 'triangle' }); }],
  siren: [{ volume: 0.42, seconds: 1.9, near: 8, far: 50, caption: 'a siren' }, (c, o, at) => {
    for (const [f, g] of [[440, 0.3], [443, 0.22]]) { tone(c, o, at, { f, to: f * 1.68, gain: g, a: 0.75, d: 0.2, type: 'sawtooth' }); tone(c, o, at + 0.9, { f: f * 1.68, to: f, gain: g, a: 0.1, d: 0.8, type: 'sawtooth' }); }
  }],
  thanks: [{ volume: 0.45, seconds: 1.3, near: 6, far: 36, caption: 'the meter says thank you' }, (c, o, at) => { [523.25, 659.26, 783.99, 1046.5].forEach((f, i) => tone(c, o, at + i * 0.1, { f, gain: 0.26, d: 0.5, type: 'square' })); hiss(c, o, at + 0.42, { f: 5200, gain: 0.12, d: 0.4 }); }],
  cut: [{ volume: 0.6, seconds: 1.6, near: 8, far: 50, caption: 'everything goes out' }, (c, o, at) => { relay(c, o, at, 1); tone(c, o, at, { f: 210, to: 26, gain: 0.55, d: 1.2, type: 'sawtooth' }); }],
  case: [{ volume: 0.6, seconds: 2.4, near: 6, far: 50, caption: 'sheet metal falls' }, (c, o, at) => {
    relay(c, o, at, 0.9);
    [[0.45, 150, 0.6], [0.62, 118, 0.7], [0.78, 176, 0.5], [0.95, 96, 0.8], [1.18, 210, 0.25]].forEach(([t, f, g]) => { sheet(c, o, at + t, f, g, 0.9); hiss(c, o, at + t, { f: 700, to: 220, gain: g * 0.5, d: 0.16 }); });
  }],
  quarter: [{ volume: 0.55, seconds: 2.6, near: 5, far: 36, caption: 'something small rolls into the tray' }, (c, o, at) => {
    relay(c, o, at, 0.5);
    for (let i = 0; i < 9; i++) { const t = at + 0.35 + 0.62 * (1 - 0.72 ** i); sheet(c, o, t, 1480 + (i % 2) * 90, 0.34 * 0.8 ** i, 0.22); }
    sheet(c, o, at + 1.25, 1318.5, 0.3, 1.1);
  }],
  lid: [{ volume: 0.5, seconds: 1.5, near: 5, far: 44, caption: 'an iron lid swings open' }, (c, o, at) => { relay(c, o, at, 0.7); hiss(c, o, at + 0.08, { f: 320, to: 760, gain: 0.35, a: 0.25, d: 0.5, q: 5 }); tone(c, o, at + 0.1, { f: 92, to: 128, gain: 0.3, a: 0.2, d: 0.5, type: 'sawtooth' }); sheet(c, o, at + 0.78, 122, 0.6, 0.6); }],
};
export const sound = name => `hunt:nerve-${name}`;

export function defineSounds(app) {
  for (const [name, [opts, make]] of Object.entries(SOUNDS)) app.audio.define(sound(name), { ...opts, make });
}
