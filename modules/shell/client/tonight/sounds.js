// What the card is heard by: the punch of the machine, and stiff paper that slides.

/** A second of noise, made once. */
let grain = null;
function noise(ctx) {
  if (grain?.sampleRate === ctx.sampleRate) return grain;
  grain = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = grain.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 1073741823.5 - 1; }
  return grain;
}

/** A burst of noise through a filter: type, frequency, sharpness, beginning, rise, fall, loudness. */
function burst(ctx, out, at, { type, f, to = f, q = 1, t = 0, rise = 0.002, fall, gain }) {
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx);
  filter.type = type; filter.Q.value = q;
  filter.frequency.setValueAtTime(f, at + t);
  filter.frequency.exponentialRampToValueAtTime(to, at + t + rise + fall);
  g.gain.setValueAtTime(0.0001, at + t);
  g.gain.exponentialRampToValueAtTime(gain, at + t + rise);
  g.gain.exponentialRampToValueAtTime(0.0001, at + t + rise + fall);
  src.connect(filter).connect(g).connect(out);
  src.start(at + t, (t * 7) % 0.4);
  src.stop(at + t + rise + fall + 0.02);
}
function tone(ctx, out, at, { f, to = f, t = 0, fall, gain, type = 'sine' }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, at + t);
  o.frequency.exponentialRampToValueAtTime(to, at + t + fall);
  g.gain.setValueAtTime(gain, at + t);
  g.gain.exponentialRampToValueAtTime(0.0001, at + t + fall);
  o.connect(g).connect(out);
  o.start(at + t);
  o.stop(at + t + fall + 0.02);
}

export function defineSounds(app) {
  // The lever comes down, the die goes through the paper into its bed, and a spring lets go.
  app.audio.define('shell:punch', {
    bus: 'ui', volume: 0.55, seconds: 0.5, caption: 'A punch clacks',
    make(ctx, out, at) {
      burst(ctx, out, at, { type: 'highpass', f: 3200, fall: 0.02, gain: 0.22 });
      burst(ctx, out, at, { type: 'bandpass', f: 1500, to: 700, q: 1.6, t: 0.07, fall: 0.06, gain: 0.95 });
      tone(ctx, out, at, { f: 210, to: 74, t: 0.07, fall: 0.11, gain: 0.75 });
      tone(ctx, out, at, { f: 1870, t: 0.072, fall: 0.05, gain: 0.12, type: 'square' });
      burst(ctx, out, at, { type: 'highpass', f: 4200, t: 0.2, fall: 0.03, gain: 0.16 });
      tone(ctx, out, at, { f: 640, to: 610, t: 0.2, fall: 0.16, gain: 0.05, type: 'triangle' });
    },
  });
  app.audio.define('shell:card', {
    bus: 'ui', volume: 0.3, seconds: 0.35, caption: 'Paper slides',
    make(ctx, out, at) {
      burst(ctx, out, at, { type: 'bandpass', f: 1800, to: 4200, q: 0.7, rise: 0.08, fall: 0.16, gain: 0.5 });
      burst(ctx, out, at, { type: 'highpass', f: 5200, t: 0.21, fall: 0.03, gain: 0.25 });
    },
  });
}
