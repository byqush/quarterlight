// What the sounds of this part are made of; the audio kernel records each of them once and replays it. Owner: W12.5.
// f: where the pitch starts, to: where it ends (Hz), a: seconds until it is loudest, d: seconds until it is gone, q: how narrow the band is.

function shape(ctx, at, gain, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  return g;
}

export function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.002, d = 0.2, type = 'sine' }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  o.connect(shape(ctx, at, gain, a, d)).connect(out);
  o.start(at); o.stop(at + a + d + 0.02);
}

export function noise(ctx, out, at, { f, to = f, gain = 0.4, a = 0.002, d = 0.1, q = 0.9 }) {
  const long = a + d + 0.02, buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * long), ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource(), band = ctx.createBiquadFilter();
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  band.type = 'bandpass'; band.Q.value = q;
  band.frequency.setValueAtTime(f, at); band.frequency.exponentialRampToValueAtTime(to, at + a + d);
  src.connect(band).connect(shape(ctx, at, gain, a, d)).connect(out);
  src.start(at);
}
