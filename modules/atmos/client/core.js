// What several parts of this module need. Frozen by L02.
//
//   a.app, a.parts           the other parts by name: sky, photo, weather, water, spectacle, contact. Look them up at the moment of use
//   a.columns                roofs and water by column, for the CPU and for shaders, see columns.js
//   a.controls               slider, choice, swatch, tiles, clock: the controls of the sky editor and of photo mode, see controls.js
//   a.calm()                 true when the player asked for less motion
//   a.inWorld()              true while somebody stands in a world (not on the title, not between two worlds)
//   a.add(object)            puts an object of ours into the scene and returns what takes it away and frees it
import { createColumns } from './columns.js';
import { createControls } from './controls.js';

export function createCore(app) {
  const { engine, ui } = app;
  let inside = false;
  app.bus.on('world:enter', () => { inside = true; });
  app.bus.on('world:leave', () => { inside = false; });
  return {
    app, parts: {},
    columns: createColumns(app),
    controls: createControls(ui),
    calm: () => ui.root.classList.contains('calm'),
    inWorld: () => inside,
    add(object) {
      engine.scene.add(object);
      return () => engine.dispose(object);
    },
  };
}
