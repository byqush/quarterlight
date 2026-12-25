// What every part gets, as `folk`. The other parts hang on it too: folk.figures, folk.street, folk.talk, folk.pets, folk.life, folk.favours, folk.raid. Frozen: ask the lead.
import { CITY, MSG } from '../shared/ids.js';
import { personOf } from '../shared/people.js';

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
  const { THREE, camera } = app.engine, v = new THREE.Vector3(), eye = new THREE.Vector3(), faces = new Map();
  return {
    app,
    /** Are we in the city? */
    inCity: () => { const w = app.store.get('world'); return Boolean(w?.system) && w.slug === CITY; },
    /** Less movement is wanted: no swaying, no shaking, no camera of our own. */
    calm: () => app.ui.root.classList.contains('calm'),
    /** false: light must stay steady. Fade instead of flash. */
    flashes: () => app.settings.get('shell.flashes') !== false,
    /** Is Every lamp at once going on? Then no favour, no lost thing and none of their marks is shown. */
    evening() { return Boolean(this.raid?.great?.on?.()); },
    /** Server time in ms, the clock of every walk. */
    now: () => app.net.now(),
    ask: (name, data = {}) => app.net.request(MSG[name], data),
    hear: (name, fn) => app.net.on(MSG[name], fn),
    /** A request whose refusal is told to the player. Answers null then. */
    async try(name, data) { try { return await app.net.request(MSG[name], data ?? {}); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); return null; } },

    /** A mark of the world we are in: { x, y, z, yaw } or null. 'notice#1' is the second of several. */
    mark(name) {
      const [id, n = 0] = name.split('#'), m = app.store.get('world')?.marks?.[id]?.[Number(n)];
      return m ? { x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0 } : null;
    },
    /** Fills out with x and y in CSS pixels, d (metres from the camera) and front (false behind the camera). Allocates nothing. */
    project(x, y, z, out) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      v.set(x, y, z);
      out.d = v.distanceTo(eye);
      v.applyMatrix4(camera.matrixWorldInverse);
      out.front = v.z < 0;
      v.applyMatrix4(camera.projectionMatrix);
      out.x = (v.x * 0.5 + 0.5) * innerWidth; out.y = (0.5 - v.y * 0.5) * innerHeight;
      return out;
    },
    /** Head and shoulders of a townsperson as an address of a picture, or null while the avatars squad is missing. Kept. */
    face(id, size = 128) {
      const key = `${id}:${size}`, recipe = personOf(id)?.recipe;
      if (recipe && !faces.has(key)) faces.set(key, Promise.resolve(app.tryUse('avatars')?.portrait?.(recipe, size, { name: personOf(id).name }) ?? null).catch(() => null));
      return faces.get(key) ?? Promise.resolve(null);
    },
  };
}

/** Runs fn at most every ms milliseconds of frame time: const often = every(250, look); often(dt). */
export function every(ms, fn) {
  let left = 0;
  return dt => { left -= dt * 1000; if (left <= 0) { left = ms; fn(); } };
}
