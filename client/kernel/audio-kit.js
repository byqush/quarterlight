// The workbench for synthesised sounds: struck bodies, filtered noise, glides, grains, rooms.
// A sound is a function (kit, opts) that places these on a time line; nothing here is a recording.
import { rng, hash } from '../../shared/rng.js';

const SILENT = 0.001;               // where an exponential decay counts as finished (-60 dB)
const NOISE_SECONDS = 6;
const noises = new Map(), rooms = new Map(), curves = new Map();

/** Seeded noise shared by all contexts. colour: white | pink | brown. */
export function noiseBuffer(ctx, colour = 'white') {
  const key = `${colour}:${ctx.sampleRate}`;
  let buf = noises.get(key);
  if (buf) return buf;
  const n = Math.floor(ctx.sampleRate * NOISE_SECONDS), r = rng(hash('noise', colour));
  buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    if (colour === 'pink') {
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
    } else if (colour === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.4; } else d[i] = w * 0.6;
  }
  noises.set(key, buf);
  return buf;
}

/** Impulse response of a room: dense stereo noise whose highs die first. tone is the brightness of the walls in Hz. */
export function roomBuffer(ctx, seconds = 2, tone = 3500) {
  const key = `${seconds}:${tone}:${ctx.sampleRate}`;
  let buf = rooms.get(key);
  if (buf) return buf;
  const rate = ctx.sampleRate, n = Math.floor(rate * seconds), r = rng(hash('room', key));
  buf = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = 1 - Math.exp(-2 * Math.PI * tone * (1 - 0.8 * t) / rate);
      lp += a * (r() * 2 - 1 - lp); lp2 += a * (lp - lp2);
      const onset = Math.min(1, i / (rate * 0.012));
      d[i] = lp2 * onset * Math.exp(-6.9 * t) * (1 - t);
    }
  }
  rooms.set(key, buf);
  return buf;
}

/** Soft saturation, the sound of a tape or a small transformer. */
export function driveCurve(amount = 1.5) {
  let c = curves.get(amount);
  if (!c) {
    c = new Float32Array(1025);
    const norm = Math.tanh(amount);
    for (let i = 0; i < 1025; i++) c[i] = Math.tanh((i / 512 - 1) * amount) / norm;
    curves.set(amount, c);
  }
  return c;
}

/** Attack, hold, exponential decay, and a short linear landing on exact zero so nothing ever clicks. Returns the end time. */
export function envelope(param, t, peak, a, hold, d) {
  const up = t + a, end = up + hold + d;
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, up);
  if (hold > 0) param.setValueAtTime(peak, up + hold);
  param.exponentialRampToValueAtTime(Math.max(peak * SILENT, 1e-6), end);
  param.linearRampToValueAtTime(0, end + 0.004);
  return end + 0.005;
}

export const midi = n => 440 * 2 ** ((n - 69) / 12);

/**
 * One kit per sound being made. Every method starts `t` seconds after the beginning. Without a decay `d` a tone or a noise
 * goes on until stop() is called, which is how loops are made.
 */
export function kit(ctx, out, at, rnd = rng(1)) {
  const sources = [];
  const now = t => at + Math.max(0, t ?? 0);

  function level(o, to) {
    const g = ctx.createGain();
    let end = Infinity;
    if (o.d === undefined) {
      g.gain.setValueAtTime(0, now(o.t));
      g.gain.linearRampToValueAtTime(o.gain ?? 0.5, now(o.t) + (o.a ?? 0.02));
    } else end = envelope(g.gain, now(o.t), o.gain ?? 0.5, o.a ?? 0.002, o.hold ?? 0, o.d);
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p).connect(to); } else g.connect(to);
    return { g, end };
  }
  function run(src, o, end, offset) {
    if (offset === undefined) src.start(now(o.t)); else src.start(now(o.t), offset);
    if (end < Infinity) src.stop(end);
    sources.push(src);
  }
  function sweep(param, o, from, to) {
    param.setValueAtTime(from, now(o.t));
    if (to) param.exponentialRampToValueAtTime(to, now(o.t) + (o.glide ?? (o.a ?? 0.002) + (o.hold ?? 0) + (o.d ?? 0.2)));
  }
  /** A slow or fast wobble on any parameter. */
  function lfo(param, hz, depth, type = 'sine') {
    const l = ctx.createOscillator(), g = ctx.createGain();
    l.type = type; l.frequency.value = hz; g.gain.value = depth;
    l.connect(g).connect(param);
    l.start(at);
    sources.push(l);
  }

  const k = {
    ctx, out, at, rnd,
    /** Spread a value by a fraction, so that no two variants are the same. */
    vary: (v, by = 0.06) => v * (1 + (rnd() * 2 - 1) * by),
    tone(o, to = out) {
      const osc = ctx.createOscillator();
      osc.type = o.type ?? 'sine';
      if (o.detune) osc.detune.value = o.detune;
      sweep(osc.frequency, o, o.f, o.to);
      if (o.vib) lfo(osc.detune, o.vib[0], o.vib[1]);
      const { g, end } = level(o, to);
      osc.connect(g);
      run(osc, o, end);
      return { osc, gain: g.gain };
    },
    hiss(o, to = out) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(ctx, o.colour);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = o.type ?? 'bandpass';
      f.Q.value = o.q ?? 0.7;
      sweep(f.frequency, o, o.f ?? 1000, o.to);
      const { g, end } = level(o, to);
      src.connect(f).connect(g);
      run(src, o, end, rnd() * NOISE_SECONDS * 0.9);
      return { filter: f, gain: g.gain };
    },
    /** A struck object: damped partials [ratio, level, decay]. Higher partials die sooner, as in real materials. */
    body(o, to = out) {
      for (const [ratio, amp, decay] of o.modes) {
        const f = o.f * ratio * (1 + (rnd() - 0.5) * 0.012);
        if (f < ctx.sampleRate * 0.45) k.tone({ f, gain: (o.gain ?? 0.5) * amp, a: o.a ?? 0.0015, d: (o.d ?? 0.2) * decay, t: o.t, pan: o.pan }, to);
      }
    },
    /** Many small events scattered over a time span, denser at the beginning. */
    grains(count, span, fn) { for (let i = 0; i < count; i++) fn(span * rnd() ** 1.6, i); },
    lfo,
    /** Everything sent into the returned node is saturated. */
    warm(drive = 1.6, to = out) { const w = ctx.createWaveShaper(); w.curve = driveCurve(drive); w.connect(to); return w; },
    filter(type, f, q = 0.7, to = out) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; },
    /** Everything sent into the returned node is heard dry and in a room. */
    hall(seconds = 1.4, wet = 0.35, tone = 3500, to = out) {
      const input = ctx.createGain(), c = ctx.createConvolver(), g = ctx.createGain();
      c.buffer = roomBuffer(ctx, seconds, tone);
      g.gain.value = wet;
      input.connect(to);
      input.connect(c).connect(g).connect(to);
      return input;
    },
    handle: { stop(when) { for (const s of sources) try { s.stop(when); } catch { /* already over */ } } },
  };
  return k;
}

/** Shorthand for the built-in library: a definition whose make() receives a kit. */
export const sound = (id, d, fn) => ({
  id, module: 'kernel', ...d,
  make(ctx, out, at, opts) { const k = kit(ctx, out, at, opts.rnd); fn(k, opts); return k.handle; },
});
