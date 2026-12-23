// The voices of the movers that the kernel has no sound for: a spring, a tile that dissolves, a curtain of slats, a roller that catches somebody.

function envelope(ctx, out, at, { gain, a = 0.004, d }) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
  g.connect(out);
  return g;
}
function tone(ctx, out, at, { f, to = f, d, gain, a, type = 'sine', wobble = 0 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + d);
  if (wobble) {
    const lfo = ctx.createOscillator(), deep = ctx.createGain();
    lfo.frequency.setValueAtTime(26, at); lfo.frequency.linearRampToValueAtTime(11, at + d);
    deep.gain.value = wobble;
    lfo.connect(deep).connect(osc.frequency);
    lfo.start(at); lfo.stop(at + d + 0.05);
  }
  osc.connect(envelope(ctx, out, at, { gain, a, d }));
  osc.start(at);
  osc.stop(at + d + 0.05);
}
function hiss(ctx, out, at, { f, to = f, q = 1, gain, a, d }) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (d + 0.05)), ctx.sampleRate), data = buffer.getChannelData(0), src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buffer;
  band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(f, at); band.frequency.exponentialRampToValueAtTime(to, at + d);
  src.connect(band).connect(envelope(ctx, out, at, { gain, a, d }));
  src.start(at);
}

export function sounds(app) {
  const say = (id, d) => app.audio.define(id, { bus: 'sfx', near: 3, far: 45, jitter: 0.04, ...d });
  say('logic:spring', { volume: 0.7, seconds: 0.9, caption: 'a spring lets go', make(ctx, out, at) {
    hiss(ctx, out, at, { f: 700, q: 0.8, gain: 0.6, d: 0.06 });
    tone(ctx, out, at, { f: 95, to: 42, gain: 0.8, d: 0.16 });
    tone(ctx, out, at + 0.01, { f: 150, to: 520, gain: 0.32, d: 0.5, type: 'triangle', wobble: 26 });
    hiss(ctx, out, at + 0.02, { f: 500, to: 2600, q: 0.7, gain: 0.22, a: 0.05, d: 0.45 });
  } });
  say('logic:fade', { volume: 0.4, seconds: 0.8, near: 2, far: 24, caption: 'a tile dissolves', make(ctx, out, at) {
    [1244, 932, 698, 466].forEach((f, i) => tone(ctx, out, at + i * 0.055, { f, to: f * 0.94, gain: 0.2, d: 0.3, type: 'triangle' }));
    hiss(ctx, out, at, { f: 5200, to: 1500, q: 1.2, gain: 0.16, a: 0.02, d: 0.4 });
  } });
  say('logic:back', { volume: 0.3, seconds: 0.6, near: 2, far: 20, make(ctx, out, at) {
    [466, 698, 932].forEach((f, i) => tone(ctx, out, at + i * 0.045, { f, gain: 0.18, d: 0.22, type: 'triangle' }));
  } });
  say('logic:slats', { volume: 0.5, seconds: 1.5, far: 40, caption: 'a shutter rattles', make(ctx, out, at) {
    for (let i = 0; i < 15; i++) {
      const t = at + i * 0.075 + Math.random() * 0.012, soft = 1 - i / 20;
      hiss(ctx, out, t, { f: 1500 + Math.random() * 900, q: 2.4, gain: 0.36 * soft, a: 0.002, d: 0.035 });
      tone(ctx, out, t, { f: 210 + (i % 3) * 40, to: 150, gain: 0.14 * soft, d: 0.04, type: 'triangle' });
    }
  } });
  say('logic:bump', { volume: 0.7, seconds: 0.6, caption: 'the sweeper catches somebody', make(ctx, out, at) {
    tone(ctx, out, at, { f: 130, to: 48, gain: 0.9, d: 0.2 });
    hiss(ctx, out, at, { f: 420, to: 180, q: 0.6, gain: 0.7, d: 0.12 });
    tone(ctx, out, at + 0.03, { f: 330, to: 170, gain: 0.16, d: 0.28, type: 'triangle', wobble: 18 });
  } });
}
