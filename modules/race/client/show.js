// What a driver sees and hears while driving. The signs are in show/hud.js, the sounds in show/sound.js. Owner: W14.5.
import { ORDER } from '../../../shared/constants.js';
import { createHud } from './show/hud.js';
import { createSound } from './show/sound.js';

export function create(race) {
  const { app } = race, hud = createHud(race), sound = createSound(race), cost = { n: 0, ms: 0 };
  app.bus.on('race:seat', ({ on }) => { if (!on) hud.hide(); });
  app.bus.on('world:leave', () => hud.hide(), { order: 100 });

  app.engine.onUpdate(dt => {
    const cart = race.drive.active ? race.drive.cart : null;
    if (cart) { const t = performance.now(); hud.frame(cart, dt); cost.ms += performance.now() - t; cost.n++; } else hud.hide();
    sound.frame(cart, dt);
  }, ORDER.FX + 5);

  // For tests and journeys, which only see the page: what can be heard, and the milliseconds the signs take in a frame, on average since the last question.
  app.bus.on('race:probe', e => { e.sound = sound.state(); e.cost = cost.n ? cost.ms / cost.n : 0; e.run = race.run; cost.n = cost.ms = 0; });
  return { api: {} };
}
