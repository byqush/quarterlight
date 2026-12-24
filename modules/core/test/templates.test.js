// Starter worlds: whatever the seed, they are quick, repeatable, and you arrive on your feet with room around you.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import shared from '../shared/index.js';
import templates from '../server/worlds.js';

const reg = new Registries();
blocks(reg); shared(reg); templates(reg);

function make(def, seed) {
  const warnings = [], w = new WorldBuilder({ reg, size: def.size, seed, name: 'Test', warn: text => warnings.push(text) }), t0 = performance.now();
  def.generate(w);
  return { w, warnings, ms: performance.now() - t0 };
}
const print = w => createHash('sha1').update(new Uint8Array(w.cells.buffer, w.cells.byteOffset, w.cells.byteLength)).update(JSON.stringify(w.props)).digest('hex');

test('there are the eight starter worlds, all different in size or sky', () => {
  const ids = reg.templates.all().map(t => t.id.replace('core:', '')).sort();
  assert.deepEqual(ids, ['canyon', 'desert', 'harbour', 'islands', 'meadow', 'snow', 'studio', 'void']);
  assert.equal(new Set(reg.templates.all().map(t => t.env.zenith + t.size)).size, 8);
});

for (const def of reg.templates.all()) {
  test(`${def.id} is quick, complete and has a safe spawn for many seeds`, () => {
    for (const seed of [1, 7, 4242, 987654321]) {
      const { w, warnings, ms } = make(def, seed), [x, y, z] = w.spawnPoint();
      assert.deepEqual(warnings, []);
      assert.ok(ms < 3000, `${ms} ms`);
      assert.ok(w.props.length < 1500);
      const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
      for (const h of [1, 2]) assert.equal(w.get(cx, cy + h, cz), 0, `seed ${seed}: something is in the way at the spawn`);
      assert.ok([0, 1, 2].some(d => w.get(cx, cy - d, cz) !== 0), `seed ${seed}: no ground below the spawn`);
      for (const p of w.props) assert.ok(p.x >= 0 && p.z >= 0 && p.x <= w.size[0] && p.z <= w.size[2] && p.y >= 0 && p.y <= w.size[1], `${p.type} is outside`);
    }
  });
  test(`${def.id} is the same world for the same seed`, () => assert.equal(print(make(def, 99).w), print(make(def, 99).w)));
}


test('One Lamp has one lamp, in front of whoever arrives, and no other light', () => {
  const def = reg.templates.get('core:void'), { w } = make(def, 7), [x, , z] = w.spawnPoint(), lamps = w.props.filter(p => reg.props.get(p.type)?.light);
  assert.equal(lamps.length, 1);
  assert.ok(Math.abs(lamps[0].x - x) < 0.5 && z - lamps[0].z > 8, 'on the way you look');
  const glowing = new Set(reg.blocks.all().filter(b => b.light?.some(v => v > 0) && !b.id.endsWith('machine-core')).map(b => b.num));
  assert.ok(!w.cells.some(c => glowing.has(c & 1023)), 'no block shines but the core far below');
});
