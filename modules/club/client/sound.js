// Sounds that nobody else makes: questions that open over everything, and the surface of the water from both sides. Owner: W17.1.
// What a place does to a sound is the business of the kernel (client/kernel/audio-space.js).

const PRESSED_MS = 80;                 // a dialog that goes away so soon after a click was answered by it, and the click has been heard
const LOOK_MS = 90;

function noise(ctx, seconds) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
/** Filtered noise that swells and dies while its filter moves. */
function rush(ctx, out, at, { from, to, gain, rise, long, q = 0.7 }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx, long + 0.05);
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + rise);
  g.gain.exponentialRampToValueAtTime(gain * 0.001, at + long); g.gain.linearRampToValueAtTime(0, at + long + 0.01);
  s.connect(f).connect(g).connect(out);
  s.start(at); s.stop(at + long + 0.03);
}
/** A bubble: a tone that rises as the air gets out. */
function bubble(ctx, out, at, f, gain) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.08);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(gain * 0.001, at + 0.1); g.gain.linearRampToValueAtTime(0, at + 0.11);
  o.connect(g).connect(out);
  o.start(at); o.stop(at + 0.12);
}

const SOUNDS = {
  /** The ears go under: the bright world shuts, air runs up past them. Made of lows, for the filter of the kernel closes at the same moment. */
  dive: [{ volume: 0.5, seconds: 1, variants: 2, jitter: 0.05, caption: '' }, (ctx, out, at) => {
    rush(ctx, out, at, { from: 900, to: 140, gain: 0.9, rise: 0.02, long: 0.55 });
    for (let i = 0; i < 9; i++) bubble(ctx, out, at + 0.12 + i * 0.075 + Math.random() * 0.04, 190 + Math.random() * 260, 0.3 - i * 0.022);
  }],
  /** And out again: water runs off, the highs are back. */
  surface: [{ volume: 0.38, seconds: 0.9, variants: 2, jitter: 0.05, caption: '' }, (ctx, out, at) => {
    rush(ctx, out, at, { from: 700, to: 2600, gain: 0.8, rise: 0.05, long: 0.4 });
    for (let i = 0; i < 7; i++) bubble(ctx, out, at + 0.16 + i * 0.08 + Math.random() * 0.05, 700 + Math.random() * 900, 0.16 - i * 0.016);
  }],
};

/** A question lies over everything, so it is heard when it comes, and when it is waved away. */
function hearDialogs(app) {
  const { audio } = app;
  let pressed = -1e9;
  app.ui.root.addEventListener('click', () => { pressed = performance.now(); }, { capture: true, passive: true });
  app.bus.on('dialog:open', () => audio.play('ui:open', { volume: 0.8 }));
  app.bus.on('dialog:close', ({ action }) => { if (performance.now() - pressed > PRESSED_MS) audio.play(action === null ? 'ui:close' : 'ui:confirm', { volume: 0.8 }); });
}

function hearTheSurface(app) {
  const room = app.audio._stats?.().room;                  // one and the same object for good
  if (!room) return;
  let under = false, last = 0;
  app.bus.on('world:leave', () => { under = false; });
  app.engine.onUpdate(() => {
    const now = performance.now();
    if (room.under === under || now - last < LOOK_MS) return;         // a camera that bobs in the waves is not a row of dives
    last = now; under = room.under;
    app.audio.play(under ? 'club:dive' : 'club:surface');
  });
}

export function create(club) {
  const { app } = club;
  for (const [name, [d, make]] of Object.entries(SOUNDS)) app.audio.define(`club:${name}`, { bus: 'sfx', ...d, make: (ctx, out, at) => { make(ctx, out, at); } });
  return {
    start() { hearDialogs(app); hearTheSurface(app); },
  };
}
