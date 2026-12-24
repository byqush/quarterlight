// What every part of the club gets, as `club`. Frozen: ask the lead.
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
    /** The service "music" of docs/SQUADS.md; records.js fills it. Safe to call before that, or when that part is missing. */
    music: { track() {}, intensity() {}, duck() {} },
    /** Are we in the Float? */
    inFloat: () => { const w = app.store.get('world'); return !!w?.system && w.slug === SLUG; },
    /** Less movement is wanted: no camera shake, no swaying lights. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flash, never faster than twice a second. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    /** Server time. Music is scheduled so that a beat is HEARD at its server time: sound, light, gravity and scores all follow this one clock. */
    now: () => app.net.now(),
  };
}

/** Where a point of a prop is in the world. */
export function pointOf(prop, [x, y, z]) {
  const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
  return [prop.x + (x * c + z * s) * k, prop.y + y * k, prop.z + (z * c - x * s) * k];
}

/** Does this change of a prop (`patch` of prop:update) put it somewhere else? One that also carries data counts: after a broken line, or when a world is wound back, both come at once. */
export const moves = patch => 'x' in patch || 'y' in patch || 'z' in patch || 'yaw' in patch || 'scale' in patch;

/** '#rrggbb' as block light, its strongest channel at `power` (0..15). For app.voxels.emitter. */
export function lightOf(hex, power) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c, 0.01);
  return c.map(v => Math.round((v / top) ** 1.4 * power));
}
