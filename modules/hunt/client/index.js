// Six parts, each a file with one entry: create(hunt) -> { start? }. A part that breaks is reported and left out, the others carry on.
// What `hunt` offers stands in lib.js.
import { createTools, loadStyles } from './lib.js';
import { registerLabel } from './label.js';
import { createRounds } from './rounds.js';

const PARTS = {
  traces: () => import('./traces.js'),
  journal: () => import('./journal.js'),
  nerve: () => import('./nerve.js'),
  memory: () => import('./memory.js'),
  craft: () => import('./craft.js'),
  finale: () => import('./finale.js'),
};
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, ['journal', 'nerve', 'memory', 'craft', 'traces']);
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    app.ui.occupies('reading', () => app.ui.root.classList.contains('hunt-traces-reading'));
    const hunt = createTools(app);
    registerLabel(app);
    createRounds(hunt);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        running.push([name, files[i].value.create(hunt) ?? {}]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('hunt', { journal: page => hunt.journal(page) });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
