// Whom the one key belongs to when several things want it: what a sentence on the screen asks for, and what a finger has just read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInteract } from './interact.js';

/** A player at the origin who looks north, and things at [x, y, z]. look(x, z) turns the head, now is a clock moved by hand. */
function stage(t, { device = 'keys' } = {}) {
  let frame = null, clock = 1000, tap = null, dir = [0, 0, -1];
  t.mock.method(performance, 'now', () => clock);
  const ran = [], eye = [0, 1.6, 0], app = {
    player: { eye: () => eye, look: () => dir, _aim: null }, voxels: {}, store: { get: () => 'play' }, engine: { camera: null, onUpdate(fn) { frame = fn; } },
    input: { device, glyph: () => 'E', held: () => false, action(id, how, on) { app.press = on.down; } },
    ui: { h: (tag, attrs) => { if (attrs.onclick) tap = attrs.onclick; return { style: {}, append() {} }; }, anyOpen: () => false, hud: d => d.mount({ append() {} }) }, _report(owner, err) { throw err; },
  };
  const interact = createInteract(app);
  return {
    app, interact, ran, tap: () => tap(),
    add: (id, at, more = {}) => interact.add({ id, label: id, at, range: 3, run: () => ran.push(id), ...more }),
    look(x, z, y = 1.2) { const d = Math.hypot(x, y - 1.6, z); dir = [x / d, (y - 1.6) / d, z / d]; },
    /** Lets time go by, in steps of a few frames, and says who has the key then. */
    wait(ms) { for (const end = clock + ms; clock < end;) { clock += 20; for (let i = 0; i < 4; i++) frame(); } return interact.current()?.id ?? null; },
  };
}

test('what the sentence asks for has the key before its neighbours, but not before what the crosshair lies on', t => {
  const s = stage(t);
  s.add('telephone', [-1.4, 1.2, -1.6]);
  s.add('telescope', [1, 1.2, -1.6]);
  s.add('stranger', [0, 1.2, -2], { priority: -10 });
  s.look(0.35, -2);
  assert.notEqual(s.wait(100), 'telephone', 'by itself it is out of the way');
  s.interact.prefer(() => 'telephone');
  assert.equal(s.wait(100), 'telephone');
  s.look(0, -2);
  assert.equal(s.wait(100), 'telephone', 'somebody strolls through the picture');
  s.look(1, -1.6);
  assert.equal(s.wait(100), 'telescope', 'whoever looks at the telescope means the telescope');
  s.app.input.device = 'touch';
  assert.equal(s.wait(100), 'telephone', 'a finger has no crosshair to say so with');
  s.interact.prefer(() => null);
  assert.equal(s.wait(100), 'telescope');
});

test('a tap goes to what the sign said when it was read, not to whoever has just strolled past', t => {
  const s = stage(t, { device: 'touch' });
  let there = false;
  s.add('machine', [0.5, 1.2, -2]);
  s.add('passer-by', () => (there ? [0, 1.2, -1.5] : null));
  s.look(0, -2);
  assert.equal(s.wait(1000), 'machine');
  there = true;
  assert.equal(s.wait(100), 'passer-by');
  s.tap();
  assert.deepEqual(s.ran, ['machine'], 'nobody reads and taps in a tenth of a second');
  s.wait(1000);
  s.tap();
  assert.deepEqual(s.ran, ['machine', 'passer-by'], 'a second later the sign has been read');
  there = false;
  s.wait(1000);
  s.app.press();
  assert.deepEqual(s.ran, ['machine', 'passer-by', 'machine'], 'the round button means the same as the sign');
});

test('with a key the thing under the crosshair is meant at once', t => {
  const s = stage(t);
  s.add('chair', [-1.2, 1.2, -1.8]);
  s.add('clock', [1.2, 1.2, -1.8]);
  s.look(-1.2, -1.8);
  assert.equal(s.wait(1000), 'chair');
  s.look(1.2, -1.8);
  assert.equal(s.wait(60), 'clock');
  s.app.press();
  assert.deepEqual(s.ran, ['clock']);
});
