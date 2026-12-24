// What every part gets, as `arcade`. Frozen: ask the lead.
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
  return {
    app,
    /** The api of the other parts, or null. Look them up when you need them. */
    cabinets: null, scores: null, prizes: null, hall: null,
    /** Are we in the hall? */
    inHall: () => { const w = app.store.get('world'); return !!w?.system && w.slug === SLUG; },
    /** Less movement is wanted: no shaking, no swaying. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flash, never faster than twice a second. */
    flashes: () => app.settings.get('shell.flashes') !== false,
  };
}

/** Where a point of a prop is in the world. */
export function pointOf(prop, [x, y, z]) {
  const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
  return [prop.x + (x * c + z * s) * k, prop.y + y * k, prop.z + (z * c - x * s) * k];
}

/** 12345 -> '12,345'. */
export const points = n => Math.round(n).toLocaleString('en-US');
