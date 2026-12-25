// Nobody lands alone: whoever asks somebody into a world comes along. And what a world says that nobody has entered, that is lit, or that lost a builder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TELL } from '../shared/messages.js';
import { findView } from '../server/ignite.js';
import { addressFor } from '../client/keep/address.js';

const says = (c, text) => c.next('notice', n => text.test(n.text));
const make = async (c, name) => (await c.request('worlds.create', { name, template: 'core:studio', seed: 7 })).card.id;

test('worlds: whoever invites comes along', async t => {
  const s = await server({ only: ['core', 'worlds', 'social'] }), { kernel } = s;
  t.after(() => s.stop());
  const where = c => kernel.rooms.ofUser(c.me.id)?.world.id;
  let n = 0;
  /** Three people in the city who have never asked each other for anything, and a world of the first. yes(guest): is asked into it, and says yes. */
  async function people() {
    const [ann, ben, cy] = await Promise.all(['Ann', 'Ben', 'Cy'].map(name => s.client({ name: `${name}${'abcdefgh'[n]}` })));
    n++;
    for (const c of [ann, ben, cy]) await c.enter('overglass');
    const id = await make(ann, 'High Islands');
    const yes = async c => {
      await ann.request('worlds.call', { world: id, userId: c.me.id });
      const { call } = await c.next(TELL.called, d => !d.off);
      await c.request('worlds.answer', { call, yes: true });
    };
    return { ann, ben, cy, id, yes, cards: () => ann.got(TELL.follow).filter(d => !d.off) };
  }

  await t.test('the host is told, with the seconds, and taken there', async () => {
    const { ann, ben, id, yes } = await people(), { _schedule } = kernel;
    kernel._schedule = (who, wait, ...rest) => _schedule(who, wait === 6000 ? 150 : wait, ...rest);
    await yes(ben);
    kernel._schedule = _schedule;
    assert.match((await ann.next(TELL.follow, d => !d.off)).title, /^Ben\w is on the way to High Islands$/);
    await says(ben, /Ann\w is on the way too/);
    await ann.next('world.enter', d => d.world.id === id);
    assert.ok(kernel.rooms.ofUser(ann.me.id) === kernel.rooms.ofUser(ben.me.id));
    const [a, b] = [ann, ben].map(c => kernel.rooms.playerOf(c.me.id));
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 3, 'beside the guest');
  });

  await t.test('go now does not wait, and a second guest is no second question', async () => {
    const { ann, ben, cy, id, yes } = await people();
    await yes(ben);
    assert.notEqual(where(ann), id);
    await yes(cy);
    assert.match((await ann.next(TELL.follow, d => /Cy/.test(d.title ?? ''))).title, /^Ben\w and Cy\w are on the way to High Islands$/);
    await ann.request('worlds.along', { go: true });
    assert.equal(where(ann), id);
  });

  await t.test('stay is heard by the guest, and the next guest does not ask again', async () => {
    const { ann, ben, cy, id, yes, cards } = await people();
    await yes(ben);
    await ann.request('worlds.along', { go: false });
    await says(ben, /Ann\w stays behind this time/);
    ann.clear();
    await yes(cy);
    await says(ann, /Cy\w is on the way to High Islands\./);
    await says(cy, /Ann\w stays behind/);
    assert.equal(cards().length, 0);
    assert.notEqual(where(ann), id);
  });

  await t.test('a host who has been there since is asked again', async () => {
    const { ann, ben, cy, id, yes } = await people();
    await yes(ben);
    await ann.request('worlds.along', { go: false });
    await ann.enter(id);
    await ann.enter('overglass');
    ann.clear();
    await yes(cy);
    assert.match((await ann.next(TELL.follow, d => !d.off)).title, /^Cy\w is on the way to High Islands$/);
  });

  await t.test('nobody is pulled out of a round', async () => {
    const { ann, ben, id, yes, cards } = await people(), hub = kernel.worlds.bySlug('overglass').id;
    await kernel.rooms.open(hub, { instance: 'duel', members: [ann.me.id] });
    await kernel.rooms.send(ann.me.id, hub, { instance: 'duel' });
    await yes(ben);
    await says(ann, /You stay in your round/);
    await says(ben, /Ann\w is in a round right now/);
    assert.equal(cards().length, 0);
    assert.notEqual(where(ann), id);
  });

  await t.test('nobody follows into an empty world, or when they went another way', async () => {
    const { ann, ben, cy, id, yes } = await people();
    await yes(ben);
    await ben.enter('overglass');
    await ann.request('worlds.along', { go: true });
    await says(ann, /Ben\w has left High Islands again/);
    assert.notEqual(where(ann), id);
    await yes(cy);
    await ann.enter(await make(ann, 'Low Islands'));
    await says(cy, /Ann\w stays behind/);
  });

  await t.test('a party that takes the host there already asks, and nobody else', async () => {
    const { ann, ben, id, yes, cards } = await people();
    await ben.request('social.party.invite', { to: ann.me.id });
    const { party } = await ann.next('social.party.invited', d => !d.off);
    await ann.request('social.party.answer', { party, yes: true });
    ann.clear();
    await yes(ben);
    await ann.next('social.party.move', d => d.world?.id === id);
    assert.equal(cards().length, 0);
  });

  await t.test('a leader hears that the party can come into the new world', async () => {
    const { ann, ben, cy } = await people();
    await ann.request('social.party.invite', { to: ben.me.id });
    const { party } = await ben.next('social.party.invited', d => !d.off);
    await ben.request('social.party.answer', { party, yes: true });
    const create = async c => (await c.request('worlds.create', { name: 'Third', template: 'core:void', seed: 7 })).party;
    assert.equal(await create(ann), true);
    assert.equal(await create(ben), false, 'only the leader is followed');
    assert.equal(await create(cy), false);
  });
});

test('worlds: a world nobody has entered is spoken of until somebody has', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  let ann = await s.client({ name: 'Ann' });
  const { cookie } = ann, unseen = async () => (await ann.request('worlds.unseen', {})).world?.name ?? null;
  await ann.enter('overglass');
  assert.equal(await unseen(), null);
  ann.request('worlds.create', { name: 'The Long Picnic', template: 'core:meadow', seed: 7 }).catch(() => {});       // F5: nobody hears the answer
  await sleep(30);
  await ann.close();
  ann = await s.client({ cookie });
  await ann.enter('overglass');
  assert.equal(await unseen(), 'The Long Picnic');
  assert.equal(await unseen(), 'The Long Picnic', 'another F5 does not hide it');
  const { world } = await ann.request('worlds.unseen', {});
  await ann.enter(world.id);
  assert.equal(await unseen(), null);
  const next = await make(ann, 'Second');
  await ann.request('worlds.unseen', { later: next });
  assert.equal(await unseen(), null);
});

test('worlds: a removed builder is brought to the city from a private world only', async t => {
  const s = await server({ only: ['core', 'worlds'] }), { kernel } = s;
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bea = await s.client({ name: 'Bea' }), id = await make(ann, 'Den'), slug = () => kernel.rooms.ofUser(bea.me.id).world.slug;
  await ann.enter(id);
  const role = r => ann.request('worlds.role', { world: id, who: bea.me.id, role: r });
  await role('editor');
  await bea.enter(id);
  assert.equal((await role('visitor')).home, true);
  await says(bea, /no longer a builder of Den, and it is private, so you are back in the city/);
  assert.equal(slug(), 'overglass');

  // A code still opens the door to her, and an open world does so to everybody.
  await bea.request('worlds.redeem', { code: (await ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 })).code });
  await role('editor');
  assert.equal((await role('visitor')).home, false);
  kernel.worlds.update(id, { visibility: 'unlisted' });
  await role('editor');
  assert.equal((await role('visitor')).home, false);
  assert.equal(slug(), 'den');
});

test('worlds: people can arrive in front of what was built', async t => {
  const s = await server({ only: ['core', 'worlds'] }), { kernel } = s;
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), id = await make(ann, 'Far Tower');
  await ann.enter(id);
  const room = kernel.rooms.byWorld(id)[0], [sx, sy, sz] = room.world.spawn, far = move => ann.request('worlds.arrive', { world: id, move });
  assert.equal((await far(false)).far, 0, 'nothing was built');
  const tower = (x, z) => { const cells = []; for (let y = 0; y < 5; y++) for (let i = 0; i < 9; i++) cells.push(x + i % 3, Math.round(sy) + y, z + Math.floor(i / 3), 1); return cells; };
  room.edit(tower(Math.floor(sx) + 3, Math.floor(sz) + 3), { by: ann.me.id });
  assert.equal((await far(false)).far, 0, 'close by it is seen anyway');
  const way = sx > room.voxels.size[0] / 2 ? -1 : 1, tx = Math.floor(sx) + 40 * way, tz = Math.floor(sz);
  for (const dz of [0, 4]) room.edit(tower(tx, tz + dz), { by: ann.me.id });
  const { far: metres } = await far(false);
  assert.ok(metres > 30 && metres < 50, String(metres));
  assert.deepEqual([...room.world.spawn].slice(0, 3), [sx, sy, sz], 'asking moves nothing');
  await assert.rejects(bob.request('worlds.arrive', { world: id, move: true }), /Only the owner/);
  await far(true);
  const [x, y, z, yaw] = room.world.spawn, to = Math.hypot(tx + 1.5 - x, tz + 3.5 - z);
  assert.ok(to < 25, `${to} metres before it`);
  assert.ok(room.roomAt(x, y, z, 0), 'there is room to stand');
  assert.ok((-Math.sin(yaw) * (tx + 1.5 - x) - Math.cos(yaw) * (tz + 3.5 - z)) / to > 0.8, 'looking at it');
  assert.equal((await far(false)).far, 0, 'and now it is close');
  // What was taken away again is no reason to arrive there.
  assert.equal(findView(room.voxels, [sx, sy, sz, 0], [[0, 0, 5, 1, 2]], () => null), null);
});

test('worlds: an address says whom it reaches', () => {
  const here = { origin: 'http://127.0.0.1:8799', hostname: '127.0.0.1' }, lan = { origin: 'http://192.168.0.20:8799', hostname: '192.168.0.20' }, door = { open: false, port: 8799, addresses: ['192.168.0.20'], may: true };
  assert.deepEqual(addressFor('yard', door, lan), { url: 'http://192.168.0.20:8799/?world=yard', note: '' });
  assert.deepEqual(addressFor('yard', { ...door, open: true }, here), { url: 'http://192.168.0.20:8799/?world=yard', note: '' });
  assert.match(addressFor('yard', door, here).note, /^Works only on this computer\. Bring friends/);
  assert.match(addressFor('yard', { ...door, may: false, addresses: [] }, here).note, /Whoever runs this place/);
  assert.match(addressFor('yard', { ...door, open: true, addresses: [] }, here).note, /not in a home network/);
  assert.equal(addressFor('yard', null, here).note, 'Works only on this computer.');
});
