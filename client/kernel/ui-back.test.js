// The way back of the browser on a page made of paper: a step back is Escape, and a finger to the side stays in the game.
//   node tools/test.mjs client/kernel/ui-back.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBack, movesAside } from './ui-back.js';

function page(mode) {
  const on = new Map(), pushed = [], keys = [], hears = [];
  const add = (type, fn) => on.set(type, [...(on.get(type) ?? []), fn]), say = (type, e = {}) => { for (const fn of on.get(type) ?? []) fn(e); return e; };
  globalThis.window = { addEventListener: add };
  globalThis.document = { activeElement: null, body: { dispatchEvent: e => keys.push(`${e.type} ${e.key}`) }, addEventListener: add };
  globalThis.KeyboardEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
  globalThis.history = { state: null, pushState(state) { this.state = state; pushed.push(state); } };
  globalThis.getComputedStyle = el => ({ overflowX: el.overflowX ?? 'visible' });
  const store = { mode, get: () => store.mode, on(_, fn, now) { hears.push(fn); if (now) fn(store.mode); } };
  createBack({ store });
  const touch = (type, x, y, target, cancelable = true) => { let held = false; say(type, { touches: [{ clientX: x, clientY: y }], target, cancelable, preventDefault() { held = true; } }); return held; };
  return { pushed, keys, enter(next) { store.mode = next; for (const fn of hears) fn(next); }, back() { history.state = null; say('popstate'); }, touch };
}
const el = (more = {}) => ({ closest: () => null, parentElement: null, scrollWidth: 100, clientWidth: 100, scrollLeft: 0, ...more });

test('in the game the way back is Escape, and the next one is too; on the title it is the way out', () => {
  const p = page('title');
  p.back();
  assert.deepEqual([p.pushed.length, p.keys], [0, []], 'from the title one leaves');
  p.enter('travel');
  p.enter('play');
  assert.equal(p.pushed.length, 1, 'one step is laid down, not one with every world');
  p.back();
  p.back();
  assert.deepEqual([p.pushed.length, p.keys], [3, ['keydown Escape', 'keyup Escape', 'keydown Escape', 'keyup Escape']]);
});

test('a finger to the side belongs to the game, unless something moves with it', () => {
  const p = page('play'), strip = el({ scrollWidth: 300, scrollLeft: 50, overflowX: 'auto' }), swipe = (target, dx, dy) => { p.touch('touchstart', 200, 200, target); return p.touch('touchmove', 200 + dx, 200 + dy, target); };
  assert.deepEqual([swipe(el(), 60, 4), swipe(el(), -60, 4), swipe(el(), 6, 60)], [true, true, false], 'up and down the browser scrolls');
  assert.deepEqual([swipe(el({ parentElement: strip }), 60, 4), swipe(strip, -60, 4)], [false, false], 'a strip moves with the finger');
  strip.scrollLeft = 0;
  assert.deepEqual([swipe(strip, 60, 4), swipe(strip, -60, 4)], [true, false], 'and at its end the finger stays in the game');
  assert.equal(movesAside(el({ closest: () => ({}) }), 60), true, 'a slider keeps its finger');
});
