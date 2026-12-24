// The upper edge of the screen during a race or a fight: neither line nor compass, and both are back afterwards.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create } from '../client/hud/index.js';
import { inRound } from '../client/lib.js';

/** Takes every call and every property, and does nothing. */
const any = () => { const it = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : it), apply: () => it, construct: () => it, set: () => true }); return it; };
const over = given => { const rest = any(); return new Proxy(given, { get: (o, key) => (key in o ? o[key] : rest) }); };

function stage(t) {
  for (const [name, value] of Object.entries({ ResizeObserver: class { observe() {} unobserve() {} }, addEventListener() {}, innerWidth: 1280, innerHeight: 720 })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (old) Object.defineProperty(globalThis, name, old); else delete globalThis[name]; });
  }
  const shown = {}, bus = {}, values = { world: { slug: 'overglass' } };
  let compass = null;
  const app = over({
    ui: over({ hud: ({ id }) => { shown[id] = true; return { show: v => { shown[id] = v; } }; } }), store: { get: key => values[key], on() {} },
    settings: over({ on(key, fn, now) { if (key === 'shell.compass') { compass = fn; if (now) fn(true); } } }), bus: over({ on(evt, fn) { (bus[evt] ??= []).push(fn); } }),
  });
  const shell = over({ app, calm: () => true }), hud = create(shell);
  hud.start();
  return { shell, values, objective: hud.api.objective, setting: v => compass(v), leave() { for (const fn of bus['world:leave'] ?? []) fn({}); }, look: () => [shown['shell.objective'], shown['shell.compass'], inRound(shell)] };
}

test('a race takes the upper edge, and gives it back', t => {
  const s = stage(t);
  s.objective('Step through a door', { id: 'shell.first', priority: 10, step: [4, 7] });
  assert.deepEqual(s.look(), [true, true, false]);
  const off = s.objective('Race', { id: 'race.edge', priority: 38, sound: null, form: 'dots' });       // as modules/race and modules/arena do it
  assert.deepEqual(s.look(), [false, false, true]);
  s.objective('Step through a door', { id: 'shell.first', priority: 10, step: [4, 7], form: 'dots' });
  assert.deepEqual(s.look(), [false, false, true], 'the guide does not come through');
  off();
  assert.deepEqual(s.look(), [true, true, false]);
});

test('whoever leaves the world in the middle of it has both again, and a compass that is switched off stays off', t => {
  const s = stage(t), race = () => s.objective('Race', { id: 'race.edge', priority: 38, form: 'dots' });
  race();
  s.leave();
  assert.deepEqual(s.look(), [false, true, false], 'no line, and the compass');
  const off = race();
  s.setting(false);
  off();
  assert.equal(s.look()[1], false);
  race();
  s.setting(true);
  assert.equal(s.look()[1], false, 'switched on in the middle of a race');
});

test('the guide itself, a line with words or a goal of little weight does not take the edge', t => {
  const s = stage(t);
  s.objective('Look around', { id: 'shell.first', priority: 10, form: 'dots', step: [2, 7] });
  assert.equal(s.look()[1], true);
  s.objective('Fly through the rings', { id: 'motion.run', priority: 40 });
  assert.equal(s.look()[1], true);
  s.objective(null, { id: 'motion.run' });
  s.objective('Something', { id: 'other', priority: 12, form: 'dots' });
  assert.equal(s.look()[1], true);
  s.values.world.slug = 'unfinished';
  assert.equal(inRound(s.shell), true, 'a trial of the Hunt counts as before');
});
