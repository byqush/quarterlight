// What Ida sounds like: a telephone, the hiss of a tape, a murmur in the rhythm of her words, one laugh, and a coin on glass. Nothing is a recording. Owner: W13.5.
import { syllablesOf } from './words.js';

export const SOUND = { ring: 'hunt:ring', hiss: 'hunt:tape-hiss', voice: 'hunt:voice', laugh: 'hunt:laugh', quarter: 'hunt:quarter', rise: 'hunt:cabinet-rise', type: 'hunt:cabinet-type', paper: 'hunt:paper' };

// Where the three loudest regions of a voice lie for each vowel, in hertz. Nobody could tell a word from it, but it is somebody who speaks.
const VOWELS = { a: [820, 1250, 2600], e: [560, 1950, 2700], i: [340, 2350, 3000], o: [520, 960, 2500], u: [370, 850, 2400], y: [420, 1800, 2700] };
const PITCH = 212;

function noise(ctx, seconds, colour = 1) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = buf.getChannelData(0), src = ctx.createBufferSource();
  let last = 0, seed = 11;
  for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; last += (seed / 1073741823.5 - 1 - last) * colour; d[i] = last; }
  src.buffer = buf;
  return src;
}
function partial(ctx, out, at, f, gain, tail, attack = 0.002) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = f;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0003, at + attack + tail);
  o.connect(g).connect(out); o.start(at); o.stop(at + attack + tail + 0.03);
}
function puff(ctx, out, at, f, gain, tail, q = 1.2) {
  const src = noise(ctx, tail + 0.05), b = ctx.createBiquadFilter(), g = ctx.createGain();
  b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, at + tail);
  src.connect(b).connect(g).connect(out); src.start(at);
}
/** Throat and mouth: a buzz through three filters side by side. -> { pitch, bands: [BiquadFilter], mouth: Gain, stop(at) } */
function throat(ctx, out, at) {
  const o = ctx.createOscillator(), breath = noise(ctx, 1), airy = ctx.createGain(), mouth = ctx.createGain(), bands = [];
  o.type = 'sawtooth'; o.frequency.setValueAtTime(PITCH, at);
  breath.loop = true; airy.gain.value = 0.16;
  breath.connect(airy);
  mouth.gain.setValueAtTime(0, at);
  [[1, 7], [0.55, 9], [0.2, 9]].forEach(([level, q], i) => {
    const b = ctx.createBiquadFilter(), g = ctx.createGain();
    b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(VOWELS.a[i], at); g.gain.value = level;
    o.connect(b); airy.connect(b); b.connect(g).connect(mouth);
    bands.push(b);
  });
  mouth.connect(out);
  o.start(at); breath.start(at);
  return { pitch: o.frequency, bands, mouth, stop(when) { o.stop(when); breath.stop(when); } };
}

export function defineSounds(audio) {
  // A bell with a clapper, as a telephone of her time has one: a stroke every 46 ms, two bowls a third apart.
  audio.define(SOUND.ring, {
    bus: 'sfx', volume: 0.42, seconds: 1.5, near: 4, far: 40, caption: 'A telephone rings',
    make(ctx, out, at) {
      for (let i = 0; i < 21; i++) {
        const t = at + i * 0.046, low = i % 2, soft = Math.min(1, (i + 2) / 4);
        partial(ctx, out, t, low ? 1108 : 1396, 0.2 * soft, 0.34); partial(ctx, out, t, low ? 2790 : 3490, 0.09 * soft, 0.16);
        puff(ctx, out, t, 4200, 0.05, 0.012);
      }
    },
  });
  audio.define(SOUND.hiss, {
    bus: 'sfx', volume: 0.23, seconds: 4, loop: true, caption: '',
    make(ctx, out, at) {
      const src = noise(ctx, 4), high = ctx.createBiquadFilter(), g = ctx.createGain(), hum = ctx.createOscillator(), low = ctx.createGain();
      high.type = 'bandpass'; high.frequency.value = 3400; high.Q.value = 0.35; g.gain.value = 0.5;
      hum.frequency.value = 100; low.gain.value = 0.08;
      src.connect(high).connect(g).connect(out); hum.connect(low).connect(out);
      src.start(at); hum.start(at); hum.stop(at + 4);
    },
  });
  // One phrase. opts.text gives the rhythm, opts.hold gets a stop(): somebody may walk away in the middle of a sentence.
  audio.define(SOUND.voice, {
    bus: 'sfx', volume: 0.3, caption: '', duck: { to: 0.55, ms: 2600 },
    make(ctx, out, at, { text = 'Hello? Does it work?', hold = null, pitch = 1, speed = 1 }) {
      const line = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), v = throat(ctx, line, at), { list, seconds } = syllablesOf(text);
      line.type = 'highpass'; line.frequency.value = 280; low.type = 'lowpass'; low.frequency.value = 3300;       // through a small loudspeaker
      line.connect(low).connect(out);
      for (const s of list) {
        const t = at + s.at / speed, long = s.long / speed, f = PITCH * pitch * s.tone, m = VOWELS[s.vowel];
        v.pitch.setTargetAtTime(f, t, 0.03); v.pitch.setTargetAtTime(f * 0.95, t + long * 0.6, 0.05);
        v.bands.forEach((b, i) => b.frequency.setTargetAtTime(m[i], t, 0.022));
        v.mouth.gain.setTargetAtTime(s.loud, t, 0.014); v.mouth.gain.setTargetAtTime(0.03, t + long * 0.62, 0.028);
        if (s.sharp) puff(ctx, line, Math.max(at, t - 0.035), 2900, 0.12, 0.05);
      }
      const last = at + seconds / speed, end = last + 0.12;
      v.mouth.gain.setTargetAtTime(0, last - 0.02, 0.03);
      v.stop(end);
      const stop = when => { v.mouth.gain.cancelScheduledValues(when); v.mouth.gain.setTargetAtTime(0, when, 0.02); try { v.stop(when + 0.12); } catch { /* it has ended by itself */ } };
      if (hold) hold.stop = () => stop(ctx.currentTime);
      return { stop };
    },
  });
  // Short, surprised, warm: a breath in, one high ha that she did not expect, and three that follow it down.
  audio.define(SOUND.laugh, {
    bus: 'sfx', volume: 0.7, seconds: 1.45, near: 5, caption: 'Ida laughs',
    make(ctx, out, at) {
      const soft = ctx.createBiquadFilter(), v = throat(ctx, soft, at);
      soft.type = 'lowpass'; soft.frequency.value = 3600; soft.connect(out);
      puff(ctx, soft, at, 1500, 0.12, 0.16, 0.8);
      v.mouth.gain.setValueAtTime(0, at);
      [[0.19, 372, 0.95, 0.13, 'a'], [0.4, 322, 0.75, 0.1, 'e'], [0.58, 286, 0.6, 0.1, 'e'], [0.77, 252, 0.42, 0.12, 'a'], [0.99, 226, 0.22, 0.14, 'a']].forEach(([w, f, loud, long, vowel]) => {
        const t = at + w;
        puff(ctx, soft, t - 0.05, 1300, 0.15 * loud, 0.08, 0.7);
        v.pitch.setValueAtTime(f * 1.06, t); v.pitch.exponentialRampToValueAtTime(f * 0.86, t + long + 0.05);
        v.bands.forEach((b, i) => b.frequency.setValueAtTime(VOWELS[vowel][i], t));
        v.mouth.gain.setTargetAtTime(loud * 0.8, t, 0.012); v.mouth.gain.setTargetAtTime(0, t + long, 0.03);
      });
      v.stop(at + 1.42);
    },
  });
  // A coin falls on glass, dances faster and faster, and lies still.
  audio.define(SOUND.quarter, {
    bus: 'sfx', volume: 0.5, seconds: 1.9, near: 4, caption: 'A coin settles on glass',
    make(ctx, out, at) {
      let t = at, gap = 0.21, loud = 1;
      for (let i = 0; i < 17; i++) {
        const f = 3150 * (1 + (i % 3) * 0.013);
        partial(ctx, out, t, f, 0.22 * loud, 0.2); partial(ctx, out, t, f * 1.71, 0.1 * loud, 0.1); partial(ctx, out, t, 1240, 0.12 * loud, 0.26);
        t += gap; gap = Math.max(0.018, gap * 0.76); loud *= 0.86;
      }
      partial(ctx, out, t + 0.02, 1240, 0.13, 0.7); partial(ctx, out, t + 0.02, 1866, 0.06, 0.5);
    },
  });
  // Something heavy that has waited under the floor for a long time.
  audio.define(SOUND.rise, {
    bus: 'sfx', volume: 0.6, seconds: 2.9, near: 6, far: 70, caption: 'Something rises out of the floor',
    make(ctx, out, at) {
      const src = noise(ctx, 2.6, 0.06), g = ctx.createGain(), o = ctx.createOscillator(), og = ctx.createGain();
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1.6, at + 0.3); g.gain.setValueAtTime(1.6, at + 2); g.gain.exponentialRampToValueAtTime(0.001, at + 2.5);
      o.type = 'triangle'; o.frequency.setValueAtTime(46, at); o.frequency.linearRampToValueAtTime(74, at + 2.2);
      og.gain.setValueAtTime(0, at); og.gain.linearRampToValueAtTime(0.35, at + 0.3); og.gain.setValueAtTime(0.35, at + 2.1); og.gain.exponentialRampToValueAtTime(0.001, at + 2.4);
      src.connect(g).connect(out); o.connect(og).connect(out); src.start(at); o.start(at); o.stop(at + 2.5);
      for (let i = 0; i < 12; i++) puff(ctx, out, at + 0.25 + i * 0.165, 620 + (i % 2) * 260, 0.18, 0.05, 3);
      partial(ctx, out, at + 2.36, 86, 0.8, 0.34, 0.004); puff(ctx, out, at + 2.36, 480, 0.5, 0.09);
    },
  });
  audio.define(SOUND.type, {
    bus: 'sfx', volume: 0.2, seconds: 0.07, jitter: 0.05, caption: '',
    make(ctx, out, at) { partial(ctx, out, at, 980, 0.4, 0.03, 0.001); puff(ctx, out, at, 3000, 0.2, 0.02); },
  });
  audio.define(SOUND.paper, {
    bus: 'ui', volume: 0.3, seconds: 0.35, caption: '',
    make(ctx, out, at) { puff(ctx, out, at, 2400, 0.5, 0.12, 0.8); puff(ctx, out, at + 0.11, 3600, 0.3, 0.16, 0.8); },
  });
}
