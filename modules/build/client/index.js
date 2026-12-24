// The build tools in the browser. Five parts, each in its own folder with one entry: create(app, core) -> { start?() } or nothing.
// A part that breaks is reported and left out; the others carry on.
import { createCore } from './core.js';
import { bindKeys } from './keys.js';

const PARTS = {
  company: () => import('./company/index.js'),      // first, because it brings the history
  place: () => import('./place/index.js'),
  select: () => import('./select/index.js'),
  shelf: () => import('./shelf/index.js'),
  plans: () => import('./plans/index.js'),
};
const STYLE_LIMIT = 4000;                           // ms; a slow style sheet must not hold up the platform
const running = [];

const style = (app, name) => new Promise(done => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = app.url(`style/${name}.css`);
  link.onload = done;
  link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
  setTimeout(done, STYLE_LIMIT);
  document.head.append(link);
});

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = Promise.all(names.map(name => style(app, name)));
    const files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    const core = createCore(app);
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        running.push([name, files[i].value.create(app, core) ?? {}]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    bindKeys(app, core);
    app.provide('build', {
      get active() { return core.active; },
      start: () => core.start(),
      stop: () => core.stop(),
      tool: def => core.addTool(def),
      selected: () => core.selected(),
      get blueprints() { return core.blueprints; },
      /** For tools of other modules: where the crosshair rests, frames of light, handles, and edits that can be taken back. */
      /** Where a place lies in the mirrors that stand now: a flat list of x, y, z, 1 and so on, the place itself first. */
      symmetry: ([x, y, z]) => (core.symmetry ? core.symmetry([x, y, z, 1]) : [x, y, z, 1]),
      aim: core.aim, frames: core.frames, handles: core.handles, edit: core.edit, things: core.things, use: core.setTool,
    });
  },

  async start(app) {
    for (const [name, part] of running) try { await part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
