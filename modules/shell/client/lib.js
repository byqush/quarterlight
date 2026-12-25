// Small helpers for all parts of the shell. Frozen while the workers build: ask the lead.

const WALK = ['forward', 'left', 'back', 'right'];
const ROUNDS = ['shut-chute', 'unfinished', 'repair-shop'];      // the worlds in which a trial of the Hunt is played
const STYLE_LIMIT = 4000;          // ms; a slow style sheet must not hold up the whole platform

/** Loads style sheets of this module from client/style/ and waits until they apply, so nothing is ever seen undressed. */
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

/** Is a trial of the Hunt being played here? Then it has the word: no hint, no first step, no card. */
export const inTrial = app => ROUNDS.includes(app.store.get('world')?.slug);

/** A trial, a race or a fight: for so long the shell says nothing of its own, and whatever it had to say waits. */
export const inRound = shell => inTrial(shell.app) || shell.held();

/** Small things this browser remembers for each player, such as hints already seen. Never for anything that matters. */
export function createMemory(app) {
  const key = () => `ql.shell.${app.store.get('me')?.id ?? 'nobody'}`;
  function all() {
    try { const v = JSON.parse(localStorage.getItem(key()) ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
  }
  return {
    get: (name, fallback = null) => { const v = all(); return Object.hasOwn(v, name) ? v[name] : fallback; },
    set(name, value) {
      try { localStorage.setItem(key(), JSON.stringify({ ...all(), [name]: value })); } catch { /* a private window forgets, that is its purpose */ }
    },
  };
}

/** ms somebody needs to read this: a second for three words. No sentence of the shell goes away earlier. */
export const readingTime = text => String(text ?? '').trim().split(/\s+/).length * 1000 / 3;

/** 7 -> "7 m", 1240 -> "1.2 km". */
export const metres = d => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

/** { cap } to press, { word } on a button of the glass, { way } through the menu, or null, see client/kernel/ui-signs.js. Without the kernel, in a test, the bare key. */
export function signOf(app, id, device) {
  if (app.ui._sign) return app.ui._sign(id, device);
  const cap = app.input.actions?.().some(a => a.id === id) ? app.input.glyph(id) : '';
  return cap ? { cap } : null;
}

/**
 * What to do for these actions on the device in use: [{ cap }] to press or [{ way }] through the menu, see client/kernel/ui-signs.js. Actions that
 * cannot be done with it are left out; 'walk' stands for the walking keys or the stick. The word on a button of the glass is a cap too. For using a
 * thing a phone shows none: the thing itself says "Tap" as soon as somebody stands before it, and until then there is nothing to tap.
 */
export function signsOf(app, ids = []) {
  const { device } = app.ui.root.dataset, out = [];
  for (const id of ids) {
    if (id === 'walk') { if (device !== 'touch') out.push(...(device === 'pad' ? [{ cap: 'Left stick' }] : WALK.map(w => signOf(app, w, device)))); continue; }
    const sign = device === 'touch' && id === 'interact.use' ? null : signOf(app, id, device);
    if (sign) out.push(sign.word ? { cap: sign.word } : sign);
  }
  return out.filter(Boolean);
}

/**
 * The action that lives on a key by default, for example actionOn(app, 'KeyB') for building, whoever registered it. null when nobody did.
 * Games borrow the same letters while they run, as a second key or among their own: a panel goes first, then whoever has it as the first key.
 */
export function actionOn(app, code) {
  const all = app.input.actions().filter(a => !a.hidden && a.defaults.includes(code)), first = all.filter(a => a.defaults[0] === code);
  return (first.find(a => a.id.startsWith('panel.')) ?? first[0] ?? all[0])?.id ?? null;
}

/** The same as key caps, ready to be appended. Draw them again when shell.device changes. */
export const keycaps = (app, ids) => signsOf(app, ids).map(({ cap, way }) => (cap ? app.ui.h('kbd', null, cap) : app.ui.h('span.shell-way', null, way)));

/**
 * Turns points of the world into points of the window. project(x, y, z, out) fills out with x and y in CSS pixels, front (false when the
 * point is behind the camera) and d, the distance from the camera in metres. It allocates nothing, so it may run every frame.
 */
export function createProjector(app) {
  const { THREE, camera } = app.engine, v = new THREE.Vector3(), c = new THREE.Vector3();
  let w = innerWidth, h = innerHeight;
  addEventListener('resize', () => { w = innerWidth; h = innerHeight; });
  return function project(x, y, z, out) {
    v.set(x, y, z);
    c.setFromMatrixPosition(camera.matrixWorld);
    out.d = v.distanceTo(c);
    v.applyMatrix4(camera.matrixWorldInverse);
    out.front = v.z < 0;
    v.applyMatrix4(camera.projectionMatrix);
    out.x = (v.x * 0.5 + 0.5) * w;
    out.y = (0.5 - v.y * 0.5) * h;
    return out;
  };
}
