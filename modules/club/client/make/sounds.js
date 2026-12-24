// What the instruments sound like. Every note is a ready sample, baked once at a few pitches and played a little faster or slower in between, so a
// whole melody costs next to nothing. Everything here is worked out from sines and noise; the drums are those of the kernel, but with a place in the world.
import { DRUMS } from '../../shared/defs/make.js';

const REACH = { near: 4, far: 52 };
/** Pitches (MIDI) at which an instrument is baked. No note is further away than six of them. */
const AT = { felt: [54, 66, 78], bell: [66, 78, 90], pluck: [54, 66, 78], bass: [30, 42, 54], pipe: [54, 66, 78], held: [66, 78], horn: [40] };
const SECONDS = { felt: 1.35, bell: 1.5, pluck: 1.05, bass: 0.62, pipe: 0.32, held: 0.95, horn: 0.36 };
const VOLUME = { felt: 0.62, bell: 0.4, pluck: 0.52, bass: 0.78, pipe: 0.36, held: 0.36, horn: 0.6 };
const DRUM_VOLUME = { kick: 0.85, snare: 0.5, clap: 0.42, tom: 0.62, rim: 0.48, shaker: 0.33, hat: 0.42, openhat: 0.3 };

const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// ── building blocks ─────────────────────────────────────────────────────────
/** One damped sine: rises in `a`, dies away in `d` seconds. */
function partial(ctx, to, t, f, level, a, d) {
  if (f > ctx.sampleRate * 0.45) return;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.frequency.value = f;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + a);
  g.gain.exponentialRampToValueAtTime(level * 0.0008, t + a + d);
  osc.connect(g).connect(to);
  osc.start(t); osc.stop(t + a + d + 0.01);
}
/** A short breath of noise around f: the hammer, the finger, the air in a pipe. */
function breath(ctx, to, t, rnd, f, q, level, d) {
  const n = Math.ceil(ctx.sampleRate * d), buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (rnd() * 2 - 1) * (1 - i / n) ** 2;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buffer;
  filter.type = 'bandpass'; filter.frequency.value = f; filter.Q.value = q;
  g.gain.value = level;
  src.connect(filter).connect(g).connect(to);
  src.start(t);
}
function lowpass(ctx, to, f) {
  const b = ctx.createBiquadFilter();
  b.type = 'lowpass'; b.frequency.value = f; b.Q.value = 0.5;
  b.connect(to);
  return b;
}

// ── the instruments ─────────────────────────────────────────────────────────
const PLAY = {
  /** A piano with felt between hammer and string: two strings that are not quite in tune, hardly any treble. */
  felt(ctx, out, t, f, rnd) {
    const soft = lowpass(ctx, out, Math.min(5200, 900 + f * 3.4));
    for (const [ratio, level, d] of [[1, 0.5, 1.3], [2.002, 0.2, 0.8], [3.006, 0.075, 0.5], [4.013, 0.035, 0.32], [5.02, 0.018, 0.2]]) {
      partial(ctx, soft, t, f * ratio * 0.9994, level, 0.007, d);
      partial(ctx, soft, t, f * ratio * 1.0007, level * 0.7, 0.009, d * 0.9);
    }
    breath(ctx, soft, t, rnd, 420, 0.8, 0.35, 0.05);
  },
  /** A bar of metal over a tube. The high partials are gone almost at once. */
  bell(ctx, out, t, f, rnd) {
    for (const [ratio, level, d] of [[1, 0.5, 1.45], [1.0025, 0.2, 1.3], [2.756, 0.17, 0.5], [5.404, 0.07, 0.17], [0.5, 0.05, 0.9]]) partial(ctx, out, t, f * ratio, level, 0.002, d);
    breath(ctx, out, t, rnd, 5200, 0.9, 0.1, 0.012);
  },
  /** A string after Karplus and Strong: a burst of noise runs round in a loop as long as one swing and loses its edges on the way. */
  pluck(ctx, out, t, f, rnd) {
    const rate = ctx.sampleRate, n = Math.floor(rate * 1.02), period = rate / f - 0.5, size = Math.ceil(period) + 2, line = new Float32Array(size), buffer = ctx.createBuffer(1, n, rate), data = buffer.getChannelData(0);
    let soft = 0;
    for (let i = 0; i < period; i++) { soft += 0.55 * (rnd() * 2 - 1 - soft); line[i] = soft; }
    const whole = Math.floor(period), part = period - whole, keep = 10 ** (-3 / (f * 1.6));
    let at = 0, before = 0;
    for (let i = 0; i < n; i++) {
      const a = line[(at - whole + size * 2) % size], b = line[(at - whole - 1 + size * 2) % size], v = i < whole ? line[i] : a + (b - a) * part;
      const next = i < whole ? v : keep * 0.5 * (v + before);
      before = v;
      line[at] = next;
      at = (at + 1) % size;
      data[i] = next * Math.min(1, (n - i) / (rate * 0.12));
    }
    const src = ctx.createBufferSource(), wood = ctx.createBiquadFilter();
    src.buffer = buffer;
    wood.type = 'peaking'; wood.frequency.value = 240; wood.Q.value = 0.9; wood.gain.value = 5;
    src.connect(wood).connect(out);
    src.start(t);
  },
  /** Round and short, with enough overtones that a small loudspeaker can tell which note it is. */
  bass(ctx, out, t, f) {
    const osc = ctx.createOscillator(), cut = ctx.createBiquadFilter(), g = ctx.createGain();
    osc.type = 'sawtooth'; osc.frequency.value = f;
    cut.type = 'lowpass'; cut.Q.value = 2.2;
    cut.frequency.setValueAtTime(240 + f * 9, t); cut.frequency.exponentialRampToValueAtTime(150 + f * 2, t + 0.22);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.005); g.gain.setValueAtTime(0.4, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.6);
    osc.connect(cut).connect(g).connect(out);
    osc.start(t); osc.stop(t + 0.61);
    partial(ctx, out, t, f, 0.55, 0.006, 0.55);
  },
  /** An organ pipe that a valve opens and shuts: air first, then the tone, and a tremble because the bellows are small. */
  pipe(ctx, out, t, f, rnd, length = 0.2) {
    const g = ctx.createGain(), wave = ctx.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, 0.42, 0.34, 0.1, 0.13, 0.04, 0.05])), osc = ctx.createOscillator(), shake = ctx.createOscillator(), depth = ctx.createGain();
    osc.setPeriodicWave(wave); osc.frequency.value = f;
    shake.frequency.value = 6.3; depth.gain.value = 9;
    shake.connect(depth).connect(osc.detune);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.022); g.gain.setValueAtTime(0.4, t + length); g.gain.linearRampToValueAtTime(0, t + length + 0.075);
    osc.connect(g).connect(lowpass(ctx, out, 5200));
    osc.start(t); shake.start(t); osc.stop(t + length + 0.09); shake.stop(t + length + 0.09);
    breath(ctx, out, t, rnd, f * 2.6, 1.4, 0.13, 0.045);
  },
  held: (ctx, out, t, f, rnd) => PLAY.pipe(ctx, out, t, f, rnd, 0.82),
  /** The one big horn at the side of the suitcase: oom. */
  horn(ctx, out, t, f) {
    const cut = lowpass(ctx, out, 620), g = ctx.createGain(), osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f * 0.96, t); osc.frequency.linearRampToValueAtTime(f, t + 0.03);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.025); g.gain.setValueAtTime(0.36, t + 0.17); g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(g).connect(cut);
    osc.start(t); osc.stop(t + 0.35);
    partial(ctx, out, t, f, 0.3, 0.02, 0.3);
  },
};

// ── noises around them ──────────────────────────────────────────────────────
function noises(audio) {
  /** Dance music through a wall: only the kick, and of that only the room it moves. */
  audio.define('club:thump', { bus: 'sfx', volume: 0.95, seconds: 0.42, hz: 24000, near: 5, far: 46, make(ctx, out, t) {
    const wall = lowpass(ctx, lowpass(ctx, out, 190), 230), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.setValueAtTime(112, t); osc.frequency.exponentialRampToValueAtTime(49, t + 0.07);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.004); g.gain.setValueAtTime(0.9, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g).connect(wall);
    osc.start(t); osc.stop(t + 0.4);
  } });
  /** What one hears besides, once one stands right in front of the curtain. */
  audio.define('club:thump-near', { bus: 'sfx', volume: 0.42, seconds: 0.24, near: 2.5, far: 13, make(ctx, out, t, { rnd }) {
    const curtain = lowpass(ctx, out, 1500);
    breath(ctx, curtain, t, rnd, 900, 0.7, 0.9, 0.03);
    partial(ctx, curtain, t, 174.6, 0.22, 0.004, 0.2); partial(ctx, curtain, t, 261.6, 0.14, 0.004, 0.18);
  } });
  /** The lever of the suitcase band: a spring being wound, tooth by tooth, always faster. */
  audio.define('club:wind', { bus: 'sfx', volume: 0.5, seconds: 0.95, near: 3, far: 26, caption: 'A spring is being wound', make(ctx, out, t, { rnd }) {
    let at = 0;
    for (let i = 0; i < 13; i++) {
      breath(ctx, out, t + at, rnd, 2300 + 70 * i, 3, 0.8, 0.012);
      partial(ctx, out, t + at, 840 + 34 * i, 0.22, 0.001, 0.03);
      partial(ctx, out, t + at, 310, 0.16, 0.001, 0.035);
      at += 0.092 - 0.0038 * i;
    }
  } });
}

/** Registers everything. `voice` finds the sample for a note: { id, rate, seconds }; the object is reused. */
export function defineSounds(app) {
  const { audio, reg } = app, found = { id: '', rate: 1, seconds: 1 };
  for (const [name, pitches] of Object.entries(AT)) {
    for (const midi of pitches) {
      audio.define(`club:${name}-${midi}`, {
        bus: 'sfx', volume: VOLUME[name], seconds: SECONDS[name], ...(name === 'bell' || name === 'pluck' ? {} : { hz: 32000 }), ...REACH,
        make(ctx, out, at, { rnd }) { PLAY[name](ctx, out, at, hz(midi), rnd); },
      });
    }
  }
  for (const { id } of DRUMS) {
    const d = reg.sounds.get(`drum:${id}`);
    if (d) audio.define(`club:${id}`, { bus: 'sfx', volume: DRUM_VOLUME[id], seconds: d.seconds, ...REACH, make: d.make });
  }
  noises(audio);

  return {
    /** note: { drum, midi } from rowOf or blockOf; instrument: a key of AT. */
    voice(instrument, note) {
      if (note.drum) { found.id = `club:${note.drum}`; found.rate = 1; found.seconds = 0.4; return found; }
      const list = AT[instrument] ?? AT.felt;
      let best = list[0];
      for (const midi of list) if (Math.abs(midi - note.midi) < Math.abs(best - note.midi)) best = midi;
      found.id = `club:${AT[instrument] ? instrument : 'felt'}-${best}`;
      found.rate = 2 ** ((note.midi - best) / 12);
      found.seconds = (SECONDS[instrument] ?? 1.3) / found.rate;
      return found;
    },
  };
}
