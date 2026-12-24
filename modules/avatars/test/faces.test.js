// Portraits, names above heads and arrivals: the parts that need no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Shelf, fitAll, fitHead, takeNext } from '../client/faces/portraits.js';
import { spread, stepAt } from '../client/faces/plates.js';
import * as THREE from 'three';
import { createArrivals, createBudget, lengthOf, momentOf } from '../client/faces/arrivals.js';
import { rng } from '../../../shared/rng.js';

const T = Math.tan(22 * Math.PI / 360);
/** Where a point lands in the picture of a camera from fitAll or fitHead: -1 to 1 on both axes. */
function seen(points, { far, x, y }, lift) {
  const c = Math.cos(lift), s = Math.sin(lift), out = [];
  for (let i = 0; i < points.length; i += 3) {
    const u = points[i + 1] * c - points[i + 2] * s, f = points[i + 1] * s + points[i + 2] * c;
    out.push([(points[i] - x) / (far - f) / T, (u - y) / (far - f) / T]);
  }
  return out;
}
const cloud = (r, n, [x, y, z], [w, h, d]) => Array.from({ length: n * 3 }, (_, i) => [x, y, z][i % 3] + (r() * 2 - 1) * [w, h, d][i % 3]);

test('camera: whatever is shown fits, and one side always touches the edge', () => {
  const r = rng(4);
  for (let i = 0; i < 200; i++) {
    const points = cloud(r, 30, [r() - 0.5, r() * 2, r() - 0.5], [r() + 0.02, r() + 0.02, r() * 0.5]), lift = r() * 0.4, air = r() * 0.2;
    const at = seen(points, fitAll(points, lift, { air }), lift), most = Math.max(...at.flat().map(Math.abs));
    assert.ok(most <= 1 - air + 1e-6, `${most} is outside`);
    assert.ok(most > 1 - air - 1e-6, 'it could be larger');
  }
  assert.ok(fitAll([0, 1, 0], 0, { least: 0.5 }).far > 1, 'a tiny thing keeps its surroundings');
});

test('portraits: heads have one size, a tall or wide hat still fits and the chin stays in', () => {
  const r = rng(9), head = cloud(r, 60, [0, 1.58, 0], [0.22, 0.24, 0.22]), plain = fitHead(head, 1);
  for (const [w, top] of [[0.24, 1.9], [0.3, 2.1], [0.24, 2.3], [0.55, 1.95], [0.4, 2.6]]) {
    const points = [...head, 0, top, 0, w, 1.8, 0, -w, 1.8, 0], cam = fitHead(points, 1), at = seen(points, cam, 0);
    assert.ok(Math.max(...at.flat().map(Math.abs)) <= 1, `${w} ${top} is cut`);
    assert.ok(seen([0, 1.35, -0.1], cam, 0)[0][1] > -1, 'the chin is cut');
    if (top <= 1.9 && w < 0.3) assert.equal(cam.far, plain.far);
    assert.ok(cam.far >= plain.far && cam.far < plain.far * 1.75);
  }
  const small = fitHead(head.map(v => v * 0.86), 0.86);
  assert.ok(Math.abs(small.far / plain.far - 0.86) < 0.01, 'short people have the same head in the picture');
});

test('shelf: shares, keeps what is unfinished, forgets the oldest and lets failures be tried again', async () => {
  const shelf = new Shelf(3), slow = new Promise(() => {});
  assert.equal(shelf.put('slow', slow), slow);
  for (const k of ['a', 'b', 'c']) { shelf.put(k, Promise.resolve(k)); await null; }
  await new Promise(setImmediate);
  assert.equal(shelf.get('slow'), slow);
  assert.equal(shelf.get('a'), null, 'the oldest finished one went');
  assert.ok(shelf.get('b') && shelf.get('c'));
  shelf.get('b');
  shelf.put('d', Promise.resolve('d'));
  await new Promise(setImmediate);
  assert.equal(shelf.get('c'), null, 'what was asked for lately stays');
  assert.ok(shelf.get('b'));
  shelf.put('bad', Promise.reject(new Error('no'))).catch(() => {});
  await new Promise(setImmediate);
  assert.equal(shelf.get('bad'), null);
});

test('queue: the panel opened last is served first, in its own order', () => {
  const jobs = [[1, 'a'], [1, 'b'], [2, 'c'], [2, 'd'], [1, 'e']].map(([group, id]) => ({ group, id })), order = [];
  while (jobs.length) order.push(takeNext(jobs).id);
  assert.equal(order.join(''), 'cdabe');
});

test('names: two that can be read never cover each other', () => {
  const r = rng(17);
  let shown = 0, all = 0;
  for (let round = 0; round < 1500; round++) {
    const items = Array.from({ length: 24 }, () => ({ x: r() * 900, y: 300 + r() * 160, w: 40 + r() * 150, h: 20 + r() * 8, on: r() > 0.1, below: r() > 0.5 }));
    spread(items);
    assert.equal(items[0].up, 0);
    assert.equal(items[0].clear, 1);
    for (let i = 0; i < 24; i++) {
      const a = items[i];
      if (!a.on) continue;
      all++;
      if (a.clear > 0.02) shown++;
      for (let j = 0; j < i; j++) {
        const b = items[j];
        if (!b.on || a.clear <= 0.02 || b.clear <= 0.02) continue;
        const across = (a.w + b.w) / 2 - Math.abs(a.x - b.x), al = a.y - a.up, bl = b.y - b.up, up = Math.min(al, bl) - Math.max(al - a.h, bl - b.h);
        assert.ok(across < 1.01 || up < 0.02, `round ${round}: ${i} covers ${j} by ${across.toFixed(1)} x ${up.toFixed(1)}`);
      }
    }
  }
  assert.ok(shown > all * 0.3, 'enough of them are left');
});

test('names: coming closer sideways lifts a name without a jump', () => {
  let last = 0;
  for (let x = 400; x >= 200; x -= 0.5) {
    const items = [{ x: 200, y: 300, w: 80, h: 24, on: true, below: false }, { x, y: 296, w: 80, h: 24, on: true, below: false }];
    spread(items);
    assert.ok(Math.abs(items[1].up - last) < 1, `jumped at ${x}`);
    last = items[1].up;
  }
  assert.ok(last > 20);
});

test('names: the size of the writing does not flicker at a border', () => {
  assert.deepEqual([stepAt(2), stepAt(12), stepAt(20), stepAt(39)], [0, 1, 2, 3]);
  assert.equal(stepAt(9.3, 0), 0);
  assert.equal(stepAt(8.6, 1), 1);
  assert.equal(stepAt(10, 0), 1);
  assert.equal(stepAt(30, 0), 3);
});

test('arrivals: begin with nobody, end with the whole body, and the window is gone', () => {
  const at = (kind, t) => momentOf(kind, t, {});
  assert.equal(at('come', 0).body, 0);
  assert.equal(at('go', 0).body, 1);
  for (const [kind, body] of [['come', 1], ['go', 0], ['calm', 1], ['gone', 0]]) {
    const end = at(kind, lengthOf(kind));
    assert.equal(end.body, body, kind);
    assert.ok(end.tall * end.light < 0.001, `${kind} leaves a window`);
    for (let t = 0, was = at(kind, 0); t < lengthOf(kind); t += 0.01) {
      const m = at(kind, t);
      for (const k of ['tall', 'wide', 'light', 'body']) assert.ok(m[k] >= 0 && m[k] <= 1 && Math.abs(m[k] - was[k]) < 0.13, `${kind} ${k} at ${t}`);
      if (kind === 'calm' || kind === 'gone') assert.ok(m.tall === 1 && m.wide === 1, 'less movement means none');
      was = m;
    }
  }
});

test('arrivals: a rush is thinned out, and later there is room again', () => {
  const budget = createBudget(4, 0.6);
  assert.equal(Array.from({ length: 30 }, () => budget.take(10)).filter(Boolean).length, 4);
  assert.equal(budget.take(10.3), false);
  assert.equal(budget.take(10.7), true);
  assert.equal(Array.from({ length: 30 }, () => budget.take(60)).filter(Boolean).length, 4);
});

test('arrivals: our own begins when the curtain opens, not behind it, and not when a journey was refused', () => {
  const heard = {}, seen = [], me = { id: 'me', me: true, x: 0, y: 0, z: 0, color: '#ffffff', avatar: { appear: k => seen.push(k) } }, nothing = () => {};
  createArrivals({
    engine: { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), uniforms: { uFogDensity: { value: 0 } }, time: 100, onUpdate: nothing },
    bus: { on: (name, fn) => { heard[name] = fn; } }, net: { on: nothing }, fx: { define: nothing }, audio: { define: nothing }, camera: { mode: 'third' },
    ui: { root: { classList: { contains: () => false } } }, players: { get: id => (id === 'me' ? me : null) }, store: { get: () => ({ id: 'me' }) },
  });
  heard['world:enter']();
  assert.deepEqual(seen, [], 'nobody can see it yet');
  heard['world:shown']();
  assert.deepEqual(seen, [0], 'now the body is put together');
  heard['world:shown']();
  assert.deepEqual(seen, [0], 'the same world again');
});
