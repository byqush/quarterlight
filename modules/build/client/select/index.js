// Selecting, copying, the stamp and symmetry. This file only puts the parts together:
//   box.js      the Select tool: corners, arrows, nudging            plate.js    what can be done with a selection, on the screen
//   work.js     what is done with it, one entry of the history each  stamp.js    carries a clip at the crosshair
//   mirrors.js  the Symmetry tool and its planes of light            label.js    the sign with the size
import { createLabel } from './label.js';
import { createMirrors } from './mirrors.js';
import { createWork } from './work.js';
import { createStamp } from './stamp.js';
import { createPlate } from './plate.js';
import { createSelect } from './box.js';

export function create(app, core) {
  const label = createLabel(app);
  const mirrors = createMirrors(app, core, label);
  const work = createWork(app, core, mirrors);
  const stamp = createStamp(app, core, label, work, mirrors);
  const plate = createPlate(app, core, work, stamp.lift);
  createSelect(app, core, label, work, plate);
}
