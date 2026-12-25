// The parts of the Breakers in the browser, each a file with one entry: create(arena) -> { api?, start? }. A part that breaks is reported and left out.
// The api of a part stands at arena[name]: arena.signs, arena.shots, arena.arms and so on. Use other parts only inside events and frames, with ?. because they may be missing.
import { createTools, loadStyles } from './lib.js';

const PARTS = {
  fight: () => import('./fight.js'),
  signs: () => import('./signs.js'),
  shots: () => import('./shots.js'),
  arms: () => import('./arms.js'),
  foes: () => import('./foes.js'),
  pit: () => import('./pit.js'),
  rings: () => import('./rings.js'),
  bosses: () => import('./bosses.js'),
  kit: () => import('./kit.js'),
  yard: () => import('./yard.js'),
};
const STYLES = ['fight', 'arms', 'pit', 'rings', 'bosses'];
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, STYLES), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    app.ui.occupies('fight', () => app.ui.root.classList.contains('arena-fights')); app.ui.occupies('question', () => app.ui.root.classList.contains('arena-asks'));
    const arena = createTools(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(arena) ?? {};
        arena[name] = part.api ?? {};
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
