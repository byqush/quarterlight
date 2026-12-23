// Things in the hand: the definitions fit together and the server only believes in what is really held.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { server } from '../../../tools/testkit.mjs';
import { createAvatars } from '../../../client/kernel/avatars.js';
import { FINISHES } from '../shared/dyes.js';
import { GEAR, REACH } from '../shared/gear.js';
import { SHAPES, TIP } from '../client/gear/shapes.js';
import { EFFECTS } from '../client/gear/effects.js';

let s, ann, bob, k, me, him;
const until = async (fn, ms = 2000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (fn()) return; await new Promise(r => setTimeout(r, 15)); } assert.ok(fn(), 'did not happen in time'); };
const quiet = async (client, type, ms = 250) => { const got = await Promise.race([client.next(type).then(() => true, () => false), new Promise(r => setTimeout(r, ms, false))]); assert.equal(got, false, `${type} should not have arrived`); };
const hold = async (client, user, item) => {
  const stack = k.inventory.list(user.id).find(x => x.item === item) ?? k.inventory.add(user.id, item, 1);
  await client.request('avatars.dress', { clothes: { held: stack.id } });
};

before(async () => {
  s = await server({ only: ['core', 'avatars'] });
  k = s.kernel;
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  me = k.users.byName('Ann'); him = k.users.byName('Bob');
  await until(() => k.inventory.count(me.id, 'avatars:hand-lantern') && k.inventory.count(him.id, 'avatars:hand-lantern'));
});
after(() => s.stop());

test('twelve things, each with a shape, a tip, an effect and a use', () => {
  assert.equal(GEAR.length, 12);
  for (const d of GEAR) {
    const id = d.id.slice('avatars:'.length);
    assert.ok(SHAPES[id]?.build && SHAPES[id].slot === 'held', `${id}: shape`);
    assert.ok(TIP[id]?.length === 3 && EFFECTS[id]?.step && EFFECTS[id].move, `${id}: effect`);
    assert.ok(d.slot === 'held' && d.data.use && d.data.ms > 0 && k.reg.items.get(d.id), `${id}: item`);
  }
});

test('empty hands do nothing', async () => {
  await assert.rejects(ann.request('avatars.use', {}), /hands are empty/);
});

test('everybody near hears of it, and not twice at once', async () => {
  await hold(ann, me, 'avatars:party-horn');
  const heard = bob.next('avatars.use'), own = ann.next('avatars.use');
  await ann.request('avatars.use', {});
  assert.deepEqual([(await heard).user, (await heard).id, (await own).user], [me.id, 'avatars:party-horn', me.id]);
  await assert.rejects(ann.request('avatars.use', {}), /still going/);
});

test('changing the thing does not get round the wait', async () => {
  await hold(ann, me, 'avatars:megaphone');
  await assert.rejects(ann.request('avatars.use', {}), /still going/);
});

test('far away nobody hears it', async () => {
  const player = k.rooms.playerOf(him.id), x = player.x;
  player.x = x + REACH + 30;
  await hold(bob, him, 'avatars:hand-lantern');
  const far = quiet(ann, 'avatars.use');
  await bob.request('avatars.use', {});
  await far;
  player.x = x;
});

/** The drawing code without a browser: everything is made at once. */
function drawing() {
  const engine = { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(60, 1.6, 0.1, 500), uniforms: {}, time: 0 }, avatars = createAvatars({ engine, log: { error: e => assert.fail(e) } });
  for (const [id, def] of Object.entries(SHAPES)) avatars.piece(`avatars:${id}`, def);
  for (const f of FINISHES) if (f.tone) avatars.finish(f.id, f.tone);
  return { engine, avatars };
}
const wearing = (id, f = null) => ({ kind: 'human', worn: { held: { id: `avatars:${id}`, c: ['#ff7a3d', '#f5ecdd', '#38d6c4'], f } } });

test('twenty changes of look leave no geometry and no material behind', () => {
  const { engine, avatars } = drawing(), a = avatars.create(null, { name: 'Ann' }), alive = new Set(), seen = new Set(), ids = Object.keys(SHAPES);
  engine.scene.add(a.object);
  const look = () => a.object.traverse(o => { for (const x of [o.geometry, o.material, o.customDepthMaterial]) if (x && !seen.has(x)) { seen.add(x); alive.add(x); x.addEventListener('dispose', () => alive.delete(x)); } });
  a.recipe(wearing(ids[0]));
  look();
  const usual = alive.size;
  for (let i = 1; i <= 20; i++) { a.recipe({ ...avatars.random(i), ...(i % 5 ? wearing(ids[i % 12], i % 2 ? 'chrome' : null) : null) }); look(); }
  a.recipe(wearing(ids[0]));
  look();
  assert.ok(seen.size > 40, 'nothing was made');
  assert.equal(alive.size, usual);
  a.dispose();
  assert.equal(alive.size, 0);
});

test('something else in the hand hides ours and gives it back', () => {
  const { engine, avatars } = drawing(), a = avatars.create(wearing('paper-fan')), fan = a.carried, tool = new THREE.Object3D();
  engine.scene.add(a.object);
  assert.equal(fan.name, 'avatars:paper-fan');
  a.hold(tool, 'R');
  assert.equal(a.carried, null);
  assert.equal(fan.visible, false);
  a.hold(null, 'R');
  assert.equal(a.carried, fan);
  assert.equal(fan.visible, true);
  a.dispose();
});

test('every finish looks different from the others and from none', () => {
  const { avatars } = drawing(), looks = FINISHES.map(f => { const g = avatars.create(wearing('megaphone', f.tone ? f.id : null)).carried.geometry.attributes; return [...g.aColor.array, ...g.aMat.array].join(); });
  assert.equal(new Set(looks).size, FINISHES.length);
  const color = f => avatars.create(wearing('megaphone', f)).carried.geometry.attributes.aColor.array, plain = color(null);
  for (const f of ['velvet', 'lacquer', 'chrome']) assert.ok(color(f).some((v, i) => Math.abs(v - plain[i]) > 40), `${f} can hardly be seen`);
});
