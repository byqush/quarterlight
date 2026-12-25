import { createGadgets, styles } from './gadgets.js';
import { createPlacer } from './placer.js';
import { createKits } from './kits.js';
import { circuits } from './circuits.js';
import { wiring } from './wiring.js';
import { triggers } from './triggers.js';
import { answers } from './answers.js';
import { movers } from './movers.js';
import { rules } from './rules.js';

const later = [];

export default {
  setup(app) {
    styles(app, ['common', 'circuits', 'wiring', 'triggers', 'movers', 'rules']);
    app.ui.occupies('round', () => Boolean(app.store.get('logic.game')));
    const placer = createPlacer(app, fn => later.push(fn));
    /** What every part gets: models of gadgets, carrying things, ready-made games, and later the view of the wires (wiring.on). later(fn) runs fn(app) once the services of all modules exist. */
    const tools = { later: fn => later.push(fn), gadgets: createGadgets(app), placer, kits: createKits(app, placer, fn => later.push(fn)), wiring: null };
    circuits(app, tools);
    triggers(app, tools);
    answers(app, tools);
    movers(app, tools);
    rules(app, tools);
    wiring(app, tools);
  },
  start(app) { for (const fn of later.splice(0)) fn(app); },
};
