// Nothing worn below may look out through a jacket: every plain top under every jacket that stands open, on every build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sculpt } from '../../../client/kernel/avatars-figure.js';
import { PARTS } from '../../../client/kernel/avatars-recipe.js';
import { B } from '../../../client/kernel/avatars-rig.js';

const OPEN = ['bomber', 'denim', 'coat', 'vest'], ARMS = new Set([B.armR, B.armL, B.foreR, B.foreL, B.handR, B.handL]);
const LOW = 0.8401, HIGH = 1.17, OUTER = '#ff0000', TOP = '#00ff00', REST = '#0000ff';       // metres; above that a hood may lie on the collar

/** The points at which a layer is cut by a level plane, as pairs [x, z, x, z]. */
function cut(m, channel, y) {
  const out = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const v = [m.idx[i], m.idx[i + 1], m.idx[i + 2]], tint = c => v.reduce((s, k) => s + m.col[k * 4 + c], 0);
    if ([0, 1, 2].some(c => c !== channel && tint(c) >= tint(channel)) || v.some(k => ARMS.has(m.skin[k * 4]) || (ARMS.has(m.skin[k * 4 + 1]) && m.skin[k * 4 + 2] > 0))) continue;
    const ends = [];
    for (let e = 0; e < 3; e++) {
      const a = v[e] * 3, b = v[(e + 1) % 3] * 3, ya = m.pos[a + 1] - y, yb = m.pos[b + 1] - y;
      if (ya * yb < 0) { const t = ya / (ya - yb); ends.push(m.pos[a] + (m.pos[b] - m.pos[a]) * t, m.pos[a + 2] + (m.pos[b + 2] - m.pos[a + 2]) * t); }
    }
    if (ends.length === 4) out.push(ends);
  }
  return out;
}
/** How far out a layer lies in one direction, 0 where it is open. */
function reach(lines, dx, dz) {
  let best = 0;
  for (const [x, z, x2, z2] of lines) {
    const ex = x2 - x, ez = z2 - z, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (x * ez - z * ex) / den, s = (x * dz - z * dx) / den;
    if (s >= 0 && s <= 1 && t > best) best = t;
  }
  return best;
}

test('no top looks out through an open jacket', () => {
  const bad = [];
  for (const { id: top } of PARTS.top) for (const outer of OPEN) for (const { id: build } of PARTS.build) {
    const plain = { color: REST, color2: REST }, m = sculpt({ kind: 'human', build, skin: REST, hair: { style: 'none', color: REST }, bottom: { style: 'jeans', ...plain }, shoes: { style: 'sneakers', ...plain }, top: { style: top, color: TOP, color2: TOP }, outer: { style: outer, color: OUTER, color2: OUTER } }).mesh;
    let worst = 0;
    for (let y = LOW; y < HIGH; y += 0.0157) {
      const jacket = cut(m, 0, y), shirt = cut(m, 1, y);
      for (let a = 0.013; a < Math.PI * 2; a += 0.061) { const x = Math.sin(a), z = -Math.cos(a), out = reach(jacket, x, z); if (out) worst = Math.max(worst, reach(shirt, x, z) - out); }
    }
    if (worst > 0.0005) bad.push(`${top} under ${outer}, ${build}: ${(worst * 1000).toFixed(1)} mm`);
  }
  assert.deepEqual(bad, []);
});

test('nothing below looks out through a long coat', () => {
  const bad = [];
  for (const { id: bottom } of PARTS.bottom) for (const shoes of ['sneakers', 'boots']) for (const { id: build } of PARTS.build) {
    const plain = { color: REST, color2: REST }, m = sculpt({ kind: 'human', build, skin: REST, hair: { style: 'none', color: REST }, top: { style: 'tee', ...plain }, shoes: { style: shoes, ...plain }, bottom: { style: bottom, color: TOP, color2: TOP }, outer: { style: 'coat', color: OUTER, color2: OUTER } }).mesh;
    let worst = 0;
    for (let y = 0.405; y < HIGH; y += 0.0157) {
      const coat = cut(m, 0, y), under = cut(m, 1, y);
      for (let a = 0.013; a < Math.PI * 2; a += 0.061) { const x = Math.sin(a), z = -Math.cos(a), out = reach(coat, x, z); if (out) worst = Math.max(worst, reach(under, x, z) - out); }
    }
    if (worst > 0.0005) bad.push(`${bottom} with ${shoes}, ${build}: ${(worst * 1000).toFixed(1)} mm`);
  }
  assert.deepEqual(bad, []);
});
