// What several parts of this module need. Frozen by L02.
//
//   a.app, a.parts           the other parts by name: sky, photo, weather, water, spectacle, contact. Look them up at the moment of use
//   a.columns                roofs and water by column, for the CPU and for shaders, see columns.js
//   a.controls               slider, choice, swatch, tiles, clock: the controls of the sky editor and of photo mode, see controls.js
//   a.calm()                 true when the player asked for less motion
//   a.steady()               true when light must not jump: "Flashing light" is off in the settings, or less motion is asked for
//   a.flash(color, power, ms) lights the whole sky for a moment, or lets it glow slowly and faintly where light has to stay steady
//   a.inWorld()              true while somebody stands in a world (not on the title, not between two worlds)
//   a.add(object)            puts an object of ours into the scene and returns what takes it away and frees it
import { createColumns } from './columns.js';
import { createControls } from './controls.js';

const FAINT = 0.15, SLOW_MS = 1400;       // what engine.flash makes of a flash for whoever asked for less motion

export function createCore(app) {
  const { engine, ui } = app;
  const calm = () => ui.root.classList.contains('calm'), steady = () => calm() || app.settings.get('shell.flashes') === false;
  let inside = false;
  app.bus.on('world:enter', () => { inside = true; });
  app.bus.on('world:leave', () => { inside = false; });
  return {
    app, parts: {},
    columns: createColumns(app),
    controls: createControls(ui),
    calm, steady,
    flash(color, power, ms) {
      if (steady() && !calm()) engine.flash(color, power * FAINT, Math.max(ms, SLOW_MS)); else engine.flash(color, power, ms);      // calm is seen to by the engine itself
    },
    inWorld: () => inside,
    add(object) {
      engine.scene.add(object);
      return () => engine.dispose(object);
    },
  };
}
