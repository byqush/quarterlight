// The instrument of this module: a few shapes of sound on a time line. Everything the economy plays is made of these two, tone and noise.

const strips = new Map();                        // sample rate -> three seconds of noise
/** All crackles read from the same strip, each from another place: filling one for every spark would stop the picture for half a second. */
function strip(rate) {
  let buffer = strips.get(rate);
  if (buffer) return buffer;
  strips.set(rate, buffer = new AudioBuffer({ numberOfChannels: 1, length: rate * 3, sampleRate: rate }));
  const d = buffer.getChannelData(0);
  for (let i = 0, x = 0x2f6e2b1; i < d.length; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = x / 0x80000000; }
  return buffer;
}

/**
 * Times in seconds, all of them optional: t when it begins, a how long it swells, hold, d how long it fades (without d it goes on until it is stopped).
 * f, to, glide: from which pitch to which, in what time.   vib: [times per second, how far].
 */
export function synth(ctx, out, at, rnd = Math.random) {
  const level = (o, end) => {
    const g = ctx.createGain(), t = at + (o.t ?? 0), a = o.a ?? 0.004;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.4, t + a);
    if (end === null) return g;
    if (o.hold) g.gain.setValueAtTime(o.gain ?? 0.4, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0004, end);
    return g;
  };
  const endOf = o => (o.d === undefined ? null : at + (o.t ?? 0) + (o.a ?? 0.004) + (o.hold ?? 0) + o.d), started = [];
  const glide = (param, o, from) => { const t = at + (o.t ?? 0); param.setValueAtTime(from, t); if (o.to) param.exponentialRampToValueAtTime(o.to, t + (o.glide ?? (o.a ?? 0) + (o.hold ?? 0) + (o.d ?? 0.2))); };
  const run = (src, o, end, ...offset) => { src.start(at + (o.t ?? 0), ...offset); if (end !== null) src.stop(end + 0.02); started.push(src); };
  return {
    tone(o, to = out) {
      const osc = ctx.createOscillator(), end = endOf(o);
      osc.type = o.type ?? 'sine';
      glide(osc.frequency, o, o.f);
      if (o.vib) { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = o.vib[0]; g.gain.value = o.vib[1]; l.connect(g).connect(osc.frequency); run(l, o, end); }
      osc.connect(level(o, end)).connect(to);
      run(osc, o, end);
    },
    noise(o, to = out) {
      const end = endOf(o), src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      src.buffer = strip(ctx.sampleRate); src.loop = true;
      f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.7;
      glide(f.frequency, o, o.f ?? 1000);
      src.connect(f).connect(level(o, end)).connect(to);
      run(src, o, end, rnd() * 2.9);
    },
    /** Many small events over a span of seconds. */
    grains(count, from, span, fn) { for (let i = 0; i < count; i++) fn(from + span * rnd(), rnd()); },
    handle: { stop(when) { for (const s of started) try { s.stop(when); } catch { /* it has already ended */ } } },
  };
}

/** const def = soundsOf(audio); def('till', { seconds, near, far, ... }, k => { k.tone(...); });  bus: where they are heard unless they say otherwise */
export function soundsOf(audio, bus = 'sfx') {
  return (name, d, fn) => audio.define(`economy:${name}`, { bus, ...d, make(ctx, out, at, o) { const k = synth(ctx, out, at, o?.rnd); fn(k); return k.handle; } });
}
