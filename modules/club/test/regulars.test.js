// The regulars among real people, on one screen: who steps aside, who comes over to dance, who looks at whom, and who answers a jump. The figures are dolls
// here, the rest is the code of the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { REGULARS, besideOf, crowdOf } from '../shared/crowd.js';
import { BAR_MS, BEAT_MS, CYCLE_MS, PLAN } from '../shared/drop.js';
import { EPOCH } from '../shared/beat.js';
import { GLOBE } from '../shared/defs/float.js';
import { createCrowd } from '../client/float/crowd.js';
import { createAlong } from '../client/float/along.js';
import { createDance } from '../client/float/dance.js';
import { POSE_KIT } from '../../../client/kernel/avatars-emotes.js';

const START = EPOCH + 100 * CYCLE_MS, PAIR = [6, 7];

/** The floor without a browser: dolls instead of figures, and elements that are only written to. */
function hall({ quality = 2, calm = false } = {}) {
  const heard = [], el = () => ({ append() {}, prepend() {}, remove() {}, style: {}, classList: { toggle() {} } });
  globalThis.innerWidth = 1600; globalThis.innerHeight = 900;
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 500);
  camera.position.set(GLOBE.x, GLOBE.floor + 2, GLOBE.z + 14);
  camera.updateMatrixWorld();
  const doll = () => { const object = new THREE.Object3D(), head = new THREE.Object3D(); head.position.y = 1.7; object.add(head); return { object, there: 1, motion() {}, play() {}, appear(k) { this.there = k; }, update() {}, anchor: () => head, dispose() { object.removeFromParent(); } }; };
  const app = {
    engine: { THREE, camera, quality: { level: quality }, material: o => new THREE.MeshBasicMaterial({ color: o.color, side: o.side }), lit() {} },
    avatars: { pose: POSE_KIT, emote: () => () => {}, create: doll }, ui: { h: el, root: el() }, audio: { play: name => heard.push(name) }, players: {},
  };
  const crowd = createCrowd({ app, calm: () => calm, now: () => 0 }, new THREE.Group()), partners = new Map();
  let ms = START;
  /** Lets time pass in pictures, with these people on the floor. */
  const pass = (to, people, power = 0) => { for (; ms < to; ms += 1000 / 60) crowd.update(1 / 60, ms, power, 0, 0, people, partners); };
  return { app, crowd, partners, heard, pass, get ms() { return ms; }, set ms(v) { ms = v; } };
}
const person = (x, z, y = GLOBE.floor) => ({ x, y, z });
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** How far somebody looks past a point, radians, with the whole body. */
const past = (f, p) => Math.abs(Math.atan2(Math.sin(Math.atan2(f.x - p.x, f.z - p.z) - f.me.yaw), Math.cos(Math.atan2(f.x - p.x, f.z - p.z) - f.me.yaw)));

test('whoever is walked into has stepped aside, and nobody steps onto somebody else', () => {
  for (let i = 0; i < REGULARS.length; i++) {
    const { crowd, pass } = hall(), f = crowd.figures[i];
    pass(START + 200, [person(0, 0)]);
    const me = person(f.x + 0.2, f.z + 0.1);
    pass(START + 3000, [me]);
    assert.ok(apart(f, me) > 0.8, `${f.who.name ?? i} stays ${apart(f, me).toFixed(2)} m from whoever stands there`);
    if (!PAIR.includes(i)) for (const o of crowd.figures) if (o !== f) assert.ok(apart(f, o) > 0.9, `${i} on the feet of ${o.i}`);
  }
});

test('the two only have eyes for each other: nobody comes between them, and they move aside together', () => {
  const { crowd, partners, pass } = hall(), [a, b] = PAIR.map(i => crowd.figures[i]);
  pass(START + 200, []);
  const me = person((a.x + b.x) / 2 + 0.3, (a.z + b.z) / 2);
  partners.set(a.i, { ...me, n: 1, way: 0 });
  for (let t = 400; t < 9000; t += 400) {
    pass(START + t, [me]);
    assert.ok(Math.abs(apart(a, b) - 0.92) < 0.02, `${apart(a, b)} m apart at ${t}`);
    assert.ok(past(a, b) < 0.05 && past(b, a) < 0.05, 'face to face');
    assert.equal(a.target, null); assert.equal(b.target, null);
  }
  assert.ok(apart(a, me) > 0.8 && apart(b, me) > 0.8);
});

test('whoever is danced with comes over, looks at that person, and goes back afterwards', () => {
  for (const i of [0, 1, 2, 4, 8]) {
    const { crowd, partners, pass } = hall(), f = crowd.figures[i];
    pass(START + 200, []);
    const home = person(f.x, f.z), me = person(f.x + 1.8, f.z + 2.4), way = Math.atan2(me.x - home.x, me.z - home.z) + 0.6, there = besideOf(me.x, me.z, way, {});
    partners.set(i, { ...me, n: 1, way });
    pass(START + 4000, [me]);
    const d = apart(f, me);
    assert.ok(d > 1.1 && d < 2.2, `${i} dances ${d.toFixed(2)} m away`);
    assert.ok(apart(f, there) < 0.6, 'where they were called to');
    const right = (f.x - me.x) * Math.cos(way) - (f.z - me.z) * Math.sin(way), ahead = -(f.x - me.x) * Math.sin(way) - (f.z - me.z) * Math.cos(way);
    assert.ok(right > 0.4 && ahead > 0.7, `in sight, not behind one's own back: ${right.toFixed(2)} to the right, ${ahead.toFixed(2)} ahead`);
    assert.ok(past(f, me) < 0.15, `${i} looks ${past(f, me).toFixed(2)} past them`);
    partners.clear();
    pass(START + 9000, []);
    assert.ok(apart(f, home) < 0.05, 'back in their own place');
  }
});

test('nobody jumps to a new place, whoever comes and goes', () => {
  const { crowd, partners, pass } = hall(), last = crowd.figures.map(() => null);
  for (let t = 100; t < 12000; t += 1000 / 60) {
    const me = person(GLOBE.x + Math.sin(t / 900) * 4, GLOBE.z + Math.cos(t / 1300) * 4);
    partners.clear();
    if (t % 4000 < 2000) partners.set(1, { x: GLOBE.x + 1, y: GLOBE.floor, z: GLOBE.z + 2, n: 1, way: 0.4 });
    pass(START + t, [me]);
    crowd.figures.forEach((f, i) => { if (last[i]) assert.ok(Math.hypot(f.x - last[i][0], f.z - last[i][1]) < 0.17, `${i} goes ${(Math.hypot(f.x - last[i][0], f.z - last[i][1]) * 60).toFixed(1)} m/s`); last[i] = [f.x, f.z]; });
  }
});

test('a jump on the beat is answered by the two nearest on the next one, and the others look', () => {
  const { crowd, pass } = hall(), me = person(GLOBE.x, GLOBE.z + 0.5);
  pass(START + 4 * BEAT_MS, [me]);
  const on = Math.round((START - EPOCH) / BEAT_MS) + 4;
  crowd.jumped(me, on);
  assert.deepEqual(crowd.figures.filter(f => f.me.hop >= 0).map(f => f.me.hop), [5, 5]);
  pass(START + 5 * BEAT_MS, [me]);
  const look = crowd.figures.filter(f => f.target === me).length;
  assert.ok(look >= 8, `${look} of twelve look`);
  pass(START + 14 * BEAT_MS, [me]);
  assert.ok(crowd.figures.every(f => f.me.hop < 0));
  const calm = hall({ calm: true });
  calm.pass(START + 4 * BEAT_MS, [me]);
  calm.crowd.jumped(me, on);
  assert.ok(calm.crowd.figures.every(f => f.me.hop < 0), 'with reduced motion nobody jumps');
});

test('whoever dances with somebody who goes to rest is done, and nothing is asked again', () => {
  const { app, crowd, partners, pass } = hall(), asked = [], toasts = [], ned = crowd.figures[3];
  let press = null;
  Object.assign(app, { input: { move: { x: 0, z: 0 } }, interact: { add: o => { press = o.run; return () => {}; } }, net: { online: true, on: () => () => {}, request: async (type, d) => { asked.push(d.who); } } });
  app.ui.toast = text => toasts.push(text);
  pass(START + 3000, []);
  const me = app.player = { ...person(ned.x + 1.2, ned.z), id: 'u1', me: true, yaw: Math.PI / 2, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 1, avatar: { play() {}, stop() {} }, extra: { 'club.along': 3 } };
  app.players.get = () => me;
  const along = createAlong({ app }, crowd);
  along.update('groove', [me], 0.02);
  press();
  assert.equal(along.with, 3);
  for (let t = 3000; t < 12000; t += 50) {
    along.update('groove', [me], 0.05);
    partners.clear(); for (const [who, m] of along.partners) partners.set(who, m);
    pass(START + t + 50, [me]);
    if (ned.me.act === 'walk') me.extra = {};                // the server has forgotten it
  }
  assert.equal(ned.who.name, 'Ned Quist');
  assert.deepEqual([along.with, asked, toasts], [-1, [3, -1], []]);
});

test('two jumps to the music beside the lit floor, and it is said where they count', () => {
  const player = { ...person(GLOBE.x - 2, GLOBE.z + GLOBE.disc + 0.1), vy: 0, grounded: true }, floor = { flare() {} };
  let said = 0, now = START;
  const dance = createDance({ app: { player, fx: { label() {} }, audio: { play() {} }, net: { request: async () => {} } }, now: () => now, flashes: () => false }, () => {}, () => said++);
  const jump = danced => { player.grounded = true; player.vy = 0; dance.step(floor, danced); player.grounded = false; player.vy = 7; dance.step(floor, danced); };
  jump(true); jump(false);
  assert.equal(said, 0, 'one alone, or without music, is a jump and no try');
  jump(true);
  assert.equal(said, 1);
  for (let i = 0; i < 20; i++) jump(true);
  assert.equal(said, 1, 'whoever likes it there is left alone');
  now += 60000; jump(true);
  assert.equal(said, 2, 'and is told once more after a minute');
  now += 60000; player.z = GLOBE.z; jump(true); jump(true);
  assert.equal(said, 2, 'on the lit floor the tile answers');
});

test('the more real people, the fewer regulars, and a weak machine draws fewer', () => {
  for (const [quality, people, drawn] of [[2, 1, 12], [2, 3, 10], [2, 8, 6], [2, 17, 0], [1, 1, 8], [0, 1, 6], [0, 12, 4]]) {
    const { crowd, pass } = hall({ quality });
    pass(START + 100, []);
    pass(START + 2000, Array.from({ length: people }, (_, i) => person(GLOBE.x + i, GLOBE.z + 13)));
    assert.equal(crowd.figures.filter(f => f.avatar).length, drawn, `quality ${quality}, ${people} people`);
    assert.equal(crowd.count, crowdOf(people));
  }
});

test('one hears them once: hands on two and four, a cheer at the Drop, laughter after it, nothing for whoever comes later', () => {
  const { heard, pass } = hall(), drop = START + PLAN.drop * BAR_MS, count = name => heard.filter(n => n === `club:${name}`).length;
  pass(drop + 30000, [person(GLOBE.x, GLOBE.z)]);
  assert.deepEqual(['float-clap', 'float-cheer', 'float-laugh'].map(count), [8, 1, 1]);
  const late = hall();
  late.ms = drop + 5000;
  late.pass(drop + 6000, [person(GLOBE.x, GLOBE.z)]);
  assert.equal(late.heard.length, 0);
});
