import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FLAGS } from '../shared/constants.js';
import { createAvatars } from '../client/kernel/avatars.js';
import { PARTS, HEIGHT, normalizeRecipe, randomRecipe } from '../client/kernel/avatars-recipe.js';
import { sculpt, MAX_TRIANGLES } from '../client/kernel/avatars-figure.js';
import { Animator } from '../client/kernel/avatars-motion.js';
import { EMOTES, emoteOf } from '../client/kernel/avatars-emotes.js';
import { ARM, B, BONES, LEG, POSE, carry, makeRig, reach, skeleton, solve, toQuats } from '../client/kernel/avatars-rig.js';

const COLOR = /^#[0-9a-f]{6}$/, WORN = ['top', 'bottom', 'shoes', 'outer', 'hat', 'glasses', 'back'];
const still = { mode: 'walk', speed: 0, vy: 0, flags: FLAGS.GROUND, yaw: 0, pitch: 0 };

function checkRecipe(r) {
  assert.ok(PARTS.kind.some(o => o.id === r.kind) && PARTS.build.some(o => o.id === r.build));
  assert.ok(r.height >= HEIGHT[0] && r.height <= HEIGHT[1]);
  assert.match(r.skin, COLOR); assert.match(r.face.eyeColor, COLOR); assert.match(r.hair.color, COLOR);
  assert.ok(PARTS.hair.some(o => o.id === r.hair.style));
  for (const part of ['eyes', 'brows', 'mouth', 'marks', 'beard']) assert.ok(PARTS[part].some(o => o.id === r.face[part]), part);
  for (const part of WORN) { assert.ok(PARTS[part].some(o => o.id === r[part].style), part); assert.match(r[part].color, COLOR); assert.match(r[part].color2, COLOR); }
}

function checkMesh(m, label) {
  const a = m.arrays(), n = a.position.length / 3;
  assert.ok(m.triangles <= MAX_TRIANGLES, `${label}: ${m.triangles} triangles`);
  assert.ok(a.position.every(Number.isFinite), `${label}: a point is not a number`);
  assert.ok(n < 65536 && a.index.every(i => i < n), `${label}: an index points nowhere`);
  for (let i = 0; i < n; i++) {
    assert.ok(a.skin[i * 4] < BONES && a.skin[i * 4 + 1] < BONES, `${label}: unknown bone`);
    assert.ok(Math.hypot(a.normal[i * 4], a.normal[i * 4 + 1], a.normal[i * 4 + 2]) > 100, `${label}: vertex ${i} has no normal`);
  }
}

test('recipes: anything goes in, a complete figure comes out', () => {
  const junk = [undefined, null, 5, 'x', [], {}, { kind: 'dragon', height: 90, skin: 'red', face: 7, hair: { style: '__proto__', color: 3 }, top: null, hat: { style: 'constructor' } }, { height: NaN, build: {}, back: { style: ['pack'] } }];
  for (const j of junk) checkRecipe(normalizeRecipe(j));
  const r = randomRecipe(9);
  assert.deepEqual(normalizeRecipe(JSON.parse(JSON.stringify(r))), r);
  assert.equal(normalizeRecipe({ hair: { style: 'afro' }, wings: 4 }).hair.style, 'afro');
  assert.ok(!('wings' in normalizeRecipe({ wings: 4 })));
  assert.ok(PARTS.hair.length >= 13, 'at least twelve hair styles besides none');
});

test('recipes: random is steady for a seed and varied across seeds', () => {
  assert.deepEqual(randomRecipe('mira'), randomRecipe('mira'));
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const r = randomRecipe(i); checkRecipe(r); seen.add(JSON.stringify(r)); }
  assert.equal(seen.size, 200);
});

test('figures: every choice and many mixtures stay in the budget and are sound', () => {
  for (const kind of PARTS.kind) checkMesh(sculpt({ kind: kind.id }).mesh, kind.id);
  for (const part of ['hair', ...WORN]) for (const o of PARTS[part]) checkMesh(sculpt({ [part]: { style: o.id } }).mesh, `${part} ${o.id}`);
  for (const o of PARTS.hair) for (const h of PARTS.hat) checkMesh(sculpt({ hair: { style: o.id }, hat: { style: h.id }, build: 'strong' }).mesh, `${o.id} under ${h.id}`);
  for (let i = 0; i < 120; i++) checkMesh(sculpt(randomRecipe(i)).mesh, `random ${i}`);
  checkMesh(sculpt({ hair: { style: 'curls' }, face: { beard: 'full' }, top: { style: 'hoodie' }, bottom: { style: 'dungarees' }, shoes: { style: 'boots' }, outer: { style: 'coat' }, hat: { style: 'phones' }, glasses: { style: 'stars' }, back: { style: 'jets' } }).mesh, 'everything at once');
});

test('figures: stand on the ground and are about as tall as they say', () => {
  for (const kind of PARTS.kind) for (const build of PARTS.build) {
    const f = sculpt({ kind: kind.id, build: build.id, height: 1 }), p = f.mesh.arrays().position;
    let low = 9, high = 0;
    for (let i = 1; i < p.length; i += 3) { low = Math.min(low, p[i]); high = Math.max(high, p[i]); }
    assert.ok(Math.abs(low) < 0.012, `${kind.id} ${build.id} starts at ${low}`);
    assert.ok(high > 1.7 && high < f.height + 0.12, `${kind.id} ${build.id}: ${high} against ${f.height}`);
  }
});

test('rig: limbs reach the points they are sent to', () => {
  const pivots = skeleton(), rig = makeRig(pivots), pose = new Float32Array(POSE), q = new Float32Array(BONES * 4), out = [0, 0, 0];
  for (const [root, end, lengths, sign] of [[B.armR, B.handR, ARM, 1], [B.legL, B.footL, LEG, -1]]) {
    for (const [x, y, z] of [[0.05, -0.3, -0.1], [-0.1, -0.2, -0.25], [0.2, 0.1, -0.2], [0, -0.35, 0.12]]) {
      pose.fill(0);
      reach(pose, root, lengths, sign, x, y, z, 0.3, -0.2, sign);
      solve(rig, toQuats(pose, q), 0, 0, 0, 0, 1);
      carry(rig, end, pivots[end * 3], pivots[end * 3 + 1], pivots[end * 3 + 2], out);
      const want = [pivots[root * 3] + x, pivots[root * 3 + 1] + y, pivots[root * 3 + 2] + z];
      assert.ok(Math.hypot(out[0] - want[0], out[1] - want[1], out[2] - want[2]) < 0.012, `missed by ${out.map((v, i) => (v - want[i]).toFixed(3))}`);
    }
  }
});

/** Plays a scene at 60 steps a second and calls each(animator, time) after every one. */
function play(seconds, script, each, dt = 1 / 60) {
  const m = { ...still }, a = new Animator(skeleton(), { seed: 0.3, clock: () => time * 1000 });
  let x = 0, z = 0, time = 0;
  for (; time < seconds; time += dt) {
    script(a, m, time);
    x -= Math.sin(m.way ?? m.yaw) * m.speed * dt; z -= Math.cos(m.way ?? m.yaw) * m.speed * dt;
    a.update(dt, m, x, z, 1);
    each(a, time, x, z);
  }
  return a;
}

test('motion: planted feet do not slide, whatever the speed and direction', () => {
  for (const [speed, way] of [[1.2, 0], [2.4, 0], [5.2, 0], [8.6, 0], [2.4, Math.PI], [2.4, Math.PI / 2], [5.2, 0.8]]) {
    let last = null, slide = [], low = 1;
    play(4, (a, m) => { m.speed = speed; m.way = way; }, (a, t, x, z) => {
      const p = carry(a.rig, B.footR, a.rig.pivots[B.footR * 3], 0, -0.115, [0, 0, 0]);
      const now = [p[0] + x, p[1], p[2] + z];
      if (t > 1) low = Math.min(low, p[1]);
      if (t > 1 && last && now[1] < 0.006 && last[1] < 0.006) slide.push(Math.hypot(now[0] - last[0], now[2] - last[2]) * 60);
      last = now;
    });
    slide = slide.sort((p, q) => p - q);
    assert.ok(slide.length > 15, `${speed} m/s: the foot hardly touches the ground`);
    assert.ok(slide[slide.length >> 1] < 0.4, `${speed} m/s towards ${way}: slides at ${slide[slide.length >> 1]} m/s`);
    assert.ok(low > -0.01, `${speed} m/s: sinks ${low}`);
  }
});

test('motion: every state and emote gives finite bones and no jump between two frames', () => {
  const states = [{ speed: 5.2 }, { flags: FLAGS.GROUND | FLAGS.CROUCH }, { flags: 0, vy: 7 }, { flags: FLAGS.GROUND | FLAGS.TYPING }, { flags: FLAGS.GROUND | FLAGS.AWAY },
    ...['fly', 'swim', 'glide', 'climb', 'seat', 'zero', 'down', 'slide', 'grind', 'hook', 'somethingNew'].map(mode => ({ mode, speed: 4, flags: mode === 'seat' || mode === 'down' ? 1 : 0 }))];
  const scenes = [...states.map(s => [JSON.stringify(s), (a, m, t) => { Object.assign(m, still, t > 1 && t < 3 ? s : null); }]),
    ...EMOTES.map(e => [e.id, (a, m, t) => { if (t > 0.5 && !m.on) { m.on = true; a.play(e.id); } if (t > 5 && m.on !== 2) { m.on = 2; a.stop(); } }])];
  for (const [label, script] of scenes) {
    let last = null;
    play(6.5, script, (a, t) => {
      assert.ok(a.rig.palette.every(Number.isFinite), label);
      const hand = carry(a.rig, B.handL, -0.2, 0.72, 0, [0, 0, 0]);
      if (last) assert.ok(Math.hypot(hand[0] - last[0], hand[1] - last[1], hand[2] - last[2]) < 0.36, `${label}: the hand jumps at ${t.toFixed(2)} s`);
      last = hand;
    });
  }
});

test('motion: the head looks first, the body follows, a landing bends the knees', () => {
  const a = play(0.2, (_, m, t) => { m.yaw = t > 0.1 ? 0.6 : 0; }, () => {});
  assert.ok(Math.abs(a.bodyYaw) < 0.01, 'a small turn is for the head alone');
  assert.ok(Math.abs(play(2, (_, m) => { m.yaw = 0; }, () => {}).bodyYaw) < 0.01);
  assert.ok(Math.abs(play(3, (_, m, t) => { m.yaw = t > 0.1 ? 1.5 : 0; }, () => {}).bodyYaw - 1.5) < 0.1, 'a large turn takes the body along');
  let lowest = 0;
  play(1.5, (_, m, t) => { m.flags = t < 0.7 ? 0 : 1; m.vy = t < 0.7 ? -12 : 0; }, (x, t) => { if (t > 0.7) lowest = Math.min(lowest, x.offset[1]); });
  assert.ok(lowest < -0.08, `bends by ${lowest}`);
});

test('emotes: the promised ones exist, loops run, single ones end, walking off ends a dance', () => {
  for (const id of ['wave', 'clap', 'cheer', 'dance', 'dance2', 'dance3', 'point', 'bow', 'shrug', 'laugh', 'sit', 'flex']) assert.ok(EMOTES.some(e => e.id === id), id);
  assert.equal(emoteOf('avatars:wave'), emoteOf('wave'));
  for (const bad of ['nothing', 'toString', '', null, 4]) assert.equal(emoteOf(bad), null);
  const start = id => (a, m, t) => { if (!m.on) { m.on = true; a.play(id); } if (id === 'dance' && t > 3) m.speed = 3; };
  assert.equal(play(4, start('wave'), () => {}).emote, null);
  assert.ok(play(12, start('sit'), () => {}).emote);
  assert.ok(play(2.5, start('dance'), () => {}).emote);
  assert.equal(play(4, start('dance'), () => {}).emote, null);
});

test('emotes: two dancers who start at different moments move in step', () => {
  let now = 0;
  const beat = () => ({ bpm: 120, beat: Math.floor(now / 500), phase: (now / 500) % 1, bar: 0 });
  const [a, b] = [0.1, 0.8].map(seed => new Animator(skeleton(), { seed, beat, clock: () => now }));
  a.play('dance2');
  for (let i = 0; i < 240; i++) {
    now += 1000 / 60;
    if (i === 90) b.play('dance2');
    a.update(1 / 60, still, 0, 0, 1); b.update(1 / 60, still, 0, 0, 1);
  }
  const p = [a, b].map(x => carry(x.rig, B.handR, 0.2, 0.72, 0, [0, 0, 0]));
  assert.ok(Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1], p[0][2] - p[1][2]) < 0.01);
});

// ── the public handle, with real three.js objects and no graphics card ─────
function stage() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500), errors = [];
  const app = { engine: { THREE, scene, camera, uniforms: {}, time: 0 }, log: { error: (...a) => errors.push(a) } };
  return { app, scene, errors, avatars: createAvatars(app) };
}

test('handle: anchors sit where the body is, held things follow the hand', () => {
  const { scene, avatars } = stage(), a = avatars.create({ height: 1 }, { name: 'Mira' }), at = name => { const o = a.anchor(name); scene.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); };
  scene.add(a.object);
  a.object.position.set(3, 2, -4);
  a.motion(still); a.update(1 / 60);
  assert.ok(at('head').distanceTo(new THREE.Vector3(3, 3.8, -4)) < 0.08);
  assert.ok(at('back').z > -4 && at('chest').z < -4, 'yaw 0 looks towards -Z');
  assert.ok(at('handR').x > 3.1 && at('handL').x < 2.9);
  assert.throws(() => a.anchor('knee'), /knee/);
  const rest = at('handR').y, lamp = new THREE.Object3D(), cup = new THREE.Object3D();
  a.hold(lamp);
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  assert.equal(lamp.parent, a.anchor('handR'));
  assert.ok(at('handR').y > rest + 0.1, 'the arm comes up');
  a.hold(cup);
  assert.equal(lamp.parent, null);
  a.hold(null);
  assert.equal(cup.parent, null);
});

test('handle: a new recipe replaces geometry, dispose cleans up', () => {
  const { scene, avatars } = stage(), a = avatars.create(randomRecipe(3), { scale: 2 }), mesh = a.object.children[0], old = mesh.geometry, hat = new THREE.Object3D(), gone = [];
  scene.add(a.object);
  assert.ok(a.height > 3.2);
  old.addEventListener('dispose', () => gone.push('old'));
  a.hold(hat, 'L');
  a.recipe({ kind: 'robot', height: 1 });
  assert.notEqual(mesh.geometry, old);
  assert.deepEqual(gone, ['old']);
  assert.equal(hat.parent, a.anchor('handL'));
  mesh.geometry.addEventListener('dispose', () => gone.push('new'));
  mesh.material.addEventListener('dispose', () => gone.push('material'));
  mesh.customDepthMaterial.addEventListener('dispose', () => gone.push('shadow'));
  a.visible(false); assert.equal(a.object.visible, false);
  a.dispose();
  assert.equal(scene.children.length, 0); assert.equal(hat.parent, null);
  assert.deepEqual(gone, ['old', 'new', 'material', 'shadow']);
});

test('handle: who has no recipe yet looks like nobody else, and the same everywhere', () => {
  const { avatars } = stage(), shape = (recipe, name) => { const g = avatars.create(recipe, { name }).object.children[0].geometry; return [...g.attributes.position.array.slice(0, 600), ...g.attributes.aColor.array.slice(0, 600)].join(); };
  assert.equal(shape(null, 'Ann'), shape(null, 'Ann'));
  assert.equal(shape(null, 'Ann'), shape(avatars.random('Ann'), 'Bob'));
  assert.notEqual(shape(null, 'Ann'), shape(null, 'Bob'));
});

test('handle: a provider can take over, and a broken one does not leave anybody invisible', () => {
  const { avatars, errors } = stage(), mine = { object: new THREE.Group() };
  avatars.provider({ create: r => (r === 'mine' ? mine : null) });
  assert.equal(avatars.create('mine'), mine);
  assert.ok(avatars.create({}).object.children.length);
  avatars.provider({ create() { throw new Error('no'); } });
  assert.ok(avatars.create({}).object.children.length);
  assert.equal(errors.length, 1);
  avatars.provider(null);
  assert.notEqual(avatars.create('mine'), mine);
});

test('handle: far figures rest between updates, near ones never do', () => {
  const { app, scene, avatars } = stage(), a = avatars.create({}), uniforms = a.object.children[0].material.uniforms;
  scene.add(a.object);
  a.motion({ ...still, speed: 3 });
  const steps = z => { let n = 0, last = ''; a.object.position.set(0, 0, z); for (let i = 0; i < 60; i++) { app.engine.time += 1 / 60; a.update(1 / 60); const now = [...uniforms.uBones.value].join(); if (now !== last) n++; last = now; } return n; };
  assert.equal(steps(-5), 60);
  assert.ok(steps(-70) <= 20);
  assert.ok(steps(-150) <= 10);
  assert.ok(steps(150) <= 6, 'behind the camera');
});
