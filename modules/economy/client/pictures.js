// W11.1: pictures of things, made from their models. A picture costs a few milliseconds once, so lists fill in one per frame.
// Clothes and what is carried in the hand are drawn by the avatars module, on a shop figure, when it is there.

const PATIENCE = 60;                             // frames an image may wait to be put on the page
const SHARP = [96, 176, 352];                    // pixels asked for from the avatars, so that a tile and a price do not each need their own
const TURN = 0.6, DRAG = 0.011;                  // radians per second, radians per pixel
const FRONT = 0.5;                               // where a turntable starts: a little from the side, as in the picture

export function createPictures(app, looks) {
  const { ui, reg, props } = app, made = new Set(), drawn = new Map(), waiting = [], figures = new Map();
  let running = false, open = false;

  /** The kernel photographs props; each item gets a hidden one that is never placed anywhere. */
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

  /** Clothes and gear: a promise of an address, or null when the avatars module does not draw this thing. */
  function worn(itemId, size) {
    const def = reg.items.get(itemId);
    if (!def?.slot || !def.data?.colors || looks.has(itemId)) return null;
    const draw = app.tryUse('avatars')?.picture;
    if (typeof draw !== 'function') return null;
    const px = SHARP.find(n => n >= size * Math.min(devicePixelRatio || 1, 2)) ?? SHARP.at(-1);
    try { return Promise.resolve(draw(itemId, px)); } catch (err) { return Promise.reject(err); }
  }

  function show(img, address) {
    img.src = address;
    img.classList.add('is-there');
  }

  function work() {
    const job = waiting.shift();
    if (job.img.isConnected) {
      const figure = job.plain ? null : worn(job.item, job.size);
      if (!figure) show(job.img, url(job.item));
      else {
        const key = `${job.item}|${job.size}`;
        figure.then(address => { if (!address) throw new Error('no picture'); figures.set(key, address); show(job.img, address); })
          .catch(() => { waiting.push({ ...job, plain: true, tries: 0 }); go(); });      // then the stand-in has to do
      }
    } else if (job.tries++ < PATIENCE) waiting.push(job);       // built, but not hung up yet
    if (waiting.length) requestAnimationFrame(work); else running = false;
  }
  function go() { if (!running && open && waiting.length) { running = true; requestAnimationFrame(work); } }

  /** An image element that fills in by itself. What was drawn before is there at once. */
  function picture(itemId, size = 72) {
    const def = reg.items.get(itemId), img = ui.h('img.economy-pic', { alt: '', width: size, height: size, draggable: 'false', title: def?.title ?? itemId });
    const known = figures.get(`${itemId}|${size}`) ?? drawn.get(itemId);
    if (known) { show(img, known); return img; }
    waiting.push({ img, item: itemId, size, tries: 0, plain: false });
    go();
    return img;
  }

  /** A large picture instead of a turning model, for what only makes sense on a body. */
  function poster(itemId, size) {
    const img = picture(itemId, size);
    img.classList.add('economy-poster');
    return { el: img, stop() {} };
  }

  /** A slowly turning model for the detail side of a panel, which can be turned by hand as well. Returns { el, stop }. */
  function turntable(itemId, { size = 220, meta = null } = {}) {
    const def = reg.items.get(itemId);
    if (def?.slot && def.data?.colors && !looks.has(itemId) && typeof app.tryUse('avatars')?.picture === 'function') return poster(itemId, size);
    const { kit } = props, { THREE } = app.engine;
    let object = null, plinth = null, held = null, speed = TURN;
    const { canvas, stop } = app.engine.preview({
      width: size, height: size,
      build(scene, camera) {
        object = looks.build(itemId, meta);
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
    });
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
    return { el: canvas, stop() { stop(); for (const o of [object, plinth]) if (o) app.engine.dispose(o); object = plinth = null; } };
  }

  app.bus.once('world:enter', () => { open = true; go(); });
  return { url, picture, turntable };
}
