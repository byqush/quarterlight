// The touch dock and the small screens, as far as they can be checked without a browser. The rest is seen by review.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { actionOn } from '../client/lib.js';
import { KEYS, createDock, present, strokeOf } from '../client/small/dock.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const ids = keys => keys.map(k => k.id);

/** An element that knows just enough for the dock. */
function element(tag, attrs, ...kids) {
  return { tag, attrs: attrs ?? {}, kids: kids.flat(), append(...more) { this.kids.push(...more); }, replaceChildren(...now) { this.kids = now; }, blur() {} };
}

/** An app with these actions, [{ id, defaults, keys, hidden }], and a device that can be changed. */
function pretend({ actions = [], kind = 'touch', press } = {}) {
  const on = { bus: {}, store: {}, device: null, root: {} }, sent = [], toasts = [], values = { mode: 'play' }, state = { shown: null, box: null, open: false };
  const device = { kind, on(fn, now) { on.device = fn; if (now) fn(); } };
  const app = {
    ui: {
      _dock: fn => { state.help = fn; }, root: { addEventListener: (type, fn) => { on.root[type] = fn; } },
      h: element, icon: name => element(`icon:${name}`), anyOpen: () => state.open, toast: text => toasts.push(text),
      hud: ({ mount }) => { mount({ append: el => { state.box = el; } }); return { show: v => { state.shown = v; } }; },
    },
    input: { actions: () => actions.map(a => ({ keys: a.defaults, ...a })), ...(press ? { press } : {}) },
    store: { get: k => values[k], on: (k, fn) => { on.store[k] = fn; } },
    bus: { on: (k, fn) => { on.bus[k] = fn; } },
    engine: { canvas: { dispatchEvent: e => sent.push(e.type) } },
  };
  return { app, device, on, sent, toasts, values, state, actions, keys: () => state.box.kids.map(k => k.attrs.data.key), button: id => state.box.kids.find(k => k.attrs.data.key === id) };
}

const page = {};                   // who listens at the window
/** Runs fn with the few globals of a browser the dock touches, and puts the old ones back. */
function inBrowser(sent, fn) {
  const fake = {
    window: { dispatchEvent: e => sent.push(`${e.type} ${e.code}`) }, innerWidth: 390, innerHeight: 844, addEventListener: (type, fn) => { page[type] = fn; },
    KeyboardEvent: class { constructor(type, f) { Object.assign(this, f, { type }); } }, PointerEvent: class { constructor(type, f) { Object.assign(this, f, { type }); } },
  };
  const old = Object.fromEntries(Object.keys(fake).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(fake)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try { return fn(); } finally { for (const [k, d] of Object.entries(old)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
}
const press = b => b.attrs.onclick({ currentTarget: b });

test('only actions that exist are offered, and the menu always is', () => {
  assert.deepEqual(ids(present(() => null)), ['menu']);
  const some = present(code => ({ KeyM: 'worlds.atlas', KeyV: 'camera.next' })[code] ?? null);
  assert.deepEqual(some.map(k => [k.id, k.action]), [['menu', null], ['map', 'worlds.atlas'], ['view', 'camera.next']]);
  assert.deepEqual(ids(present(code => code)), ids(KEYS));
});

test('a game that borrows a letter does not take it from the panel', () => {
  const actions = [['arcade.b', 'ShiftLeft', 'KeyK'], ['club.lane4', 'KeyK', 'ArrowRight'], ['panel.avatars', 'KeyK'], ['extra', 'ShiftLeft', 'KeyV']].map(([id, ...defaults]) => ({ id, defaults }));
  const app = { input: { actions: () => actions } };
  assert.deepEqual(['KeyK', 'ShiftLeft', 'KeyV', 'KeyQ'].map(code => actionOn(app, code)), ['panel.avatars', 'arcade.b', 'extra', null]);
});

test('a binding becomes the key press it stands for', () => {
  const plain = { ctrlKey: false, shiftKey: false, altKey: false, bubbles: true, cancelable: true };
  assert.deepEqual(strokeOf('KeyM'), { code: 'KeyM', key: 'm', ...plain });
  assert.deepEqual(strokeOf('Ctrl+Shift+Digit4'), { code: 'Digit4', key: '4', ...plain, ctrlKey: true, shiftKey: true });
  assert.equal(strokeOf('Space').key, ' ');
  assert.equal(strokeOf('Escape').key, 'Escape');
  for (const no of ['Mouse0', 'WheelUp', '', null, undefined]) assert.equal(strokeOf(no), null);
});

test('the dock grows with the modules and leaves with the finger', () => inBrowser([], () => {
  const t = pretend({ actions: [{ id: 'camera.next', defaults: ['KeyV'] }, { id: 'secret', defaults: ['KeyM'], hidden: true }] });
  createDock(t).start();
  assert.equal(t.state.shown, true);
  assert.deepEqual(t.keys(), ['menu', 'view']);
  assert.deepEqual(t.state.help().map(k => k.label), ['Menu', 'View'], 'the help lists the same');
  t.actions.push({ id: 'build.toggle', defaults: ['KeyB'] });
  t.on.bus['world:enter']();
  assert.deepEqual(t.keys(), ['menu', 'view', 'build']);
  t.values.mode = 'build';
  t.on.store.mode();
  assert.equal(t.button('build').attrs['aria-pressed'], true);
  for (const kind of ['keys', 'pad']) { t.device.kind = kind; t.on.device(); assert.equal(t.state.shown, false, kind); }
  t.device.kind = 'touch'; t.on.device();
  assert.equal(t.state.shown, true);
}));

test('without input.press a key is imitated, with the player\'s own binding, and the stick is woken again', () => {
  const t = pretend({ actions: [{ id: 'camera.next', defaults: ['KeyV'], keys: ['Mouse3', 'KeyC'] }, { id: 'map', defaults: ['KeyM'], keys: [] }] });
  inBrowser(t.sent, () => {
    createDock(t).start();
    press(t.button('view'));
    assert.deepEqual(t.sent.splice(0), ['keydown KeyC', 'keyup KeyC', 'pointerdown', 'pointercancel']);
    t.state.open = true;
    press(t.button('menu'));
    assert.deepEqual(t.sent.splice(0), ['keydown Escape', 'keyup Escape'], 'no finger on the picture while a panel is open');
    press(t.button('map'));
    assert.deepEqual([t.sent.length, t.toasts.length], [0, 1], 'an action without a key says so');
  });
});

test('input.press is used as soon as the kernel has it', () => {
  const called = [], t = pretend({ actions: [{ id: 'camera.next', defaults: ['KeyV'] }], press: id => called.push(id) });
  inBrowser(t.sent, () => { createDock(t).start(); press(t.button('view')); });
  assert.deepEqual([called, t.sent], [['camera.next'], []]);
});

test('a finger that begins on a key of the dock and moves turns the view, and presses nothing', () => {
  const t = pretend(), key = { closest: () => key };
  inBrowser(t.sent, () => {
    createDock(t).start();
    const { root } = t.on, finger = (type, x) => (root[type] ?? page[type])({ pointerType: 'touch', pointerId: 7, target: key, clientX: x, clientY: 400 });
    const click = () => { let stopped = false; root.click({ target: key, preventDefault() {}, stopPropagation() { stopped = true; } }); return stopped; };
    finger('pointerdown', 350); finger('pointermove', 344); finger('pointerup', 344);
    assert.deepEqual([t.sent.length, click()], [0, false], 'a thumb that trembles still presses');
    finger('pointerdown', 350); finger('pointermove', 330); finger('pointermove', 300);
    assert.deepEqual([t.sent, click()], [['pointerdown', 'pointermove'], true], 'the picture has the finger from there on');
    finger('pointerdown', 350); page.pointerup({ pointerId: 7 }); t.sent.length = 0;
    root.pointerdown({ pointerType: 'touch', pointerId: 8, target: key, clientX: 350, clientY: 400 }); root.pointermove({ pointerId: 8, clientX: 300, clientY: 400 });
    assert.equal(t.sent.length, 2, 'also after a card went away under a finger, which then goes up outside of the interface');
  });
});

test('the dock uses the words of the menu', () => {
  const map = KEYS.find(k => k.key === 'KeyM');
  assert.equal(map.label, 'Atlas');
  assert.match(map.name, /^Atlas/);
});

test('every key has a name, a label and an icon that exists', () => {
  for (const k of KEYS) {
    assert.ok(k.name.length > 3 && k.label.length < 8, k.id);
    assert.ok(fs.existsSync(path.join(ROOT, 'node_modules/lucide-static/icons', `${k.icon}.svg`)), `icon ${k.icon}`);
  }
});

test('the kernel\'s style sheets and the dock take every colour from the tokens, and every token exists', () => {
  const tokens = read('client/style/tokens.css'), files = ['client/style/base.css', 'client/style/ui.css', 'client/style/title.css', 'modules/shell/client/style/small.css'];
  const plain = new Set(['#000', '#fff']);                       // masks and pure light
  for (const file of files) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(css.split('{').length, css.split('}').length, `${file}: braces`);
    assert.deepEqual([...new Set(css.match(/#[0-9a-f]{3,8}\b(?=[^{}]*[;}])/gi) ?? [])].filter(c => !plain.has(c)), [], file);
  }
  for (const name of read(files[3]).match(/var\((--[\w-]+)/g).map(v => v.slice(4))) {
    assert.ok(tokens.includes(`${name}:`) || files.some(f => read(f).includes(`${name}:`)) || /--(safe|inset|view)-/.test(name), name);
  }
});
