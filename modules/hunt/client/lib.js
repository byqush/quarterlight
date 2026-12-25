// What every part of the Hunt gets in the browser, as `hunt`. Owner: L13, frozen.
import { MSG } from '../shared/ids.js';

const STYLE_LIMIT = 4000;              // ms; a slow style sheet must not hold up the whole platform
const PAGE = 'hunt.page';              // key in app.store, see server/page.js for what is in it

export function loadStyles(app, names) {
  return Promise.all(names.map(name => new Promise(done => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`style/${name}.css`);
    link.onload = done;
    link.onerror = () => { app.log.error(`The style sheet ${name}.css could not be loaded`); done(); };
    setTimeout(done, STYLE_LIMIT);
    document.head.append(link);
  })));
}

export function createTools(app) {
  const listeners = new Set();
  const hunt = {
    app,
    /** The last PAGE of the player, or null before the first one came. */
    get page() { return app.store.get(PAGE, null); },
    /** fn(page) now and after every change. */
    onPage: fn => app.store.on(PAGE, fn, true),
    /** Asks for it again. Normally nobody has to: the server tells about every change. */
    refresh: () => app.net.request(MSG.page).then(page => { app.store.set(PAGE, page); return page; }),
    /** fn(news) for { kind: 'clue' | 'quarter' | 'given' | 'finale', ... }, see server/engine.js. The page is already the new one. */
    onNews(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Are we in this world of the house? */
    inWorld: slug => { const w = app.store.get('world'); return !!w?.system && w.slug === slug; },
    /** Less movement is wanted: no camera moves of ours, nothing sways. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flicker. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    /** Somebody speaks: Ida on tape by default. The words are always written, because the voice has none. traces.js gives it its sound. -> stop() */
    say(text, { who = 'Ida', ms = 1600 + text.length * 55, after = null } = {}) {
      const shell = app.tryUse('shell');
      if (shell?.caption) shell.caption(text, { who, ms }); else app.ui.toast(`${who}: ${text}`, { ms });
      if (after) setTimeout(after, ms);
      return () => {};
    },
    /** Opens the journal, at a page when one is named: 'quarters', 'traces'. Filled by journal.js. */
    journal() {},
    /** A scene nobody may talk over: hides the interface, freezes the body, and gives both back whatever happens. -> end() */
    scene(id) {
      const { root } = app.ui, key = `hunt.${id}`;
      root.classList.add('cinema');
      app.player.hold(key, true);
      let over = false;
      return () => { if (over) return; over = true; root.classList.remove('cinema'); app.player.hold(key, false); };
    },
  };
  app.net.on(MSG.news, news => {
    if (news.page) app.store.set(PAGE, news.page);
    if (news.kind === 'page') return;
    for (const fn of listeners) try { fn(news); } catch (err) { app.log.error('News of the Hunt were not shown', err); }
  });
  const ask = () => { hunt.refresh().catch(err => app.log.warn('The journal could not be asked for:', err.message)); };
  app.bus.on('ready', ask);
  app.bus.on('net:back', ask);
  return hunt;
}

/** Where a point of a prop is in the world. */
export function pointOf(prop, [x, y, z]) {
  const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
  return [prop.x + (x * c + z * s) * k, prop.y + y * k, prop.z + (z * c - x * s) * k];
}

/** '#rrggbb' as block light, its strongest channel at `power` (0..15). For app.voxels.emitter. */
export function lightOf(hex, power) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c, 0.01);
  return c.map(v => Math.round((v / top) ** 1.4 * power));
}
