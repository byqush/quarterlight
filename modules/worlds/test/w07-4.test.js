// W07.4: the coin is taken once, the light is told once, the marquee is put up once, and dark doors find a world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { inPicture } from '../server/ignite.js';

const LANDS = ['studio', 'meadow', 'islands', 'canyon', 'harbour', 'snow', 'desert', 'void'];
const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });

/** Counts what the module tells the others about one world. */
function listen(kernel) {
  const heard = [];
  for (const what of ['worlds:ignite', 'worlds:publish']) kernel.bus.on(what, e => heard.push(`${what} ${e.world.id} ${e.userId}`));
  return (what, id) => heard.filter(line => line.startsWith(`${what} ${id} `)).length;
}

test('worlds: the coin', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const { kernel } = s, told = listen(kernel), ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), cara = await s.client({ name: 'Cara' });      // two wrights: nobody may drop coins by the dozen
  await ann.enter('overglass');
  await bob.enter('overglass');
  await cara.enter('overglass');
  const annId = kernel.users.byName('Ann').id, caraId = kernel.users.byName('Cara').id, purse = () => kernel.wallet.balance(annId);
  const empty = () => { if (purse()) kernel.wallet.spend(annId, purse(), 'Emptied for the test'); };
  const make = (name, ownerId = annId) => kernel.worlds.create({ name, template: 'core:void', ownerId, seed: 3 });

  await t.test('two quick requests take one coin and tell it once', async () => {
    const world = await make('Twice');
    empty();
    kernel.wallet.grant(annId, 5, 'For the test');
    const answers = await Promise.all([ann.request('worlds.ignite', { world: world.id }), ann.request('worlds.ignite', { world: world.id })]);
    assert.equal(purse(), 4);
    assert.deepEqual(answers.map(a => a.again).sort(), [false, true]);
    assert.ok(answers.every(a => a.house === false));
    assert.equal(kernel.worlds.get(world.id).visibility, 'public');
    assert.equal(told('worlds:ignite', world.id), 1);
    assert.equal(told('worlds:publish', world.id), 1);
  });

  await t.test('with an empty pocket the house lends it, and the pocket stays empty', async () => {
    const world = await make('On the House');
    empty();
    const answer = await ann.request('worlds.ignite', { world: world.id });
    assert.equal(answer.house, true);
    assert.equal(answer.again, false);
    assert.equal(purse(), 0);
    kernel.wallet.grant(annId, 3, 'For the test');
    const again = await ann.request('worlds.ignite', { world: world.id });
    assert.equal(again.again, true);
    assert.equal(purse(), 3);
  });

  await t.test('publish is told only when a world becomes public', async () => {
    const open = await make('Open Before', caraId);
    kernel.worlds.update(open.id, { visibility: 'public' });
    await cara.request('worlds.ignite', { world: open.id });
    assert.equal(told('worlds:ignite', open.id), 1);
    assert.equal(told('worlds:publish', open.id), 0);
    kernel.worlds.update(open.id, { visibility: 'private' });
    const answer = await cara.request('worlds.ignite', { world: open.id });
    assert.equal(answer.again, true);
    assert.equal(kernel.worlds.get(open.id).visibility, 'public');
    assert.equal(told('worlds:ignite', open.id), 1);
    assert.equal(told('worlds:publish', open.id), 1);
  });

  await t.test('only the wright can light a world', async () => {
    const world = await make('Not Yours'), before = purse();
    await refused(bob.request('worlds.ignite', { world: world.id }), /\w/);
    assert.equal(told('worlds:ignite', world.id), 0);
    assert.equal(kernel.worlds.get(world.id).visibility, 'private');
    assert.equal(purse(), before);
  });

  await t.test('the room and the city hear of it', async () => {
    const world = await make('Heard', caraId);
    await cara.enter(world.id);
    assert.equal(cara.room.state['worlds.lit'] ?? null, null);
    const lit = cara.next('worlds.lit');
    await cara.request('worlds.ignite', { world: world.id });
    assert.equal((await lit).by.name, 'Cara');
    assert.equal(kernel.rooms.byWorld(world.id)[0].state.get('worlds.lit').name, 'Cara');
    const news = bob.next('worlds.ignited', m => m.card.id === world.id, 8000);
    await cara.enter('overglass');
    const { card, by, at } = await news;
    assert.equal(card.name, 'Heard');
    assert.equal(by.id, caraId);
    assert.ok(at > Date.now() - 1000 && at < Date.now() + 8000);
  });
});

test('worlds: the marquee', async t => {
  const s = await server({ only: ['core', 'terrain', 'worlds'] });
  t.after(() => s.stop());
  const { kernel } = s, ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const ownerId = kernel.users.byName('Ann').id;

  for (const land of LANDS) await t.test(`${land}: one, on free ground, facing the arrival point`, async () => {
    const world = await kernel.worlds.create({ name: `Land ${land}`, template: `core:${land}`, ownerId, seed: 11 });
    const room = await kernel.rooms.open(world.id), slots = room.props.all('worlds:slot'), { voxels } = room;
    assert.equal(slots.length, 1);
    const [p] = slots, [x, y, z] = world.spawn, d = Math.hypot(x - p.x, z - p.z);
    assert.ok(d > 5 && d < 17.5, `${d} m away`);
    assert.ok(Math.abs(p.y - y) < 5, 'about as high as the arrival point');
    assert.ok(Math.sin(p.yaw) * (x - p.x) / d + Math.cos(p.yaw) * (z - p.z) / d > 0.99, 'turned to the arrival point');
    const { solid } = voxels.info, at = (u, h, v) => solid[voxels.get(p.x + Math.cos(p.yaw) * u + Math.sin(p.yaw) * v, p.y + h, p.z - Math.sin(p.yaw) * u + Math.cos(p.yaw) * v) & 1023];
    for (const u of [-1.9, 0, 1.9]) {
      assert.ok(at(u, -0.7, 0), 'something under its feet');
      for (const h of [0.6, 1.6, 2.6, 3.6, 4.6]) assert.ok(!at(u, h, 0), 'nothing inside it');
    }
    await room.close();
    const later = await kernel.rooms.open(world.id);
    assert.equal(later.props.all('worlds:slot').length, 1, 'still one after opening again');
    await later.close();
  });

  // 1.29 is the edge of a wide screen. The own figure stands between -0.5 and -0.25, the board has to be read beside it.
  // Long Country is wild: with the numbers 7, 42 and 3000 the only flat ground lies behind whoever arrives, or there is none.
  for (const [land, ...seeds] of [...LANDS.map(l => [`core:${l}`, 7, 11, 42]), ['terrain:country', 7, 42, 3000]]) await t.test(`${land}: whole in the first picture, beside the own figure`, async () => {
    for (const seed of seeds) {
      const { id } = await kernel.worlds.create({ name: `Seen ${land.split(':')[1]} ${seed}`, template: land, ownerId, seed });
      const room = await kernel.rooms.open(id), [p] = room.props.all('worlds:slot'), { spawn } = kernel.worlds.get(id), at = p && inPicture(p.x, p.z, spawn, spawn[3] ?? 0);
      assert.ok(at && at[0] > -1.12 && at[1] < 1.12, `seed ${seed}: from ${at}`);
      const hidden = Math.max(0, Math.min(at[1], -0.25) - Math.max(at[0], -0.5)) / (at[1] - at[0]);
      assert.ok(hidden < 0.45, `seed ${seed}: ${Math.round(hidden * 100)} % of it is behind the own figure`);
      await room.close();
      kernel.worlds.remove(id);
    }
  });

  await t.test('a world somebody has been to keeps the way its wright lets people look', async () => {
    const world = await kernel.worlds.create({ name: 'Been There', template: 'core:canyon', ownerId, seed: 7 }), was = world.spawn[3] ?? 0;
    kernel.worlds._visit(world.id, ownerId);
    const room = await kernel.rooms.open(world.id);
    assert.equal(kernel.worlds.get(world.id).spawn[3] ?? 0, was);
    await room.close();
  });

  await t.test('one that was removed stays removed', async () => {
    const world = await kernel.worlds.create({ name: 'No Sign', template: 'core:void', ownerId, seed: 5 });
    const room = await kernel.rooms.open(world.id);
    room.props.remove(room.props.all('worlds:slot')[0].id);
    await room.close();
    const later = await kernel.rooms.open(world.id);
    assert.equal(later.props.all('worlds:slot').length, 0);
  });
});

test('worlds: dark doors of the city', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const { kernel } = s, ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const ownerId = kernel.users.byName('Ann').id, room = kernel.rooms.byWorld(kernel.worlds.bySlug('overglass').id)[0], doors = () => room.props.all('core:portal');
  assert.ok(doors().length > 3);
  const lit = [];
  for (const name of ['One', 'Two', 'Three']) {
    const world = await kernel.worlds.create({ name: `Door ${name}`, template: 'core:void', ownerId, seed: 2 });
    await ann.request('worlds.ignite', { world: world.id });
    lit.push(world.id);
  }
  await sleep(6500);                                    // the ring of the hub hands out its doors first, then we look for dark ones
  const [kept, ...rest] = doors().map(p => p.id);
  room.props.update(kept, { data: { world: lit[0] } });
  for (const id of rest) room.props.update(id, { data: { world: '' } });
  await sleep(4600);
  const leads = doors().map(p => p.data.world).filter(Boolean);
  assert.equal(room.props.get(kept).data.world, lit[0], 'a door that leads somewhere is left alone');
  assert.ok(leads.length >= 3, `only ${leads.length} doors lead anywhere`);
  assert.equal(new Set(leads).size, leads.length, 'no world twice');
});
