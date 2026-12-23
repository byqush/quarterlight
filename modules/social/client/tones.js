// One struck or plucked note, the grain of nearly every sound of this module.

const SILENT = 0.0004;                   // as good as nothing: an exponential fade can never reach zero

/** A note of f hertz: up to gain within attack seconds, gone after length. Everything it needs ends by itself. */
export function tone(ctx, out, at, f, { gain, length, attack = 0.006, type = 'sine' }) {
  const osc = ctx.createOscillator(), level = ctx.createGain(), end = at + length;
  osc.type = type;
  osc.frequency.value = f;
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(gain, at + attack);
  level.gain.exponentialRampToValueAtTime(Math.min(SILENT, gain), end);
  level.gain.linearRampToValueAtTime(0, end + 0.01);
  osc.connect(level).connect(out);
  osc.start(at);
  osc.stop(end + 0.02);
}

/**
 * The make() of a sound out of several notes: [[seconds, Hz, gain, length]]. partials gives the instrument: [ratio, share of the gain, share of the length].
 */
export const notes = (list, partials, opts = {}) => (ctx, out, at) => {
  for (const [t, f, gain, length] of list) for (const [ratio, part, stay = 1] of partials) tone(ctx, out, at + t, f * ratio, { ...opts, gain: gain * part, length: length * stay });
};
