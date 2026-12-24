import { createCopies } from './copies.js';
import { createCrowd } from './crowd.js';
import { createEcho } from './echo.js';
import { createKit, loadStyles } from './kit.js';
import { createPanel } from './panel.js';
import { createTraffic } from './traffic.js';
import { createWatch } from './watch.js';

export default {
  async setup(app) {
    await loadStyles(app, ['crowd', 'echo', 'together', 'panel']);

    // c is shared by all parts. Use each other only inside handlers, never while loading: the later parts do not exist yet.
    const c = { app, kit: createKit(app) };
    c.crowd = createCrowd(c);
    c.echo = createEcho(c);
    c.copies = createCopies(c);
    c.watch = createWatch(c);
    c.traffic = createTraffic(c);
    c.panel = createPanel(c);

    app.provide('net', {
      copies: () => c.copies.open(),
      watch: opts => c.watch.start(opts),
      unwatch: () => c.watch.stop(),
      watching: () => c.watch.now(),
      line: () => c.traffic.now(),
    });
  },
};
