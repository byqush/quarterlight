// Touch controls: a stick that appears under the left thumb, looking around with the right one, and round buttons.
// Nothing of it exists until the first finger touches the picture. A short tap counts as a left click. A finger that holds a button and moves
// turns the view as well, so a jump can be held and steered with one thumb. Actions with touch: { label, order, place } get a button while they apply.

const REACH = 56;                // how far the thumb moves for full speed, px
const TAP_MS = 220, TAP_PX = 12;
const LOOK = 0.0052;             // radians per px
const STAY = 9;                  // px a finger may tremble on a button before it turns the view
const PLAIN = 'rgba(13,16,32,.62)', LIT = 'rgba(255,122,61,.8)';
const EXTRA = 62;                // px, size of the buttons of modules
const PLACES = [[122, 110], [206, 64], [198, 140], [122, 186]];       // their places: px from the right and from the lower edge, around Jump and Use

/** Follows a finger beyond the edge of an element. Browsers refuse that while the page holds the mouse; the touch counts all the same. */
function hold(el, id) { try { el.setPointerCapture(id); } catch { /* it is only a convenience */ } }

/** host: press(actionId), release(actionId), look(dx, dy) in radians, tap(event), extra: actions with a button of their own, wants(action). */
export function createTouch(app, host) {
  const { h } = app.ui, move = { x: 0, z: 0, run: false };
  let layer = null, ring = null, knob = null, shown = false, stickId = null, lookId = null;
  const start = { x: 0, y: 0 }, last = { x: 0, y: 0, t: 0, far: 0 }, buttons = [], extras = new Map(), taken = new Array(PLACES.length).fill(null);

  const round = size => `position:absolute;display:none;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;border:2px solid var(--bulb);`
    + `background:${PLAIN};` + 'color:var(--paper);font:700 15px/1 var(--font-tight);letter-spacing:.06em;text-transform:uppercase;touch-action:none;user-select:none;';

  /** Where the three of the kernel sit is said in ui.css (.touch-key), so that small screens can move them. */
  function button(label, action, size, name, when) {
    const el = h(`div.touch-key.is-${name}`, { role: 'button', 'aria-label': label, style: `${round(size)}pointer-events:auto` }, label);
    const b = { el, action, when, on: false, finger: null, x: 0, y: 0, far: 0 };
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false });      // no click after the tap: it would press what the button has just opened
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (b.finger !== null) return;
      hold(el, e.pointerId);
      b.finger = e.pointerId; b.x = e.clientX; b.y = e.clientY; b.far = 0;
      el.style.background = LIT;
      host.press(action);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== b.finger) return;
      const dx = e.clientX - b.x, dy = e.clientY - b.y;
      b.x = e.clientX; b.y = e.clientY;
      if (b.far > STAY) host.look(dx * LOOK, dy * LOOK); else b.far += Math.hypot(dx, dy);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => { if (e.pointerId === b.finger) lift(b); });
    layer.append(el);
    return b;
  }
  function lift(b) {
    if (b.finger === null) return;
    b.finger = null;
    b.el.style.background = PLAIN;
    host.release(b.action);
  }
  function show(b, on) {
    if (on === b.on) return;
    b.on = on;
    b.el.style.display = on ? 'flex' : 'none';
    if (!on) lift(b);
  }

  /**
   * The buttons of modules. Each one keeps its place as long as it is there; which one it gets follows the order it asked for. Buttons with a place
   * of their own always lie there, whatever came first: whoever has none makes room, and gets another one or none.
   */
  function moreButtons() {
    const { extra } = host;
    for (let i = 0; i < extra.length; i++) {
      const rec = extra[i];
      let b = extras.get(rec);
      const want = host.wants(rec) || (b?.on && b.finger !== null && rec.count > 0);       // a line that has been thrown stays in the hand
      if (!b) {
        if (!want) continue;
        extras.set(rec, b = button(rec.touch.label, rec.id, EXTRA, 'extra', null));
        b.el.style.fontSize = rec.touch.label.length > 5 ? '13px' : '15px';
      }
      if (want && !b.on) {
        let at = rec.touch.place ?? -1;
        if (at < 0) {
          at = 0;
          for (let k = 0; k < extra.length; k++) if (extra[k] !== rec && extra[k].touch.order < rec.touch.order && host.wants(extra[k])) at++;
          for (let k = 0; k < PLACES.length && taken[at % PLACES.length]; k++) at++;
          at %= PLACES.length;
        } else if (taken[at] && !taken[at].fixed) { show(taken[at], false); taken[at] = null; }
        if (taken[at]) continue;                                   // four are enough for one thumb
        b.fixed = rec.touch.place !== undefined;
        taken[at] = b;
        b.el.style.right = `calc(${PLACES[at][0]}px + env(safe-area-inset-right))`; b.el.style.bottom = `calc(${PLACES[at][1]}px + env(safe-area-inset-bottom))`;
      } else if (!want && b.on) taken[taken.indexOf(b)] = null;
      show(b, want);
    }
    for (const [rec, b] of extras) if (!extra.includes(rec)) { show(b, false); if (taken.includes(b)) taken[taken.indexOf(b)] = null; b.el.remove(); extras.delete(rec); }
  }

  function build() {
    layer = h('div', { 'aria-label': 'Touch controls', style: 'position:absolute;inset:0;pointer-events:none;z-index:1;display:none' });
    ring = h('div', { style: `${round(2 * REACH)}margin:-${REACH}px 0 0 -${REACH}px;opacity:.75` });
    knob = h('div', { style: `${round(52)}margin:-26px 0 0 -26px;background:var(--bulb);opacity:.85` });
    layer.append(ring, knob);
    buttons.push(button('Jump', 'jump', 84, 'jump', () => true),
      button('Use', 'interact.use', 68, 'use', () => !!app.interact?.current?.()),
      button('Down', 'crouch', 60, 'down', () => ['fly', 'swim', 'zero', 'climb'].includes(app.player?.mode)));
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
    if (!layer) return;
    thumb(false);
    for (const b of buttons) lift(b);
    for (const b of extras.values()) lift(b);
  }

  const { canvas } = app.engine;
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !host.active()) return;
    e.preventDefault();                                          // no imitation mouse clicks afterwards
    if (!layer) build();
    if (document.pointerLockElement) host.unlock();   // a laptop with a touch screen: the mouse steps back
    hold(canvas, e.pointerId);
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
    if (e.type === 'lostpointercapture' && e.pointerId !== stickId && e.pointerId !== lookId) return;
    if (e.pointerId === stickId) { stickId = null; thumb(false); }
    else if (e.pointerId === lookId) {
      lookId = null;
      if (e.type === 'pointerup' && last.far < TAP_PX && performance.now() - last.t < TAP_MS) host.tap(e);
    }
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);

  return {
    move,
    /** Forgets every finger, for example when the window lost the focus. */
    letGo: release,
    /** Once per frame: shows what makes sense right now. */
    update(on) {
      if (!layer) return;
      if (on !== shown) { shown = on; layer.style.display = on ? 'block' : 'none'; if (!on) release(); }
      if (!on) return;
      for (let i = 0; i < buttons.length; i++) show(buttons[i], !!buttons[i].when());
      if (host.extra.length || extras.size) moreButtons();
    },
  };
}
