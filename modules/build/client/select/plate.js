// The plate beside a selection: how large it is, what is in it, and what can be done with it.
// While building the mouse belongs to the view, so G hands it over for one choice: click, press the number, or G again to leave it.
import { cellNum } from '../../../../shared/cells.js';
import { inBox, sizeText } from '../../shared/volume.js';
import { propsIn } from '../../shared/clip.js';
import { census } from '../../shared/transform.js';
import { signOf, signsOf } from '../place/signs.js';
import { contents } from './work.js';

const LOOK = 160;                       // ms between two looks at what the crosshair and the hand hold
const COUNT = 200;                      // ms after a change until the blocks are counted again

export function createPlate(app, core, work, lift) {
  const { h, icon } = app.ui, { input } = app;
  const ACTIONS = [
    { id: 'copy', icon: 'copy', text: 'Copy', key: 'build.copy', run: () => work.copy() },
    { id: 'cut', icon: 'scissors', text: 'Cut', key: 'build.cut', run: () => work.cut() },
    { id: 'move', icon: 'move', text: 'Move', run: () => lift() },
    { id: 'turn', icon: 'rotate-cw', text: 'Turn', key: 'build.turn', run: () => work.turn() },
    { id: 'mirror', icon: 'flip-horizontal-2', text: 'Mirror', run: () => work.mirror() },
    { id: 'fill', icon: 'paint-bucket', text: 'Fill', run: () => work.fill() },
    { id: 'replace', icon: 'replace', text: 'Replace', run: () => work.replace(victim()) },
    { id: 'hollow', icon: 'box', text: 'Hollow', run: () => work.hollow() },
    { id: 'stack', icon: 'copy-plus', text: 'Stack', run: () => work.stack() },
    { id: 'remove', icon: 'trash-2', text: 'Take away', key: 'build.remove', run: () => work.remove() },
    { id: 'paste', icon: 'clipboard-paste', text: 'Paste', key: 'build.paste', when: () => input.device === 'pad' && !!core.clip, run: () => core.setTool('stamp', { clip: core.clip, title: 'Copy' }) },
    { id: 'keep', icon: 'drafting-compass', text: 'Keep as blueprint', when: () => typeof core.blueprints?.save === 'function', run: () => core.blueprints?.save?.(core.selection) },
  ];
  let release = null, relock = false, main = 0, timer = 0, next = 0, held = '', hands = '';

  // ── the parts ───────────────────────────────────────────────────────────
  const size = h('b'), what = h('span'), foot = h('p.build-sel-foot');
  const from = h('img', { alt: '' }), into = h('img', { alt: '' }), paint = h('img', { alt: '' }), way = h('i');
  const extra = { replace: h('span.build-sel-swap', null, from, icon('arrow-right'), into), fill: h('span.build-sel-swap', null, paint), stack: way };
  let number = 0;
  for (const a of ACTIONS) {
    a.cap = h('kbd');
    if (!a.key) a.number = ++number;
    a.el = h('button.build-sel-do', { onclick: () => run(a.id) }, icon(a.icon), h('span.build-sel-word', null, a.text), extra[a.id], a.cap);
  }
  const el = h('div.build-sel', { hidden: true, role: 'group', 'aria-label': 'What to do with the selection' }, h('header', null, size, what), h('div.build-sel-list', null, ACTIONS.map(a => a.el)), foot);

  function caps() {
    const pad = input.device === 'pad', open = isOpen(), signs = id => signsOf(app, id).map(s => h('kbd', null, s));
    hands = input.device;
    for (const a of ACTIONS) {
      const sign = a.key ? signOf(app, a.key) : pad ? '' : String(a.number);                       // on a gamepad one goes through the list, so numbers mean nothing
      a.cap.textContent = sign; a.cap.hidden = !sign;
      a.cap.classList.toggle('is-later', !a.key && !open);
      a.el.hidden = a.when ? !a.when() : false;
    }
    foot.replaceChildren(...(!open ? [...signs('build.extra'), pad ? 'to choose' : 'to choose with the mouse'] : pad ? [...signs('build.menu.pick'), 'does it', ...signs('build.menu.close'), 'back'] : ['Click, or press its key']));
    el.classList.toggle('is-open', open);
  }

  /** The block that "replace" takes away: the one that is looked at, or the one there is most of. */
  function victim() {
    const { aim, selection } = core, n = aim.kind === 'block' ? cellNum(aim.value) : 0;
    return n && selection && inBox(selection, ...aim.cell) ? n : main;
  }
  const picture = (img, num, shape = 0) => { const src = num ? app.voxels.icon(num, shape) : ''; img.hidden = !src; if (src && img.src !== src) img.src = src; };
  function look() {
    const a = victim(), b = core.block()?.num ?? 0, word = work.way().word, now = `${a}|${b}|${core.shape}|${word}`;
    if (now === held) return;
    held = now;
    picture(from, a); picture(into, b); picture(paint, b, core.shape);
    way.textContent = word;
  }

  function count() {
    timer = 0;
    if (!core.selection || !app.voxels.world) return;
    const { blocks, main: most } = census(app.voxels.world, core.selection);
    main = most;
    what.textContent = contents(blocks, propsIn(app.props.all(), core.selection).length);
    held = '';
  }
  const recount = () => { if (!timer && !el.hidden) timer = setTimeout(count, COUNT); };

  function show() {
    const box = core.active && core.tool()?.id === 'select' ? core.selection : null;
    if (!box) close();
    if (el.hidden !== !box) { el.hidden = !box; if (box) { caps(); what.textContent = ''; } }
    if (!box) return;
    size.textContent = sizeText(box);
    recount();
  }

  // ── choosing ────────────────────────────────────────────────────────────
  function run(id) {
    const a = ACTIONS.find(q => q.id === id);
    close();
    if (id === 'turnBack') { work.turn(true); return; }
    if (!a || !core.selection) return;
    a.run();
  }
  function step(by) {
    const list = ACTIONS.filter(a => !a.el.hidden).map(a => a.el), i = list.indexOf(document.activeElement);
    list[(i + by + list.length) % list.length].focus({ focusVisible: true });
  }
  const own = (id, e) => input.actions().find(a => a.id === id)?.keys.some(k => k.split('+').at(-1) === e.code && k.includes('Ctrl+') === (e.ctrlKey || e.metaKey) && k.includes('Shift+') === e.shiftKey);

  function onKey(e) {
    if (e.type !== 'keydown' || e.repeat) return;
    if (e.code === 'Escape') { queueMicrotask(close); return; }                       // the input lets go of us by itself
    if (own('build.extra', e)) { close(); return; }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { step(e.code === 'ArrowDown' ? 1 : -1); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { const a = ACTIONS.find(q => q.el === document.activeElement); if (a) run(a.id); return; }
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code), a = ACTIONS.find(q => !q.el.hidden && (digit ? q.number === Number(digit[1]) : q.key && own(q.key, e)));
    if (a) { app.audio.play('ui:click'); run(a.id); }
  }

  // A gamepad needs no mouse for it: the cross goes through the list, see MENU in client/keys.js. Nothing is captured, for a capture takes every button of a gamepad.
  const menu = { step, pick() { const a = ACTIONS.find(q => q.el === document.activeElement); if (a) { app.audio.play('ui:click'); run(a.id); } }, close: () => close() };
  const isOpen = () => !!release || core.menu === menu;

  function open() {
    if (isOpen() || el.hidden) return;
    if (input.device === 'pad') {
      core.menu = menu;
      caps();
      step(1);
      app.audio.play('ui:open');
      return;
    }
    relock = input.locked;
    release = input.capture('build', { key: onKey, mouse: e => { if (e.type === 'mousedown') close(); } });
    input.unlock();
    app.audio.play('ui:open');
    caps();
  }
  function close() {
    if (!isOpen()) return;
    const mouse = !!release;
    release?.();
    release = null;
    if (core.menu === menu) core.menu = null;
    if (el.contains(document.activeElement)) document.activeElement.blur();
    if (mouse && relock && !app.ui.anyOpen()) input.lock();
    caps();
  }

  app.ui.hud({ id: 'build.selection', slot: 'right', order: 30, modes: ['build'], mount(slot) { slot.append(el); return () => { clearTimeout(timer); }; } });
  for (const evt of ['build:selection', 'build:tool', 'build:mode']) app.bus.on(evt, show);
  for (const evt of ['edit', 'prop:add', 'prop:remove']) app.bus.on(evt, recount);
  app.bus.on('panel:open', close);
  app.bus.on('world:leave', () => { close(); el.hidden = true; });
  app.engine.onUpdate((dt, t) => { if (!el.hidden && t >= next) { next = t + LOOK / 1000; look(); if (hands !== input.device) { if (core.menu === menu) close(); caps(); } } });

  return {
    /** The size alone, while a face is being pulled. */
    measure(box) { size.textContent = sizeText(box); },
    get open() { return isOpen(); }, toggle: () => (isOpen() ? close() : open()), close, run,
  };
}
