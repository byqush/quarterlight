import test from 'node:test';
import assert from 'node:assert/strict';
import { Body, Colliders, Space } from '../shared/physics.js';
import { VoxelWorld, buildBlockInfo } from '../shared/voxel.js';
import { Registries } from '../shared/registry.js';
import { makeCell, SHAPE } from '../shared/cells.js';
import { BODY } from '../shared/constants.js';
import { rng } from '../shared/rng.js';
import fillBlocks from '../shared/blocks.js';

const reg = new Registries();
fillBlocks(reg);
reg.blocks.add({ id: 'test:pad', num: 1023, title: 'Pad', category: 'Test', color: '#ffffff', push: [0, 18, 0] });
reg.blocks.add({ id: 'test:draft', num: 1022, title: 'Draft', category: 'Test', color: '#ffffff', solid: false, push: [0, 0, 6] });
const info = buildBlockInfo(reg);
const num = id => reg.blocks.get(id).num;
const STONE = 1, DT = 1 / 60, G = 24;
const near = (a, b, e = 0.01, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not near ${b}`);

/** A world of 64 x 64 x 64 with a stone floor whose top is at y = 10. */
function room(build = () => {}, floor = true) {
  const w = new VoxelWorld([2, 2, 2], info), c = new Colliders();
  const box = (x0, y0, z0, x1, y1, z1, cell = STONE) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, cell); };
  if (floor) box(0, 9, 0, 63, 9, 63);
  build(box, w, c);
  return { w, c, space: new Space(w, c), body: (x, y, z) => new Body(x, y, z) };
}
/** Walks with a constant wish for some seconds. each(body, step) may look on or interfere. */
function walk(s, b, vx, vz, seconds, o = {}, each) {
  let t = o.from ?? 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    t += 1000 / 60;
    b.vx = vx; b.vz = vz; b.vy -= G * DT;
    s.space.move(b, DT, { ...o, t });
    each?.(b, i, t);
  }
  return b;
}
const free = (s, b) => s.space.fits(b.x, b.y + 0.011, b.z, b.width - 0.022, b.height - 0.022);

// First of all, while the engine knows this code only from here: after the other tests it boxes numbers of its own accord, and that would be counted too.
test('a step is cheap and allocates nothing', t => {
  const s = room((box, w) => { const r = rng(5); for (let i = 0; i < 1500; i++) w.set(r.int(2, 61), 10, r.int(2, 61), makeCell(STONE, r.int(0, 7), r.int(0, 3))); });
  for (let i = 0; i < 40; i++) s.c.set(`p${i}`, [{ c: [i * 1.5, 10.5, 30], h: [0.4, 0.5, 0.4], yaw: i }]);
  const b = s.body(30, 11, 30), o = { t: 0 };
  const run = n => { for (let i = 0; i < n; i++) { const a = i * 0.01; b.vx = Math.cos(a) * 8; b.vz = Math.sin(a) * 8; b.vy -= G * DT; o.t += 16; s.space.move(b, DT, o); if (b.x < 5 || b.x > 58 || b.z < 5 || b.z > 58) b.place(30, 12, 30); } };
  run(20000);
  const t0 = performance.now(), n = 20000; run(n);
  const us = (performance.now() - t0) * 1000 / n;
  assert.ok(us < 200, `${us.toFixed(1)} microseconds per step`);
  globalThis.gc?.();
  // The engine compiles and tidies up in between, which counts as well, so the calmest of five looks is the honest one. A step that allocates does so in all of them.
  let bytes = Infinity;
  for (let i = 0; i < 5; i++) { const h0 = process.memoryUsage().heapUsed; run(4000); const d = (process.memoryUsage().heapUsed - h0) / 4000; if (d >= 0) bytes = Math.min(bytes, d); }
  assert.ok(bytes < 700, `${bytes.toFixed(0)} bytes per step`);
  t.diagnostic(`${us.toFixed(1)} microseconds and ${Math.max(0, bytes).toFixed(0)} bytes per step`);
});

test('a body falls, lands and stays put', () => {
  const s = room(), b = s.body(20.5, 14, 20.5);
  let landed = 0;
  walk(s, b, 0, 0, 2, {}, () => { landed = Math.max(landed, b.landed); });
  near(b.y, 10, 0.002); assert.ok(b.grounded); near(landed, Math.sqrt(2 * G * 4), 0.6);
  assert.equal(b.cell & 1023, STONE); assert.equal(b.vy, 0);
});

test('walking over seams between cells never catches', () => {
  const s = room(), b = s.body(5, 10, 5);
  walk(s, b, 5.2, 3.1, 5, {}, () => assert.equal(b.wall, false));
  near(b.x, 5 + 26, 0.05); near(b.z, 5 + 15.5, 0.05); near(b.y, 10, 0.002);
});

test('climbs one block but not two', () => {
  const one = room(box => box(24, 10, 0, 40, 10, 63)), a = one.body(20.5, 10, 20.5);
  let rise = 0;
  walk(one, a, 5.2, 0, 1.5, {}, () => { rise += a.stepped; });
  near(a.y, 11, 0.003); near(rise, 1, 0.01); near(a.x, 20.5 + 7.8, 0.05);
  const two = room(box => box(24, 10, 0, 40, 11, 63)), b = two.body(20.5, 10, 20.5);
  walk(two, b, 5.2, 0, 1.5);
  near(b.y, 10, 0.003); near(b.x, 24 - 0.3, 0.003); assert.ok(b.wall); near(b.wallX, -1);
});

test('stairs and slopes keep the full speed, up and down', () => {
  for (const shape of [SHAPE.STAIRS, SHAPE.SLOPE]) {
    const s = room(box => {
      for (let i = 0; i < 8; i++) box(20 + i, 10 + i, 0, 20 + i, 10 + i, 63, makeCell(STONE, shape, 1));
      for (let i = 0; i < 8; i++) if (i) box(20 + i, 10, 0, 20 + i, 9 + i, 63);
      box(28, 10, 0, 50, 17, 63);
    });
    const b = s.body(16, 10, 20.5), seen = [];
    walk(s, b, 8.6, 0, 2, {}, () => { assert.ok(b.grounded, `in the air at ${b.x}`); seen.push(Math.abs(b.stepped)); });
    near(b.x, 16 + 17.2, 0.1, 'up'); near(b.y, 18, 0.003);
    assert.ok(Math.max(...seen) < 0.52, 'single steps stay small');
    walk(s, b, -8.6, 0, 2, {}, () => assert.ok(b.grounded, `in the air at ${b.x}`));
    near(b.x, 16, 0.1, 'down'); near(b.y, 10, 0.003);
  }
});

test('slopes work in all four directions', () => {
  const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  dirs.forEach(([dx, dz], rot) => {
    const s = room((box, w) => { for (let i = 0; i < 4; i++) for (let j = -3; j <= 3; j++) w.set(30 + dx * i + dz * j, 10 + i, 30 + dz * i + dx * j, makeCell(STONE, SHAPE.SLOPE, rot)); });
    const b = s.body(30.5 - dx * 2, 10, 30.5 - dz * 2);
    let top = 0;
    walk(s, b, dx * 4, dz * 4, 1.4, {}, () => { top = Math.max(top, b.y); });
    near(top, 14, 0.01, `rotation ${rot}`);
  });
});

test('corners stop, walls slide, diagonals do not cut through', () => {
  const s = room(box => { box(30, 10, 0, 30, 14, 63); box(0, 10, 30, 63, 14, 30); });
  const b = s.body(28, 10, 20);
  walk(s, b, 4, 4, 1);
  near(b.x, 29.7, 0.003); near(b.z, 24, 0.05, 'slides along the wall');
  walk(s, b, 4, 4, 3);
  near(b.x, 29.7, 0.003); near(b.z, 29.7, 0.003);
  const d = room((box, w) => { for (let y = 10; y < 13; y++) { w.set(20, y, 21, STONE); w.set(21, y, 20, STONE); } });
  const c = d.body(20.4, 10, 20.4);
  walk(d, c, 5, 5, 1);
  assert.ok(c.x < 21 && c.z < 21, 'no squeezing between two diagonal posts');
});

test('a corridor one block wide and two high is comfortable', () => {
  const s = room(box => {
    box(10, 10, 10, 40, 14, 40);
    box(12, 10, 20, 30, 11, 20, 0); box(30, 10, 20, 30, 11, 35, 0);
  });
  const b = s.body(12.5, 10, 20.5);
  walk(s, b, 5.2, 0.9, 4.5); near(b.x, 30.7, 0.005); near(b.y, 10, 0.003);
  walk(s, b, -0.8, 5.2, 4); near(b.z, 35.7, 0.01); assert.ok(b.x > 30.29 && b.x < 30.71); assert.ok(free(s, b));
  assert.equal(s.space.fits(30.5, 10.002, 30.5, BODY.width, BODY.height), true);
});

test('a low ceiling blocks a step up and a jump, not the walk', () => {
  const s = room(box => { box(0, 12, 0, 63, 12, 63); box(24, 10, 0, 24, 10, 63, makeCell(STONE, SHAPE.SLAB)); });
  const b = s.body(20.5, 10, 20.5);
  walk(s, b, 5.2, 0, 1.5); near(b.x, 23.7, 0.003, 'half a metre up would hit the head');
  b.vy = 8.4; b.grounded = false;
  s.space.move(b, DT, { t: 0 }); s.space.move(b, DT, { t: 0 });
  assert.ok(b.y <= 10.2 + 0.001 && b.vy <= 0);
});

test('nothing is tunnelled through at 80 m/s in any direction', () => {
  const r = rng(11);
  const s = room((box) => {
    box(0, 0, 0, 63, 63, 63, makeCell(STONE, SHAPE.PANEL));
    box(2, 10, 2, 61, 61, 61, 0);
    for (const [x0, y0, z0, x1, y1, z1] of [[1, 9, 1, 62, 9, 62], [1, 62, 1, 62, 62, 62], [1, 9, 1, 1, 62, 62], [62, 9, 1, 62, 62, 62], [1, 9, 1, 62, 62, 1], [1, 9, 62, 62, 62, 62]]) box(x0, y0, z0, x1, y1, z1);
  }, false);
  s.c.set('thin', [{ c: [32, 30, 32], h: [20, 20, 0.02], yaw: 0.6 }]);
  const side = b => Math.sign((b.x - 32) * Math.sin(0.6) + (b.z - 32) * Math.cos(0.6));
  for (let n = 0; n < 300; n++) {
    const b = s.body(20 + r() * 6, 20 + r() * 20, 20 + r() * 6), a = r() * Math.PI * 2, up = r.range(-1, 1), k = Math.sqrt(1 - up * up);
    const before = side(b), hitsPanel = () => Math.abs((b.x - 32) * Math.cos(0.6) - (b.z - 32) * Math.sin(0.6)) < 19;
    for (let i = 0; i < 60; i++) {
      const inFront = side(b) === before;
      b.vx = Math.cos(a) * k * 80; b.vz = Math.sin(a) * k * 80; b.vy = up * 80; b.grounded = false;
      s.space.move(b, DT, { t: 0 });
      assert.ok(b.x > 2 && b.x < 62 && b.y > 9.99 && b.y < 62 && b.z > 2 && b.z < 62, `escaped to ${b.x} ${b.y} ${b.z}`);
      if (inFront && hitsPanel() && b.y < 49) assert.equal(side(b), before, 'went through the thin turned wall');
      assert.ok(free(s, b), 'stuck in a wall');
    }
  }
});

test('slides along a turned wall without losing the way', () => {
  const s = room();
  s.c.set('wall', [{ c: [30, 11, 30], h: [8, 2, 0.2], yaw: Math.PI / 6 }]);
  const b = s.body(28, 10, 27);
  walk(s, b, 0, 4, 2.5);
  const off = (b.x - 30) * Math.sin(Math.PI / 6) + (b.z - 30) * Math.cos(Math.PI / 6);
  assert.ok(off < 0, 'still on its side');
  assert.ok(b.x < 27.2, `was pushed along the wall, x ${b.x}`);
  assert.equal(b.stuck, false);
});

test('props: a turned crate can be climbed when low and is a wall when high', () => {
  const s = room();
  s.c.set('low', [{ c: [24, 10.4, 20.5], h: [1, 0.4, 1], yaw: 0.7 }]);
  s.c.set('high', [{ c: [24, 11, 40.5], h: [1, 1, 1], yaw: 0.7 }]);
  const a = s.body(20.5, 10, 20.5); let top = 0;
  walk(s, a, 4, 0, 1.6, {}, () => { top = Math.max(top, a.y); });
  near(top, 10.8, 0.01); near(a.y, 10, 0.003);
  const b = s.body(20.5, 10, 40.5); walk(s, b, 4, 0, 0.8); near(b.y, 10, 0.003); assert.ok(b.x < 23);
  s.c.remove('high'); walk(s, b, 4, 0, 1); assert.ok(b.x > 24, 'a removed prop is gone');
});

test('a small missing height at a ledge is forgiven, a large one is not', () => {
  const s = room(box => box(24, 10, 0, 40, 11, 63));
  const jump = v => { const b = s.body(22.5, 10, 20.5); walk(s, b, 0, 0, 0.1); b.vy = v; b.grounded = false; walk(s, b, 4, 0, 1.2); return b.y; };
  near(jump(Math.sqrt(2 * G * 1.8)), 12, 0.01); near(jump(Math.sqrt(2 * G * 1.4)), 10, 0.01);
});

test('edge: a crouching body never walks off, in any direction', () => {
  const s = room(box => box(20, 10, 20, 24, 13, 24));
  for (let k = 0; k < 16; k++) {
    const b = s.body(22.5, 14, 22.5), a = k / 16 * Math.PI * 2;
    walk(s, b, Math.cos(a) * 2.4, Math.sin(a) * 2.4, 4, { edge: true });
    near(b.y, 14, 0.003); assert.ok(b.grounded);
    assert.ok(b.x > 19.69 && b.x < 25.31 && b.z > 19.69 && b.z < 25.31);
  }
  const stairs = room((box) => { box(20, 10, 20, 24, 10, 24, makeCell(STONE, SHAPE.SLAB)); });
  const c = stairs.body(22.5, 10.5, 22.5); walk(stairs, c, 2.4, 0, 3, { edge: true }); near(c.y, 10, 0.003, 'half a block down is no edge');
});

test('falls off the edge of the world', () => {
  const s = room(), b = s.body(1, 10, 1);
  walk(s, b, -5, 0, 3); assert.ok(b.x < -10 && b.y < -20 && !b.grounded);
});

test('platforms carry: level, up and down, and turning', () => {
  const s = room();
  s.c.mover('lift', { h: [2, 0.25, 2] }, t => ({ x: 20 + 3 * Math.sin(t / 700), y: 14 + 2 * Math.sin(t / 900), z: 20 + 3 * Math.cos(t / 700) }));
  s.c.seek(0);
  const p = s.c.solids.get('lift').boxes[0], b = s.body(p.x + 0.5, p.y + 0.26, p.z - 0.4);
  walk(s, b, 0, 0, 0.1);
  const ox = b.x - p.x, oz = b.z - p.z;
  walk(s, b, 0, 0, 12, { from: 100 }, () => { assert.ok(b.grounded); near(b.x - p.x, ox, 0.02); near(b.z - p.z, oz, 0.02); near(b.y, p.y + p.hy, 0.003); });

  const turn = room();
  turn.c.mover('disc', { h: [3, 0.25, 3] }, t => ({ x: 30, y: 12, z: 30, yaw: t / 1000 }));
  turn.c.seek(0);
  const d = turn.body(32, 12.251, 30); let turned = 0;
  walk(turn, d, 0, 0, 0.2);
  const start = Math.atan2(-(d.z - 30), d.x - 30);
  walk(turn, d, 0, 0, 2, { from: 200 }, () => { turned += d.turned; near(Math.hypot(d.x - 30, d.z - 30), 2, 0.03); });
  near(turned, 2, 0.02); near(Math.atan2(-(d.z - 30), d.x - 30) - start, 2, 0.03);
});

test('jumping off a platform keeps its speed, stepping onto it takes it over', () => {
  const s = room();
  s.c.mover('train', { h: [6, 0.5, 2] }, t => ({ x: 15 + t / 100, y: 12, z: 20 }));
  s.c.seek(0);
  const b = s.body(15, 12.501, 20);
  walk(s, b, 0, 0, 0.5);
  near(b.baseX, 10, 0.01); b.leaveGround(); b.vy = 6;
  near(b.vx, 10, 0.05);
  const x = b.x, train = s.c.solids.get('train').boxes[0].x;
  for (let i = 0, t = 500; i < 40; i++) { t += 1000 / 60; b.vy -= G * DT; s.space.move(b, DT, { t }); if (b.grounded) break; }
  assert.ok(b.grounded && b.ride); near(b.x - x, s.c.solids.get('train').boxes[0].x - train, 0.05); near(b.vx, 0, 0.05);
});

test('platforms push people out of the way, and lift them', () => {
  const s = room();
  s.c.mover('piston', { h: [0.5, 1, 2] }, t => ({ x: 18 + Math.min(5, t / 1000 * 8), y: 11.02, z: 20 }));
  s.c.seek(0);
  const b = s.body(20, 10, 20);
  walk(s, b, 0, 0, 1.2, {}, () => assert.ok(free(s, b)));
  near(b.x, 23 + 0.5 + 0.3, 0.02);
  const up = room();
  up.c.mover('elevator', { h: [2, 0.1, 2] }, t => ({ x: 20, y: 10.05 + t / 1000 * 6, z: 20 }));
  const c = up.body(20, 10.2, 20);
  walk(up, c, 0, 0, 2); near(c.y, 10.05 + 0.1 + 12, 0.05); assert.ok(c.grounded);
});

test('a platform that jumps back to its start leaves the rider behind', () => {
  const s = room();
  s.c.mover('belt', { h: [2, 0.25, 2] }, t => ({ x: 20 + (t % 1000) / 100, y: 14, z: 20 }));
  s.c.seek(0);
  const b = s.body(20, 14.251, 20);
  walk(s, b, 0, 0, 1.2); assert.ok(b.x > 28, `stayed at ${b.x}`); assert.equal(b.ride, null);
});

test('somebody walled in is set free nearby', () => {
  const s = room(), b = s.body(20.5, 10, 20.5);
  walk(s, b, 0, 0, 0.1);
  s.w.set(20, 10, 20, STONE); walk(s, b, 0, 0, 0.3); assert.ok(free(s, b)); near(b.y, 11, 0.01);
  const deep = room(box => { box(10, 10, 10, 30, 30, 30); box(22, 12, 20, 22, 13, 20, 0); }), c = deep.body(20.5, 11, 20.5);
  deep.space.move(c, DT, { t: 0 });
  assert.ok(free(deep, c)); assert.deepEqual([Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)], [22, 12, 20]);
  const tall = room(box => box(10, 10, 10, 40, 40, 40)), d = tall.body(25.5, 25, 25.5);
  tall.space.move(d, DT, { t: 0 }); assert.ok(!d.stuck); assert.ok(free(tall, d)); near(d.y, 41, 0.01, 'on top of the rock');
  const tomb = room(box => box(10, 10, 10, 40, 60, 40)), e = tomb.body(25.5, 25, 25.5);
  tomb.space.move(e, DT, { t: 0 }); assert.ok(e.stuck, 'but not through any amount of it');
  // Squeezed by a platform under a thick roof is not walled in: nobody is thrown through the roof.
  const press = room(box => box(10, 12, 10, 40, 24, 40)), f = press.body(25.5, 10, 25.5);
  press.c.mover('lift', { h: [9, 0.5, 9] }, () => ({ x: 25.5, y: 10.6, z: 25.5 }));
  press.space.move(f, DT, { t: 0 }); assert.ok(f.y < 12, `thrown to ${f.y}`);
});

test('bouncy blocks, launch pads, conveyors and drafts', () => {
  const s = room(box => { box(10, 9, 10, 14, 9, 14, num('core:bouncy')); box(20, 9, 20, 24, 9, 24, 1023); box(30, 9, 30, 30, 9, 40, makeCell(num('core:conveyor'), 0, 0)); box(40, 9, 30, 50, 9, 30, makeCell(num('core:conveyor'), 0, 1)); });
  const b = s.body(12.5, 14, 12.5); let top = 0;
  walk(s, b, 0, 0, 1.6, {}, (_, i) => { if (i > 45) top = Math.max(top, b.y); });
  assert.ok(top > 13.3, `bounced to ${top}`);
  const sneaky = s.body(12.5, 14, 12.5); walk(s, sneaky, 0, 0, 1, { bounce: false }); near(sneaky.y, 10, 0.003);
  const p = s.body(22.5, 10.5, 22.5); top = 0; walk(s, p, 0, 0, 1, {}, () => { top = Math.max(top, p.y); }); near(top, 10 + 18 * 18 / 2 / G, 0.4);
  const c = s.body(30.5, 10, 30.5); walk(s, c, 0, 0, 1); near(c.z, 34.4, 0.15); near(c.x, 30.5, 0.01);
  const e = s.body(40.5, 10, 30.5); walk(s, e, 0, 0, 1); near(e.x, 44.4, 0.15, 'the arrow turns with the block');
  const out = {}; s.w.set(50, 10, 50, 1022); s.space.sense(s.body(50.5, 10, 50.5), out); near(out.z, 6);
});

test('sense finds water, ladders and heat', () => {
  const WATER = num('core:water'), RUNGS = num('core:rungs');
  const s = room((box, w) => {
    box(20, 7, 20, 26, 9, 26, WATER);
    for (let y = 10; y < 15; y++) w.set(40, y, 40, makeCell(RUNGS, SHAPE.PANEL, 0));
    w.set(50, 9, 50, num('core:hot-plate'));
  }), out = {};
  s.space.sense(s.body(23.5, 7.5, 23.5), out); near(out.level, 2.375); assert.equal(out.liquid, WATER);
  s.space.sense(s.body(23.5, 11, 23.5), out); assert.equal(out.level, 0);
  s.space.sense(s.body(40.5, 11, 39.65), out); assert.equal(out.climb, RUNGS); assert.deepEqual([out.climbX, out.climbZ], [0, 1]);
  s.space.sense(s.body(40.5, 11, 39), out); assert.equal(out.climb, 0);
  s.space.sense(s.body(50.5, 10.001, 50.5), out); assert.equal(out.hurt, 12);
  s.space.sense(s.body(52.5, 10.001, 50.5), out); assert.equal(out.hurt, 0);
});

test('rays meet boxes, turned boxes and movers, and tags come back', () => {
  const c = new Colliders();
  c.set('a', [{ c: [20, 5, 0], h: [1, 1, 1] }], { prop: 'a' });
  c.set('b', [{ c: [40, 5, 0], h: [1, 1, 1], yaw: Math.PI / 4 }], { prop: 'b' });
  c.mover('m', { h: [1, 1, 1] }, t => ({ x: -10, y: 5, z: t / 1000 }));
  const a = c.ray([0, 5, 0], [1, 0, 0], 100); near(a.t, 19, 1e-9); assert.equal(a.tag.prop, 'a'); assert.equal(a.nx, -1);
  const b = c.ray([0, 5, 0], [1, 0, 0], 100, rec => rec.id !== 'a'); near(b.t, 40 - Math.SQRT2, 1e-9); assert.equal(b.id, 'b');
  assert.equal(c.ray([0, 5, 0], [1, 0, 0], 10), null); assert.equal(c.ray([0, 8, 0], [1, 0, 0], 100), null);
  assert.equal(c.ray([0, 5, 0], [-1, 0, 0], 100).mover, true); c.seek(5000); assert.equal(c.ray([0, 5, 0], [-1, 0, 0], 100), null);
  near(c.ray([0, 5, 5], [-1, 0, 0], 100).t, 9, 1e-9);
  const down = c.ray([20, 50, 0], [0, -1, 0], 100); near(down.t, 44, 1e-9); assert.equal(down.ny, 1);
});

test('zones: the smallest decides, pushes add up', () => {
  const c = new Colliders(), out = {};
  c.zone('big', { c: [0, 0, 0], h: [50, 50, 50] }, { gravity: 10, push: [1, 0, 0], drag: 1 });
  c.zone('small', { c: [0, 0, 0], h: [5, 5, 5] }, { gravity: 0, mode: 'zero', push: [0, 2, 0] });
  c.zoneAt(1, 1, 1, out); assert.deepEqual([out.gravity, out.mode, out.drag, out.x, out.y], [0, 'zero', 1, 1, 2]);
  c.zoneAt(20, 1, 1, out); assert.deepEqual([out.gravity, out.mode, out.y], [10, null, 0]);
  c.remove('big'); c.zoneAt(20, 1, 1, out); assert.equal(out.gravity, null);
});

test('a townsperson strolls over uneven ground', () => {
  const r = rng(3), s = room((box, w) => { for (let x = 5; x < 60; x++) for (let z = 5; z < 60; z++) if (r.chance(0.25)) w.set(x, 10, z, makeCell(STONE, r.pick([0, 1, 2, 3, 6, 7]), r.int(0, 3))); });
  const b = s.body(8, 12, 8); let lowest = 99;
  for (let i = 0; i < 900; i++) { s.space.stroll(b, 2, 1.7, DT, { t: i * 1000 / 60 }); lowest = Math.min(lowest, b.y); assert.equal(b.stuck, false); }
  assert.ok(b.x > 30 && b.z > 26, `only got to ${b.x} ${b.z}`); assert.ok(lowest > 9.99);
});

test('random rough rides never end inside something', () => {
  const r = rng(77);
  const s = room((box, w, c) => {
    for (let i = 0; i < 2500; i++) w.set(r.int(2, 61), r.int(10, 24), r.int(2, 61), makeCell(STONE, r.int(0, 7), r.int(0, 3), r.int(0, 1)));
    for (let i = 0; i < 60; i++) c.set(`p${i}`, [{ c: [r.range(4, 60), r.range(10, 24), r.range(4, 60)], h: [r.range(0.1, 2), r.range(0.1, 1), r.range(0.1, 2)], yaw: r.range(-3, 3) }]);
  });
  let checked = 0;
  for (let n = 0; n < 60; n++) {
    const b = s.body(r.range(4, 60), 30, r.range(4, 60)); let vx = 0, vz = 0;
    for (let i = 0; i < 400; i++) {
      if (i % 40 === 0) { vx = r.range(-12, 12); vz = r.range(-12, 12); if (r.chance(0.5)) { b.vy = r.range(4, 30); b.grounded = false; } }
      b.vx = vx; b.vz = vz; b.vy -= G * DT;
      s.space.move(b, DT, { t: 0 });
      if (b.x < 1 || b.z < 1 || b.x > 63 || b.z > 63) break;
      assert.ok(free(s, b), `inside something at ${b.x} ${b.y} ${b.z}`); checked++;
    }
  }
  assert.ok(checked > 5000);
});
