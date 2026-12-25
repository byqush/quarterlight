// Six parts, each a file with one entry: create(race) -> { api?, start? }. A part that breaks is reported and left out, the others carry on. Owner: L14, frozen.
import { createTools, loadStyles } from './lib.js';

const PARTS = {                                        // in this order: later parts may use the api of earlier ones while loading
  garage: () => import('./garage.js'),
  drive: () => import('./drive.js'),
  control: () => import('./control.js'),
  mile: () => import('./mile.js'),
  kit: () => import('./kit.js'),
  show: () => import('./show.js'),
};
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, ['drive', 'garage', 'control', 'mile', 'kit', 'show']);
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    app.ui.occupies('race', () => app.ui.root.classList.contains('is-racing')); app.ui.occupies('drive', () => app.ui.root.classList.contains('race-drive-on'));
    const race = createTools(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(race) ?? {};
        race[name] = part.api ?? {};
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const [name, part] of running) try { part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
