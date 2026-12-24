// Five parts, each a file with one entry: create(hub) -> { start? }, hub is createTools of lib.js. A part that breaks is reported and left out, the others carry on.
import { createTools, loadStyles } from './lib.js';

const PARTS = {
  doors: () => import('./doors.js'),
  voice: () => import('./voice.js'),
  life: () => import('./life.js'),
  below: () => import('./below.js'),
  post: () => import('./post.js'),
};
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, names), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    const hub = createTools(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        running.push([name, files[i].value.create(hub) ?? {}]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
