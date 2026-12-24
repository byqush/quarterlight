// Companions: one gift, honest prices, names that hurt nobody, and lost things only their finder can take. Owner: W19.3.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FINDS_A_DAY, FIND_REACH, ITEMS, LOST, PETS, petItem } from '../shared/defs/pets.js';
import { BOLT, MSG, PET_SLOT, PROP } from '../shared/ids.js';
import { personOf } from '../shared/people.js';
import * as THREE from 'three';
import { bevelBox } from '../../../client/kernel/prop-kit.js';
import { BUILD, KINDS, createBodies, stillPose } from '../client/pets/bodies.js';
import { createFollow } from '../client/pets/follow.js';
import folkModule from '../server/index.js';
import { server, sleep } from '../../../tools/testkit.mjs';
import { atEveryPayment } from './power-cut.js';

const only = ['core', 'hub', 'accounts', 'economy', 'folk'], data = mkdtempSync(path.join(os.tmpdir(), 'folk-pets-'));
let s;
before(async () => { s = await server({ only, data }); });
after(async () => { await s?.stop(); rmSync(data, { recursive: true, force: true }); });

const bodyOf = c => s.kernel.rooms.playerOf(c.me.id);
const petsOf = c => s.kernel.inventory.list(c.me.id).filter(x => x.item.startsWith('folk:pet-'));
const worn = c => s.kernel.inventory.equipped(c.me.id)[PET_SLOT];
// as much of the browser as a shape needs: a box of parts, and a material with the lines the bodies replace
const material = () => Object.assign(new THREE.ShaderMaterial(), { vertexShader: 'void main() {\n  vec3 transformed = position, objectNormal = normal;', fragmentShader: 'void main() { base *= vTint; glow *= vTint.rgb; uRough, uMetal)' });
const box = (w, h, d, m, at, { bevel = Math.min(0.03, Math.min(w, h, d) * 0.18) } = {}) => { const mesh = new THREE.Mesh(bevelBox(w, h, d, bevel)); if (at) mesh.position.set(...at); return mesh; };

const part = () => folkModule.folk;                    // the live parts, to look behind the curtain
function toBench(c, away = 1.2) {
  const p = bodyOf(c), b = p.room.props.all(PROP.bench)[0];
  p.teleport(b.x + Math.sin(b.yaw) * away, b.y, b.z + Math.cos(b.yaw) * away, 0);
}
async function visitor(name) { const c = await s.client({ name }); await c.enter('overglass'); return c; }
async function owner(name, kind = 'mutt') { const c = await visitor(name); toBench(c); c.stack = (await c.request(MSG.adopt, { kind, pay: 'gift' })).stack; return c; }

/** Walks up and down like a person until something is smelled. The first find of a player comes after 45 metres. */
async function walk(c, metres = 400) {
  const p = bodyOf(c), from = { x: p.x, y: p.y, z: p.z };
  for (let i = 0, gone = 0; gone < metres; i++, gone += 6) {
    p.teleport(from.x, from.y, from.z + (i % 2 ? 6 : 0), 0);
    const got = await c.next(MSG.scent, d => d.id, 1050).catch(() => null);
    if (got) return got;
  }
  return null;
}

test('every lost thing has an owner in the city and one sentence, every machine a price and a name', () => {
  assert.equal(LOST.length, 12);
  assert.equal(new Set(LOST.map(l => l.id)).size, 12);
  for (const l of LOST) { assert.ok(personOf(l.owner), l.owner); assert.ok(l.note.length > 20 && l.note.length < 140, l.id); }
  assert.equal(Object.keys(PETS).length, 6);
  for (const p of Object.values(PETS)) assert.ok(p.coins > 0 && p.bolts > 0 && p.name.length <= 16);
  assert.equal(ITEMS.length, 18);
});

test('every machine is one shape under 900 triangles, stands on the ground and sits on it', () => {
  const bodies = createBodies({ engine: { THREE, material }, props: { kit: { box } } }), turn = (x, y, z) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  assert.deepEqual(KINDS, Object.keys(PETS));
  for (const kind of KINDS) {
    assert.ok(bodies.triangles(kind) < 900, `${kind}: ${bodies.triangles(kind)} triangles`);
    for (const pose of [{}, { sit: 1 }, { sleep: 1 }]) {
      const b = bodies.make(kind);
      assert.ok(b.mesh.isMesh && !b.mesh.children.length, 'one draw call');
      b.pose({ ...stillPose(), ...pose });
      if (BUILD[kind].hover) continue;
      // the same sums as in the shader
      const u = b.mesh.customDepthMaterial.uniforms, l = u.uPart.value, own = u.uBody.value, { position, aHinge } = b.mesh.geometry.attributes, p = new THREE.Vector3(), at = new THREE.Vector3(), all = turn(own.x, own.y, own.z);
      let low = 9;
      for (let i = 0; i < position.count; i++) {
        const o = Math.round(aHinge.getW(i)) * 8;
        at.set(aHinge.getX(i), aHinge.getY(i), aHinge.getZ(i));
        p.fromBufferAttribute(position, i).sub(at).multiplyScalar(l[o + 3]).applyMatrix4(turn(l[o], l[o + 1], l[o + 2])).add(at);
        p.x += l[o + 4]; p.y = (p.y + l[o + 5]) * own.w; p.z += l[o + 6];
        low = Math.min(low, p.applyMatrix4(all).y);
      }
      assert.ok(Math.abs(low) < 0.06, `${kind} ${JSON.stringify(pose)}: ${low.toFixed(3)} m`);
    }
  }
});

test('the bench stands beside the mechanic, once', async () => {
  const ann = await visitor('Bench Ann'), { room } = bodyOf(ann), all = room.props.all(PROP.bench), m = room.world.marks['folk-mechanic'][0];
  assert.equal(all.length, 1);
  const d = Math.hypot(all[0].x - m.x, all[0].z - m.z);
  assert.ok(d > 1.5 && d < 3, `${d} m`);
});

test('the first one is a gift exactly once, also with two requests in the same moment', async () => {
  const ann = await visitor('Gift Ann');
  await assert.rejects(ann.request(MSG.adopt, { kind: 'mutt', pay: 'gift' }), /Go up to it/);
  assert.equal(petsOf(ann).length, 0);
  toBench(ann);
  const both = await Promise.allSettled([ann.request(MSG.adopt, { kind: 'mutt', pay: 'gift' }), ann.request(MSG.adopt, { kind: 'moth', pay: 'gift' })]);
  assert.deepEqual(both.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.match(both.find(r => r.status === 'rejected').reason.message, /given you one already/);
  assert.equal(petsOf(ann).length, 1);
  assert.equal(worn(ann).stack, petsOf(ann)[0].id, 'it follows at once');
  await assert.rejects(ann.request(MSG.adopt, { kind: 'constructor', pay: 'gift' }), /never built/);
});

test('a price is taken only when the machine arrives', async () => {
  const bob = await owner('Price Bob', 'crab'), { wallet, inventory } = s.kernel, me = bob.me.id, start = wallet.balance(me);
  if (start < PETS.kite.coins) await assert.rejects(bob.request(MSG.adopt, { kind: 'kite', pay: 'coins' }), /costs 320 coins/);
  assert.equal(wallet.balance(me), start);
  wallet.grant(me, 1000, 'test');
  const rich = wallet.balance(me);
  await assert.rejects(bob.request(MSG.adopt, { kind: 'crab', pay: 'coins' }), /already/);
  assert.equal(wallet.balance(me), rich, 'a second one of a kind costs nothing, because it does not come');
  const both = await Promise.allSettled([1, 2].map(() => bob.request(MSG.adopt, { kind: 'kite', pay: 'coins' })));
  assert.equal(both.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(wallet.balance(me), rich - PETS.kite.coins);
  assert.equal(worn(bob).item, petItem('kite'));

  inventory.add(me, BOLT, PETS.moth.bolts - 1);
  await assert.rejects(bob.request(MSG.adopt, { kind: 'moth', pay: 'bolts' }), /brass bolts, and you have 5/);
  assert.equal(inventory.count(me, BOLT), PETS.moth.bolts - 1);
  inventory.add(me, BOLT, 2);
  await bob.request(MSG.adopt, { kind: 'moth', pay: 'bolts' });
  assert.equal(inventory.count(me, BOLT), 1);

  // something breaks after the price was paid: everything is as before
  const own = part().k.inventory, real = own.equip, held = petsOf(bob).length, coins = wallet.balance(me);
  wallet.grant(me, 1000, 'test');
  own.equip = () => { throw new Error('broken on purpose'); };
  try { await assert.rejects(bob.request(MSG.adopt, { kind: 'radio', pay: 'coins' })); } finally { own.equip = real; }
  assert.equal(petsOf(bob).length, held);
  assert.equal(wallet.balance(me), coins + 1000);
});

test('a name passes the filter, and only its owner may give it', async () => {
  const cat = await owner('Name Cat', 'kettle'), dan = await owner('Name Dan', 'radio');
  assert.deepEqual(await cat.request(MSG.name, { stack: cat.stack, name: '  Copper   Tom ' }), { name: 'Copper Tom' });
  assert.equal(worn(cat).meta.name, 'Copper Tom');
  await assert.rejects(cat.request(MSG.name, { stack: cat.stack, name: 'fuck' }), /does not belong in a name/);
  await assert.rejects(cat.request(MSG.name, { stack: cat.stack, name: '   ' }), /empty|letter/);
  await assert.rejects(dan.request(MSG.name, { stack: cat.stack, name: 'Mine' }), /does not belong to you/);
  await assert.rejects(dan.request(MSG.call, { stack: cat.stack }), /does not belong to you/);
  assert.equal(worn(cat).meta.name, 'Copper Tom');
});

test('it can be sent home and called, and everybody sees it with its name', async () => {
  const eve = await owner('Call Eve', 'moth');
  await eve.request(MSG.name, { stack: eve.stack, name: 'Lumen' });
  const fay = await visitor('Call Fay');
  const seen = s.kernel.rooms.playerOf(fay.me.id).room.players.get(eve.me.id);
  assert.ok(seen, 'both are in one copy of the city');
  assert.equal(fay.room.players.find(p => p.id === eve.me.id)?.equipped?.[PET_SLOT]?.meta?.name, 'Lumen');
  fay.clear();
  await eve.request(MSG.call, { stack: '' });
  const news = await fay.next('player.update', d => d.id === eve.me.id && d.patch.equipped);
  assert.equal(news.patch.equipped[PET_SLOT], undefined);
  await eve.request(MSG.call, { stack: eve.stack });
  const back = await fay.next('player.update', d => d.id === eve.me.id && d.patch.equipped?.[PET_SLOT]);
  assert.equal(back.patch.equipped[PET_SLOT].item, petItem('moth'));
});

test('a hand on its head: near people hear of it, blocked people never', async () => {
  const gus = await owner('Stroke Gus'), hal = await visitor('Stroke Hal');
  toBench(hal, 2);
  gus.clear();
  await hal.request(MSG.stroke, { user: gus.me.id });
  assert.equal((await gus.next(MSG.stroked)).by, hal.me.id);
  await assert.rejects(gus.request(MSG.stroke, { user: hal.me.id }), /run home/);
  await gus.request('accounts.block', { id: hal.me.id, on: true });
  gus.clear();
  assert.deepEqual(await hal.request(MSG.stroke, { user: gus.me.id }), {}, 'he is not told');
  await sleep(200);
  assert.equal(gus.got(MSG.stroked).length, 0);
});

test('a lost thing: smelled only by its owner, taken only near by, once, five a day', { timeout: 90000 }, async () => {
  const ivy = await owner('Find Ivy'), jon = await visitor('Find Jon'), p = bodyOf(ivy);
  toBench(jon, 2);
  jon.clear();
  const scent = await walk(ivy);
  assert.ok(scent, 'something was smelled on the way');
  // walk() goes to and fro over six metres, and the thing was laid out from one of the two ends
  const d = Math.max(...[-6, 0, 6].map(z => Math.hypot(scent.x - p.x, scent.z - p.z - z)));
  assert.ok(d >= 5 && d <= 27, `${d.toFixed(1)} m away`);
  assert.ok(p.room.space.fits(scent.x, scent.y + 0.05, scent.z, 0.6, 1.7), 'one can stand there');
  assert.equal(jon.got(MSG.scent).filter(x => x.id).length, 0, 'nobody else hears of it');

  await assert.rejects(ivy.request(MSG.find, { id: scent.id }), /cannot reach/);
  bodyOf(jon).teleport(scent.x, scent.y, scent.z, 0);
  await assert.rejects(jon.request(MSG.find, { id: scent.id }), /nothing here/);
  p.teleport(scent.x + FIND_REACH + 0.5, scent.y, scent.z, 0);
  await assert.rejects(ivy.request(MSG.find, { id: scent.id }), /cannot reach/);
  p.teleport(scent.x + 1, scent.y, scent.z, 0);
  let both = null;
  const cut = await atEveryPayment(s.kernel, `user:${ivy.me.id}`, 'pets', async () => { both = await Promise.allSettled([1, 2].map(() => ivy.request(MSG.find, { id: scent.id }))); });
  assert.deepEqual(cut.map(v => v?.today ?? 0), [0], 'the thing and the coins are written down together');
  assert.equal(both.filter(r => r.status === 'fulfilled').length, 1, 'once');
  const found = both.find(r => r.status === 'fulfilled').value;
  assert.equal(s.kernel.inventory.count(ivy.me.id, found.item), 1);
  assert.equal(found.note, LOST.find(l => l.id === found.item).note);
  assert.equal(found.left, FINDS_A_DAY - 1);

  // the sixth of a day does not come, whoever asks
  const saved = s.kernel.store._for('folk'), scope = `user:${ivy.me.id}`, memory = saved.get(scope, 'pets');
  assert.equal(memory.today, 1);
  toBench(ivy);
  ivy.clear();
  part().pets.finds.soon(ivy.me.id);
  const next = await walk(ivy, 60);
  assert.ok(next, 'there is another one');
  saved.set(scope, 'pets', { ...saved.get(scope, 'pets'), today: FINDS_A_DAY });
  p.teleport(next.x, next.y, next.z, 0);
  await assert.rejects(ivy.request(MSG.find, { id: next.id }), /enough for one day/);
});

test('whoever has lost it takes it back, once, and is glad', async () => {
  const lea = await visitor('Back Lea'), p = bodyOf(lea), lost = LOST.find(l => l.owner === 'wren') ?? LOST.find(l => part().street.where(p.room, l.owner)), { owner: who } = lost;
  s.kernel.inventory.add(lea.me.id, lost.id, 1);
  const near = async () => { const at = part().street.where(p.room, who); p.teleport(at.x + 1, at.y, at.z, 0); return lea.request(MSG.talk, { who }); };
  const scene = await near(), option = scene.options.find(o => o.label.includes(lost.title));
  assert.ok(option, JSON.stringify(scene.options));
  const friend = part().talk.friendship(lea.me.id, who);
  let answer = null;
  const cut = await atEveryPayment(s.kernel, `user:${lea.me.id}`, 'pets', async () => { answer = await lea.request(MSG.choose, { who, pick: option.id }); });
  assert.deepEqual(cut.map(v => v?.back?.[lost.id] ?? null), [null], 'given back and thanked for in one step');
  assert.ok(answer.text.length > 20, 'a sentence of thanks');
  assert.equal(s.kernel.inventory.count(lea.me.id, lost.id), 0);
  assert.ok(part().talk.friendship(lea.me.id, who) > friend);
  assert.ok(!answer.options?.some(o => o.label.includes(lost.title)), 'it is not offered again');
});

test('twelve walk with their owners over the real ground, nobody inside anybody, and none is left behind', async t => {
  const amy = await visitor('Walk Amy'), { room } = bodyOf(amy), m = room.world.marks['folk-mechanic'][0], { space } = room;
  const node = () => ({ classList: { toggle() {}, remove() {} }, style: {}, appendChild: x => x, prepend() {} }), heard = {}, updates = [], all = [], scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(m.x, m.y + 3, m.z + 6); camera.updateMatrixWorld();
  const engine = { THREE, scene, camera, time: 5, material, lit() {}, onUpdate: fn => updates.push(fn) };
  const app = {
    engine, player: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 9, vz: 0 }, camera: { side: 1, mode: 'third' }, ui: { h: node, root: node() }, physics: { colliders: room.colliders }, voxels: { world: room.voxels },
    players: { all: () => all }, props: { all: () => [], kit: { box } }, audio: { music: { beat: () => ({ bpm: 0, phase: 0 }) } }, bus: { on: (name, fn) => { heard[name] = fn; } }, store: { get: () => ({ slug: 'overglass' }) },
  };
  const follow = createFollow({ app, calm: () => false, project: (x, y, z, out) => out }, createBodies(app), { scent: () => null }), group = scene.children[0];
  const ground = (x, y, z) => { const body = { x, y: y + 1.2, z, width: 0.6, height: 0.5 }; return body.y - space.drop(body, 6); };
  for (let i = 0; i < 14; i++) {
    const x0 = m.x - 6 + (i % 4) * 3, z0 = m.z + 2 + (i >> 2) * 3;
    all.push({ id: `p${i}`, me: i === 0, x: x0, y: ground(x0, m.y, z0), z: z0, x0, yaw: 0, vx: 0, vy: 0, vz: 0, mode: 'walk', flags: 1, extra: {}, distance: 5 + i, equipped: { [PET_SLOT]: { item: petItem(KINDS[i % 6]), meta: { name: `N${i}` } } } });
  }
  heard['world:enter']();
  let farthest = 0, inside = 0, looks = 0, spent = 0, frames = 0;
  const run = (seconds, walking) => {
    for (let k = 0; k < seconds * 60; k++) {
      engine.time += 1 / 60;
      for (const p of all) {
        const a = engine.time * 0.9 + p.x0;
        p.vx = walking ? Math.cos(a) * 4 : 0; p.vz = walking ? -Math.sin(a) * 4 : 0;
        if (walking) { p.x += p.vx / 60; p.z += p.vz / 60; p.y = ground(p.x, p.y, p.z); p.yaw = Math.atan2(-p.vx, -p.vz); }
      }
      const from = performance.now();
      for (const fn of updates) fn(1 / 60);
      spent += performance.now() - from; frames++;
      if (k > 60) for (const f of follow.list) { const d = Math.hypot(f.x - f.p.x, f.z - f.p.z); farthest = Math.max(farthest, d); looks++; if (d < 0.35) inside++; }
    }
  };
  run(8, true); run(8, false); run(4, true);
  t.diagnostic(`${(spent / frames).toFixed(3)} ms per frame for twelve, without drawing`);
  assert.equal(follow.list.length, 12, 'never more than twelve');
  assert.ok(farthest < 6, `${farthest.toFixed(1)} m behind`);
  assert.ok(inside / looks < 0.03, `${(inside / looks * 100).toFixed(1)} % of the time inside its owner`);
  const [gone] = all.splice(3, 1);
  heard['player:leave']({ player: gone });
  assert.equal(follow.of(gone.id), null);
  assert.equal(group.children.length, 11);
  heard['world:leave']();
  assert.equal(follow.list.length + group.children.length, 0);
});

test('it is still there after a restart, with its name', { timeout: 60000 }, async () => {
  const kim = await owner('Again Kim', 'radio');
  await kim.request(MSG.name, { stack: kim.stack, name: 'Longwave' });
  const { cookie } = kim;
  await s.stop();
  s = await server({ only, data });
  const back = await s.client({ name: 'Again Kim', cookie });
  await back.enter('overglass');
  assert.equal(worn(back).item, petItem('radio'));
  assert.equal(worn(back).meta.name, 'Longwave');
  toBench(back);
  await assert.rejects(back.request(MSG.adopt, { kind: 'mutt', pay: 'gift' }), /given you one already/);
});
