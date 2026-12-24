// "Flashing light" switched off: lightning and rockets glow slowly and faintly, whether movement is reduced or not. And a battery that is moved takes its light along.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createCore } from '../client/core.js';
import { createLightning } from '../client/weather/lightning.js';
import { createRockets } from '../client/spectacle/rockets.js';
import { setupBattery } from '../client/spectacle/battery.js';
import { TELL } from '../shared/messages.js';
import { BATTERY } from '../shared/props.js';
import { HELP } from '../shared/help.js';
import { FUSE_MS, batteryShots, skyShots } from '../shared/shows.js';
import { nextStrike } from '../shared/storm.js';

/** Takes every call and every property, and does nothing. */
const any = () => { const it = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === Symbol.iterator ? () => [][Symbol.iterator]() : it), apply: () => it, construct: () => it, set: () => true }); return it; };

/** An app without a screen, with a clock that is moved by hand. */
function stage({ flashes, calm = false } = {}) {
  /** As in client/kernel/engine.js: whoever wants steady light gets a slow, faint glow. engine.test.js there looks at the real one. */
  const flash = (color, power, ms) => { const faint = calm || flashes === false; asked.push({ power, ms }); flashed.push({ power: power * (faint ? 0.15 : 1), ms: Math.max(ms, faint ? 1400 : 80) }); };
  const asked = [], flashed = [], lights = new Map(), bursts = [], heard = {}, bus = {}, props = new Map(), out = { asked, flashed, lights, bursts, heard, props, now: 1e9 };
  const app = {
    engine: { THREE, canvas: { height: 720 }, camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene(), onUpdate() {}, dispose() {}, flash, quality: { get: () => 1 }, uniforms: { uFogDensity: { value: 0 }, uNight: { value: 1 } } },
    ui: new Proxy({ root: { classList: { contains: c => c === 'calm' && calm } } }, { get: (o, key) => o[key] ?? any() }),
    settings: { get: key => (key === 'shell.flashes' ? flashes : undefined) },
    bus: { on(evt, fn) { (bus[evt] ??= []).push(fn); }, emit(evt, e) { for (const fn of bus[evt] ?? []) fn(e); } },
    net: { now: () => out.now, on: (id, fn) => { heard[id] = fn; } }, audio: { ready: false, define() {}, play() {} },
    fx: { define() {}, burst: (id, at) => bursts.push([id, [...at]]) }, props: { model() {}, get: id => props.get(id) },
    voxels: new Proxy({ emitter(id, at) { if (at) lights.set(id, at); else lights.delete(id); } }, { get: (o, key) => o[key] ?? any() }), store: { get: () => undefined }, log: { warn() {}, error() {} },
  };
  out.app = app;
  out.a = createCore(app);
  app.bus.emit('world:enter', {});
  return out;
}

const HOW = [['as it comes', {}, false], ['switched on', { flashes: true }, false], ['switched off', { flashes: false }, true]];

test('lightning: no bolt and only a slow, faint glow without flashing light, and the thunder stays', () => {
  for (const [name, how, steady] of HOW) {
    const s = stage(how), said = [], storm = createLightning(s.app, s.a);
    s.app.audio.play = id => said.push(id);
    const strike = nextStrike('w_1', s.now);
    storm.frame(0.016, 'w_1', true);
    s.now = strike.at + 5;
    storm.frame(0.016, 'w_1', true);
    assert.equal(s.flashed.length, 1, name);
    assert.equal(storm.mesh.visible, !steady, `${name}: the bolt`);
    if (steady) assert.ok(s.flashed[0].power <= 0.15 && s.flashed[0].ms >= 1400, `${name}: ${JSON.stringify(s.flashed[0])}`); else assert.ok(s.flashed[0].power > 0.2 && s.flashed[0].ms < 600, name);
    for (let i = 0; i < 100; i++) { s.now += 100; storm.frame(0.1, 'w_1', false); }
    assert.equal(said.length, 1, `${name}: the thunder`);
  }
});

test('the engine sees to it that a flash is faint, and nothing is made faint twice', () => {
  for (const [flashes, calm] of [[true, true], [false, true], [false, false], [true, false]]) {
    const s = stage({ flashes, calm });
    assert.equal(s.a.steady(), calm || !flashes);
    s.a.flash('#ffffff', 0.8, 520);
    assert.deepEqual(s.asked, [{ power: 0.8, ms: 520 }]);
  }
});

test('rockets: the light of a burst is slow and faint, and the stars do not glitter', () => {
  for (const [name, how, steady] of HOW) {
    for (const [where, shots, from] of [['out of a battery', batteryShots(7, 'shell', '#ff7a3d', 6, 0), [0, 1, 0]], ['in the sky', skyShots('fireworks', 7, '#ff7a3d'), null]]) {
      const s = stage(how), rockets = createRockets(s.app, s.a), mesh = s.app.engine.scene.getObjectByName('atmos-rockets');
      rockets.fire('a', shots, s.now, from);
      for (let i = 0; i < 200; i++) { s.now += 50; rockets.update(i / 20); }
      assert.ok(s.flashed.length > 0, `${name}, ${where}`);
      for (const f of s.flashed) assert.equal(f.ms >= 1400, steady, `${name}, ${where}: ${JSON.stringify(f)}`);
      if (steady) assert.ok(Math.max(...s.flashed.map(f => f.power)) <= 0.12, `${name}, ${where}`);
      assert.equal(mesh.material.uniforms.uCalm.value, steady ? 1 : 0, `${name}, ${where}`);
    }
  }
});

test('a battery that is moved while it burns takes light, fuse and rockets along', () => {
  for (const flashes of [true, false]) {
    const s = stage({ flashes }), moved = [], prop = { id: 'p_1', type: BATTERY, x: 10, y: 5, z: 10, yaw: 0, scale: 1, data: {} };
    let launch = null;
    const update = setupBattery(s.app, s.a, { fire: (id, shots, at, mouth, onLaunch) => { launch = onLaunch; }, move: (id, at) => moved.push(at), stop() {} });
    s.props.set(prop.id, prop);
    s.heard[TELL.rockets]({ prop: prop.id, at: s.now, seed: 3, shape: 'shell', color: '#ff7a3d', count: 6 });
    update();
    const [id] = s.lights.keys();
    assert.equal(s.lights.get(id)[0], 10);
    Object.assign(prop, { x: 40 });
    s.app.bus.emit('prop:update', { prop, patch: { x: 40, data: {} } });
    assert.equal(s.lights.get(id)[0], 40, 'the light');
    assert.equal(moved.at(-1)[0], 40, 'the rockets');
    s.bursts.length = 0;
    s.now += FUSE_MS / 2;
    update();
    assert.ok(Math.abs(s.bursts[0][1][0] - 40) < 2, 'the spark on the fuse');
    launch({}, 0);
    assert.deepEqual(s.bursts.slice(1).map(b => b[0]), flashes ? ['atmos:muzzle', 'atmos:muzzle-light'] : ['atmos:muzzle'], 'the flash at the mouth');
  }
});

test('the handbook names a setting that exists', () => {
  const body = HELP.find(p => p.id === 'atmos:weather').body, settings = fs.readFileSync(new URL('../../shell/client/comfort/colours.js', import.meta.url), 'utf8');
  assert.match(settings, /define\('shell\.flashes', \{\s*label: 'Flashing light', group: 'Comfort'/);
  assert.match(body, /switch off Flashing light in the settings under Comfort/);
  assert.doesNotMatch(body, /less motion/);
});
