// Three sounds of the workbench: a plug that goes home, a cable that is pulled out, a pair of cutters.

/** A short burst of filtered noise. */
function hiss(ctx, out, at, { f, q = 1, gain, d }) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * d), ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
  const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer;
  band.type = 'bandpass'; band.frequency.value = f; band.Q.value = q;
  g.gain.value = gain;
  src.connect(band).connect(g).connect(out);
  src.start(at);
}

/** A struck piece of metal or bakelite: a tone that falls a little and dies away. */
function knock(ctx, out, at, { f, to = f * 0.8, gain, d, type = 'sine' }) {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + d);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + d + 0.02);
}

export function sounds(app) {
  const { audio } = app, near = { bus: 'sfx', near: 6, far: 60, jitter: 0.03 };
  audio.define('logic:clunk', { ...near, volume: 0.7, seconds: 0.6, caption: 'a plug clunks into its socket', make(ctx, out, at) {
    hiss(ctx, out, at, { f: 2600, gain: 0.5, d: 0.03 });
    knock(ctx, out, at + 0.045, { f: 170, to: 70, gain: 0.8, d: 0.16 });
    hiss(ctx, out, at + 0.045, { f: 900, gain: 0.7, d: 0.07 });
    knock(ctx, out, at + 0.05, { f: 523, to: 520, gain: 0.16, d: 0.4, type: 'triangle' });
    knock(ctx, out, at + 0.09, { f: 784, to: 782, gain: 0.12, d: 0.42, type: 'triangle' });
  } });
  audio.define('logic:pull', { ...near, volume: 0.45, seconds: 0.3, make(ctx, out, at) {
    hiss(ctx, out, at, { f: 1500, q: 0.8, gain: 0.5, d: 0.12 });
    knock(ctx, out, at + 0.02, { f: 240, to: 420, gain: 0.35, d: 0.09 });
  } });
  audio.define('logic:snip', { ...near, volume: 0.6, seconds: 0.35, caption: 'a wire is cut', make(ctx, out, at) {
    hiss(ctx, out, at, { f: 4200, q: 1.5, gain: 0.7, d: 0.035 });
    hiss(ctx, out, at + 0.055, { f: 3200, q: 1.2, gain: 0.8, d: 0.05 });
    knock(ctx, out, at + 0.06, { f: 1250, to: 700, gain: 0.2, d: 0.16, type: 'triangle' });
  } });
}
