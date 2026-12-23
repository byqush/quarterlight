// Touch controls: a stick that appears under the left thumb, looking around with the right one, and round buttons.
// Nothing of it exists until the first finger touches the picture. A short tap counts as a left click.

const REACH = 56;                // how far the thumb moves for full speed, px
const TAP_MS = 220, TAP_PX = 12;
const LOOK = 0.0052;             // radians per px

/** host: press(actionId), release(actionId), look(dx, dy) in radians, tap(x, y). */
export function createTouch(app, host) {
  const { h } = app.ui, move = { x: 0, z: 0, run: false };
  let layer = null, ring = null, knob = null, shown = false, stickId = null, lookId = null;
  const start = { x: 0, y: 0 }, last = { x: 0, y: 0, t: 0, far: 0 }, buttons = [];

  const round = size => `position:absolute;display:none;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;border:2px solid var(--bulb);`
    + 'background:rgba(13,16,32,.62);color:var(--paper);font:700 15px/1 var(--font-tight);letter-spacing:.06em;text-transform:uppercase;touch-action:none;user-select:none;';

  /** Where each one sits is said in ui.css (.touch-key), so that small screens and modules can move it. */
  function button(label, action, size, name, when) {
    const el = h(`div.touch-key.is-${name}`, { role: 'button', 'aria-label': label, style: `${round(size)}pointer-events:auto` }, label);
    const up = () => { el.style.background = 'rgba(13,16,32,.62)'; host.release(action); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.style.background = 'rgba(255,122,61,.8)'; host.press(action); });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    layer.append(el);
    buttons.push({ el, when, on: false });
  }

  function build() {
    layer = h('div', { 'aria-label': 'Touch controls', style: 'position:absolute;inset:0;pointer-events:none;z-index:1;display:none' });
    ring = h('div', { style: `${round(2 * REACH)}margin:-${REACH}px 0 0 -${REACH}px;opacity:.75` });
    knob = h('div', { style: `${round(52)}margin:-26px 0 0 -26px;background:var(--bulb);opacity:.85` });
    layer.append(ring, knob);
    button('Jump', 'jump', 84, 'jump', () => true);
    button('Use', 'interact.use', 68, 'use', () => !!app.interact?.current?.());
    button('Down', 'crouch', 60, 'down', () => ['fly', 'swim', 'zero', 'climb'].includes(app.player?.mode));
    app.ui.root.prepend(layer);
  }

  function thumb(on, x = 0, y = 0) {
    ring.style.display = knob.style.display = on ? 'flex' : 'none';
    if (!on) { move.x = move.z = 0; move.run = false; return; }
    let dx = x - start.x, dy = y - start.y;
    const far = Math.hypot(dx, dy), k = far > REACH ? REACH / far : 1;
    dx *= k; dy *= k;
    ring.style.left = `${start.x}px`; ring.style.top = `${start.y}px`;
    knob.style.left = `${start.x + dx}px`; knob.style.top = `${start.y + dy}px`;
    move.x = far < 8 ? 0 : dx / REACH; move.z = far < 8 ? 0 : dy / REACH;
    move.run = far > REACH * 1.5 && dy < 0;                      // pushing well past the ring runs
  }

  function release() {
    stickId = lookId = null;
    if (layer) thumb(false);
  }

  const { canvas } = app.engine;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !host.active()) return;
    e.preventDefault();                                          // no imitation mouse clicks afterwards
    if (!layer) build();
    canvas.setPointerCapture(e.pointerId);
    if (e.clientX < innerWidth * 0.42 && stickId === null) {
      stickId = e.pointerId; start.x = e.clientX; start.y = e.clientY;
      thumb(true, e.clientX, e.clientY);
    } else if (lookId === null) {
      lookId = e.pointerId; last.x = e.clientX; last.y = e.clientY; last.t = performance.now(); last.far = 0;
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === stickId) thumb(true, e.clientX, e.clientY);
    else if (e.pointerId === lookId) {
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last.x = e.clientX; last.y = e.clientY; last.far += Math.hypot(dx, dy);
      host.look(dx * LOOK, dy * LOOK);
    }
  });
  const end = e => {
    if (e.pointerId === stickId) { stickId = null; thumb(false); }
    else if (e.pointerId === lookId) {
      lookId = null;
      if (e.type === 'pointerup' && last.far < TAP_PX && performance.now() - last.t < TAP_MS) host.tap(e);
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  return {
    move,
    /** Once per frame: shows what makes sense right now. */
    update(on) {
      if (!layer) return;
      if (on !== shown) { shown = on; layer.style.display = on ? 'block' : 'none'; if (!on) release(); }
      if (!on) return;
      for (const b of buttons) {
        const want = b.when();
        if (want !== b.on) { b.on = want; b.el.style.display = want ? 'flex' : 'none'; }
      }
    },
  };
}
