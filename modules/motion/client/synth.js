// The few things every sound of movement is made of. The audio kernel records each sound once and replays it. Owner: L03.
// f: where the pitch starts, to: where it ends (Hz), a: seconds until it is loudest, d: seconds until it is gone, q: how narrow the band is.

export function tone(ctx, out, at, { f, to = f, gain = 0.3, a = 0.002, d = 0.2, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + a + d + 0.02);
}

function hiss(ctx, seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), data = buf.getChannelData(0), src = ctx.createBufferSource();
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  src.buffer = buf;
  return src;
}

export function noise(ctx, out, at, { f, to = f, gain = 0.4, a = 0.002, d = 0.1, q = 0.9 }) {
  const src = hiss(ctx, a + d + 0.02), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at); filter.frequency.exponentialRampToValueAtTime(to, at + a + d);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + a); g.gain.exponentialRampToValueAtTime(0.0004, at + a + d);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}

/** Noise that goes on for a whole loop, its loudness swinging `rate` times a second by `deep`. Whole numbers of swings per loop leave no seam. */
export function band(ctx, out, at, seconds, { f, q, gain, rate = 0, deep = 0, wave = 'sine' }) {
  const src = hiss(ctx, seconds), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  filter.type = 'bandpass'; filter.frequency.value = f; filter.Q.value = q;
  g.gain.value = gain;
  if (rate) {
    const swing = ctx.createOscillator(), by = ctx.createGain();
    swing.type = wave; swing.frequency.value = rate; by.gain.value = gain * deep;
    swing.connect(by).connect(g.gain);
    swing.start(at); swing.stop(at + seconds);
  }
  src.connect(filter).connect(g).connect(out);
  src.start(at);
}
