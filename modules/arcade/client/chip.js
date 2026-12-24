// The voice of the cabinets: short sounds of one or two square, triangle or saw waves and a little noise, as an old sound chip makes them. Frozen: ask the lead.
//
// A sound: { notes: [[Hz, ms], ...], wave: 'square' | 'triangle' | 'sawtooth' | 'sine', slide: true, noise: Hz, volume: 0..1, by: amount => rate }
//   notes   played one after the other; with slide the pitch glides from one to the next.   noise   a burst of noise around this pitch instead of or below the notes
//   by      turns the first number of the event into a speed, 1 is as written: a streak that climbs, for example n => 1 + Math.min(n, 12) * 0.06

export function chip(app, name, { notes = [], wave = 'square', slide = false, noise = 0, volume = 0.5, ms = 0 }) {
  const long = (notes.reduce((sum, [, d]) => sum + d, 0) || ms || 120) / 1000;
  app.audio.define(`arcade:${name}`, {
    volume, seconds: long + 0.08, near: 2, far: 16, jitter: 0,
    make(ctx, out, at) {
      const started = [];
      if (notes.length) {
        const o = ctx.createOscillator(), g = ctx.createGain(), tone = ctx.createBiquadFilter();
        o.type = wave; tone.type = 'lowpass'; tone.frequency.value = 5200;
        let t = at;
        for (const [hz, d] of notes) { if (slide && t > at) o.frequency.exponentialRampToValueAtTime(hz, t); else o.frequency.setValueAtTime(hz, t); t += d / 1000; }
        const loud = wave === 'triangle' || wave === 'sine' ? 0.34 : 0.15;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.004); g.gain.setValueAtTime(loud, at + Math.max(0.005, long - 0.05)); g.gain.linearRampToValueAtTime(0, at + long + 0.03);
        o.connect(tone).connect(g).connect(out); o.start(at); o.stop(at + long + 0.05);
        started.push(o);
      }
      if (noise) {
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (long + 0.05)), ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        src.buffer = buf; f.type = 'bandpass'; f.frequency.value = noise; f.Q.value = 0.8;
        g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.0005, at + long + 0.03);
        src.connect(f).connect(g).connect(out); src.start(at);
        started.push(src);
      }
      return { stop(when) { for (const s of started) try { s.stop(when); } catch { /* it has already ended */ } } };
    },
  });
}
