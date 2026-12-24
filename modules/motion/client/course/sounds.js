// What the flights sound like: relays, bells and tape, tuned to the D of the city. Owner: W03.5.

/** One tone with a soft edge. */
function tone(ctx, out, at, { f, to = f, long, gain, type = 'triangle', wait = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = at + wait;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + long + 0.02);
}
/** A struck bell: a few partials that are not quite in tune with each other. */
function bell(ctx, out, at, f, gain, long, wait = 0) {
  for (const [ratio, level, k] of [[1, 1, 1], [2.01, 0.42, 0.6], [2.98, 0.22, 0.4], [4.2, 0.1, 0.22]]) tone(ctx, out, at, { f: f * ratio, long: long * k, gain: gain * level, type: 'sine', wait });
}
/** The click of a relay. */
function relay(ctx, out, at, gain, wait = 0) {
  tone(ctx, out, at, { f: 1900, to: 300, long: 0.03, gain, type: 'square', wait });
  tone(ctx, out, at, { f: 190, to: 90, long: 0.06, gain: gain * 1.4, wait });
}

export function defineSounds(app) {
  // Past a gate: a few sparks to both sides. No flash, it would lie right in front of the way on.
  app.fx.define('motion:gate', { shape: 'streak', count: 14, color: ['tint', 'tint', '#fff2c8'], glow: 2, life: [0.2, 0.5], size: [0.01, 0.018], grow: 0.4, speed: [2.5, 6], cone: 1, lift: 0.8, gravity: 13, drag: 0.9, extra: 0.6 });
  const define = (id, seconds, volume, caption, make, more = {}) => app.audio.define(`motion:${id}`, { bus: 'sfx', volume, seconds, caption, make, ...more });
  define('gate-start', 1, 0.5, 'the clock starts', (ctx, out, at) => { relay(ctx, out, at, 0.25); bell(ctx, out, at, 587.3, 0.26, 0.9, 0.02); tone(ctx, out, at, { f: 293.7, long: 0.35, gain: 0.2, wait: 0.02 }); });
  define('gate', 0.8, 0.42, 'a gate', (ctx, out, at) => { relay(ctx, out, at, 0.16); bell(ctx, out, at, 880, 0.22, 0.6, 0.01); }, { jitter: 0.01 });
  define('gate-fast', 1, 0.45, 'a gate, faster than ever', (ctx, out, at) => { relay(ctx, out, at, 0.16); bell(ctx, out, at, 880, 0.2, 0.5, 0.01); bell(ctx, out, at, 1174.7, 0.2, 0.7, 0.09); });
  define('gate-back', 0.7, 0.4, 'back to the last gate', (ctx, out, at) => { tone(ctx, out, at, { f: 392, to: 196, long: 0.32, gain: 0.24 }); relay(ctx, out, at, 0.2, 0.3); });
  define('course-done', 2.4, 0.55, 'the clock stops', (ctx, out, at) => { relay(ctx, out, at, 0.25); [587.3, 740, 880].forEach((f, i) => bell(ctx, out, at, f, 0.2, 1.4, 0.03 + i * 0.09)); });
  define('course-medal', 3.2, 0.6, 'a medal', (ctx, out, at) => { relay(ctx, out, at, 0.25); [587.3, 740, 880, 1174.7, 1480].forEach((f, i) => bell(ctx, out, at, f, 0.19, 1.9, 0.03 + i * 0.1)); tone(ctx, out, at, { f: 146.8, long: 1.6, gain: 0.22, wait: 0.42 }); });
  define('course-off', 0.5, 0.35, 'the clock is off', (ctx, out, at) => { relay(ctx, out, at, 0.25); tone(ctx, out, at, { f: 294, to: 147, long: 0.3, gain: 0.16 }); });
  define('trampoline', 0.9, 0.55, 'a trampoline', (ctx, out, at) => {
    tone(ctx, out, at, { f: 82, to: 190, long: 0.34, gain: 0.5, type: 'sine' });
    tone(ctx, out, at, { f: 165, to: 350, long: 0.26, gain: 0.16 });
    for (const [f, wait] of [[523, 0.02], [698, 0.05], [622, 0.09]]) tone(ctx, out, at, { f, to: f * 1.12, long: 0.4, gain: 0.035, type: 'sawtooth', wait });      // the springs
  }, { near: 4, far: 45, jitter: 0.05 });
}
