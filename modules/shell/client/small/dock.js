// The touch dock: the keys a phone does not have. Only what really exists is shown, so the dock grows with the modules.
import { actionOn } from '../lib.js';

/** From top to bottom, the most used ones nearest to the thumb. key: where the action lives on a keyboard by default. */
export const KEYS = [
  { id: 'menu', key: 'Escape', icon: 'menu', label: 'Menu', name: 'Open the menu' },
  { id: 'map', key: 'KeyM', icon: 'map', label: 'Atlas', name: 'Atlas of worlds' },
  { id: 'people', key: 'Tab', icon: 'users', label: 'People', name: 'See who is here' },
  { id: 'view', key: 'KeyV', icon: 'camera', label: 'View', name: 'Change the view' },
  { id: 'chat', key: 'Enter', icon: 'message-circle', label: 'Chat', name: 'Say something' },
  { id: 'build', key: 'KeyB', icon: 'hammer', label: 'Build', name: 'Build', mode: 'build' },
];

const IMITATED = 700;            // ms after a finger left the glass in which a mouse is only an echo of it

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
