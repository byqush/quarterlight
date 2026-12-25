// The streets, the cabinets, the canal and the skyline, looked at as blocks: no browser, no server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { cellBoxes, cellNum } from '../../../shared/cells.js';
import { Body, Colliders, Space } from '../../../shared/physics.js';
import { buildBlockInfo } from '../../../shared/voxel.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { Frame, Plan } from '../server/city/frame.js';
import { G } from '../server/city/ground.js';
import { PLOTS } from '../server/city/plots.js';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const def = reg.templates.get('hub:overglass');

/** Builds the city and watches: every house is inspected the moment it stands, before others build on its roof. */
function city(onHouse = () => {}) {
  const w = new WorldBuilder({ reg, size: def.size, seed: 5, name: 'Overglass' }), low = [], { take } = Plan.prototype;
  let plan = null;
  for (const name of ['set', 'box']) {
    const draw = w[name];
    w[name] = function (...a) {
      const c = a.at(-1), y0 = a[1], y1 = name === 'box' ? a[4] : a[1];
      if (plan && c && Math.min(y0, y1) <= G + 6 && Math.max(y0, y1) >= G) { const { stack } = new Error(); if (/(facades|cabinets)\.js/.test(stack) && !stack.includes('shops.js')) low.push(name === 'box' ? a.slice(0, 6) : [...a.slice(0, 3), ...a.slice(0, 3)]); }
      return draw.apply(this, a);
    };
  }
  Plan.prototype.take = function (...a) {
    if (!plan) { plan = this; const { houses } = plan; houses.push = h => { onHouse(w, h); return Array.prototype.push.call(houses, h); }; }
    return take.apply(this, a);
  };
  try { def.generate(w); } finally { Plan.prototype.take = take; }
  return { w, plan, low };
}
const roofs = [];
const { w, plan, low } = city((world, h) => {
  const f = new Frame(world, h.x, h.z, h.dir);
  for (let u = 1; u < h.width - 1; u++) for (let v = 3; v <= 6; v++) {
    if (!f.get(u, h.top, v)) roofs.push(`${h.x},${h.z}: no slab at ${u},${v}`);
    for (const y of [1, 2]) if (f.get(u, h.top + y, v)) roofs.push(`${h.x},${h.z}: something stands on the roof at ${u},${v}`);
  }
});

test('every house is on the plan with a true roof that one can walk on', () => {
  assert.ok(plan.houses.length >= 40, `${plan.houses.length} houses`);
  for (const h of plan.houses) {
    for (const key of ['x', 'z', 'dir', 'width', 'depth', 'top']) assert.ok(Number.isInteger(h[key]), key);
    assert.ok(h.shop === null || typeof h.shop === 'string');
    assert.equal(typeof h.away, 'boolean');
  }
  assert.deepEqual(roofs, []);
});

test('no ledge, oriel or balcony hangs over the name of a shop', () => {
  assert.ok(low.length > 100, 'the watcher saw the houses being built');
  const inside = (h, x, z) => { const dx = x - h.x, dz = z - h.z, [rx, rz] = [[1, 0], [0, -1], [-1, 0], [0, 1]][h.dir], [vx, vz] = [[0, -1], [-1, 0], [0, 1], [1, 0]][h.dir]; return [dx * rx + dz * rz, dx * vx + dz * vz]; };
  for (const [x0, , z0, x1, , z1] of low) for (const [x, z] of [[x0, z0], [x1, z1]]) for (const h of plan.houses) {
    const [u, v] = inside(h, x, z);
    assert.ok(!(u >= 0 && u < h.width && v < 0 && v >= -3), `something of the front hangs before the shop of ${h.x}, ${h.z}`);
  }
});

test('at least six cabinets of three kinds stand around the ring, and no more than six screens hang', () => {
  const ring = plan.houses.filter(h => h.cabinet && !h.away);
  assert.ok(ring.length >= 6, `${ring.length}`);
  assert.equal(new Set(ring.map(h => h.cabinet)).size, 3);
  const every = w.props.filter(p => p.type === 'hub:screen'), screens = every.filter(p => p.z < 360);      // the one at the end of the south avenue is no screen on a house
  assert.equal(every.length - screens.length, 1);
  assert.ok(screens.length >= 3 && screens.length <= 6, `${screens.length} screens`);
  assert.ok(screens.some(s => s.data.show === 'scores') && screens.some(s => s.data.show === 'news') && screens.some(s => s.data.show === 'worlds'));
  for (const s of screens) assert.equal(w.get(Math.floor(s.x), Math.floor(s.y + 2), Math.floor(s.z)), 0, 'nothing stands in front of a screen');
});

const liquid = c => c !== 0 && reg.blocks.all().find(b => b.num === cellNum(c))?.liquid;
const WET = new Set(reg.blocks.all().filter(b => b.liquid).map(b => b.num));
/** Heights at which feet can stand in a column, between two rows, with two metres of air above. */
function floors(x, z, y0 = G - 4, y1 = G + 6) {
  const out = [];
  for (let y = y0; y <= y1; y++) {
    const c = w.get(x, y, z); if (!c || WET.has(cellNum(c))) continue;
    const top = y + Math.max(...cellBoxes(c).map(b => b[4])), up = [1, 2].map(h => w.get(x, y + h, z));
    if (up.every(a => !a || (WET.has(cellNum(a)))) || (top > y && !up[0] && (!up[1] || cellBoxes(up[1]).every(b => b[1] >= 0.4)))) out.push(top);
  }
  return out;
}
/** Everywhere one gets on foot from a place, one step of a metre at most, down as far as one likes. */
function walk(x, z, y, inside) {
  const seen = new Map([[`${x},${z},${y}`, [x, z, y]]]), queue = [[x, z, y]];
  while (queue.length) {
    const [a, b, h] = queue.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const p = a + dx, q = b + dz; if (!inside(p, q)) continue;
      for (const t of floors(p, q)) { const key = `${p},${q},${t}`; if (t - h <= 1.02 && !seen.has(key)) { seen.set(key, [p, q, t]); queue.push([p, q, t]); } }
    }
  }
  return [...seen.values()];
}

test('the canal: water, quays, steps, two bridges, and a way back up from everywhere', () => {
  const [, n, , s] = PLOTS.CANAL, area = (x, z) => x >= 16 && x <= 135 && z >= 180 && z <= 203;
  for (let x = 16; x < 120; x += 4) assert.ok(liquid(w.get(x, G - 5, 192)) && liquid(w.get(x, G - 4, 192)), `no water at ${x}`);
  const all = walk(134, 192, G, area), at = (x, z, y) => all.some(p => p[0] === x && p[1] === z && Math.abs(p[2] - y) < 0.3);
  for (const x of [20, 60, 100, 128]) for (const z of [181, 202]) assert.ok(at(x, z, G), `the quay cannot be reached at ${x}, ${z}`);
  for (const x of [20, 60, 90, 124]) for (const z of [n, s]) assert.ok(at(x, z, G - 3), `the towpath cannot be reached at ${x}, ${z}`);
  // over each bridge from one quay to the other, without going down to the water
  for (const x of [103, 59]) {
    const over = walk(x, 182, G, (a, b) => a > x - 2 && a < x + 2 && b >= 180 && b <= 203).filter(p => p[2] >= G);
    assert.ok(over.some(p => p[1] === 201), `the bridge at ${x} does not lead across`);
  }
  // whoever stands on the towpath in the far west gets up again on both sides
  for (const z of [n, s]) assert.ok(walk(20, z, G - 3, (a, b) => area(a, b) && a < 60).some(p => p[2] >= G), 'no steps up');
});

test('a body of flesh and blood gets along the whole canal, past lamps, trees, crates and bollards', () => {
  const colliders = new Colliders(), space = new Space({ info: buildBlockInfo(reg), get: (x, y, z) => w.get(x, y, z) }, colliders);
  w.props.forEach((p, i) => {
    const { colliders: shape = 'box', size: [sw, sh, sd] } = reg.props.get(p.type); if (shape === 'none' || p.x > 150) return;
    const boxes = shape === 'box' ? [{ c: [0, sh / 2, 0], h: [sw / 2, sh / 2, sd / 2] }] : shape;
    const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw);
    colliders.set(`p${i}`, boxes.map(b => ({ c: [p.x + (b.c[0] * cos + b.c[2] * sin) * p.scale, p.y + b.c[1] * p.scale, p.z + (b.c[2] * cos - b.c[0] * sin) * p.scale], h: b.h.map(n => n * p.scale), yaw: p.yaw })));
  });
  /** Walks straight from point to point, without a jump. The first point is where it is put down. */
  const go = (name, [[x, y, z], ...way]) => {
    const b = new Body(x, y, z);
    for (const [tx, ty, tz] of way) {
      let left = Math.hypot(tx - x, tz - z) / 5 * 60 + 60;
      for (; left > 0 && Math.hypot(tx - b.x, tz - b.z) > 0.25; left--) { const d = Math.hypot(tx - b.x, tz - b.z); space.stroll(b, (tx - b.x) / d * 5, (tz - b.z) / d * 5, 1 / 60); }
      assert.ok(left > 0, `${name}: stuck at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)} on the way to ${tx}, ${tz}`);
      assert.ok(Math.abs(b.y - ty) < 0.6, `${name}: at ${tx}, ${tz} the feet stand at ${b.y.toFixed(1)}, not at ${ty}`);
      [x, z] = [b.x, b.z];
    }
  };
  const S = G - 3;
  go('north quay', [[134, G, 181.6], [16.5, G, 181.6]]);
  go('south quay', [[134, G, 202.6], [16.5, G, 202.6]]);
  go('down to the water and up again', [[134, G, 192], [125, S, 192], [124, S, 197.55], [113.5, S, 197.5], [113.4, S, 198.5], [109.4, G, 198.6], [109.4, G, 202.4]]);
  go('north towpath', [[124, S, 186.4], [96, S, 186.4], [16, S, 186.4]]);
  go('south towpath', [[124, S, 197.6], [89.6, S, 197.6], [16, S, 197.6]]);
  go('first bridge', [[103.5, G, 202.4], [103.5, G + 2, 192], [103.5, G, 181.6]]);
  go('second bridge', [[59.5, G, 202.4], [59.5, G + 2, 192], [59.5, G, 181.6]]);
});

test('the skyline shows what the city grew out of, and leaves the sun its gap', () => {
  const rows = (x0, z0, x1, z1) => { let top = 0; for (let x = x0; x <= x1; x += 2) for (let z = z0; z <= z1; z += 2) top = Math.max(top, w.top(x, z)); return top; };
  assert.ok(rows(6, 86, 70, 118) < G + 34, 'a tower stands before the sun');
  const ball = cellNum(w.block('core:enamel-ember')); let high = 0;
  for (let i = (G + 45) * w.layer; i < w.cells.length; i++) if (cellNum(w.cells[i]) === ball) high++;
  assert.ok(high > 300, 'no joystick stands over the roofs');
});
