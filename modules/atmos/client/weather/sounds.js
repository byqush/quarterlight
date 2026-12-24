// What weather sounds like beyond the beds of rain and wind that the kernel plays: thunder, drops on the roof above, sand. Owner: W02.2.
import { rng } from '../../../../shared/rng.js';

/** Seconds of noise. colour: white, or brown for everything that is far away and large. */
function noise(ctx, seconds, r, brown = false) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = r() * 2 - 1; if (brown) { last = (last + 0.03 * w) / 1.03; d[i] = last * 4; } else d[i] = w; }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  return src;
}
function filter(ctx, type, hz, q, to) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; }
function panned(ctx, pan, to) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(to); return p; }
/** Rises to peak and dies away, from `at` on. */
function swell(ctx, at, peak, attack, decay, to) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(peak * 0.001, at + attack + decay);
  g.gain.linearRampToValueAtTime(0, at + attack + decay + 0.01);
  g.connect(to);
  return g;
}

/** The long part: one source of deep noise whose level goes through many overlapping rolls, as the sound arrives from different parts of the bolt. */
function roll(ctx, out, at, r, { seconds, hz, first, peak, rolls }) {
  for (const pan of [-0.45, 0.45]) {
    const src = noise(ctx, seconds, r, true), low = filter(ctx, 'lowpass', hz, 0.6, panned(ctx, pan, out));
    low.frequency.setValueAtTime(hz, at);
    low.frequency.exponentialRampToValueAtTime(hz * 0.3, at + seconds);
    for (let i = 0; i < rolls; i++) {
      const t = at + first + (seconds * 0.62) * (i / rolls) ** 1.25 + r() * 0.2, fade = 1 - i / rolls;
      src.connect(swell(ctx, t, peak * (0.35 + 0.65 * r()) * (0.25 + 0.75 * fade), 0.05 + 0.22 * r(), Math.min(0.8 + 1.3 * r(), at + seconds - t - 0.25), low));
    }
    src.start(at); src.stop(at + seconds);
  }
}

function near(ctx, out, at, { rnd: r }) {
  // The tearing at the start: a handful of cracks, each a burst of bright noise that falls in pitch.
  for (let i = 0, t = at; i < 9; i++, t += 0.018 + 0.05 * r()) {
    const long = 0.05 + 0.12 * r(), src = noise(ctx, long + 0.05, r), band = filter(ctx, 'bandpass', 1500, 0.6, swell(ctx, t, (i === 3 ? 0.9 : 0.5) * (0.5 + 0.5 * r()), 0.002, long, panned(ctx, r() - 0.5, out)));
    band.frequency.setValueAtTime(1300 + 2200 * r(), t);
    band.frequency.exponentialRampToValueAtTime(260, t + long);
    src.connect(band); src.start(t); src.stop(t + long + 0.03);
  }
  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(82, at + 0.12); thump.frequency.exponentialRampToValueAtTime(31, at + 0.7);
  thump.connect(swell(ctx, at + 0.12, 0.8, 0.012, 0.9, out)); thump.start(at + 0.12); thump.stop(at + 1.1);
  roll(ctx, out, at, r, { seconds: 6.4, hz: 620, first: 0.14, peak: 0.95, rolls: 11 });
}
function far(ctx, out, at, { rnd: r }) { roll(ctx, out, at, r, { seconds: 7.8, hz: 230, first: 0.05, peak: 0.9, rolls: 9 }); }

/** Drops on boards and tin overhead: hundreds of small dull knocks over a soft roar. */
function roof(ctx, out, at, { rnd: r }) {
  const seconds = 8, bed = noise(ctx, seconds, r, true), soft = ctx.createGain();
  soft.gain.value = 0.22;
  bed.connect(filter(ctx, 'bandpass', 380, 0.5, soft)); soft.connect(out); bed.start(at); bed.stop(at + seconds);
  for (let i = 0; i < 420; i++) {
    const t = at + r() * (seconds - 0.12), hz = 260 + 620 * r() * r(), knock = ctx.createOscillator(), long = 0.022 + 0.04 * r();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(hz * 1.5, t); knock.frequency.exponentialRampToValueAtTime(hz, t + 0.012);
    knock.connect(swell(ctx, t, 0.05 + 0.24 * r() ** 3, 0.001, long, panned(ctx, r() * 1.6 - 0.8, out)));
    knock.start(t); knock.stop(t + long + 0.02);
  }
}

/** Grains that run over stone: high noise in slow waves, and now and then a fistful against something hard. */
function sand(ctx, out, at, { rnd: r }) {
  const seconds = 9;
  for (const [pan, hz, rate] of [[-0.5, 3600, 0.25], [0.5, 5200, 0.375]]) {
    const src = noise(ctx, seconds, r), level = ctx.createGain(), wave = ctx.createOscillator(), depth = ctx.createGain();
    level.gain.value = 0.16; wave.frequency.value = rate; depth.gain.value = 0.1;
    wave.connect(depth).connect(level.gain);
    src.connect(filter(ctx, 'bandpass', hz, 0.9, level)); level.connect(panned(ctx, pan, out));
    src.start(at); src.stop(at + seconds); wave.start(at); wave.stop(at + seconds);
  }
  for (let i = 0; i < 90; i++) {
    const t = at + r() * (seconds - 0.1), src = noise(ctx, 0.03, r);
    src.connect(filter(ctx, 'highpass', 4200, 0.7, swell(ctx, t, 0.05 + 0.12 * r(), 0.001, 0.014, panned(ctx, r() * 1.6 - 0.8, out)))); src.start(t);
  }
}

export function defineSounds(audio) {
  // Thunder belongs to the effects, because those are made ready in advance: the first strike must not be silent. It is played among the surroundings.
  audio.define('atmos:thunder', { bus: 'sfx', volume: 0.95, seconds: 6.8, variants: 2, stereo: true, hz: 32000, jitter: 0.08, priority: 2, caption: 'Thunder', duck: { to: 0.55, ms: 1800 }, make: near });
  audio.define('atmos:rumble', { bus: 'sfx', volume: 0.6, seconds: 8.2, variants: 2, stereo: true, hz: 24000, jitter: 0.08, priority: 1, caption: 'Thunder, far away', make: far });
  audio.define('atmos:roof', { bus: 'ambience', volume: 0.6, seconds: 7, loop: true, stereo: true, hz: 24000, caption: 'Rain on the roof', make: roof });
  audio.define('atmos:sand', { bus: 'ambience', volume: 0.3, seconds: 8, loop: true, stereo: true, caption: 'Sand hisses past', make: sand });
}

/** A loop that is only there while it can be heard. */
export function createLoop(audio, id) {
  let handle = null;
  return {
    level(volume) {
      if (volume < 0.02) { handle?.stop(600); handle = null; } else if (handle) handle.set({ volume }); else handle = audio.loop(id, { volume });
    },
    stop(ms = 600) { handle?.stop(ms); handle = null; },
  };
}
