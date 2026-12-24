// The sounds of the book and of the gift. Everything else is borrowed from the platform. Owner: W13.1.
export const SOUND = { page: 'hunt:journal-page', pane: 'hunt:journal-pane' };

export function defineSounds(app) {
  // A page is turned: a breath of noise that slides up and is over.
  app.audio.define(SOUND.page, {
    bus: 'ui', volume: 0.3, seconds: 0.35, caption: 'A page is turned',
    make(ctx, out, at) {
      const len = Math.ceil(ctx.sampleRate * 0.3), buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) { const t = i / len; data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * t) ** 2 * (0.6 + 0.4 * Math.sin(t * 60)); }
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf;
      f.type = 'bandpass'; f.Q.value = 0.9;
      f.frequency.setValueAtTime(1400, at); f.frequency.exponentialRampToValueAtTime(4200, at + 0.24);
      g.gain.value = 0.8;
      src.connect(f).connect(g).connect(out);
      src.start(at);
    },
  });
  // A pane lights: glass first, then a fifth that stays a little.
  app.audio.define(SOUND.pane, {
    bus: 'sfx', volume: 0.5, seconds: 2.4, caption: 'A pane lights',
    make(ctx, out, at) {
      for (const [freq, delay, gain, tail] of [[2637, 0, 0.16, 0.5], [659.3, 0.03, 0.34, 2.1], [987.8, 0.12, 0.26, 2.0], [1318.5, 0.24, 0.14, 1.7]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, at + delay);
        g.gain.exponentialRampToValueAtTime(gain, at + delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + delay + tail);
        o.connect(g).connect(out);
        o.start(at + delay);
        o.stop(at + delay + tail + 0.05);
      }
    },
  });
}
