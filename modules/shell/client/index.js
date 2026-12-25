// The shell: everything around the game that tells you where you are, what you can do and how it went.
// Six parts, each in its own folder with one entry: create(shell) -> { api?, start? }. A part that breaks is reported and left out;
// the others, and everybody who uses the service "shell", carry on.
import { createDevice } from './device.js';
import { createFloor } from './floor.js';
import { createMemory, createProjector, loadStyles } from './lib.js';
import { MSG } from '../shared/ids.js';

const PARTS = {
  hud: () => import('./hud/index.js'),
  moments: () => import('./moments/index.js'),
  comfort: () => import('./comfort/index.js'),
  small: () => import('./small/index.js'),
  first: () => import('./first/index.js'),
  tonight: () => import('./tonight/index.js'),
};

/** What the service answers when the part behind it is missing: nothing happens, and nothing breaks. */
const nothing = () => () => {};
const SETTINGS = 'worlds-keep';       // the panel in which a world gets another name, or is taken down
const API = { objective: nothing, marker: nothing, hint: () => false, big() {}, count: () => Promise.resolve(), column: nothing, caption() {}, learning: () => false };

const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, names);
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;

    const api = { ...API };
    // tour: what the first steps are doing, written by first/, read by moments/ so that two teachers never talk at once
    // floor: who said something last, so that nobody talks at the same moment        marked(id): does this mark stand in the world, unmark(id) takes it away
    // taken(): a sign, a countdown or the board has the screen        praising(): the guide is not done with what it wants to say about the last step
    // hushed(): the Hunt has just ended for this player, and for some minutes nobody gives them anything to do
    // goal: the field of the punch card somebody is being led to, or null
    // held(): a race or a fight has the upper edge of the screen, and with it the word
    // asking: a question of the shell lies on a small screen, and hints wait until it is answered
    const shell = { app, api, tour: null, goal: null, asking: false, floor: createFloor(app), marked: () => false, unmark() {}, held: () => false, taken: () => false, praising: () => false, hushed: () => false, device: createDevice(app), memory: createMemory(app), project: createProjector(app), calm: () => app.ui.root.classList.contains('calm') };
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(shell) ?? {};
        Object.assign(api, part.api);
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    /** The newest world of one's own as { id, name }, or null: the menu has a button that leads there. */
    api.home = () => shell.tour?.home ?? null;
    /** Are the first steps still being told? Then nobody else says what comes next. */
    api.learning = () => shell.tour?.state === 'on';
    app.bus.on('panel:close', ({ id }) => {
      if (id === SETTINGS && shell.tour) app.net.request(MSG.first, {}).then(tour => { shell.tour.home = tour.home; }, () => { /* the next journey asks again */ });
    });
    app.provide('shell', api);
  },

  async start(app) {
    for (const [name, part] of running) try { await part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
