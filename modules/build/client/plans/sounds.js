// The Raising has an instrument of its own: struck glass over a soft reed. Pours pluck it, the finale plays it from the bottom to the top.
const ROOT = 196;                                      // G, the key most of the city hums in
const OCTAVES = 4;

export function defineSounds(audio) {
  const partial = (ctx, out, at, f, gain, attack, long, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.03);
  };
  // One recording per octave: a single one played eight times as fast would be a mosquito.
  for (let k = 0; k < OCTAVES; k++) {
    const f = ROOT * 2 ** k, soft = 0.52 / (1 + k * 0.45);
    audio.define(`build:note${k}`, {
      bus: 'sfx', volume: 0.5, seconds: 2.4, near: 14, far: 120, priority: 2,
      make(ctx, out, at) {
        partial(ctx, out, at, f, soft, 0.006, 2.2); partial(ctx, out, at, f * 2.001, soft * 0.34, 0.004, 1.3); partial(ctx, out, at, f * 3.01, soft * 0.16, 0.003, 0.6);
        partial(ctx, out, at, f * 0.5, soft * 0.5, 0.03, 1.5, 'triangle'); partial(ctx, out, at, f * 5.4, soft * 0.07, 0.002, 0.18);
      },
    });
    audio.define(`build:pour${k}`, {
      bus: 'sfx', volume: 0.3, seconds: 0.55, near: 5, far: 45,
      make(ctx, out, at) { partial(ctx, out, at, f, soft * 0.9, 0.004, 0.45); partial(ctx, out, at, f * 2, soft * 0.3, 0.003, 0.22); partial(ctx, out, at + 0.05, f * 1.5, soft * 0.35, 0.004, 0.3); },
    });
  }
  audio.define('build:call', {
    bus: 'sfx', volume: 0.5, seconds: 2.2, priority: 2,
    make(ctx, out, at) { [1, 1.5, 2, 3].forEach((r, i) => partial(ctx, out, at + i * 0.13, ROOT * 2 * r, 0.36 - i * 0.05, 0.006, 1.7 - i * 0.2)); partial(ctx, out, at, ROOT, 0.3, 0.05, 2, 'triangle'); },
  });
  audio.define('build:chord', {
    bus: 'sfx', volume: 0.7, seconds: 4.4, priority: 3, near: 20, far: 160,
    make(ctx, out, at) { [0.5, 1, 1.5, 2, 2.5, 3, 4].forEach((r, i) => partial(ctx, out, at + i * 0.028, ROOT * r, 0.26 - i * 0.022, 0.01, 4.1 - i * 0.3, i < 2 ? 'triangle' : 'sine')); },
  });
}

/** Plays a note that lies some semitones above the lowest one. kind: 'note' or 'pour'. */
export function strike(audio, kind, semitones, at, volume = 1) {
  const octave = Math.min(OCTAVES - 1, Math.floor(semitones / 12));
  audio.play(`build:${kind}${octave}`, { at, volume, rate: 2 ** ((semitones - octave * 12) / 12) });
}
