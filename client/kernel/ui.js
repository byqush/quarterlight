// The interface kit: one object that every module draws with. This file puts the parts together and owns the keys that work everywhere:
// Escape, Tab, arrows, F8. The parts live in ui-*.js next to it.
import { ORDER } from '../../shared/constants.js';
import { h, icon, isTyping, paintRange } from './ui-dom.js';
import { createPanels } from './ui-panels.js';
import { createDialogs } from './ui-dialog.js';
import { createHud, createCrosshair, addStatus } from './ui-hud.js';
import { createToasts, createBanners, createFade, createBusy, createScreens, filming } from './ui-feedback.js';
import { createMenu, createPlayerMenu } from './ui-menu.js';
import { createSettingsPanel } from './ui-settings.js';
import { createHelp, createPerf } from './ui-overlays.js';
import { createNav } from './ui-nav.js';

const LAYERS = ['hud', 'screen', 'panel', 'banner', 'dialog', 'fade', 'toast'];
const TOAST_SOUNDS = { info: 'ui:notice', good: 'ui:notice', warn: 'ui:notice', bad: 'ui:error', coin: 'coin:one' };

export function createUi(app) {
  const root = document.getElementById('ui') ?? document.body.appendChild(h('div#ui'));
  const layers = Object.fromEntries(LAYERS.map(name => [name, h('div.layer', { class: `is-${name}` })]));
  root.append(...Object.values(layers));

  let mode = 'title', wasOpen = false, unlockedByUs = false;
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const isCalm = () => root.classList.contains('calm');
  const sound = id => { try { app.audio?.play(id); } catch (err) { app.log.debug(`No sound "${id}"`, err); } };

  // ── the parts ───────────────────────────────────────────────────────────
  const hud = createHud(app, layers.hud);
  createCrosshair(app, layers.hud);
  const lane = h('div.toast-lane');
  layers.toast.append(lane);
  const rawToast = createToasts(lane), banner = createBanners(layers.banner, root), busy = createBusy(layers.toast), coverUp = createFade(layers.fade);
  const screens = createScreens(app, layers.screen, () => changed());
  const dialogs = createDialogs(app, layers.dialog, () => changed());
  const panels = createPanels(app, layers.panel, {
    changed: () => changed(),
    inset(left, right) { root.style.setProperty('--inset-left', `${left}px`); root.style.setProperty('--inset-right', `${right}px`); },
    padInUse: () => nav.padInUse(),
    blocked: () => dialogs.any() || mode === 'title' || mode === 'travel',
  });
  const nav = createNav({ roots: () => (dialogs.any() ? dialogs.roots() : panels.any() ? panels.roots() : screens.any() ? [screens.top()] : []), escape });

  const anyOpen = () => dialogs.any() || panels.any() || screens.any();

  /** The mouse belongs to the interface while anything is open and goes back to the game afterwards. */
  function changed() {
    const open = anyOpen();
    root.classList.toggle('is-open', open);
    placeToasts();
    if (open === wasOpen) return;
    wasOpen = open;
    if (!app.input) return;
    if (open) { unlockedByUs = Boolean(app.input._locking); app.input.unlock(); }
    else if (unlockedByUs && !['title', 'travel'].includes(mode)) { unlockedByUs = false; app.input.lock(); }
  }

  let warp = null;             // while the title falls into its screen, it covers the picture itself
  function fade(to, ms, color) {
    if (warp && to) return Promise.resolve();
    if (warp) { const end = warp; warp = null; return end(ms); }
    return coverUp(to, ms, color);
  }

  const ui = {
    root, h, icon, fade, banner, busy, anyOpen,
    panel: panels.panel,
    hud: hud.hud,
    screen: screens.screen,
    dialog: dialogs.dialog,
    confirm: dialogs.confirm,
    toast(text, opts) { rawToast(text, opts); if (!root.classList.contains('hidden-hud')) sound(TOAST_SOUNDS[opts?.kind] ?? 'ui:notice'); },
    help: page => ui._help.open(page ? { page } : undefined),
    playerMenu: e => people.playerMenu(e),
    closeAll() { dialogs.cancelAll(); panels.closeAll(); },
    /** Follows the store value "mode": title, travel, play, build or one of a module's own. */
    _mode(next) {
      mode = next;
      root.dataset.mode = next;
      root.classList.toggle('can-aim', next !== 'title' && next !== 'travel');
      hud.setMode(next);
      document.getElementById('warmup')?.remove();
    },
    /** title.js: the picture is covered by the warp until end(ms) is called by the next fade(0). null takes it back. */
    _warp(end) { warp = end; },
    _cover: coverUp,
    _panelOpen: () => dialogs.any() || panels.any(),
    _calm: isCalm,
    _filming: () => filming(root),
    /** Every registered panel, for tools that look at all of them: [{ id, title, size, side, owner, usable, open(data), close() }]. */
    _panels: panels.list,
    _sound: sound,
  };

  // ── settings that change the interface itself ───────────────────────────
  app.settings.define('ui.textSize', {
    label: 'Text size', group: 'Interface', type: 'choice', default: 1,
    options: [{ value: 0.88, label: 'Small' }, { value: 1, label: 'Normal' }, { value: 1.15, label: 'Large' }, { value: 1.3, label: 'Huge' }],
  });
  app.settings.define('ui.contrast', { label: 'Stronger contrast', group: 'Interface', type: 'toggle', default: false, help: 'Brighter secondary text, clearer lines, darker panels.' });
  app.settings.define('ui.motion', {
    label: 'Movement in the interface', group: 'Comfort', type: 'choice', default: 'auto', help: 'Automatic follows the setting of your computer.',
    options: [{ value: 'auto', label: 'Automatic' }, { value: 'less', label: 'Less' }, { value: 'full', label: 'Full' }],
  });
  app.settings.on('ui.textSize', v => document.documentElement.style.setProperty('--text-scale', v), true);
  app.settings.on('ui.contrast', on => root.classList.toggle('contrast', on), true);
  const motion = () => {
    const want = app.settings.get('ui.motion'), calm = want === 'less' || (want === 'auto' && calmQuery.matches);
    root.classList.toggle('calm', calm);
    root.classList.toggle('motion', !calm);
  };
  app.settings.on('ui.motion', motion, true);
  calmQuery.addEventListener('change', motion);

  // ── room on the page ────────────────────────────────────────────────────
  /** Over a panel, messages stand in its head between the name and the buttons, where nothing has to be read. Without room there they go to the quiet corner. */
  function toastsInHead() {
    const head = layers.panel.querySelector('.panel.side-center:not([hidden]):not(.is-bare) > .panel-head'), wide = head?.offsetWidth ?? 0;
    if (!wide || root.querySelector('.dialog')) return false;
    const box = head.getBoundingClientRect(), name = head.querySelector('h2').getBoundingClientRect(), rem = name.height ? parseFloat(getComputedStyle(document.documentElement).fontSize) : 16;
    const ends = [...head.children].flatMap(el => (el.classList.contains('panel-tools') ? [...el.children] : [el])).filter(el => el.offsetWidth && el.getBoundingClientRect().left > name.right).map(el => el.getBoundingClientRect().left), from = name.right + rem, to = Math.min(box.right, ...ends) - rem;
    if (to - from < 20 * rem) return false;
    for (const [key, value] of [['left', Math.max(from, to - 30 * rem)], ['width', Math.min(to - from, 30 * rem)], ['head', box.top + 0.45 * rem]]) root.style.setProperty(`--toast-${key}`, `${Math.round(value)}px`);
    return true;
  }

  /** Toasts begin below whatever stands over them: a banner always, the compass on a narrow screen. */
  function placeToasts() {
    root.classList.toggle('toasts-in-head', toastsInHead());
    const left = lane.offsetLeft, right = left + lane.offsetWidth;
    let low = 0;
    const sign = layers.banner.lastElementChild;                    // while it hangs there, the compass is not to be seen
    // The slot itself is a row of the grid and half as high as the window, so its parts are asked.
    for (const el of sign ? [sign] : topSlot.children) {
      if (!el.offsetHeight) continue;
      const from = el === sign ? el.offsetLeft - el.offsetWidth / 2 : el.offsetLeft;             // a banner is centred by a transform
      if (from < right && from + el.offsetWidth > left) low = Math.max(low, el.offsetTop + el.offsetHeight);
    }
    root.style.setProperty('--toast-top', low ? `${low + 12}px` : '0px');
    // And whatever stands at the right edge, such as an invitation, begins below the toasts when there is no room for both side by side.
    const box = lane.getBoundingClientRect(), beside = box.height > 0 && box.left > innerWidth / 2;
    root.style.setProperty('--toast-room', beside ? `${Math.max(0, Math.round(box.bottom - rightSlot.getBoundingClientRect().top))}px` : '0px');
  }
  const topSlot = layers.hud.querySelector('.at-top'), rightSlot = layers.hud.querySelector('.at-right'), sizes = new ResizeObserver(placeToasts);
  for (const el of [topSlot, lane, ...topSlot.children]) sizes.observe(el);
  new MutationObserver(list => {
    for (const { addedNodes, removedNodes } of list) { for (const el of addedNodes) sizes.observe(el); for (const el of removedNodes) sizes.unobserve(el); }
    placeToasts();
  }).observe(topSlot, { childList: true });
  new MutationObserver(placeToasts).observe(layers.banner, { childList: true });
  window.addEventListener('resize', placeToasts);
  layers.panel.addEventListener('animationend', e => { if (e.animationName === 'panel-in') placeToasts(); });

  /** The keyboard of a phone lies over the page without telling the layout. The interface moves into the part that is left. */
  function makeRoom() {
    const view = window.visualViewport, lost = innerHeight - view.height, on = lost > 120 && view.scale < 1.01 && isTyping();
    root.classList.toggle('has-keyboard', on);
    root.style.setProperty('--view-top', on ? `${Math.round(view.offsetTop)}px` : '0px');
    root.style.setProperty('--keyboard', on ? `${Math.max(0, Math.round(lost - view.offsetTop))}px` : '0px');
    if (on) document.activeElement.scrollIntoView({ block: 'nearest' });
  }
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, makeRoom);

  // ── built-in panels and HUD ─────────────────────────────────────────────
  addStatus(app, ui.hud, isCalm);
  const menu = createMenu(app, ui, panels);
  const people = createPlayerMenu(app, ui);
  ui._settings = createSettingsPanel(app, ui);
  createHelp(app, ui);
  const perf = createPerf(app, ui);

  // ── keys that work everywhere ───────────────────────────────────────────
  /** One step back: the dialog, then the panel, then whatever fills the screen, and with nothing left the menu. */
  function escape() {
    if (dialogs.any()) { dialogs.cancelTop(); return; }
    if (panels.closeTop()) return;
    if (screens.any() && screens.escape()) return;
    if (mode === 'title' || mode === 'travel') return;
    menu.open();
  }

  function hideAll(on = !root.classList.contains('hidden-hud')) {
    root.classList.toggle('hidden-hud', on);
    app.bus.emit('ui:hidden', { hidden: on });
  }

  window.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      if (e.repeat || app.input?._captured?.()) return;               // whoever holds the input gets out of it first
      e.preventDefault();
      escape();
      return;
    }
    if (!anyOpen()) return;
    if (e.key === 'Tab') { if (dialogs.any()) dialogs.tab(e); else if (panels.any()) panels.tab(e); return; }
    if (nav.arrow(e)) e.preventDefault();
  });

  root.addEventListener('click', e => {
    const el = e.target.closest?.('button, select, input[type=checkbox], input[type=radio]');
    if (el && !el.disabled) sound(el.matches('.primary, .round') ? 'ui:confirm' : 'ui:click');
  });
  // A slider shows how full it is by a custom property, because not every browser can style the filled part.
  root.addEventListener('input', e => { if (e.target.type === 'range') paintRange(e.target); });
  app.bus.on('panel:open', () => sound('ui:open'));
  app.bus.on('panel:close', () => sound('ui:close'));
  app.bus.on('world:leave', () => ui.closeAll());

  app.store.on('mode', next => ui._mode(next), true);
  app.engine?.onUpdate(() => { nav.poll(); perf.frame(); }, ORDER.UI);
  if (app.params?.hud === false) hideAll(true);

  // Keys need app.input, which is created after this part, in the same turn.
  queueMicrotask(() => {
    if (!app.input) return;
    panels.bindKeys();
    people.bind();
    app.input.action('ui.hide', { label: 'Hide the interface', group: 'Interface', keys: ['F8'], allowInUi: true }, { down: () => hideAll() });
    app.input.action('ui.perf', { label: 'Performance', group: 'Interface', keys: ['F3'], allowInUi: true }, { down: () => perf.toggle() });
  });
  return ui;
}
