// Water: shores, rings, the world seen from below. Owner: W02.3.
//   sheet.js  foam, glitter and rings on the surface, one draw call     rings.js  who makes rings and how they run     below.js  the eye under water
import { ORDER } from '../../../../shared/constants.js';
import { createRings, createBodies } from './rings.js';
import { createSheet } from './sheet.js';
import { createBelow } from './below.js';

export function setupWater(app, a) {
  const { engine } = app, rings = createRings(), sheet = createSheet(app, a, rings), below = createBelow(app, a, sheet), bodies = createBodies(app, a, rings);
  const forget = () => { rings.clear(); bodies.clear(); };
  app.bus.on('world:leave', forget);

  engine.onUpdate((dt, t) => {
    if (!sheet.here) { if (rings.count) forget(); return; }
    bodies.tick(t);
    if (rings.count) rings.step(t);
  }, ORDER.CAMERA + 65);

  return {
    /** A ring on the water at a point. strength 0..1. Does nothing where there is no water. */
    ripple(x, z, strength = 0.5) { if (sheet.here && a.columns.water(x, z) >= 0) rings.add(x, z, strength, engine.time); },
    /** Number of the liquid the eye is in, 0 when it is dry. */
    under: () => below.liquid,
    /** True while the eye is below the surface. */
    drowned: () => below.deep,
    stats: () => ({ ...sheet.stats(), rings: rings.count }),
  };
}
