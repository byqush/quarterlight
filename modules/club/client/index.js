// Five parts, each a file with one entry: create(club) -> { api?, start? }. A part that breaks is reported and left out, the others carry on.
import { createTools, loadStyles } from './lib.js';

const PARTS = {
  sound: () => import('./sound.js'),
  records: () => import('./records.js'),
  float: () => import('./float.js'),
  lanes: () => import('./lanes.js'),
  make: () => import('./make.js'),
};
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, ['records', 'float', 'lanes', 'make']);
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    const club = createTools(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(club) ?? {};
        Object.assign(club.music, part.api);                 // only records.js has one: the service "music"
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('music', club.music);
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
