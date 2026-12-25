// What the hall answers with: glass under a good jump, the last bulb, a push off the globe, the floor that opens. The music itself is not made here.
// Everything is tuned to A minor pentatonic, so an answer never quarrels with the tape. Owner: W17.3.

function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.002, d = 0.2, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + a + d + 0.02);
}
function hiss(ctx, out, at, { f, to = f, gain = 0.3, a = 0.01, d = 0.2, q = 0.8 }) {
  const n = Math.ceil(ctx.sampleRate * (a + d + 0.02)), buf = ctx.createBuffer(1, n, ctx.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}
const glass = (ctx, out, at, f, gain, d) => { for (const [ratio, level, long] of [[1, 0.6, 1], [2.76, 0.22, 0.5], [5.4, 0.09, 0.22]]) tone(ctx, out, at, { f: f * ratio, gain: gain * level, d: d * long }); };

/** One voice: a rough source through the two rooms of a mouth. f: pitches it slides through, mouth: the two rooms, hertz. */
function voice(ctx, out, at, { f, mouth, gain = 0.3, a = 0.05, d = 0.6 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sawtooth';
  f.forEach((v, i) => (i ? o.frequency.exponentialRampToValueAtTime(v, at + (a + d) * i / (f.length - 1)) : o.frequency.setValueAtTime(v, at)));
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.setValueAtTime(gain, at + a + d * 0.35); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  for (const [i, room] of mouth.entries()) { const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = room; filter.Q.value = 5 - i; o.connect(filter).connect(g); }
  g.connect(out);
  o.start(at); o.stop(at + a + d + 0.02);
}
const OOH = [420, 900], AAH = [760, 1250], HEH = [560, 1750];

const SOUNDS = {
  'float-tile': [{ volume: 0.34, seconds: 0.7, variants: 2, jitter: 0, caption: '' }, (ctx, out, at) => { glass(ctx, out, at, 880, 0.7, 0.5); tone(ctx, out, at, { f: 220, to: 196, gain: 0.3, d: 0.1 }); }],
  'float-full': [{ volume: 0.42, seconds: 2.4, caption: 'the last bulb lights up' }, (ctx, out, at) => { [440, 523.25, 659.26, 880, 1318.5].forEach((f, i) => glass(ctx, out, at + i * 0.09, f, 0.42, 1.5 - i * 0.12)); }],
  'float-glass': [{ volume: 0.5, seconds: 1.1, variants: 2, jitter: 0.03, near: 4, far: 40, caption: 'the globe hums' }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 110, to: 104, gain: 0.55, d: 0.8 }); glass(ctx, out, at, 329.6, 0.22, 0.9); hiss(ctx, out, at, { f: 700, to: 300, gain: 0.3, d: 0.09 });
  }],
  'float-open': [{ volume: 0.5, seconds: 3.4, caption: 'the floor opens' }, (ctx, out, at) => {
    tone(ctx, out, at, { f: 82.4, to: 55, gain: 0.5, a: 0.4, d: 2.6 }); hiss(ctx, out, at, { f: 260, to: 1500, gain: 0.22, a: 1.1, d: 1.8 });
    for (let i = 0; i < 14; i++) glass(ctx, out, at + 0.35 + i * 0.13, [659.26, 783.99, 880, 1046.5, 1318.5][i * 3 % 5], 0.1, 0.4);
  }],
  // The regulars. Nobody says a word: a dozen throats when gravity lets go, hands on two and four, and laughing when the weight is back.
  'float-cheer': [{ volume: 0.42, seconds: 2, variants: 2, near: 8, far: 60, caption: 'the floor cheers' }, (ctx, out, at) => {
    [220, 262, 294, 330, 392, 440, 523, 587].forEach((f, i) => voice(ctx, out, at + 0.02 + (i * 5 % 8) * 0.035, { f: [f * 0.8, f * 1.35, f * 1.2, f * 0.85], mouth: i % 3 ? OOH : AAH, gain: 0.34, a: 0.09, d: 0.9 + (i * 3 % 5) * 0.16 }));
    hiss(ctx, out, at, { f: 1500, to: 900, gain: 0.12, a: 0.15, d: 1.4 });
  }],
  'float-clap': [{ volume: 0.3, seconds: 0.3, variants: 3, near: 6, far: 45, caption: '' }, (ctx, out, at) => { for (let i = 0; i < 6; i++) hiss(ctx, out, at + (i * 7 % 6) * 0.0035, { f: 1100 + i * 170, to: 800 + i * 120, gain: 0.5, a: 0.001, d: 0.05 + i * 0.012, q: 1.4 }); }],
  'float-laugh': [{ volume: 0.3, seconds: 1.8, variants: 2, near: 5, far: 30, caption: 'laughter' }, (ctx, out, at) => {
    [[196, 0, 5], [330, 0.22, 6], [262, 0.5, 4]].forEach(([f, late, times]) => { for (let i = 0; i < times; i++) voice(ctx, out, at + late + i * 0.17, { f: [f * (1.25 - i * 0.05), f * (1 - i * 0.04)], mouth: HEH, gain: 0.5 - i * 0.05, a: 0.015, d: 0.1 }); });
  }],
};

export function defineSounds(app) {
  for (const [name, [opts, make]] of Object.entries(SOUNDS)) app.audio.define(`club:${name}`, { ...opts, make });
}
