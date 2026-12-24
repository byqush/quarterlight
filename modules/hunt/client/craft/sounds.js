// What one hears in the Unfinished World: the coin on wood, a lamp, a fall, and the tune at the end. Owner: W13.4.
export const SOUND = { roll: 'hunt:craft-roll', lamp: 'hunt:craft-lamp', fall: 'hunt:craft-fall', stop: 'hunt:craft-stop', lever: 'hunt:craft-lever', home: 'hunt:craft-home' };

export function defineSounds(app) {
  const { audio } = app;
  const strike = (ctx, out, at, hz, loud, long, type = 'sine') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(g).connect(out); o.start(at); o.stop(at + long + 0.05);
  };
  const noise = (ctx, seconds, shape) => {
    const n = Math.ceil(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * shape(i / ctx.sampleRate);
    const src = ctx.createBufferSource(); src.buffer = buf; return src;
  };
  const wood = (ctx, out, at, hz, loud) => {
    const src = noise(ctx, 0.12, t => Math.exp(-t * 60)), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 5; g.gain.value = loud;
    src.connect(f).connect(g).connect(out); src.start(at);
  };
  // Metal on wood: a low hum of the rim, and the joints of the rails, eight to the turn, so that the loop closes.
  audio.define(SOUND.roll, { bus: 'sfx', volume: 0.5, loop: true, seconds: 2, near: 8, far: 90, caption: 'a coin rolls', make(ctx, out, at) {
    const src = noise(ctx, 2, t => 0.55 + 0.45 * Math.sin(t * Math.PI * 8)), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.6; g.gain.value = 0.5;
    src.connect(f).connect(g).connect(out); src.start(at);
    for (let i = 0; i < 12; i++) { const t = at + i / 6; if (t < at + 1.9) wood(ctx, out, t, i % 2 ? 900 : 1150, 0.7); }
  } });
  // rate gives every lamp its own note
  audio.define(SOUND.lamp, { bus: 'sfx', volume: 0.6, seconds: 1.9, jitter: 0, near: 12, far: 120, caption: 'a lamp lights', make(ctx, out, at) {
    strike(ctx, out, at, 440, 0.34, 1.7); strike(ctx, out, at, 1214, 0.09, 0.7); strike(ctx, out, at, 2376, 0.04, 0.3); strike(ctx, out, at, 220, 0.12, 1.1, 'triangle');
  } });
  audio.define(SOUND.fall, { bus: 'sfx', volume: 0.7, seconds: 1.6, near: 10, far: 110, caption: 'the coin clatters down', make(ctx, out, at) {
    let t = at, gap = 0.26;
    for (let i = 0; i < 9; i++) { const k = 0.8 ** i; strike(ctx, out, t, 1870 + (i % 2) * 130, 0.3 * k, 0.28); strike(ctx, out, t, 3140 + i * 20, 0.12 * k, 0.16); wood(ctx, out, t, 420, 1.4 * k); t += gap; gap *= 0.72; }
  } });
  audio.define(SOUND.stop, { bus: 'sfx', volume: 0.55, seconds: 0.9, near: 8, far: 80, caption: 'the coin stops', make(ctx, out, at) {
    wood(ctx, out, at, 300, 2); strike(ctx, out, at, 1650, 0.16, 0.4); wood(ctx, out, at + 0.18, 340, 1); strike(ctx, out, at + 0.18, 1720, 0.07, 0.3);
  } });
  audio.define(SOUND.lever, { bus: 'sfx', volume: 0.6, seconds: 0.7, near: 5, far: 50, caption: 'a lever', make(ctx, out, at) {
    wood(ctx, out, at, 700, 1.6); wood(ctx, out, at + 0.22, 260, 3); strike(ctx, out, at + 0.24, 96, 0.4, 0.35, 'triangle');
  } });
  audio.define(SOUND.home, { bus: 'sfx', volume: 0.75, seconds: 4.2, jitter: 0, near: 40, far: 260, priority: 3, caption: 'a tune, a little out of practice', make(ctx, out, at) {
    [[0, 0], [0.22, 4], [0.44, 7], [0.66, 12], [1.12, 9], [1.36, 12], [1.6, 16]].forEach(([t, n], i) => {
      const hz = 293.66 * 2 ** (n / 12);
      strike(ctx, out, at + t, hz, 0.2, i > 5 ? 2.4 : 0.9, 'triangle'); strike(ctx, out, at + t, hz * 2.01, 0.07, 0.6); strike(ctx, out, at + t, hz / 2, 0.1, 1);
    });
  } });
}
