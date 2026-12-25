// Operations in the browser. Four parts, one file each: create(ops) -> { api?, start? }. A part that breaks is reported and left out.
import { createClosing } from './closing.js';
import { loadStyles } from './lib.js';
import { createSaid } from './said.js';

const PARTS = { console: () => import('./console.js'), doors: () => import('./doors.js'), vault: () => import('./vault.js'), handbook: () => import('./handbook.js') };
const running = [];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, ['ops', ...names]), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;

    const tabs = new Map(), stats = new Map(), listeners = new Set();
    const changed = () => { for (const fn of [...listeners]) fn(); };
    const keep = (map, id, value) => { map.set(id, value); changed(); return () => { if (map.get(id) === value) { map.delete(id); changed(); } }; };
    const api = {
      /** A page in the control room: { id, title, icon?, order?, mount(el) -> end() }. Only admins ever see it. */
      tab(def) {
        if (!def?.id || !def.title || typeof def.mount !== 'function') throw new Error('ops.tab needs an id, a title and mount(el)');
        return keep(tabs, def.id, { order: 50, icon: 'square', ...def });
      },
      /** A number of this browser for the control room: stat('Sounds playing', () => 7). */
      stat: (name, fn) => keep(stats, name, fn),
      /** Opens the handbook at a page or at the best page about a topic. */
      help: topic => app.ui.help(topic),
      /** True while this device is cut off because the doors were closed. */
      shut: () => ops.closing.shut,
    };
    const ops = {
      app, api,
      isAdmin: () => app.store.get('me')?.role === 'admin',
      /** Tabs and numbers in the order in which they are shown; onChange tells when there are others. */
      tabs: () => [...tabs.values()].sort((a, b) => a.order - b.order), stats: () => [...stats],
      onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    };
    ops.closing = createClosing(ops);
    createSaid(ops);
    running.length = 0;
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        const part = files[i].value.create(ops) ?? {};
        Object.assign(api, part.api);
        running.push([name, part]);
      } catch (err) { app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('ops', api);
  },
  async start(app) { for (const [name, part] of running) try { await part.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); } },
};
