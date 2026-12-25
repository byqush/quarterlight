// A door that is closed with people inside, codes whose places are taken, and what a muted person is told before they begin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { HELP } from '../shared/help.js';

const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });

test('worlds: a closed door', async t => {
  const s = await server({ only: ['core', 'worlds'] }), { kernel } = s;
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bea = await s.client({ name: 'Bea' }), cid = await s.client({ name: 'Cid' }), dan = await s.client({ name: 'Dan' });
  const { card: { id } } = await ann.request('worlds.create', { name: 'Den', template: 'core:void', seed: 7 });
  const where = c => kernel.rooms.ofUser(c.me.id)?.world.slug, set = visibility => ann.request('world.settings', { id, patch: { visibility } });
  const here = async () => (await ann.request('worlds.keep', { world: id })).here.map(p => [p.name, !!p.shut, !!p.code]).sort();
  const home = (c, ...who) => c.request('worlds.home', { world: id, who: who.map(w => w.me.id) });
  const arrives = c => c.next('world.enter', d => d.world.slug === 'overglass');

  await t.test('the owner sees who is still inside, and sends home whom they choose', async () => {
    await set('public');
    for (const c of [ann, bea, cid, dan]) await c.enter(id);
    assert.deepEqual(await here(), [['Bea', false, false], ['Cid', false, false], ['Dan', false, false]]);
    await refused(home(ann, cid), /Cid may come in here at any time/);
    await set('private');
    assert.deepEqual(await here(), [['Bea', true, false], ['Cid', true, false], ['Dan', true, false]], 'nobody is put out by the door alone');
    for (const c of [cid, bea]) await refused(home(c, dan), /Only the owner/);

    const { send } = kernel.rooms;
    kernel.rooms.send = async () => { throw Object.assign(new Error('You are already on your way somewhere else.'), { expose: true }); };
    try { await refused(home(ann, cid, dan), /Still in Den: Cid, Dan\. Try again/); } finally { kernel.rooms.send = send; }

    const gone = arrives(cid), told = cid.next('notice', n => /Ann has closed Den/.test(n.text));
    assert.deepEqual((await home(ann, cid)).here.map(p => p.name).sort(), ['Bea', 'Dan']);
    await Promise.all([gone, told]);
    await refused(cid.enter(id), /private/);
    assert.equal(where(dan), where(ann), 'who was not named stays');
  });

  await t.test('a builder cannot be sent home, and goes by themselves when the role is taken away', async () => {
    await ann.request('worlds.role', { world: id, who: 'Bea', role: 'editor' });
    assert.deepEqual(await here(), [['Dan', true, false]]);
    await refused(home(ann, bea), /at any time/);
    const gone = arrives(bea);
    await ann.request('worlds.role', { world: id, who: 'Bea', role: 'visitor' });
    await gone;
    assert.deepEqual(await here(), [['Dan', true, false]], 'who was called in is still welcome');
  });

  await t.test('whose line is broken goes as soon as it is back', async () => {
    const lost = new Promise(done => { kernel.bus.on('room:lost', done); });
    await dan.drop();
    await lost;
    assert.deepEqual((await home(ann, dan)).here, []);
    await dan.reconnect();
    if (where(dan) !== 'overglass') await arrives(dan);
    assert.equal(where(dan), 'overglass');
  });

  await t.test('a code whose places are taken stays on the list, and can be withdrawn', async () => {
    const { code } = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 30 }), plain = code.replace('-', '');
    for (let i = 1; i < 25; i++) kernel.db.run('INSERT INTO worlds_invited VALUES (?, ?, ?)', plain, `u_${i}`, i);
    await cid.request('worlds.redeem', { code });
    const [invite] = (await ann.request('worlds.keep', { world: id })).invites;
    assert.deepEqual([invite?.code, invite?.used, invite?.most], [code, 25, 25]);
    assert.deepEqual(await here(), [['Cid', true, true]], 'and the owner sees who holds one');
    await refused(dan.request('worlds.redeem', { code }), /used up/);

    // It is no open invitation any more, so it takes no place from new ones.
    for (let i = 0; i < 19; i++) kernel.db.run('INSERT INTO worlds_invites (code, world_id, role, by_id, at, until, most) VALUES (?, ?, ?, ?, ?, ?, 1)', `TEST${i}`, id, 'visitor', ann.me.id, i, kernel.now() + 1e6);
    await ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 });
    await refused(ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 }), /open already/);

    await ann.request('worlds.uninvite', { world: id, code });
    await home(ann, cid);
    await refused(cid.request('worlds.redeem', { code }), /withdrawn/);
  });

  await t.test('that an address is taken can be found out, and the handbook says so', async () => {
    const { card } = await cid.request('worlds.create', { name: 'Den', template: 'core:void', seed: 7 });
    assert.notEqual(card.slug, 'den');
    assert.match(HELP.find(p => p.id === 'worlds:keep').body, /its address is taken can be found out/);
  });

  await t.test('a muted person hears it before they begin, with the time and the reason', async () => {
    const wait = async () => [(await ann.request('worlds.templates', {})).wait, (await ann.request('worlds.book', { world: id })).may, (await ann.request('worlds.keep', { world: id })).wait];
    assert.deepEqual(await wait(), [null, '', null]);
    kernel.provide('accounts', { muted: who => who === ann.me.id && { say: 'You are muted for another hour. The reason: Shouting.' } });
    for (const words of await wait()) assert.match(words, /^You are muted for another hour\. The reason: Shouting\. .*until then/);
    await refused(ann.request('worlds.sign', { world: id, text: 'Hello' }), /another hour/);
  });
});
