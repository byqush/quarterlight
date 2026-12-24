// The shell: everything around the game that tells you where you are, what you can do and how it went.
// Five parts, each in its own folder with one entry: create(shell) -> { api?, start? }. A part that breaks is reported and left out;
// the others, and everybody who uses the service "shell", carry on.
import { createDevice } from './device.js';
import { createMemory, createProjector, loadStyles } from './lib.js';

const PARTS = {
  hud: () => import('./hud/index.js'),
  moments: () => import('./moments/index.js'),
  comfort: () => import('./comfort/index.js'),
  small: () => import('./small/index.js'),
  first: () => import('./first/index.js'),
};

/** What the service answers when the part behind it is missing: nothing happens, and nothing breaks. */
const nothing = () => () => {};
const API = { objective: nothing, marker: nothing, hint: () => false, big() {}, count: () => Promise.resolve(), column: nothing, caption() {} };

const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, names);
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;

    const api = { ...API };
    // tour: what the first steps are doing, written by first/, read by moments/ so that two teachers never talk at once
    // asking: a question of the shell lies on a small screen, and hints wait until it is answered
    const shell = { app, api, tour: null, asking: false, device: createDevice(app), memory: createMemory(app), project: createProjector(app), calm: () => app.ui.root.classList.contains('calm') };
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(shell) ?? {};
        Object.assign(api, part.api);
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('shell', api);
  },

  async start(app) {
    for (const [name, part] of running) try { await part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
