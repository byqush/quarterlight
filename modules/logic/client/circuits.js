import { models } from './circuits/models.js';
import { heat } from './circuits/heat.js';

/** Models of the circuits (shared/defs/circuits.js), and the sparks of whatever got too hot. */
export function circuits(app, { gadgets }) {
  for (const [name, model] of Object.entries(models(app))) gadgets.model(`logic:${name}`, model);
  app.audio.define('logic:die', { bus: 'sfx', volume: 0.5, seconds: 0.8, variants: 4, jitter: 0.06, near: 2, far: 18, caption: 'a die rolls', make: rattle });
  heat(app);
}

/** Bone on felt and brass: a few knocks that follow each other faster and quieter. */
function rattle(ctx, out, at) {
  for (let i = 0, t = 0; i < 6; i++) {
    const knock = ctx.createOscillator(), level = ctx.createGain(), loud = 0.5 * 0.72 ** i, f = (i % 2 ? 1350 : 980) * (0.9 + Math.random() * 0.2);
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(f, at + t);
    knock.frequency.exponentialRampToValueAtTime(f * 0.45, at + t + 0.035);
    level.gain.setValueAtTime(0.0001, at + t);
    level.gain.exponentialRampToValueAtTime(loud, at + t + 0.002);
    level.gain.exponentialRampToValueAtTime(0.0001, at + t + 0.06);
    knock.connect(level).connect(out);
    knock.start(at + t);
    knock.stop(at + t + 0.08);
    t += 0.15 * 0.8 ** i;
  }
}
