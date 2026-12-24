// The Float in the browser: the globe, the lights, the shared Drop. Owner: W17.3.
import { ORDER } from '../../../shared/constants.js';
import { createStage } from './float/stage.js';
import { createWords } from './float/words.js';
import { defineModels } from './float/models.js';
import { defineSounds } from './float/sounds.js';

export function create(club) {
  const { app } = club, { engine } = app;
  let stage = null, home = null;                         // the hall, and the id of the world it stands in

  return {
    start() {
      const letters = createWords(app);
      defineSounds(app);
      defineModels(club);

      function leave() {
        stage?.dispose();
        stage = null; home = null;                       // how full the music is belongs to the world as well: the kernel puts that back
      }
      // The world is known while the curtain is still closed: everything stands before anybody sees it, and its shaders are warm.
      app.store.on('world', world => {
        if (world && stage && home === world.id) return;                 // only a setting has changed
        if (stage) leave();
        if (!world || !club.inFloat()) return;
        home = world.id;
        stage = createStage(club, world, letters);
      }, true);
      app.bus.on('world:leave', () => { if (stage) leave(); }, { order: 900 });

      engine.onFixed(dt => stage?.weigh(dt), ORDER.PLAYER - 1);
      engine.onFixed(() => stage?.dance(), ORDER.PLAYER + 1);
      engine.onUpdate(dt => stage?.draw(dt), ORDER.FX - 10);
    },
  };
}
