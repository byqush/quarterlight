// Undo is a tape that slips back: two notes going down. Redo is the same tape going forward. Earth is a shovel in dry ground.
export function createSounds(app) {
  const { audio } = app;
  const note = (ctx, out, at, f, to, gain, long, type = 'triangle') => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(to, at + long);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, at + long);
    o.connect(g).connect(out);
    o.start(at); o.stop(at + long + 0.02);
  };
  audio.define('build:undo', { bus: 'sfx', volume: 0.26, seconds: 0.26, make(ctx, out, at) { note(ctx, out, at, 660, 620, 0.5, 0.1); note(ctx, out, at + 0.075, 494, 415, 0.55, 0.17); } });
  audio.define('build:redo', { bus: 'sfx', volume: 0.26, seconds: 0.26, make(ctx, out, at) { note(ctx, out, at, 494, 520, 0.5, 0.1); note(ctx, out, at + 0.075, 660, 700, 0.55, 0.17); } });
  audio.define('build:none', { bus: 'sfx', volume: 0.24, seconds: 0.14, make(ctx, out, at) { note(ctx, out, at, 196, 165, 0.6, 0.12); } });
  audio.define('build:earth', {
    bus: 'sfx', volume: 0.34, seconds: 0.34, near: 4, far: 60, jitter: 0.12,
    make(ctx, out, at) {
      const frames = Math.floor(ctx.sampleRate * 0.32), buffer = ctx.createBuffer(1, frames, ctx.sampleRate), d = buffer.getChannelData(0);
      let low = 0;
      for (let i = 0; i < frames; i++) { low += ((Math.random() * 2 - 1) - low) * 0.16; d[i] = low * 2.4 * (Math.random() < 0.985 ? 1 : 1.8); }     // grains between the rumble
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buffer;
      f.type = 'bandpass'; f.frequency.setValueAtTime(340, at); f.frequency.linearRampToValueAtTime(620, at + 0.3); f.Q.value = 0.7;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.9, at + 0.05); g.gain.exponentialRampToValueAtTime(0.001, at + 0.31);
      s.connect(f).connect(g).connect(out);
      s.start(at); s.stop(at + 0.32);
    },
  });
  return {
    undo: () => audio.play('build:undo'), redo: () => audio.play('build:redo'), none: () => audio.play('build:none'),
    earth: (at, rate = 1) => audio.play('build:earth', { at, rate }),
  };
}
