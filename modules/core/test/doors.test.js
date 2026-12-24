import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';

let s, ann, bob, world, room;
const beside = (user, prop, d = 1.4) => room.players.get(user).teleport(prop.x + Math.sin(prop.yaw) * d, prop.y + 0.1, prop.z + Math.cos(prop.yaw) * d);
const use = (client, prop) => client.request('prop.use', { id: prop.id });
const add = (type, x, data) => room.props.add({ type, x, y: 8, z: 40, yaw: 0, data }, { save: false });

before(async () => {
  s = await server({ only: ['core'] });
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  world = await s.kernel.worlds.create({ name: 'Ann\'s place', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  await ann.enter(world.id);
  await bob.enter(world.id);
  room = [...s.kernel.rooms.byWorld(world.id)][0];
});
after(() => s?.stop());

test('a door without a world says so', async () => {
  const door = add('core:portal', 40, {});
  beside(ann.me.id, door);
  await assert.rejects(use(ann, door), /leads nowhere/);
});

test('a door to a world that is gone says so', async () => {
  const door = add('core:portal', 44, { world: 'w_nothing' });
  beside(ann.me.id, door);
  await assert.rejects(use(ann, door), /gone/);
});

test('a door leads to its world, and a private one only its wright through', async () => {
  const secret = await s.kernel.worlds.create({ name: 'Secret', template: 'core:void', ownerId: ann.me.id, visibility: 'private' });
  const door = add('core:portal', 48, { world: secret.id });
  beside(ann.me.id, door); beside(bob.me.id, door);
  assert.deepEqual(await use(ann, door), { world: secret.id });
  await assert.rejects(use(bob, door), /private/);
  const { door: info } = await bob.request('core.door', { world: secret.id });
  assert.equal(info.name, 'Private world');
  assert.equal(info.by, '');
  assert.equal(info.people, 0);
});

test('a door to a private world shows neither its light nor its sky, only the service for other modules does', async () => {
  const env = { zenith: '#123456', horizon: '#654321' };
  const secret = await s.kernel.worlds.create({ name: 'Glowing', template: 'core:void', ownerId: ann.me.id, visibility: 'private', env });
  secret.glow = 0.8;
  const { door } = await bob.request('core.door', { world: secret.id }), { door: plain } = await bob.request('core.door', { world: (await s.kernel.worlds.create({ name: 'Plain', template: 'core:void', ownerId: ann.me.id, visibility: 'private' })).id });
  assert.equal(door.glow, 0);
  assert.notEqual(door.sky.zenith, '#123456');
  assert.deepEqual(door, plain, 'one private world looks like the other');
  const inside = s.kernel.use('core.doors').info(secret.id);
  assert.equal(inside.glow, 0.8); assert.equal(inside.sky.zenith, '#123456');
});

test('worlds the wizard does not offer have no house copy behind a door', async () => {
  const { templates } = s.kernel.reg, count = () => s.kernel.db.all('SELECT id FROM worlds').length, had = count();
  let x = 20;
  for (const how of ['hidden', 'system']) {
    const id = `core:test-${how}`;
    templates.add({ ...templates.get('core:void'), id, title: 'The answer', [how]: true });
    const door = add('core:portal', x += 4, { world: `show:${id}` });
    beside(ann.me.id, door);
    await assert.rejects(use(ann, door), /gone/);
    assert.equal((await ann.request('core.door', { world: `show:${id}` })).door, null, 'and nothing is told about it');
  }
  assert.equal(count(), had);
});

test('two people at a show door get the same house copy, built once', async () => {
  const door = add('core:portal', 52, { world: 'show:core:void' });
  const before = await ann.request('core.door', { world: 'show:core:void' });
  assert.equal(before.door.name, 'One Lamp');
  beside(ann.me.id, door); beside(bob.me.id, door);
  const [a, b] = await Promise.all([use(ann, door), use(bob, door)]);
  assert.equal(a.world, b.world);
  const copy = s.kernel.worlds.get(a.world);
  assert.equal(copy.ownerId, null);
  assert.equal(copy.rules.build, 'none');
  assert.equal((await use(ann, door)).world, a.world);
});

test('people in the room hear when a door gets a world', async () => {
  const door = add('core:portal', 56, { world: '' });
  ann.clear();
  room.props.update(door.id, { data: { world: world.id } });
  const { doors } = await ann.next('core.doors', d => world.id in d.doors, 8000);
  assert.equal(doors[world.id].name, 'Ann\'s place');
});

test('a bench seats two, a third has to stand', async () => {
  const cat = await s.client({ name: 'Cat' });
  await cat.enter(world.id);
  const bench = add('core:bench', 60);
  for (const c of [ann, bob, cat]) beside(c.me.id, bench);
  const a = await use(ann, bench), b = await use(bob, bench);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.6);
  await assert.rejects(use(cat, bench), /taken/);
});

test('a machine gives one drink at a time and the room sees it', async () => {
  const machine = add('core:vending', 64);
  beside(ann.me.id, machine);
  bob.clear();
  await use(ann, machine);
  assert.equal((await bob.next('core.drink')).user, ann.me.id);
  await assert.rejects(use(ann, machine), /One at a time/);
});
