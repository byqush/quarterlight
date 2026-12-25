// Keys, the mouse and the gamepad on a page made of paper: what the readers of the code found there may not come back.
//   node tools/test.mjs client/kernel/input.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../../shared/bus.js';

const target = () => {
  const on = new Map();
  return {
    style: {}, addEventListener(type, fn) { on.set(type, [...(on.get(type) ?? []), fn]); }, dispatchEvent(e) { for (const fn of on.get(e.type) ?? []) fn(e); return true; },
    removeEventListener(type, fn) { on.set(type, (on.get(type) ?? []).filter(f => f !== fn)); },
    setPointerCapture() {}, append() {}, prepend() {}, remove() {},
  };
};
let pads = [], gesture = false, pressed = 0;
globalThis.window = target();
globalThis.document = Object.assign(target(), { hidden: false, activeElement: null, pointerLockElement: null, hasFocus: () => true, exitPointerLock() {}, querySelector: () => ({ click: () => pressed++ }) });
globalThis.innerWidth = 1600;
globalThis.KeyboardEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads, userActivation: { hasBeenActive: true, get isActive() { return gesture; } } } });

const { createInput } = await import('./input.js');

function hands() {
  const updates = [], values = new Map(), state = new Map([['mode', 'play']]), toasts = [], asks = [], hears = new Map(), canvas = target();
  // As a browser does it: without a gesture the mouse is not handed over.
  canvas.requestPointerLock = async () => {
    asks.push(gesture);
    if (!gesture) throw Object.assign(new Error('a user gesture is required'), { name: 'NotAllowedError' });
    document.pointerLockElement = canvas;
    document.dispatchEvent({ type: 'pointerlockchange' });
  };
  const ui = { open: false, anyOpen: () => ui.open, toast: text => toasts.push(text), root: target(), h: () => target() };
  const app = {
    bus: new Bus(), ui, owner: 'test', log: { warn() {} }, _report(owner, err) { throw err; }, _halted: false,
    engine: { canvas, camera: { position: { x: 0, y: 0, z: 0 } }, onUpdate: fn => updates.push(fn) }, store: { get: k => state.get(k), on() {} }, player: { mode: 'walk' },
    settings: { get: k => values.get(k), set(k, v) { values.set(k, v); hears.get(k)?.(v); }, define: (k, d) => values.set(k, d.default), on: (k, fn) => hears.set(k, fn) },
  };
  const input = createInput(app), frame = () => { for (const fn of updates) fn(1 / 60); };
  const key = (type, code, more = {}) => window.dispatchEvent({ type, code, key: code, preventDefault() {}, ...more });
  return { app, ui, input, canvas, toasts, asks, state, frame, down: (code, more) => key('keydown', code, more), up: (code, more) => key('keyup', code, more) };
}
const settle = () => new Promise(done => setTimeout(done));

test('whoever closes the menu with Escape gets the mouse back with the next click, however often', async () => {
  const s = hands(), real = performance.now;
  const click = async () => { gesture = true; s.canvas.dispatchEvent({}); window.dispatchEvent({ type: 'mousedown', target: s.canvas, button: 0, preventDefault() {} }); await settle(); gesture = false; };
  try {
    await click();
    assert.ok(s.input.locked);
    document.pointerLockElement = null;                          // the browser frees the mouse
    document.dispatchEvent({ type: 'pointerlockchange' });
    const later = real.call(performance) + 6000;
    performance.now = () => later;                               // she reads the menu for six seconds
    for (let i = 0; i < 3; i++) { s.ui.open = true; s.frame(); s.ui.open = false; s.frame(); await settle(); }
    assert.deepEqual([s.asks.slice(1), s.toasts], [[false, false, false], []], 'asked without a gesture, and nobody blames the browser');
    await click();
    assert.ok(s.input.locked);
  } finally { performance.now = real; document.pointerLockElement = null; }
});

test('a browser that really keeps the mouse is still named, and one looks around by dragging', async () => {
  const s = hands();
  s.canvas.requestPointerLock = async () => { throw new Error('never'); };
  gesture = true;
  for (let i = 0; i < 2; i++) { s.input.lock(); await settle(); }
  gesture = false;
  assert.equal(s.toasts.length, 1);
  assert.match(s.toasts[0], /does not hand over the mouse/);
});

test('on a Mac nothing stays pressed when it was let go of while Cmd was down', () => {
  const s = hands(), meta = { metaKey: true }, held = () => ['forward', 'left', 'sprint'].filter(s.input.held);
  let undone = 0;
  s.input.action('t.undo', { label: 'Take back', keys: ['Ctrl+KeyJ'] }, { down: () => undone++ });
  s.down('KeyW'); s.down('MetaLeft', meta); s.up('MetaLeft');
  assert.deepEqual(held(), [], 'W came up meanwhile, and nobody said so');
  s.down('KeyW', { repeat: true });
  assert.deepEqual(held(), ['forward'], 'somebody who does hold it walks on');
  s.up('KeyW');
  s.down('KeyW', { repeat: true });
  assert.deepEqual(held(), []);
  s.down('ShiftLeft'); s.down('MetaLeft', meta); s.up('MetaLeft');
  assert.deepEqual(held(), ['sprint'], 'Shift is always reported');
  s.up('ShiftLeft');

  s.down('MetaLeft', meta);
  for (let i = 0; i < 3; i++) s.down('KeyJ', meta);
  assert.equal(undone, 3, 'three times with Cmd held all the while');
  for (let i = 0; i < 5; i++) s.down('KeyJ', { ...meta, repeat: true });
  s.up('MetaLeft');
  s.down('KeyJ', { repeat: true });
  assert.equal(undone, 3, 'a long press is one');

  s.state.set('mode', 'build');                                  // here a letter with Cmd waits until Cmd comes up
  s.down('MetaLeft', meta); s.down('KeyA', meta); s.up('MetaLeft');
  assert.deepEqual(held(), []);
  s.down('ControlLeft', { ctrlKey: true }); s.down('KeyA', { ctrlKey: true }); s.up('ControlLeft');
  assert.deepEqual(held(), ['left'], 'with Ctrl, whose letters are reported, it goes on as always');
  s.up('KeyA');
});

test('the arrows to the side turn whoever has no mouse, and step aside as soon as one has moved', () => {
  const s = hands(), press = code => { s.down(code); s.frame(); const seen = [Math.sign(s.input.look.x), s.input.move.x]; s.up(code); s.frame(); return seen; };
  assert.deepEqual([press('ArrowLeft'), press('ArrowRight'), press('KeyA')], [[-1, 0], [1, 0], [0, -1]]);
  s.app.player.mode = 'seat';
  assert.deepEqual(press('ArrowLeft'), [0, -1], 'at a wheel they steer');
  s.app.player.mode = 'walk';
  window.dispatchEvent({ type: 'pointermove', pointerType: 'mouse', movementX: 3, movementY: 0 });
  assert.deepEqual([s.input.mouse, press('ArrowLeft'), press('ArrowRight')], [true, [0, -1], [0, 1]]);
});

test('with a gamepad the ways to walk and to look are called by their stick', () => {
  const pad = { index: 0, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }, s = hands(), { glyph } = s.input;
  assert.deepEqual(['forward', 'left', 'look.left'].map(glyph), ['W', 'A', ',']);
  pads = [pad]; pad.axes[1] = -1; s.frame();
  assert.deepEqual(['forward', 'back', 'left', 'right', 'look.left', 'jump'].map(glyph), ['Left stick up', 'Left stick down', 'Left stick left', 'Left stick right', 'Right stick left', 'A']);

  // The last screen: the game behind it hears nothing, and A presses its button.
  s.input.capture(() => true);                                   // also when something had taken all the keys
  s.app._halted = true;
  pad.buttons[0] = { pressed: true, value: 1 }; s.frame();
  assert.deepEqual([s.input.move.z, s.input.held('jump'), pressed], [0, false, 1]);
  pads = [];
});
