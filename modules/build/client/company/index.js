// W05.5: building in company. The history that never takes back the work of a friend, the cursors of friends, the brush and the earth tool.
//   history.js   undo and redo        cursors.js   what others point at        sounds.js
//   shut.js      the way out for whoever was built in
//   brush.js     with stroke.js       earth.js     with ring.js and shared/sculpt.js       plate.js   the options of both
import { ORDER } from '../../../../shared/constants.js';
import { createBrush } from './brush.js';
import { createCursors } from './cursors.js';
import { createEarth } from './earth.js';
import { createHistory } from './history.js';
import { createPlate } from './plate.js';
import { createShut } from './shut.js';
import { createSounds } from './sounds.js';

export function create(app, core) {
  const sounds = createSounds(app), past = createHistory(app, core, sounds);
  core.history = past.history;
  createCursors(app, core);
  createShut(app);

  let plate = null;
  const redraw = () => plate?.draw(), brush = createBrush(app, core, { redraw }), earth = createEarth(app, core, { redraw, sounds });
  plate = createPlate(app, core, [brush, earth]);
  core.addTool(brush.def);
  core.addTool(earth.def);
  app.engine.onUpdate(() => past.frame(), ORDER.CAMERA + 8);
}
