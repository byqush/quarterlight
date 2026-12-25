// Lights that keep still when "Flashing light" is off, the way between worlds that is ready before the first fall, and a record that survives the ceremony. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { setupCabinet } from '../client/wish/cabinet.js';
import { createSlot } from '../client/ignite/slot.js';
import { createChute } from '../client/ignite/chute.js';
import { createCeremony, liftOver } from '../client/ignite/ceremony.js';

/** Takes every call and every property, and does nothing. */
const any = () => { const it = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : it), apply: () => it, construct: () => it, set: () => true }); return it; };
const open = known => new Proxy(known, { get: (o, key) => (key in o ? o[key] : any()) });

/** The two settings, as core/index.js reads them. */
const HOW = [['as it comes', { calm: () => false, steady: () => false }, true], ['Flashing light off', { calm: () => false, steady: () => true }, false], ['less movement', { calm: () => true, steady: () => true }, false]];

test('the bulbs of the cabinet take turns, unless every light shall be steady', () => {
  for (const [name, c, blinks] of HOW) {
    let model = null;
    setupCabinet(open({ engine: { THREE }, ui: { root: { classList: { contains: () => c.calm() } } }, props: { model: (id, m) => { model = m; } }, player: { x: 999, y: 0, z: 0 } }), c, () => {});
    const mesh = () => ({ material: null }), s = { bulbs: [{ children: [mesh()] }, { children: [mesh()] }], on: 'on', off: 'off', beat: 0, table: { visible: true, rotation: { y: 0 } } }, seen = new Set();
    for (let t = 0; t < 5; t += 0.05) { model.update({ userData: { wish: s } }, { x: 0, y: 0, z: 0 }, 0.05, t); seen.add(s.beat); }
    assert.equal(seen.size, blinks ? 2 : 1, name);
  }
});

test('the lamps of a marquee run, unless every light shall be steady, dark or lit', () => {
  for (const [name, c, runs] of HOW) for (const lit of [true, false]) {
    let model = null;
    const world = { id: 'w_1', name: 'Den', ownerId: 'u_1' }, state = lit ? { 'worlds.lit': { by: 'u_1', name: 'Ann', at: 1 } } : {};
    createSlot(open({ engine: { THREE, camera: { position: { x: 0, y: 0, z: 5 } }, onUpdate() {} }, props: { model: (id, m) => { model = m; } }, bus: { on() {} }, store: { get: key => ({ world, state })[key] } }), c);
    const seen = new Set(), now = [], part = { visible: true }, bulbs = { set: (i, v) => { now[i] = v; } };
    const view = { userData: { bulbs, count: 42, names: [{ ...part, material: { color: new THREE.Color() } }, { ...part, material: { color: new THREE.Color() } }], screen: [part], shown: null } };
    for (let t = 0; t < 5; t += 0.05) { model.update(view, { id: 'p', x: 0, y: 0, z: 0, yaw: 0 }, 0.05, t); seen.add(now.join()); }
    assert.equal(seen.size > 1, runs, `${name}, ${lit ? 'lit' : 'dark'}: ${seen.size} pictures`);
  }
});

test('the way between worlds has its shader ordered before anybody falls', () => {
  const ordered = [], drawn = [];
  let pass = null;
  const material = { is: 'ordered' };
  createChute(open({ engine: { THREE, _screen: (...args) => { ordered.push(args); return material; }, pass: p => { pass = p; }, onUpdate() {} }, bus: { on() {}, once() {} }, travel: { transition() {} } }), HOW[0][1]);
  assert.equal(ordered.length, 1);
  assert.equal(pass.enabled(), false, 'it costs nothing while nobody falls');
  pass.render({ width: 16, height: 9, blend: m => drawn.push(m), material: () => assert.fail('a shader was built in the middle of the way') });
  assert.deepEqual(drawn, [material]);
});

test('a record somebody has put on only for themselves plays on after the ceremony', async () => {
  for (const [own, end, after] of [[true, 'net:lost', 'club:slow'], [false, 'net:lost', ''], [true, 'world:leave', '']]) {        // it ends with the world it was put on in
    const played = [], state = { id: 'club:slow', own }, ends = {};
    const music = { now: () => state, stop() { state.id = ''; state.own = true; }, play: id => played.push(id) };          // the object is reused, as in audio-music.js
    const app = open({
      engine: { THREE, onUpdate: () => () => {} }, audio: open({ music }), log: { warn() {}, error: (...a) => assert.fail(a.join(' ')) },
      player: { x: 0, y: 0, z: 2, yaw: 0, pitch: 0, hold() {} }, camera: { push: () => () => {} }, input: { device: 'mouse', capture: () => () => {} },
      ui: { h: () => ({ style: {} }), root: { classList: { add() {}, remove() {} } }, hud: () => ({ remove() {} }) }, bus: { on: (evt, fn) => { ends[evt] = fn; return () => {}; } },
    });
    const show = createCeremony(app, HOW[2][1], { point: () => [0, 0, 0], finish() {} }).run({ x: 0, y: 0, z: 0, yaw: 0 }, { name: 'Den', house: false });
    ends[end]();                                                // it ends at once
    assert.equal(await show, false);
    assert.deepEqual(played, [after]);
  }
});

test('the camera of the ceremony goes over what was built before the marquee, and only as high as it must', () => {
  const eyes = [[0.5, 1.8, 6]], seen = [[0, 1.4, 0.5], [-1.7, 3.3, 0.6]];
  /** A wall across the way, so high, 3 m before the marquee. */
  const wall = high => (a, b) => { const k = (3 - a[2]) / (b[2] - a[2]); return a[1] + (b[1] - a[1]) * k > high; };
  assert.equal(liftOver(eyes, seen, () => true), 0);
  const up = liftOver(eyes, seen, wall(3));
  assert.ok(up > 0 && seen.every(p => wall(3)(p, [0.5, 1.8 + up, 6])), `${up} m`);
  assert.ok(liftOver(eyes, seen, wall(2)) < up);
  assert.equal(liftOver(eyes, seen, () => false), 0, 'in a cave there is no better place');
});
