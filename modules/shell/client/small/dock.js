// The touch dock: the keys a phone does not have. Only what really exists is shown, so the dock grows with the modules.
import { actionOn } from '../lib.js';

/** From top to bottom, the most used ones nearest to the thumb. key: where the action lives on a keyboard by default. tells: for the help, where the name alone says too little. */
export const KEYS = [
  { id: 'menu', key: 'Escape', icon: 'menu', label: 'Menu', name: 'Open the menu' },
  { id: 'map', key: 'KeyM', icon: 'map', label: 'Atlas', name: 'Atlas of worlds' },
  { id: 'people', key: 'Tab', icon: 'users', label: 'People', name: 'See who is here' },
  { id: 'view', key: 'KeyV', icon: 'camera', label: 'View', name: 'Change the view' },
  { id: 'chat', key: 'Enter', icon: 'message-circle', label: 'Chat', name: 'Say something' },
  { id: 'build', key: 'KeyB', icon: 'hammer', label: 'Build', name: 'Build', tells: 'Start or stop building', mode: 'build' },
];

const IMITATED = 700;            // ms after a finger left the glass in which a mouse is only an echo of it

const SLIDE = 12;                // px a finger moves on a key until it turns the view instead: from there on player-touch.js takes it for no tap either

/** The keys that make sense now, each with the action behind it. The menu is always there: it is the way out. */
export const present = find => KEYS.map(k => ({ ...k, action: k.key === 'Escape' ? null : find(k.key) })).filter(k => k.key === 'Escape' || k.action);

/** 'Ctrl+KeyZ' as the fields of a KeyboardEvent, or null for a mouse button or a wheel. */
export function strokeOf(binding) {
  const parts = String(binding ?? '').split('+'), code = parts.pop();
  if (!code || /^(Mouse|Wheel)/.test(code)) return null;
  const key = /^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : /^Digit\d$/.test(code) ? code[5] : code === 'Space' ? ' ' : code;
  return { code, key, ctrlKey: parts.includes('Ctrl'), shiftKey: parts.includes('Shift'), altKey: parts.includes('Alt'), bubbles: true, cancelable: true };
}

export function createDock({ app, device }) {
  const { ui, input, store } = app, { h, icon } = ui;
  let box = null, part = null, shown = '', asleep = false, lifted = -Infinity;

  // ── pressing ────────────────────────────────────────────────────────────
  /**
   * An imitated key makes the kernel believe in a keyboard, and stick and jump button go into hiding. A finger on the picture brings them back,
   * so we lay one there that neither walks nor turns nor taps. Named actions go through input.press; only Escape, which is no action, is imitated.
   */
  function wake() {
    if (!asleep || ui.anyOpen()) return;
    const { canvas } = app.engine, finger = { pointerId: -18, pointerType: 'touch', clientX: innerWidth - 1, clientY: innerHeight / 2 };
    canvas.setPointerCapture = () => {};                             // no browser lets an invented finger be captured
    try { for (const type of ['pointerdown', 'pointercancel']) canvas.dispatchEvent(new PointerEvent(type, finger)); } finally { delete canvas.setPointerCapture; }
    asleep = input.device !== 'touch';                               // somebody else may hold the input at the moment, such as a telescope
  }

  function stroke(fields) {
    window.dispatchEvent(new KeyboardEvent('keydown', fields));
    window.dispatchEvent(new KeyboardEvent('keyup', fields));
    asleep = true;
    wake();
  }

  function press(k) {
    if (k.action && typeof input.press === 'function') { input.press(k.action); return; }
    const fields = strokeOf(k.action ? input.actions().find(a => a.id === k.action)?.keys.find(strokeOf) : k.key);
    if (fields) stroke(fields);
    else ui.toast(`"${k.label}" has no key. Give it one in the settings.`, { kind: 'warn' });
  }

  // ── a finger that begins on a key and moves ─────────────────────────────
  /**
   * The strip stands where the right thumb turns the view. So a finger that moves is handed over to the picture, which follows it from there,
   * and the key it began on is not pressed.
   */
  function slide() {
    let id = null, x = 0, y = 0, slid = false;
    const mine = e => (e.target.closest?.('.hud-slot.at-bottom-right, .hud-slot.at-right') ? e.target.closest('button') : null);
    ui.root.addEventListener('pointerdown', e => {
      slid = false;
      if (e.pointerType !== 'touch' || id !== null) return;
      if (!mine(e) || ui.anyOpen()) return;
      id = e.pointerId; x = e.clientX; y = e.clientY;
    });
    ui.root.addEventListener('pointermove', e => {
      if (e.pointerId !== id || Math.hypot(e.clientX - x, e.clientY - y) < SLIDE) return;
      const finger = { pointerId: id, pointerType: 'touch', isPrimary: e.isPrimary, cancelable: true }, { canvas } = app.engine;
      id = null;
      slid = true;
      canvas.dispatchEvent(new PointerEvent('pointerdown', { ...finger, clientX: x, clientY: y }));        // the picture catches the finger itself, so all that follows goes there
      canvas.dispatchEvent(new PointerEvent('pointermove', { ...finger, clientX: e.clientX, clientY: e.clientY }));
    });
    // Asked at the window: a card that is answered goes away under the finger, and the finger then goes up over the picture.
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (e.pointerId === id) id = null; }, true);
    ui.root.addEventListener('click', e => { if (slid && mine(e)) { e.preventDefault(); e.stopPropagation(); } slid = false; }, true);
  }

  // ── drawing ─────────────────────────────────────────────────────────────
  function key(k) {
    return h('button.shell-dock-key', { tabindex: '-1', 'aria-label': k.name, 'aria-pressed': k.mode ? store.get('mode') === k.mode : null, data: { key: k.id }, onclick(e) {
      e.currentTarget.blur();                                        // a panel gives the focus back to where it came from, and that must be the world
      press(k);
    } }, icon(k.icon, 21), h('span', { 'aria-hidden': 'true' }, k.label));
  }

  /** Cheap enough for every occasion: it draws only when a key came or went, or was switched on. */
  function refresh() {
    if (!box) return;
    const keys = present(code => actionOn(app, code)), now = `${keys.map(k => k.id)} ${store.get('mode') === 'build'}`;
    if (now === shown) return;
    shown = now;
    box.replaceChildren(...keys.map(key));
  }

  function start() {
    slide();
    ui._dock(() => present(code => actionOn(app, code)).map(k => ({ action: k.action, label: k.label, name: k.tells ?? k.name })));
    part = ui.hud({ id: 'shell.dock', slot: 'bottom-right', order: 1000, mount(el) { el.append(box = h('div.shell-dock', { role: 'toolbar', 'aria-label': 'Touch keys' })); } });
    device.on(() => { part.show(device.kind === 'touch'); refresh(); }, true);
    store.on('mode', refresh);
    app.bus.on('world:enter', refresh);
    app.bus.on('panel:close', () => { refresh(); queueMicrotask(wake); });        // the panel is still counted while it says goodbye
    // Browsers send an imitated mouse click after a tap that nobody took, for example the one that ends a telescope. That is no mouse either.
    addEventListener('touchend', () => { lifted = performance.now(); }, { capture: true, passive: true });
    addEventListener('mousedown', () => { if (performance.now() - lifted < IMITATED) { asleep = true; setTimeout(wake); } }, true);
    addEventListener('keydown', e => { if (e.isTrusted) asleep = false; }, true);   // a real keyboard: leave it in charge
  }

  return { start, refresh };
}
