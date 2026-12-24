// The slide as the server believes it. Owner: L03.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foot } from '../server/foot.js';
import { bench } from './bench.js';

const yard = (more, ground = 'core:stone') => bench({ claims: foot, build(w) { w.box(0, 0, 0, 127, 3, 127, ground); more?.(w); } });
const hill = w => { for (let i = 0; i < 40; i++) { w.box(36, 4, 60 + i, 45, 3 + i, 60 + i, 'core:stone'); for (let x = 36; x <= 45; x++) w.block(x, 4 + i, 60 + i, 'core:stone', 'slope', 0); } w.box(36, 4, 100, 45, 43, 124, 'core:stone'); };

test('whoever only says "slide" on level ground is sent back, however often the mode changes', () => {
  const line = (v, mode) => Array.from({ length: 100 }, (_, i) => ({ x: 10 + i * v * 0.05, y: 4, z: 20, vx: v, mode: mode(i) }));
  const steady = yard();
  steady.at(10, 4, 20);
  steady.cheat(line(16, () => 'slide'));
  assert.ok(steady.refused.some(r => r.why === 'claim'), 'sliding on and on');
  const flicker = yard();
  flicker.at(10, 4, 20);
  flicker.cheat(line(16, i => (i % 5 === 4 ? 'walk' : 'slide')));
  assert.ok(flicker.refused.length > 0, 'a step on foot in between');
});

test('honest slides are believed: out of a run, again and again, down a long hill, over ice, and out of a fast landing', () => {
  const flat = yard();
  flat.at(40.5, 4, 124);
  for (let i = 0; i < 6; i++) { flat.run(0.7, { forward: 1, sprint: true }); flat.run(1, { forward: 1, crouch: true }); }
  assert.ok(flat.trail.some(t => t.mode === 'slide'));
  assert.deepEqual(flat.refused, []);

  const down = yard(hill);
  down.at(40.5, 44, 116);
  down.run(1, { forward: 1, sprint: true });
  let fastest = 0;
  down.run(8, { forward: 1, crouch: true }, p => { if (p.mode === 'slide') fastest = Math.max(fastest, Math.hypot(p.vx, p.vz)); });
  assert.ok(fastest > 14, `came to ${fastest}`);
  assert.deepEqual(down.refused, []);

  const ice = yard(null, 'core:ice');
  ice.at(40.5, 4, 124);
  ice.run(1.2, { forward: 1, sprint: true }); ice.run(7, { forward: 1, crouch: true });
  assert.ok(ice.trail.filter(t => t.mode === 'slide').length > 60, 'ice carries far');
  assert.deepEqual(ice.refused, []);

  const land = yard();
  land.at(40.5, 40, 122);
  land.them.allowSpeed(30, 1500);
  land.run(0.6, { forward: 1 });
  land.run(1.7, { forward: 1, jump: true }, p => { p.pitch = -1; });
  land.run(3, { forward: 1, crouch: true }, p => { p.pitch = 0; });
  assert.ok(land.trail.some(t => t.mode === 'slide' && Math.hypot(t.vx, t.vz) > 12), 'comes in fast');
  assert.deepEqual(land.refused, []);
});

test('uphill a slide dies sooner, and a cheat gains nothing by sliding up', () => {
  const b = yard(hill);
  b.at(40.5, 4, 56);
  b.cheat(Array.from({ length: 50 }, (_, i) => ({ x: 40.5, y: 4 + Math.max(0, i * 0.75 - 4), z: 56 + i * 0.75, vz: 15, mode: 'slide' })));
  assert.ok(b.refused.length > 0);
});
