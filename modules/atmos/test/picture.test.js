// The picture: how bright a day may get, how the haze ends, and what is drawn into the shadow map when.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createEnv, heldSun, holdSky, holdGround, holdFog, liftNight } from '../../../client/kernel/engine-env.js';
import { QLMaterial, createLit } from '../../../client/kernel/engine-material.js';
import { createShadow } from '../../../client/kernel/engine-shadow.js';
import { setupContact, spot, untilEdge } from '../client/contact/index.js';
import { LEVELS } from '../../../client/kernel/engine-quality.js';
import { createLoop } from '../../../client/kernel/engine-loop.js';
import { createFall } from '../client/weather/fall.js';
import { SKIES } from '../shared/skies.js';

const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
function look(env) {
  const e = createEnv({ now: () => 0, still: true }), out = {};
  e.world(env, true);
  e.update(0.01, out);
  return out;
}

test('dusk is left exactly as it was, and a bright day is held back', () => {
  const dusk = look({ time: 18.6 });
  assert.ok(Math.abs(dusk.light - dusk.sunPower) < 1e-9, 'the sun of the city keeps its power');
  for (const [hold, c] of [[holdSky, [...dusk.up]], [holdGround, [...dusk.down]]]) { const before = [...c]; hold(c); assert.deepEqual(c, before); }
  for (let time = 7; time <= 18; time += 0.5) {
    const l = look({ time }), floor = lum(l.sun) * l.light * l.sunDir[1] + lum(l.up);
    assert.ok(floor < 1.9, `white ground at ${time} reaches ${floor.toFixed(2)}`);
    assert.ok(floor > 0.6, `it is still day at ${time}: ${floor.toFixed(2)}`);
    assert.ok(lum(l.sun) * l.light > 2.5 * (lum(l.up) + lum(l.down)) / 2, `a figure has a lit and a shaded side at ${time}`);
  }
});

test('more sun is always more light, also where it is held back', () => {
  const dir = [0.6, 0.7, 0.39];
  let last = 0;
  for (let p = 0.1; p < 14; p += 0.1) { const v = heldSun(p, [1, 0.95, 0.85], dir); assert.ok(v > last, `at ${p}`); last = v; }
});

const floorOf = l => lum(l.up) + lum(l.sun) * l.light * l.sunDir[1];

test('no sky is so dark that the ground, the walls and the haze behind them are gone', () => {
  const black = { ambient: 0, sunPower: 0, zenith: '#000000', horizon: '#000000', ground: '#000000', fog: '#000000' };
  for (let time = 0; time < 24; time += 0.5) {
    const l = look({ time, ...black });
    assert.ok(floorOf(l) >= 0.129, `ground at ${time}: ${floorOf(l).toFixed(3)}`);
    assert.ok(lum(l.down) >= 0.0149 && lum(l.fog) >= 0.0079, `walls and haze at ${time}`);
  }
  for (const s of SKIES) assert.ok(floorOf(look(s.env)) >= 0.13, s.title);
  assert.ok(floorOf(look({ time: 0.5, ambient: 0.3 })) < floorOf(look({ time: 0.5, ambient: 0.6 })), 'darker stays darker');
});

test('the dusk of the city gets none of that: not from the night, not from the bright day', () => {
  const l = look({ time: 18.6, fogDensity: 0.0032, stars: 0.8, clouds: 0.4 }), up = [...l.up], down = [...l.down], fog = [...l.fog];
  liftNight(l.up, l.down, l.fog, lum(l.sun) * l.light * l.sunDir[1]); holdFog(l.fog);
  assert.deepEqual([l.up, l.down, l.fog], [up, down, fog]);
  assert.equal(l.pale, 0);
  assert.equal(look({ time: 12.6 }).pale, 1);
});

test('the lamps behind windows go on one by one in the evening, are out by day, and a storm at noon lights them again', () => {
  const day = env => look(env).day;
  assert.equal(day({ time: 18.6, fogDensity: 0.0032, stars: 0.8, clouds: 0.4 }), 0, 'the city keeps every light it has');
  for (const time of [19, 20.6, 23, 0.5, 3, 5]) assert.equal(day({ time }), 0, `all are on at ${time}`);
  for (const time of [7.6, 10, 12.3, 15, 16.8]) assert.ok(day({ time }) > 0.98, `all are out at ${time}`);
  let last = 1, between = 0;
  for (let time = 16.8; time < 18.65; time += 0.05) { const d = day({ time }); assert.ok(d <= last, `one goes out again at ${time.toFixed(2)}`); if (d > 0 && d < 1) between++; last = d; }
  assert.ok(between >= 20, `${between * 3} minutes from the first lamp to the last`);
  assert.ok(day({ time: 12.3, weather: 'storm' }) < 0.3);
});

test('a pale land has a horizon: its haze is darker than the sky above it', () => {
  const l = look({ time: 7.4, zenith: '#b9c6e6', horizon: '#ffe3d2', ground: '#d9d5df', sun: '#ffdcb8', sunPower: 0.8, ambient: 0.5, fog: '#e9dce2', fogDensity: 0.008 });
  assert.ok(lum(l.fog) < 0.75 * lum(l.horizon), `${lum(l.fog).toFixed(2)} under ${lum(l.horizon).toFixed(2)}`);
});

test('what falls asks nobody for the light of the lamps: the graphics card reads it where the ground reads it', () => {
  const uniform = { value: new THREE.Vector3() }, lamps = { uVolRgb: { value: null }, uVolSd: { value: null }, uVolSize: uniform }, camera = new THREE.PerspectiveCamera();
  const uniforms = { uWind: { value: new THREE.Vector2(1, 0) }, uPale: { value: 0 }, uSkyLight: uniform, uGroundLight: uniform, uFogColor: uniform, uFogSun: uniform, uSunDir: uniform, uSunColor: uniform, uFogDensity: { value: 0 } };
  const app = { engine: { THREE, uniforms, camera, quality: { get: () => 1 } }, voxels: { lightUniforms: lamps, light() { throw new Error('asked'); } } };
  const fall = createFall(app, { columns: { GLSL: '', uniforms: {} } }, 'rain');
  for (let i = 0; i < 5; i++) fall.frame(0.016, i * 0.016, { amount: 1, rough: 0, pixel: 0.001, floor: 0 });
  assert.equal(fall.mesh.material.uniforms.uVolRgb, lamps.uVolRgb, 'shared by reference, so it follows into the next world');
  assert.equal(fall.mesh.material.uniforms.uPale, uniforms.uPale);
  assert.ok(fall.mesh.geometry.instanceCount > 1000);
});

test('the loop charges every handler its own time and asks the clock once for each', () => {
  let t = 0, asked = 0, who = 'a';
  const loop = createLoop({ owner: () => who, report() {}, now: () => { asked++; return t; } });
  loop.onUpdate(() => { t += 2; }); who = 'b'; loop.onUpdate(() => { t += 5; });
  for (let i = 0; i < 30; i++) { t += 100; loop.frame(0.001, i); }                 // what happens between two pictures belongs to nobody
  assert.deepEqual(loop.costs(), [{ id: 'b', ms: 5 }, { id: 'a', ms: 2 }]);
  assert.equal(asked, 30 * 3);
});

test('every level says how far the world can be seen', () => {
  for (const l of LEVELS) assert.ok(l.far >= l.view);
});

// ── the shadow map, with a renderer that only writes down what it was asked for ──
function stage() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.1, 1400), log = [];
  const uniforms = {
    uSunDir: { value: new THREE.Vector3(-0.6, 0.6, -0.5).normalize() }, uSunColor: { value: new THREE.Color(1, 1, 1) }, uSkyLight: { value: new THREE.Color() }, uGroundLight: { value: new THREE.Color() },
    uShadowMap: { value: null }, uShadowMatrix: { value: null }, uShadowParams: { value: new THREE.Vector4() },
  };
  let cleared = false, time = 0;
  const renderer = {
    clear() { cleared = true; },
    copyTextureToTexture() { log.push('copy'); },
    shadowMap: {
      render([light], root) {
        light.shadow.map ??= { depthTexture: { dispose() {} }, dispose() {} };
        cleared = false;
        renderer.clear();
        log.push(`${cleared ? 'fresh' : 'add'}:${root.children.map(o => o.name).sort().join(',')}`);
      },
    },
  };
  const inner = renderer.shadowMap.render, shadow = createShadow({ renderer, scene, uniforms, clock: () => time });
  shadow.setup(1536, 60, 1);
  camera.position.set(0, 1.7, 0);
  /** Draws so many pictures, a tenth of a second apart, and returns what went into the maps. */
  function draw(n = 1) {
    log.length = 0;
    for (let i = 0; i < n; i++) {
      time += 0.1;
      camera.updateMatrixWorld();
      shadow.update(camera, 1);
      scene.updateMatrixWorld();
      renderer.shadowMap.render([scene.getObjectByName('sun')], scene, camera);
    }
    return [...log];
  }
  const add = (name, x, y, z, size = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size)); m.name = name; m.castShadow = true; m.position.set(x, y, z); scene.add(m); return m; };
  return { scene, camera, shadow, uniforms, draw, add, renderer, inner };
}

test('what stands still is drawn once, what moves every time', () => {
  const s = stage(), walker = s.add('walker', 2, 1, -6);
  s.add('wall', 0, 1, -8);
  const first = s.draw(8);
  assert.ok(first.some(l => l.startsWith('add:') && l.includes('wall')), 'everybody has a shadow from the first picture on');
  s.draw(40);
  assert.deepEqual(s.draw(5), [], 'nothing moves, nothing is drawn');
  walker.position.x += 0.1;
  assert.deepEqual(s.draw(1), ['fresh:wall', 'copy', 'add:walker']);
  assert.deepEqual(s.draw(1), ['copy', 'add:walker'], 'the wall is not drawn a second time');
  assert.equal(s.uniforms.uShadowParams.value.x, 1);
});

test('whoever has bones is drawn every time, even when he stands still', () => {
  const s = stage(), figure = s.add('figure', 0, 1, -5);
  figure.customDepthMaterial = new THREE.MeshDepthMaterial();
  s.draw(60);
  assert.deepEqual(s.draw(2), ['copy', 'add:figure', 'copy', 'add:figure']);
});

test('taken away means gone at once, and something new is there at once', () => {
  const s = stage(), crate = s.add('crate', 0, 1, -6);
  s.add('wall', 3, 1, -8);
  s.draw(60);
  s.scene.remove(crate);
  assert.deepEqual(s.draw(1), ['fresh:wall']);
  s.add('lamp', 1, 1, -5);
  assert.deepEqual(s.draw(1), ['copy', 'add:lamp']);
  assert.ok(s.draw(6).includes('add:lamp'));
  assert.deepEqual(s.draw(3), [], 'after a moment it rests');
});

test('the map follows the viewer in steps', () => {
  const s = stage();
  s.add('wall', 0, 1, -20);
  s.draw(60);
  let whole = 0;
  for (let i = 0; i < 100; i++) { s.camera.position.z -= 0.3; whole += s.draw(1).filter(l => l.startsWith('fresh')).length; }       // 30 metres
  assert.ok(whole >= 2 && whole <= 5, `${whole} times for 30 metres`);
});

test('small things far away throw no shadow', () => {
  const s = stage();
  s.add('near', 0, 1, -4, 0.3); s.add('far', 0, 1, -70, 0.3); s.add('beyond', 200, 1, 0, 2);
  s.draw(60);
  s.shadow.touch();
  assert.deepEqual(s.draw(1), ['fresh:near']);
});

test('props that leave the buffer because nobody looks at them keep their shadow, those that were taken lose it', () => {
  const s = stage(), crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), undefined, 3), m = new THREE.Matrix4();
  crowd.name = 'props'; crowd.castShadow = true; crowd.frustumCulled = false;
  const fill = (...at) => { at.forEach(([x, z], i) => crowd.setMatrixAt(i, m.makeTranslation(x, 1, z))); crowd.count = at.length; crowd.instanceMatrix.needsUpdate = true; };
  fill([0, -10], [0, 32]);                       // one before the viewer, one 32 metres behind him
  s.scene.add(crowd);
  s.draw(60);
  fill([0, -10]);
  assert.deepEqual(s.draw(3), [], 'behind the viewer: it stays');
  fill([0, 32], [0, -10], [6, -10]);
  assert.deepEqual(s.draw(1), ['add:props'], 'a new one is added');
  s.draw(60);
  fill([0, 32], [6, -10]);
  assert.equal(s.draw(1)[0].startsWith('fresh'), true, 'before his eyes: it is gone');
});

test('three.js draws other scenes and lights as ever', () => {
  const s = stage(), other = new THREE.Scene(), light = new THREE.DirectionalLight();
  s.draw(1);
  assert.doesNotThrow(() => s.renderer.shadowMap.render([light], other, s.camera));
  assert.ok(light.shadow.map);
});

test('shadows come back after the graphics card was lost, for which three.js makes a new shadow map', () => {
  const s = stage();
  s.add('wall', 0, 1, -8);
  s.draw(60);
  s.renderer.shadowMap = { render: s.inner };
  s.shadow.touch(true);
  assert.deepEqual(s.draw(1), ['fresh:wall']);
  assert.equal(s.renderer.shadowMap.enabled, true);
});

test('a person who leaves the picture never leaves a shadow behind', () => {
  const s = stage(), child = s.add('hat', 0, 1, -5), group = new THREE.Group();
  group.add(child);
  s.scene.add(group);
  s.draw(60);
  group.visible = false;
  assert.deepEqual(s.draw(1), ['fresh:']);
});

// ── the spots under the feet ──
function floorStage() {
  const people = [], handlers = {}, scene = [], photo = { hidesMe: false };
  let run = null, looks = 0, inWorld = true;
  const app = {
    engine: { THREE, camera: { position: new THREE.Vector3(0, 2, 5) }, uniforms: { uFogDensity: { value: 0.004 } }, onUpdate(fn) { run = fn; } },
    voxels: { world: {} }, bus: { on(name, fn) { handlers[name] = fn; } }, players: { all: () => people },
    // A floor at height 1 that ends at x = 1.
    physics: { ray([x, y], d, max) { looks++; return x < 1 && y >= 1 && y - 1 <= max ? { t: y - 1, point: [x, 1, 0], normal: [0, 1, 0], kind: 'block' } : null; } },
  };
  const contact = setupContact(app, { add: o => scene.push(o), inWorld: () => inWorld, parts: { photo } });
  let t = 0;
  return {
    people, contact, handlers, photo, mesh: () => scene[0], scene, tick: () => run(0.016, t += 0.016), leave() { inWorld = false; }, looks: () => looks,
    person(id, x, y, z, more = {}) { const p = { id, me: false, mode: 'walk', avatar: { height: 1.83, object: { visible: true, position: new THREE.Vector3(x, y, z) } }, ...more }; people.push(p); return p; },
  };
}

test('one draw call for the spots of everybody who has a floor below him', () => {
  const s = floorStage();
  s.person('a', 0.2, 1, 0); s.person('b', -3, 1.5, 0);
  s.person('high', -2, 9, 0); s.person('beyond', 4, 1, 0); s.person('swims', -1, 1, 0, { mode: 'swim' }); s.person('far', 0, 1, -200);
  s.person('hidden', -4, 1, 0).avatar.object.visible = false;
  s.tick();
  assert.equal(s.scene.length, 1);
  assert.equal(s.contact.count, 2);
  const { aFloor, aAt } = s.mesh().geometry.attributes;
  assert.ok(aFloor.array[3] > aFloor.array[7], 'whoever jumps has a fainter spot');
  assert.equal(aAt.array[1], 1, 'it lies on the floor, not at the feet');
  s.leave(); s.tick();
  assert.equal(s.contact.count, 0);
});

test('my own spot stays while I look through my own eyes, and goes when I take myself out of a picture', () => {
  const s = floorStage();
  s.person('me', 0.2, 1, 0, { me: true }).avatar.object.visible = false;
  s.tick();
  assert.equal(s.contact.count, 1);
  s.photo.hidesMe = true; s.tick();
  assert.equal(s.contact.count, 0);
});

test('a spot ends where the floor ends, and somebody who stands still costs next to nothing', () => {
  const s = floorStage();
  s.person('edge', 0.8, 1, 0);
  s.tick();
  const sides = s.mesh().geometry.attributes.aSides.array;
  assert.ok(Math.abs(sides[0] - 0.2) < 1e-6, 'the edge is 20 cm away');
  assert.equal(sides[1], 9);
  const before = s.looks();
  for (let i = 0; i < 10; i++) s.tick();
  assert.equal(s.looks(), before, 'no ray while nobody moves');
});

test('the spot fades with the height and never beyond nothing', () => {
  let last = 1;
  for (let h = 0; h < 4; h += 0.1) { const { dark } = spot(h); assert.ok(dark <= last && dark >= 0); last = dark; }
  assert.equal(last, 0);
  assert.ok(Math.abs(untilEdge(-0.25, 1) - 0.25) < 1e-9 && Math.abs(untilEdge(-0.25, -1) - 0.75) < 1e-9);
});

// ── the light an object stands in ──
test('a material goes to the graphics card again only when the next object really stands in another light', () => {
  const shared = { uTime: { value: 0 } }, scene = new THREE.Scene(), other = new THREE.Scene(), geometry = new THREE.BoxGeometry();
  const one = new QLMaterial(shared, { color: '#fff' }), two = new QLMaterial(shared, { color: '#fff' });
  const lit = createLit({ scene, clock: () => 1, sample: x => (x < 5 ? [0.2, 0.2, 0.2, 1] : [0.9, 0.5, 0.1, 0.4]) });
  const at = (x, material) => { const m = new THREE.Mesh(geometry, material); m.position.x = x; m.updateMatrixWorld(); scene.add(m); (lit.lit ?? lit)(m); return m; };
  const draw = (mesh, into = scene) => {
    const { material } = mesh;
    material.uniformsNeedUpdate = false;
    mesh.onBeforeRender(null, into, null, geometry, material, null);
    material.onBeforeRender(null, into, null, geometry, mesh, null);
    return material.uniformsNeedUpdate;
  };
  const near = at(1, one), beside = at(2, one), far = at(9, one), stranger = at(9, two);
  assert.equal(draw(near), false, 'the first of a material is sent anyway');
  assert.equal(draw(beside), false, 'the same light');
  assert.equal(draw(far), true, 'another light');
  assert.ok(Math.abs(one.uniforms.uLight.value.x - 0.9) < 1e-6);
  assert.equal(draw(stranger), false, 'another material is sent anyway');
  assert.equal(draw(far, other), false);
  assert.deepEqual(one.uniforms.uLight.value.toArray(), [0, 0, 0, 1], 'in a portrait there are no lamps');
});
