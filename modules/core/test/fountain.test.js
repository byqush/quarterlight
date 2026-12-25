// The water of the fountain: thin lines along the way they fly. Large flat lozenges looked like a fault of the graphics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { moveFountain } from '../client/models/street.js';

/** What moveFountain writes, one drop after the other: { at, wide, long, along }. */
function drops(t, eye) {
  const array = new Float32Array(16 * 400), jets = { instanceMatrix: { array } };
  moveFountain({ userData: { fountain: { jets, pool: { position: {} }, bowl: { position: {} } } } }, t, eye);
  const out = [];
  for (let i = 0; array[i + 15] === 1; i += 16) {
    const len = k => Math.hypot(array[i + k], array[i + k + 1], array[i + k + 2]);
    out.push({ at: [array[i + 12], array[i + 13], array[i + 14]], wide: 2 * Math.max(len(0), len(8)), long: 2 * len(4), along: [array[i + 4], array[i + 5], array[i + 6]] });
  }
  return out;
}

test('every drop is a thin line along its flight', () => {
  const dt = 1e-3, now = drops(3.3), next = drops(3.3 + dt);
  assert.ok(now.length > 100, `${now.length} drops`);
  let looked = 0;
  now.forEach((d, i) => {
    assert.ok(d.wide < 0.03, `a drop is ${d.wide.toFixed(3)} m wide`);
    const way = next[i].at.map((v, k) => v - d.at[k]), far = Math.hypot(...way), long = Math.hypot(...d.along);
    if (d.long < 0.01 || far > 0.05) return;                     // just born, or it begins again
    assert.ok(d.long > d.wide * 5, `a drop is ${d.wide.toFixed(3)} by ${d.long.toFixed(3)} m`);
    assert.ok((way[0] * d.along[0] + way[1] * d.along[1] + way[2] * d.along[2]) / far / long > 0.95, 'it lies across its flight');
    looked++;
  });
  assert.ok(looked > 100);
});

test('no drop hangs before the eye', () => {
  const eye = { x: 1.5, y: 1.2, z: 0.3 };
  for (const t of [0, 0.4, 7.7]) for (const d of drops(t, eye)) if (Math.hypot(d.at[0] - eye.x, d.at[1] - eye.y, d.at[2] - eye.z) < 1) assert.equal(d.long, 0);
});
