// Four parts, each a file with one entry: create(arcade) -> { api?, start? }. A part that breaks is reported and left out, the others carry on.
import { createTools, loadStyles } from './lib.js';
import { loadPaint } from './games.js';

const PARTS = {
  cabinets: () => import('./cabinets.js'),
  scores: () => import('./scores.js'),
  prizes: () => import('./prizes.js'),
  hall: () => import('./hall.js'),
};
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, ['cabinets', 'scores', 'hall']);
    const [files] = await Promise.all([Promise.allSettled(names.map(name => PARTS[name]())), loadPaint(app), styles]);
    const arcade = createTools(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(arcade) ?? {};
        arcade[name] = part.api ?? null;
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('arcade', { tables: game => arcade.scores?.open(game) });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
