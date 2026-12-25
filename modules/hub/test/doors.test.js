// The doors of the city: everybody's own door leads to their own world, the ring leaves the doors of others alone, and a hundred names cost next to nothing.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { dropData, freshData } from '../../../tools/lib-server.mjs';
import { play } from '../../../tools/play.mjs';

let s, city;
const newWorld = (who, name, more = {}) => s.kernel.worlds.create({ name, template: 'core:void', ownerId: who?.me.id ?? null, visibility: 'public', ...more });
const ownDoor = () => city.props.all('hub:own-door')[0];
const step = (who, prop, d = 1.4) => city.players.get(who.me.id).teleport(prop.x + Math.sin(prop.yaw) * d, prop.y + 0.1, prop.z + Math.cos(prop.yaw) * d);
const use = (who, prop, payload) => who.request('prop.use', { id: prop.id, payload });
const told = (who, ok) => who.next('hub.own', m => ok(m.door));
async function person(name) {
  const who = await s.client({ name }), first = told(who, () => true);
  await who.enter('overglass');
  city = s.kernel.rooms.ofUser(who.me.id);
  return Object.assign(who, { first: await first });
}
before(async () => { s = await server({ only: ['core', 'hub'] }); });
after(() => s?.stop());

test('two people read two names on the same door and go to two worlds', async () => {
  const ann = await person('Ann'), bob = await person('Bob');
  assert.equal(ann.first.door, null, 'nobody has a world yet');
  assert.equal(city.props.all('hub:own-door').length, 1);
  assert.equal(ownDoor().by, 'hub');

  const [saysAnn, saysBob] = [told(ann, d => d?.name === 'Lantern Orchard'), told(bob, d => d?.name === 'Tin Harbour')];
  const orchard = await newWorld(ann, 'Lantern Orchard'), harbour = await newWorld(bob, 'Tin Harbour', { visibility: 'private' });
  assert.equal((await saysAnn).door.id, orchard.id);
  assert.equal((await saysBob).door.id, harbour.id, 'a private world is no secret to its owner');

  const { ownDoorTo } = s.kernel.use('hub');
  assert.equal(ownDoorTo(city, ann.me.id, orchard.id)?.id, ownDoor().id, '"Show me my door" means this one');
  assert.equal(ownDoorTo(city, ann.me.id, harbour.id), null, 'and never for the world of somebody else');

  step(ann, ownDoor()); step(bob, ownDoor());
  // whatever the message asks for, the answer follows from who is asking
  const [a, b] = await Promise.all([use(ann, ownDoor(), { world: harbour.id, user: bob.me.id }), use(bob, ownDoor())]);
  assert.deepEqual([a, b], [{ world: orchard.id }, { world: harbour.id }]);
  await ann.enter(a.world); await bob.enter(b.world);
  assert.equal(s.kernel.rooms.ofUser(ann.me.id).world.id, orchard.id);
  assert.equal(s.kernel.rooms.ofUser(bob.me.id).world.id, harbour.id);
});

test('without a world the door asks for one, and follows when it comes, changes its name and goes', async () => {
  const cleo = await person('Cleo');
  assert.equal(cleo.first.door, null);
  step(cleo, ownDoor());
  assert.deepEqual(await use(cleo, ownDoor()), { create: true });
  let says = told(cleo, d => d?.name === 'First Try');
  const world = await newWorld(cleo, 'First Try');
  await says;
  says = told(cleo, d => d?.name === 'Second Try');
  s.kernel.worlds.update(world.id, { name: 'Second Try' });
  await says;
  says = told(cleo, d => d === null);
  s.kernel.worlds.remove(world.id);
  await says;
  assert.deepEqual(await use(cleo, ownDoor()), { create: true });
});

test('a lit world comes before a newer dark one', async () => {
  const dora = await person('Dora'), old = await newWorld(dora, 'Old and lit');
  await sleep(5);
  const young = await newWorld(dora, 'Young and dark'), lit = new Set();
  step(dora, ownDoor());
  assert.deepEqual(await use(dora, ownDoor()), { world: young.id });
  s.kernel.provide('worlds', { lit: id => (lit.has(id) ? { by: dora.me.id, at: 1 } : null) });
  const says = told(dora, d => d?.id === old.id && d.lit === true);
  lit.add(old.id);
  s.kernel.bus.emit('worlds:ignite', { world: old, userId: dora.me.id });
  await says;
  assert.deepEqual(await use(dora, ownDoor()), { world: old.id });
});

test('the ring dresses its own twelve doors and no other', async () => {
  const eve = await person('Eve'), ring = () => city.props.all('core:portal').filter(p => !p.by && city.world.marks.portal.some(m => Math.hypot(m.x - p.x, m.z - p.z) < 1.5));
  assert.equal(ring().length, 12);
  const mark = city.world.marks.portal[0];
  const signed = city.props.add({ type: 'core:portal', x: mark.x, y: mark.y, z: mark.z, yaw: 0, by: 'race', data: { world: 'show:core:snow' } }, { save: false });
  const elsewhere = city.props.add({ type: 'core:portal', x: 250, y: 40, z: 192, yaw: 0, data: { world: 'show:core:desert' } }, { save: false });
  const empty = city.props.add({ type: 'core:portal', x: 252, y: 40, z: 196, yaw: 0, data: {} }, { save: false });
  const bright = await newWorld(eve, 'Bright one');
  for (let i = 0; i < 100 && !ring().some(p => p.data.world === bright.id); i++) await sleep(50);
  assert.ok(ring().some(p => p.data.world === bright.id), 'a new public world gets a door');
  assert.equal(city.props.get(signed.id).data.world, 'show:core:snow');
  assert.equal(city.props.get(elsewhere.id).data.world, 'show:core:desert');
  assert.equal(city.props.get(empty.id).data.world ?? '', '');
  for (const p of [signed, elsewhere, empty]) city.props.remove(p.id);
});

test('after a restart every world has the door it had', async () => {
  const data = freshData('ring'), ringOf = async st => {
    const who = await st.client({ name: 'Uma' });
    await who.enter('overglass');
    const room = st.kernel.rooms.ofUser(who.me.id);
    return { who, room, refs: () => room.props.all('core:portal').filter(p => !p.by && room.world.marks.portal.some(m => Math.hypot(m.x - p.x, m.z - p.z) < 1.5)).map(p => p.data.world) };
  };
  let st = await server({ only: ['core', 'hub'], data });
  try {
    const first = await ringOf(st), made = [];
    for (const name of ['Third lamp', 'Second lamp', 'First lamp']) {
      made.push(await st.kernel.worlds.create({ name, template: 'core:void', ownerId: first.who.me.id, visibility: 'public' }));
      for (let i = 0; i < 100 && !first.refs().includes(made.at(-1).id); i++) await sleep(50);
    }
    const before = first.refs();
    assert.ok(made.every(w => before.includes(w.id)), 'all three have a door');
    await st.stop();
    st = await server({ only: ['core', 'hub'], data });
    assert.deepEqual((await ringOf(st)).refs(), before);
  } finally { await st.stop(); dropData(data); }
});

test('in the browser: my name on my door, the world maker for who has none, and sixty signs in three calls', { timeout: 600000 }, async () => {
  const problems = [], check = (ok, text) => { if (!ok) problems.push(text); };
  await play({ server: s, world: 'overglass', name: 'Finn', still: true, at: [230, 40, 192, -Math.PI / 2, 0] }, async ({ app, wait, key }) => {
    const id = await app(a => a.store.get('me').id);
    city = s.kernel.rooms.ofUser(id);
    // Finn has no world. Walking through his door opens the world maker, once
    await app(a => { window.__made = 0; if (!a.tryUse('worlds')) a.provide('worlds', { create: () => { window.__made++; } }); });
    await wait(a => a.player.grounded, 20000);
    await sleep(1500);
    await key('w', 1500);
    await wait(() => window.__made > 0, 10000);
    await sleep(500);
    check((await app(() => window.__made)) === 1, 'the world maker opens once');
    check((await app(a => a.use('core.batch').stats().things)) > 20, 'the city is drawn by the batch');

    // sixty more signs of all looks, some with colours nobody could read
    const count = () => app(a => { let calls = 0; a.engine.scene.traverse(o => { if (o.isMesh && o.visible && o.name.startsWith('core.batch')) calls++; }); return { calls, ...a.use('core.batch').stats() }; });
    const before = await count(), signs = [];
    for (let i = 0; i < 60; i++) signs.push(city.props.add({ type: 'hub:sign', x: 232 + (i % 10) * 0.5, y: 60 + i % 6, z: 190 + Math.floor(i / 10), yaw: 0, data: { text: `SIGN ${i}`, look: ['board', 'enamel', 'neon'][i % 3], color: '#ffd27a', back: '#ffd27a' } }, { save: false }));
    let now;
    for (let i = 0; i < 200; i++) { now = await count(); if (now.things === before.things + 60) break; await sleep(100); }
    await sleep(1500);
    now = await count();
    check(now.things === before.things + 60, `60 signs, not ${now.things - before.things}`);
    check(now.calls - before.calls <= 3, `${now.calls - before.calls} more calls`);
    check(now.words > before.words + 59, 'every sign has its words');
    for (const p of signs) city.props.remove(p.id);
    for (let i = 0; i < 100; i++) { now = await count(); if (now.things === before.things) break; await sleep(100); }
    check(now.things === before.things, 'and all of them go again');
  });
  assert.deepEqual(problems, []);
});
