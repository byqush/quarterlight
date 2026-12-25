// The wheel of emotes: hold the key, point at something with mouse, stick or number, let go. A short tap repeats the last one.
// The player keeps walking meanwhile, so nothing is captured: the wheel only takes the turning of the view, and the few keys it needs.
import { ORDER } from '../../../../shared/constants.js';

const ACTION = 'avatars.emotes';
const TAP = 210;                     // ms: shorter than this, with nothing marked, is a tap
const SHOW = 130;                    // ms before the wheel is drawn, so that a tap does not flash
const INNER = 104, OUTER = 238, MIDDLE = 173;        // radii in the drawing, which is 500 wide
const REACH = 120, QUIET = 38;       // how far the mouse can push the pointer, and the part around the centre that marks nothing
const PIXEL = 0.0022;                // radians of view per pixel of mouse, as in input.js
const STICK = 0.45;

const polar = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
const n2 = v => v.toFixed(2);
function sector(from, to) {
  const gap = 0.013, [ax, ay] = polar(OUTER, from + gap), [bx, by] = polar(OUTER, to - gap), [cx, cy] = polar(INNER, to - gap * 2.2), [dx, dy] = polar(INNER, from + gap * 2.2), big = to - from > Math.PI ? 1 : 0;
  return `M${n2(ax)} ${n2(ay)}A${OUTER} ${OUTER} 0 ${big} 1 ${n2(bx)} ${n2(by)}L${n2(cx)} ${n2(cy)}A${INNER} ${INNER} 0 ${big} 0 ${n2(dx)} ${n2(dy)}Z`;
}

/**
 * rings: [{ id, title, items: [emote] }]. onPick(emote), onRepeat(), note(emote or null, ring, stays) -> { text, off } the small line in the middle; off dims what cannot be done now.
 * Returns { open(), close(), get isOpen, ring(id) }.
 */
export function createWheel(app, { rings, onPick, onRepeat, note }) {
  const { h, icon } = app.ui, { input } = app, { root } = app.ui;
  /** The shell knows a phone before the first finger has touched the picture, and shows its dock by the same word. */
  const fingers = () => (root.dataset.device ?? input.device) === 'touch';
  let open = false, sticky = false, since = 0, ring = 0, marked = -1, x = 0, y = 0, shown = false, closedAt = -1e9, noted = 0;

  // ── drawing ─────────────────────────────────────────────────────────────
  const views = rings.map(r => {
    const n = r.items.length, step = Math.PI * 2 / n;
    const cells = r.items.map((e, i) => {
      const a = i * step, [lx, ly] = polar(MIDDLE, a), [bx, by] = polar(INNER + 13, a);
      return {
        path: h('path.avatars-emotes-sector', { d: sector(a - step / 2, a + step / 2) }),
        bulb: h('circle.avatars-emotes-bulb', { cx: n2(bx), cy: n2(by), r: 4.5 }),
        label: h('div.avatars-emotes-label', { role: 'menuitem', 'aria-label': e.title, style: { left: `${50 + lx / 5}%`, top: `${50 + ly / 5}%` } }, icon(e.icon), h('span', null, e.title), h('i', { 'aria-hidden': 'true' }, i + 1)),
      };
    });
    const el = h('div.avatars-emotes-ring', { role: 'menu', 'aria-label': r.title }, h('svg', { viewBox: '-250 -250 500 500', 'aria-hidden': 'true' }, h('circle.avatars-emotes-disc', { cx: 0, cy: 0, r: OUTER + 9 }), cells.map(c => c.path), cells.map(c => c.bulb)), cells.map(c => c.label));
    return { el, cells, step };
  });
  const title = h('strong'), line = h('span'), needle = h('b.avatars-emotes-needle', { 'aria-hidden': 'true' });
  const hub = h('div.avatars-emotes-hub', { 'aria-live': 'polite' }, title, line);
  const tabs = rings.map((r, i) => h('button.avatars-emotes-tab', { type: 'button', tabindex: -1, onpointerdown: e => { e.stopPropagation(); e.preventDefault(); turnTo(i); } }, r.title));
  const keyBack = h('kbd', null, 'Q'), keyNext = h('kbd', null, 'E');
  const wheel = h('div.avatars-emotes-wheel', null, views.map(v => v.el), needle, hub);
  const layer = h('div.avatars-emotes-layer', { hidden: true }, wheel, h('div.avatars-emotes-tabs', null, keyBack, tabs, keyNext));
  app.ui.root.append(layer);

  function describe() {
    const item = rings[ring].items[marked] ?? null, about = note(item, rings[ring], sticky);
    title.textContent = item?.title ?? rings[ring].title;
    line.textContent = about.text;
    hub.classList.toggle('is-on', !!item);
    views[ring].el.classList.toggle('is-off', !!about.off);
    noted = performance.now();
  }
  function mark(i) {
    if (i === marked) return;
    const { cells } = views[ring];
    for (const [k, on] of [[marked, false], [i, true]]) if (cells[k]) for (const part of Object.values(cells[k])) part.classList.toggle('is-on', on);
    marked = i;
    describe();
    if (i >= 0 && shown) app.audio.play('avatars:tick', { rate: 1 + i * 0.03 });
  }
  function turnTo(i) {
    const to = (i + rings.length) % rings.length;
    if (to === ring && !views[ring].el.hidden) return;
    mark(-1);
    ring = to;
    views.forEach((v, k) => { v.el.hidden = k !== ring; });
    tabs.forEach((t, k) => t.classList.toggle('is-on', k === ring));
    describe();
    if (shown) app.audio.play('avatars:ring', { rate: 1 + ring * 0.06 });
    aim();
  }
  /** Marks what the pointer points at. */
  function aim() {
    const far = Math.hypot(x, y);
    needle.classList.toggle('is-on', far > QUIET);
    if (far > QUIET) needle.style.transform = `rotate(${Math.atan2(x, -y).toFixed(3)}rad)`;
    const { step, cells } = views[ring];
    mark(far > QUIET ? ((Math.round(Math.atan2(x, -y) / step) % cells.length) + cells.length) % cells.length : -1);
  }

  // ── open and close ──────────────────────────────────────────────────────
  function start(stay) {
    if (open) return;
    open = true; sticky = stay; since = performance.now(); x = y = 0;
    mark(-1);
    if (stay) show();
  }
  function show() {
    shown = true;
    const pad = input.device === 'pad';
    keyBack.hidden = pad; keyBack.textContent = 'Q'; keyNext.textContent = pad ? 'RB' : 'E';
    layer.classList.toggle('is-touch', fingers());
    layer.hidden = false;
    describe();
    app.audio.play('avatars:open');
  }
  function close() {
    if (!open) return;
    open = shown = false;
    closedAt = performance.now();
    layer.hidden = true;
    mark(-1);
  }
  function pick(i = marked) {
    const item = rings[ring].items[i];
    close();
    if (!item) return;
    app.audio.play('avatars:pick');
    onPick(item);
  }

  input.action(ACTION, { label: 'Emotes: hold to choose, tap to repeat', group: 'People', keys: ['KeyG'], pad: 'LB', when: () => app.store.get('mode') === 'play' }, {
    down() {
      if (open) { pick(); return; }
      start(app.settings.get('avatars.wheel') === 'press');
    },
    up(e) {
      if (!open || sticky) return;
      if (e?.type === 'released') close();                                  // focus lost or a panel opened: nothing was chosen
      else if (marked >= 0) pick();
      else if (performance.now() - since < TAP) { close(); onRepeat(); } else close();
    },
  });
  input.action('avatars.emotes.next', { label: 'Emotes: next ring', group: 'People', keys: [], pad: 'RB', hidden: true, when: () => open }, { down: () => turnTo(ring + 1) });

  // ── pointing ────────────────────────────────────────────────────────────
  function readStick() {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad?.connected || pad.buttons.length < 12) continue;
      const sx = pad.axes[2] ?? 0, sy = pad.axes[3] ?? 0, far = Math.hypot(sx, sy);
      if (far > STICK) { x = sx / far * REACH; y = sy / far * REACH; } else x = y = 0;
      return;
    }
  }
  /** Runs right after the input was read and before the player turns: while the wheel is open the mouse moves the pointer, not the view. */
  app.engine.onUpdate(() => {
    if (!open) return;
    const now = performance.now();
    if ((!sticky && !input.held(ACTION)) || app.ui.anyOpen() || app.store.get('mode') !== 'play') { close(); return; }
    if (!shown && now - since > SHOW) show();
    const { look } = input;
    if (input.device === 'pad') { readStick(); aim(); } else if (input.device === 'keys' && (look.x || look.y)) {
      const k = PIXEL * (app.settings.get('camera.sensitivity') ?? 1);
      x += look.x / k; y += look.y / k * (app.settings.get('camera.invert') ? -1 : 1);
      const far = Math.hypot(x, y);
      if (far > REACH) { x *= REACH / far; y *= REACH / far; }
      aim();
    }
    if (input.device !== 'touch') look.x = look.y = 0;
    if (now - noted > 400) describe();                                     // whoever stands close changes while one looks at the wheel
  }, ORDER.INPUT + 0.5);

  /** A free mouse or a finger points at the drawing itself. */
  function point(e) {
    const box = wheel.getBoundingClientRect(), k = 250 / (box.width / 2);
    x = (e.clientX - box.left - box.width / 2) * k; y = (e.clientY - box.top - box.height / 2) * k;
    const far = Math.hypot(x, y);
    if (far < INNER - 6) x = y = 0;
    aim();
    return far;
  }
  layer.addEventListener('pointermove', e => { if (open && !input.locked && e.pointerType !== 'touch') point(e); });
  layer.addEventListener('touchstart', e => e.preventDefault(), { passive: false });      // the wheel is gone when the click of the tap would come, and it would press what lay below
  layer.addEventListener('pointerdown', e => {
    if (!open) return;
    e.preventDefault(); e.stopPropagation();
    const far = point(e);
    if (far > OUTER + 24 || far < INNER - 6) { if (sticky) close(); return; }
    pick();
  });

  // These keys mean something else in the world, so the wheel hears them first and keeps them.
  const keep = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' && !open && performance.now() - closedAt < 80) { keep(e); return; }        // the Escape that freed the mouse has closed the wheel already
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (e.code === 'Escape') { keep(e); close(); } else if (digit) {
      keep(e);
      if (!e.repeat && +digit[1] <= rings[ring].items.length) pick(+digit[1] - 1);
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') { keep(e); if (!e.repeat) turnTo(ring + (e.code === 'KeyE' ? 1 : -1)); }
  }, true);
  window.addEventListener('mousedown', e => { if (open && input.locked) { keep(e); if (e.button === 0) pick(); else close(); } }, true);
  let turned = 0;
  window.addEventListener('wheel', e => {
    if (!open) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (performance.now() - turned < 130 || !e.deltaY) return;               // one notch, one ring, also on a trackpad
    turned = performance.now();
    turnTo(ring + Math.sign(e.deltaY));
  }, { capture: true, passive: false });
  window.addEventListener('blur', close);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });
  app.bus.on('world:leave', close);

  app.settings.define('avatars.wheel', {
    label: 'Wheel of emotes', group: 'Comfort', type: 'choice', default: 'hold', help: 'Press once keeps the wheel open until you choose something.',
    options: [{ value: 'hold', label: 'Hold the key' }, { value: 'press', label: 'Press once' }],
  });

  // Fingers have no key to hold: a button opens the wheel and it stays until something is chosen. It stands at the end of the touch dock (modules/shell), like one
  // more key of it, and nowhere else: emotes.css says where, and only has to be told how high the dock is. Whoever drives has no hand free, and the speedometer needs the place.
  const ON = 'avatars-emotes-on';
  const button = app.ui.hud({ id: 'avatars.emotes', slot: 'bottom-right', order: 1001, modes: ['play'], mount(el) { el.append(h('button.avatars-emotes-touch', { type: 'button', tabindex: -1, 'aria-label': 'Emotes', onclick(e) { e.currentTarget.blur(); if (open) close(); else start(true); } }, icon('hand', 21), h('span', { 'aria-hidden': 'true' }, 'Emotes'))); } });
  const height = new ResizeObserver(([e]) => { if (e.contentRect.height) root.style.setProperty('--emotes-dock', `${Math.ceil(e.contentRect.height)}px`); });
  let touched = false, measured = null;
  function watchDock() {
    if (!measured && (measured = root.querySelector('[data-hud="shell.dock"]'))) height.observe(measured);
  }
  app.store.on('mode', watchDock);
  button.show(false);
  app.engine.onUpdate(() => {
    const on = fingers() && !root.classList.contains('race-drive-on');
    if (on === touched) return;
    if (on) watchDock();
    root.classList.toggle(ON, touched = on);
    button.show(on);
  }, ORDER.UI);

  views.forEach((v, k) => { v.el.hidden = k !== 0; });
  tabs[0].classList.add('is-on');
  return { open: () => start(true), close, get isOpen() { return open; }, ring(id) { const i = rings.findIndex(r => r.id === id); if (i >= 0) turnTo(i); } };
}
