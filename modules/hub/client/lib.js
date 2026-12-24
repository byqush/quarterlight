// What every part of the module gets in the browser, as `hub`. Frozen: ask the lead.
import { SLUG } from '../shared/ids.js';

const STYLE_LIMIT = 4000;              // ms; a slow style sheet must not hold up the whole platform

/** Loads client/style/<name>.css and waits until it applies. */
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
  const here = slug => { const w = app.store.get('world'); return !!w?.system && w.slug === slug; };
  return {
    app,
    inCity: () => here(SLUG.city),
    inBelow: () => here(SLUG.below),
    /** Less movement is wanted: no camera shake, no swaying. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flash, never faster than twice a second. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    /** Server time in ms. Everything that moves in the city is a pure function of it, so that all see the same. */
    now: () => app.net.now(),
    /** The value of a key of STATE right now. */
    state: key => app.store.get('state')?.[key] ?? null,
    /** Runs fn(world) whenever the city is entered, and what it returns when it is left. */
    whileInCity(fn) {
      let off = null;
      const leave = () => { const f = off; off = null; f?.(); }, enter = world => { leave(); if (here(SLUG.city)) off = fn(world) ?? null; };
      app.bus.on('world:enter', ({ world }) => enter(world));
      app.bus.on('world:leave', leave);
    },
  };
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
