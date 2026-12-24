// The first look at the night sky: whoever has a world of their own must find it in the picture, on every screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arrange, view } from '../client/atlas/layout.js';

const SCREENS = [[1230, 612, 92, 0.22], [1550, 790, 118, 0.22], [1000, 560, 84, 0.22], [700, 900, 150, 0.32], [370, 640, 150, 0.32]];      // width, height, roofs, how far out it starts otherwise

test('worlds: the first look holds Overglass and everything of one\'s own', () => {
  for (const [w, h, roof, least] of SCREENS) for (let owner = 0; owner < 400; owner++) {
    const mine = Array.from({ length: 1 + owner % 3 }, (_, i) => ({ id: `w_${owner}_${i}`, owner: `u_${owner}`, mine: true, glow: 0 }));
    const sky = arrange([{ id: 'hub', hub: true, lit: true, glow: 1 }, { id: 'house', house: true, lit: true, glow: 1 }, ...mine]), eye = view(sky, w, h - roof, least, 1.05);
    for (const l of [{ id: 'hub' }, ...mine]) {
      const i = sky.at.get(l.id), x = (sky.x[i] - eye.x) * eye.z + w / 2, y = (sky.y[i] - eye.y) * eye.z + (h - roof) / 2;
      assert.ok(x > 30 && x < w - 30 && y > 25 && y < h - roof - 25, `${l.id} at ${Math.round(x)}, ${Math.round(y)} in a window of ${w} by ${h - roof}`);
    }
  }
});

test('worlds: without a world of one\'s own the city stands in the middle', () => {
  const sky = arrange([{ id: 'hub', hub: true, lit: true, glow: 1 }, { id: 'a', owner: 'u_a', lit: true, glow: 1 }]), eye = view(sky, 1230, 520, 0.22, 1.05);
  assert.deepEqual([eye.x, eye.y], [0, 0]);
  assert.ok(eye.z >= 0.22 && eye.z <= 1.05);
});
