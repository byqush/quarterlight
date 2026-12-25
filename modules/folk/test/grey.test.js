// The grey around a hood: it costs nothing while no hood is in the picture, spreads, leaves with a wave or, for whoever wants it calm, without one.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAsh } from '../client/grey/ash.js';

function street({ calm = false, flashes = true } = {}) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 900), heard = [], hush = [];
  let pass = null, update = null, uniforms = null;
  camera.position.set(0, 3, 20); camera.lookAt(0, 3, 0);
  const engine = {
    THREE, camera, _screen: u => { uniforms = u; return {}; }, pass: p => { pass = p; }, onUpdate: fn => { update = fn; },
    env: { override: id => { hush.push(id); return () => hush.push('over'); } },
  };
  const app = { engine, player: { x: 0, z: 4 }, audio: { define() {}, play: id => heard.push(id), music: { intensity() {} } } };
  const ash = createAsh({ app, calm: () => calm, flashes: () => flashes });
  const wait = s => { for (let t = 0; t < s; t += 0.05) update(0.05); };
  const draw = () => { if (pass.enabled()) pass.render({ apply() {} }); return pass.enabled(); };
  return { ash, camera, heard, hush, wait, draw, spot: () => uniforms.uSpot.value[0], turn: () => uniforms.uTurn.value[0] };
}

test('without a hood in the picture nothing is drawn', () => {
  const s = street();
  s.wait(0.2);
  assert.equal(s.draw(), false);
  s.ash.hood('a', [0, 0, 0], false); s.wait(0.2);
  assert.equal(s.draw(), true);
  s.camera.lookAt(0, 3, 80); s.wait(0.2);
  assert.equal(s.draw(), false, 'it is behind us');
});

test('the ash creeps outwards, takes the sound with it, and the colour comes back in under a second and a half', () => {
  const s = street();
  s.ash.hood('a', [0, 0, 0], true); s.wait(0.5); s.draw();
  const early = s.spot().w;
  s.wait(4); s.draw();
  assert.ok(early < 8 && s.spot().w > 13.9, `${early} ${s.spot().w}`);
  assert.deepEqual(s.hush, ['folk.hush']);
  s.ash.drop('a', true); s.wait(0.6); s.draw();
  assert.ok(s.turn().y > 5 && s.turn().z > 0, 'a wave is on its way');
  s.wait(0.8);
  assert.equal(s.ash.state().all, 0);
  assert.equal(s.draw(), false);
  s.wait(0.5);
  assert.deepEqual(s.hush, ['folk.hush', 'over']);
  assert.deepEqual(s.heard, ['folk:colour']);
});

test('less movement, or no flashing light: the ash fades and no wave runs', () => {
  for (const wish of [{ calm: true }, { flashes: false }]) {
    const s = street(wish);
    s.ash.hood('a', [0, 0, 0], false); s.wait(0.1);
    s.ash.drop('a', true); s.wait(0.7); s.draw();
    assert.equal(s.turn().y, -1);
    assert.equal(s.turn().z, 0);
    assert.ok(s.turn().x > 0.2 && s.turn().x < 0.9);
    s.wait(1);
    assert.equal(s.ash.state().all, 0);
  }
});
