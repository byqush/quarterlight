// W11.1: pictures of things, made from their models. A picture costs a few milliseconds once, so lists fill in one per frame.
// Clothes and what is carried in the hand are drawn by the avatars module, on a shop figure, when it is there.

import { dyed } from './looks.js';

const PATIENCE = 60;                             // frames an image may wait to be put on the page
const SHARP = [96, 176, 352];                    // pixels asked for from the avatars, so that a tile and a price do not each need their own
const TURN = 0.6, DRAG = 0.011;                  // radians per second, radians per pixel
const FRONT = 0.5;                               // where a turntable starts: a little from the side, as in the picture
const QUIET = 2500;                              // ms after the arrival until the shaders of the pictures are made ready
const SETTLE = 140;                              // ms a panel gets to appear before its pictures begin: the graphics card is busy with it, and everybody who asks has to wait
const PAUSE = 160;                               // ms between two shaders
const PX = 176;                                  // sharp on a tile of 84 points on a fine screen as well

// ── the photographer ──────────────────────────────────────────────────────
/**
 * The same light, angle and tones as the pictures of props in the kernel, whose icon() has to answer at once and therefore waits for the graphics card.
 * Here the page goes on meanwhile: shoot(object) -> Promise of an address. The object is disposed of.
 */
function createPhotographer(app) {
  const { engine } = app, { THREE, renderer, uniforms } = engine, color = (r, g, b) => new THREE.Color(r, g, b);
  const studio = {
    uSunDir: new THREE.Vector3(0.45, 0.65, 0.62).normalize(), uSunColor: color(2.3, 1.95, 1.6), uSkyLight: color(0.66, 0.68, 0.92), uGroundLight: color(0.34, 0.24, 0.28),
    uFogColor: color(0.2, 0.17, 0.3), uFogSun: color(0.5, 0.3, 0.25), uFogDensity: 0, uWet: 0, uNight: 0.4, uShadowParams: new THREE.Vector4(0, 1, 0, 1),
  };
  const names = Object.keys(studio).filter(name => uniforms[name]), world = {}, was = new THREE.Color();
  let target = null, tones = null;

  /** From a half float straight to the byte of the finished picture. */
  function table() {
    const out = new Uint8ClampedArray(65536), half = THREE.DataUtils.fromHalfFloat;
    for (let i = 0; i < 31744; i++) {                                  // above that: negative, or not a number
      const v = half(i), x = v < 0.35 ? v : 0.35 + 0.65 * (1 - Math.exp(-(v - 0.35) / 0.65));
      out[i] = 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
    }
    return out.fill(255, 31744, 31745);
  }

  function frame(object) {
    const camera = new THREE.OrthographicCamera(), box = new THREE.Box3().setFromObject(object), mid = box.getCenter(new THREE.Vector3()), far = box.getSize(new THREE.Vector3()).length() + 1, p = new THREE.Vector3();
    camera.position.set(0.62, 0.5, 1).normalize().multiplyScalar(far * 2).add(mid);
    camera.lookAt(mid);
    camera.updateMatrixWorld(true);
    let half = 0.05;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
      half = Math.max(half, Math.abs(p.x), Math.abs(p.y));
    }
    half *= 1.06;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: far * 4 }).updateProjectionMatrix();
    return camera;
  }

  function render(object) {
    const scene = new THREE.Scene(), bound = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.enabled;
    renderer.getClearColor(was);
    engine.lit(object);                                                // materials are shared: without this it would keep the lamp light of the last thing drawn
    scene.add(object);
    scene.updateMatrixWorld(true);
    const camera = frame(object);
    for (const name of names) { world[name] = uniforms[name].value; uniforms[name].value = studio[name]; }
    try {
      renderer.shadowMap.enabled = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      for (const name of names) uniforms[name].value = world[name];
      renderer.shadowMap.enabled = shadows;
      renderer.setRenderTarget(bound);
      renderer.setClearColor(was, alpha);
    }
  }

  return async function shoot(object) {
    target ??= new THREE.WebGLRenderTarget(PX, PX, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: false });
    tones ??= table();
    const raw = new Uint16Array(PX * PX * 4);
    let coming;
    try { render(object); coming = renderer.readRenderTargetPixelsAsync(target, 0, 0, PX, PX, raw); } finally { engine.dispose(object); }
    await coming;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PX;
    const pen = canvas.getContext('2d', { willReadFrequently: true }), out = pen.createImageData(PX, PX), { fromHalfFloat, toHalfFloat } = THREE.DataUtils;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const i = ((PX - 1 - y) * PX + x) * 4, o = (y * PX + x) * 4, a = fromHalfFloat(raw[i + 3]);        // pictures of WebGL stand on their head
      if (a < 0.004) continue;
      for (let k = 0; k < 3; k++) out.data[o + k] = tones[a > 0.996 ? raw[i + k] : toHalfFloat(Math.min(60000, fromHalfFloat(raw[i + k]) / a))];
      out.data[o + 3] = Math.min(1, a) * 255;
    }
    pen.putImageData(out, 0, 0);
    const blob = await app.use('core.pictures').blob(canvas);           // canvas.toBlob would stop the page until the graphics card has done everything else
    if (!blob) throw new Error('No picture could be made.');
    return await new Promise((done, failed) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.onerror = () => failed(reader.error);
      reader.readAsDataURL(blob);                                      // an address that stays good for ever, unlike that of a blob
    });
  };
}

export function createPictures(app, looks) {
  const { ui, reg, props } = app, made = new Set(), drawn = new Map(), coming = new Map(), waiting = [], figures = new Map(), shoot = createPhotographer(app);
  let running = false, open = false;

  /** For those who need an address at once: the kernel photographs props, so each item gets a hidden one that is never placed anywhere. */
  function url(itemId) {
    const known = drawn.get(itemId);
    if (known) return known;
    const id = `economy:pic-${itemId.replace(':', '-')}`;
    if (!made.has(id)) {
      made.add(id);
      reg.props.add({ id, title: itemId, category: 'Items', size: [0.5, 0.5, 0.5], hidden: true, still: true });
      props.model(id, { build: () => looks.build(itemId) });
    }
    const address = props.icon(id);
    if (open) drawn.set(itemId, address);        // before the first world the letters of signs may still be missing
    return address;
  }

  /** Under which name a picture is kept: something burnt out, or dyed, does not look like a new one. */
  const faceOf = (itemId, meta) => `${itemId}${meta?.used ? '|used' : ''}${meta?.dye && looks.has(itemId) ? `|${meta.dye}` : ''}`;

  /** For our own lists: the same picture a moment later, without stopping the world. */
  function photo(itemId, meta) {
    const face = faceOf(itemId, meta);
    let promise = coming.get(face);
    if (!promise) {
      promise = shoot(looks.build(itemId, meta)).then(address => { drawn.set(face, address); return address; }, () => url(itemId)).finally(() => coming.delete(face));
      coming.set(face, promise);
    }
    return promise;
  }

  /** Clothes and gear: a promise of an address, or null when the avatars module does not draw this thing. */
  function worn(itemId, size, meta) {
    const def = reg.items.get(itemId);
    if (!def?.slot || !def.data?.colors || looks.has(itemId)) return null;
    const draw = app.tryUse('avatars')?.picture;
    if (typeof draw !== 'function') return null;
    const px = SHARP.find(n => n >= size * Math.min(devicePixelRatio || 1, 2)) ?? SHARP.at(-1);
    try { return Promise.resolve(draw(itemId, px, dyed(def, meta))); } catch (err) { return Promise.reject(err); }
  }

  const keyOf = (itemId, size, meta) => `${itemId}|${size}|${meta?.dye ?? ''}|${meta?.finish ?? ''}`;       // clothes may have been dyed

  function show(img, address) {
    img.src = address;
    img.classList.add('is-there');
  }

  function work() {
    const job = waiting.shift();
    if (job.img.isConnected) {
      const figure = job.plain ? null : worn(job.item, job.size, job.meta);
      if (!figure) {
        const known = drawn.get(faceOf(job.item, job.meta));
        if (known) show(job.img, known); else photo(job.item, job.meta).then(address => show(job.img, address)).catch(err => app.log.error(`there is no picture of ${job.item}`, err));
      }
      else {
        const key = keyOf(job.item, job.size, job.meta);
        figure.then(address => { if (!address) throw new Error('no picture'); figures.set(key, address); show(job.img, address); })
          .catch(() => { waiting.push({ ...job, plain: true, tries: 0 }); go(); });      // then the stand-in has to do
      }
    } else if (job.tries++ < PATIENCE) waiting.push(job);       // built, but not hung up yet
    if (waiting.length) requestAnimationFrame(work); else running = false;
  }
  function go() { if (!running && open && waiting.length) { running = true; setTimeout(requestAnimationFrame, SETTLE, work); } }

  /** An image element that fills in by itself. What was drawn before is there at once. meta: of the stack, for the colours of dyed clothes. */
  function picture(itemId, size = 72, meta = null) {
    const def = reg.items.get(itemId), img = ui.h('img.economy-pic', { alt: '', width: size, height: size, draggable: 'false', title: def?.title ?? itemId });
    const known = figures.get(keyOf(itemId, size, meta)) ?? drawn.get(faceOf(itemId, meta));
    if (known) { show(img, known); return img; }
    waiting.push({ img, item: itemId, size, meta, tries: 0, plain: false });
    go();
    return img;
  }

  /** A large picture instead of a turning model, for what only makes sense on a body. */
  function poster(itemId, size, meta) {
    const img = picture(itemId, size, meta);
    img.classList.add('economy-poster');
    return { el: img, stop() {} };
  }

  /** A slowly turning model for the detail side of a panel, which can be turned by hand as well. Returns { el, stop }. */
  function turntable(itemId, { size = 220, meta = null } = {}) {
    const def = reg.items.get(itemId);
    if (def?.slot && def.data?.colors && !looks.has(itemId) && typeof app.tryUse('avatars')?.picture === 'function') return poster(itemId, size, meta);
    const { kit } = props, { THREE } = app.engine;
    const canvas = ui.h('canvas', { style: { width: `${size}px`, height: `${size}px` } });
    let object = null, plinth = null, held = null, speed = TURN, stop = null, gone = false;
    const begin = () => { if (!gone) ({ stop } = app.engine.preview({
      width: size, height: size, canvas,
      build(scene, camera) {
        object = looks.build(itemId, meta);
        app.engine.lit(object);
        const box = new THREE.Box3().setFromObject(object), tall = Math.max(0.3, box.max.y), wide = Math.max(0.2, box.max.x, -box.min.x, box.max.z, -box.min.z);
        const look = Math.max(tall * 0.62, wide) + 0.09;          // everything stays in the picture while it turns
        plinth = kit.join(kit.group(kit.cyl(wide + 0.05, wide + 0.07, 0.035, kit.mat({ color: '#241a38', rough: 0.55 }), [0, -0.0185, 0], 40), kit.cyl(wide + 0.075, wide + 0.075, 0.014, kit.mat({ color: '#b98a45', metal: 0.8, rough: 0.35 }), [0, -0.036, 0], 40)));
        object.rotation.y = -FRONT;
        scene.add(object, plinth);
        camera.position.set(0, tall * 0.5 + look * 1.25, look * 4);
        camera.lookAt(0, tall * 0.46, 0);
        return dt => {
          if (held === null) speed += (TURN - speed) * Math.min(1, dt * 2.5);
          if (held === null) object.rotation.y += dt * speed;
        };
      },
    })); };
    // a panel that opens has enough to do in its first frame
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try { begin(); } catch (err) { app.log.error(`${itemId} could not be put on the turntable`, err); }
    }));
    canvas.classList.add('economy-turn');
    canvas.title = 'Drag to turn it';
    canvas.addEventListener('pointerdown', e => { held = e.clientX; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (held === null || !object) return;
      const by = (e.clientX - held) * DRAG;
      object.rotation.y += by;
      speed = Math.max(-9, Math.min(9, by * 60));                 // let go in the middle of a push, it goes on for a moment
      held = e.clientX;
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { held = null; });
    return { el: canvas, stop() { gone = true; stop?.(); for (const o of [object, plinth]) if (o) app.engine.dispose(o); object = plinth = null; } };
  }

  // ── making ready ────────────────────────────────────────────────────────
  /**
   * The first picture of its kind needs a shader that the graphics card has not seen yet, and waiting for one stops everything for half a second.
   * So they are ordered in a quiet moment and made in the background. The models are kept, because a shader goes when the last thing that uses it goes.
   */
  const kept = [];
  async function warm(things, lamps) {
    const { THREE, renderer } = app.engine, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: false });
    if (lamps) {                                 // the same as in a preview of the engine, with a sun that could throw shadows: the lights are part of the shader
      const key = new THREE.DirectionalLight();
      key.castShadow = true;
      key.shadow.autoUpdate = false;
      scene.add(key, new THREE.HemisphereLight());
    }
    scene.add(...things);
    kept.push(scene);
    const inside = fn => { const before = renderer.getRenderTarget(); renderer.setRenderTarget(target); try { return fn(); } finally { renderer.setRenderTarget(before); } };
    camera.position.z = 3;
    await inside(() => renderer.compileAsync(scene, camera));
    // the last step happens only when something is really drawn, so each is drawn once, with a pause for the world in between
    for (const thing of things) {
      for (const other of things) other.visible = other === thing;
      inside(() => renderer.render(scene, camera));
      await new Promise(done => { setTimeout(done, PAUSE); });
    }
    target.dispose();
  }
  async function makeReady() {
    const kinds = new Map(), { THREE } = app.engine;                    // what makes a shader different -> one mesh that needs it
    for (const def of reg.items.all()) {
      if (!looks.has(def.id)) continue;
      const model = looks.build(def.id);
      model.traverse(o => {
        const m = o.material, kind = o.isMesh && [m.name, m.side, m.transparent, m.vertexColors, m.flatShading, !!m.map, m.alphaTest].join();
        if (kind && !kinds.has(kind)) kinds.set(kind, [o.geometry.clone(), m]);
      });
      app.engine.dispose(model);
      await new Promise(requestAnimationFrame);                         // one per frame
    }
    const samples = () => [...kinds.values()].map(([geometry, material]) => new THREE.Mesh(geometry, material));
    await warm(samples(), false);
    await warm(samples(), true);
    if (typeof app.tryUse('avatars')?.picture === 'function') {
      const figure = app.avatars.create({ mannequin: true });
      figure.update(0.25);                       // it has no body before that
      await warm([figure.object], true);
    }
    await photo('economy:relay');                // the first of everything takes longest
    const first = app.engine.preview({ width: 32, height: 32, build() {} });
    setTimeout(first.stop, 500);
  }

  app.bus.once('world:enter', () => {
    open = true;
    go();
    setTimeout(() => makeReady().catch(err => app.log.warn('pictures could not be made ready, the first ones will take longer', err)), QUIET);
  });
  return { url, picture, turntable };
}
