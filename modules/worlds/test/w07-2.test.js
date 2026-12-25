// W07.2: settings, people, invitations, calls, saved states, the end of a world. Every verb is tried by owner, builder, visitor and stranger.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TELL } from '../shared/messages.js';

const refused = (promise, text) => assert.rejects(promise, err => { assert.match(err.message, text); return true; });
const heard = (c, text) => c.next('notice', n => text.test(n.text));

test('worlds: keeping a world', async t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-w072-'));
  let s = await server({ only: ['core', 'worlds'], data });
  t.after(async () => { await s.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 }); });
  let blocks = [];                                          // pairs of ids that block each other
  const accounts = { blocked: (a, b) => blocks.some(p => p.includes(a) && p.includes(b)), clean: text => (/hateful/.test(text) ? { ok: false, reason: 'Not those words.' } : { ok: true, text: text.replace('darn', 'd***') }) };
  s.kernel.provide('accounts', accounts);

  const people = {};
  for (const name of ['Ann', 'Bea', 'Vic', 'Sue']) await (people[name] = await s.client({ name })).enter('overglass');
  const { Ann: ann, Bea: bea, Vic: vic, Sue: sue } = people;       // owner, builder, visitor (with a code), stranger
  const { card: { id } } = await ann.request('worlds.create', { name: 'Ann\'s Yard', template: 'core:studio', seed: 7 });
  const world = () => s.kernel.worlds.get(id), set = (c, patch) => c.request('world.settings', { id, patch });
  const published = [];
  s.kernel.bus.on('worlds:publish', e => published.push([e.world.id, e.userId]));
  await ann.enter(id);

  await t.test('a builder is made by name, and may build from then on', async () => {
    s.kernel.worlds.update(id, { rules: { build: 'owner' } });
    await refused(ann.request('worlds.role', { world: id, who: 'Nobody Known', role: 'editor' }), /nobody called/i);
    const { members } = await ann.request('worlds.role', { world: id, who: 'bea', role: 'editor' });
    assert.deepEqual(members.map(m => [m.name, m.role]), [['Ann', 'owner'], ['Bea', 'editor']]);
    assert.equal(world().rules.build, 'editors');
    const told = await bea.next(TELL.welcomed);
    assert.deepEqual([told.card.id, told.by, told.here], [id, 'Ann', false]);
    await bea.enter(id);
    assert.equal(bea.room.role, 'editor');
  });

  let visitorCode;
  await t.test('a code brings somebody into a private world', async () => {
    await refused(vic.enter(id), /private/);
    const made = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 7 });
    visitorCode = made.code;
    assert.equal(made.invites.length, 1);
    const arrived = vic.next('world.enter', d => d.world.id === id);
    const { card } = await vic.request('worlds.redeem', { code: visitorCode.toLowerCase().replace('-', ' ') });
    assert.equal(card.id, id);
    await arrived;
    assert.equal(vic.room.role, 'visitor');
    assert.ok(!ann.got('notice').some(d => /Vic came to/.test(d.text)), 'she stands there and sees them come');
    await vic.enter('overglass');
    await vic.request('worlds.redeem', { code: visitorCode });                       // the same person, as often as they like
    assert.equal((await ann.request('worlds.keep', { world: id })).invites[0].used, 1);
  });

  await t.test('rights: every verb, asked by everybody', async () => {
    const state = 's_none', verbs = {
      keep: {}, role: { who: 'Sue', role: 'editor' }, spawn: {}, invite: { role: 'editor', days: 3 }, uninvite: { code: visitorCode }, save: { label: 'Mine' },
      restore: { state }, remove: { name: 'Ann\'s Yard' }, call: { userId: sue.me.id },
    };
    for (const [verb, more] of Object.entries(verbs)) {
      for (const who of [vic, sue]) await refused(who.request(`worlds.${verb}`, { world: id, ...more }), /not here|private|Only the/);
      if (!['keep', 'save', 'call'].includes(verb)) await refused(bea.request(`worlds.${verb}`, { world: id, ...more }), /Only the owner/);
    }
    for (const who of [bea, vic, sue]) await refused(set(who, { name: 'Taken' }), /Only the owner/);
    const seen = await bea.request('worlds.keep', { world: id });
    assert.deepEqual(seen.may, { settings: false, manage: false });
    assert.deepEqual(seen.invites, []);                                             // codes are the owner's business
    assert.equal((await ann.request('worlds.keep', { world: id })).may.manage, true);
    // What is open to everybody still gives nothing away to a visitor.
    s.kernel.worlds.update(id, { visibility: 'public' });
    await refused(sue.request('worlds.keep', { world: id }), /Only the builders/);
    await refused(sue.request('worlds.save', { world: id, label: 'x' }), /Only the builders/);
    s.kernel.worlds.update(id, { visibility: 'private' });
    assert.equal(world().name, 'Ann\'s Yard');
  });

  await t.test('settings are seen at once by others, and words go through the filter', async () => {
    vic.clear();
    await set(ann, { name: 'The darn Yard', blurb: 'Come in', tags: ['Calm', 'calm', 'town'], env: { time: 3, stars: 1.5 }, rules: { gravity: 9, fly: true } });
    const name = await vic.next('world.update', d => 'name' in d.patch);
    assert.equal(name.patch.name, 'The d*** Yard');
    assert.equal(name.patch.env.time, 3);
    assert.equal(name.patch.rules.gravity, 9);
    assert.deepEqual(world().tags, ['calm', 'town']);
    await refused(set(ann, { blurb: 'hateful' }), /Not those words/);
    await refused(set(ann, { tags: ['a', 'b', 'c', 'd', 'e', 'f'] }), /5 words/);
    await refused(set(ann, { name: '  ' }), /empty/);
    await refused(set(ann, { rules: { gravity: 5000 } }), /gravity/);
  });

  await t.test('opening to everybody is told once, and only when it happens', async () => {
    await set(ann, { visibility: 'unlisted' });
    assert.equal(published.length, 0);
    await set(ann, { visibility: 'public' });
    await set(ann, { visibility: 'public', blurb: 'Still open' });
    assert.deepEqual(published, [[id, ann.me.id]]);
    await set(ann, { visibility: 'private' });
    s.kernel.worlds.update(id, { visibility: 'public' });                           // somebody else's doing, for example the coin
    assert.equal(published.length, 1);
    await set(ann, { visibility: 'private' });
  });

  await t.test('people arrive where the owner stood', async () => {
    await refused((async () => { await ann.enter('overglass'); await ann.request('worlds.spawn', { world: id }); })(), /Go to that world/);
    await ann.enter(id);
    const { x, y, z } = ann.you;
    ann.move(x + 0.5, y, z + 0.4, { yaw: 1.25 });
    await sleep(120);
    const { spawn } = await ann.request('worlds.spawn', { world: id });
    assert.ok(Math.abs(spawn[0] - x - 0.5) < 0.02 && Math.abs(spawn[3] - 1.25) < 0.02, String(spawn));
    assert.deepEqual(world().spawn, spawn);
  });

  await t.test('codes that are withdrawn, run out, used up or wrong say so', async () => {
    await ann.request('worlds.uninvite', { world: id, code: visitorCode });
    await refused(vic.request('worlds.redeem', { code: visitorCode }), /withdrawn/);
    await refused(sue.request('worlds.redeem', { code: 'ABCD-EFGH' }), /No world opens/);
    const { code: old } = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 });
    s.kernel.db.run('UPDATE worlds_invites SET until = ? WHERE code = ?', s.kernel.now() - 1, old.replace('-', ''));
    await refused(sue.request('worlds.redeem', { code: old }), /run out/);
    const { code: tools } = await ann.request('worlds.invite', { world: id, role: 'editor', days: 1 });
    blocks = [[ann.me.id, sue.me.id]];
    await refused(sue.request('worlds.redeem', { code: tools }), /No world opens/);
    blocks = [];
    await sue.request('worlds.redeem', { code: tools });
    assert.equal(s.kernel.worlds.role(sue.me.id, id), 'editor');
    await refused(vic.request('worlds.redeem', { code: tools }), /used up/);
    // Whoever lost the tools does not get them back with the old code.
    await ann.request('worlds.role', { world: id, who: sue.me.id, role: 'visitor' });
    await refused(sue.request('worlds.redeem', { code: tools }), /used up/);
    for (let i = 0; i < 20; i++) s.kernel.db.run('INSERT INTO worlds_invites (code, world_id, role, by_id, at, until, most) VALUES (?, ?, ?, ?, ?, ?, 1)', `TEST${i}`, id, 'visitor', ann.me.id, i, s.kernel.now() + 1e6);
    await refused(ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 }), /open already/);
    s.kernel.db.run('DELETE FROM worlds_invites WHERE code LIKE ?', 'TEST%');
  });

  await t.test('a call: yes, no, silence, and people who want none', async () => {
    const free = () => { for (const c of [ann, bea, vic, sue]) c.clear(); };
    await vic.enter('overglass');
    await sue.enter('overglass');
    free();
    await ann.request('worlds.call', { world: id, userId: vic.me.id });
    const call = await vic.next(TELL.called);
    assert.equal(call.from.name, 'Ann');
    assert.equal(call.card.id, id);
    await refused(ann.request('worlds.call', { world: id, userId: vic.me.id }), /have asked Vic already/);
    await refused(sue.request('worlds.answer', { call: call.call, yes: true }), /over/);           // not hers
    const arrived = vic.next('world.enter', d => d.world.id === id);
    await vic.request('worlds.answer', { call: call.call, yes: true });
    await arrived;
    const host = s.kernel.rooms.playerOf(ann.me.id), guest = s.kernel.rooms.playerOf(vic.me.id);
    assert.equal(guest.room, host.room);
    await heard(ann, /Vic has just arrived here/);
    await refused(vic.request('worlds.answer', { call: call.call, yes: true }), /over/);

    await bea.request('worlds.call', { world: id, userId: sue.me.id });                             // builders may call too
    const second = await sue.next(TELL.called);
    await sue.request('worlds.answer', { call: second.call, yes: false });
    await heard(bea, /cannot come/);
    assert.notEqual(s.kernel.rooms.ofUser(sue.me.id).world.id, id);
    await refused(bea.request('worlds.call', { world: id, userId: sue.me.id }), /just asked/);

    blocks = [[ann.me.id, sue.me.id]];
    await refused(ann.request('worlds.call', { world: id, userId: sue.me.id }), /cannot be reached/);
    blocks = [];
    await refused(ann.request('worlds.call', { world: id, userId: bea.me.id }), /already/);

    // Silence. Two minutes are made short for the test.
    const { _schedule } = s.kernel;
    s.kernel._schedule = (who, ms, ...rest) => _schedule(who, ms === 120000 ? 80 : ms, ...rest);
    await s.kernel.rooms.send(vic.me.id, s.kernel.worlds.bySlug('overglass').id);
    vic.clear();
    s.kernel.worlds.update(id, { visibility: 'public' });
    await bea.request('worlds.call', { world: id, userId: vic.me.id });
    const silent = await vic.next(TELL.called, d => !d.off);
    await vic.next(TELL.called, d => d.off && d.call === silent.call);                              // the card goes away
    await heard(bea, /Vic did not answer/);
    await refused(vic.request('worlds.answer', { call: silent.call, yes: true }), /over/);
    s.kernel._schedule = _schedule;
    s.kernel.worlds.update(id, { visibility: 'private' });
    await vic.request('worlds.redeem', { code: (await ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 })).code });

    await ann.request('worlds.call', { world: id, userId: sue.me.id });
    const third = await sue.next(TELL.called);
    await sue.close();
    await heard(ann, /Sue has left/);
    people.Sue = await s.client({ name: 'Sue2' });
    await refused(people.Sue.request('worlds.answer', { call: third.call, yes: true }), /over/);
  });

  await t.test('saving, building, restoring', async () => {
    const [x, y, z] = [60, 40, 60], stone = 1;
    assert.equal((await ann.edit([x, y, z, stone])).ok, true);
    const { states } = await bea.request('worlds.save', { world: id, label: 'One block' });
    assert.equal(states[0].label, 'One block');
    assert.equal((await ann.edit([x, y, z, 0, x + 1, y, z, stone])).ok, true);
    const before = world().updated;
    await sleep(5);
    const back = vic.next('world.enter', d => d.world.id === id, 10000);
    const after = await ann.request('worlds.restore', { world: id, state: states[0].id });
    await back;
    const { voxels } = s.kernel.rooms.byWorld(id)[0];
    assert.equal(voxels.get(x, y, z), stone);
    assert.equal(voxels.get(x + 1, y, z), 0);
    assert.match(after.states[0].label, /Before "One block"/);
    assert.ok(world().updated > before);
    await heard(vic, /put .* back to "One block"/);
    await refused(ann.request('worlds.restore', { world: id, state: 's_gone' }), /no longer exists/);
    // The state before the restore brings the other block back.
    await ann.request('worlds.restore', { world: id, state: after.states[0].id });
    assert.equal(s.kernel.rooms.byWorld(id)[0].voxels.get(x + 1, y, z), stone);
    while (s.kernel.worlds.snapshots(id).length < 20) s.kernel.worlds.snapshot(id, 'Full');
    await refused(bea.request('worlds.save', { world: id, label: 'No place' }), /Only the owner/);
    assert.equal((await ann.request('worlds.save', { world: id, label: 'The newest' })).states.length, 20);
  });

  await t.test('banning sends away, and codes do not help', async () => {
    const { code } = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 });
    const gone = vic.next('world.enter', d => d.world.slug === 'overglass');
    await ann.request('worlds.role', { world: id, who: vic.me.id, role: 'banned' });
    await gone;
    await refused(vic.request('worlds.redeem', { code }), /not welcome/);
    await refused(ann.request('worlds.call', { world: id, userId: vic.me.id }), /not allowed/);
    await ann.request('worlds.role', { world: id, who: vic.me.id, role: 'visitor' });
    await vic.request('worlds.redeem', { code });
  });

  await t.test('handing over goes to a builder only', async () => {
    await refused(ann.request('worlds.role', { world: id, who: vic.me.id, role: 'owner' }), /builder first/);
    await refused(ann.request('worlds.role', { world: id, who: ann.me.id, role: 'visitor' }), /yours/);
    await ann.request('worlds.role', { world: id, who: bea.me.id, role: 'owner' });
    assert.equal(world().ownerId, bea.me.id);
    await refused(ann.request('worlds.invite', { world: id, role: 'visitor', days: 1 }), /Only the owner/);
    await bea.request('worlds.role', { world: id, who: ann.me.id, role: 'owner' });
  });

  await t.test('everything survives a restart', async () => {
    const { code } = await ann.request('worlds.invite', { world: id, role: 'visitor', days: 2 }), was = structuredClone(world()), cookie = ann.cookie;
    await s.stop();
    s = await server({ only: ['core', 'worlds'], data });
    const again = await s.client({ cookie }), seen = await again.request('worlds.keep', { world: id });
    assert.equal(seen.card.name, was.name);
    assert.deepEqual(seen.env, was.env);
    assert.deepEqual(seen.rules, was.rules);
    assert.deepEqual(seen.spawn, was.spawn);
    assert.deepEqual(seen.card.tags, was.tags);
    assert.equal(seen.states.length, 20);
    assert.ok(seen.invites.some(i => i.code === code));
    assert.ok(seen.members.some(m => m.name === 'Bea' && m.role === 'editor'));

    await refused(again.request('worlds.remove', { world: id, name: 'Something else' }), /Type the name/);
    await again.enter(id);
    const home = again.next('world.enter', d => d.world.slug === 'overglass');
    await again.request('worlds.remove', { world: id, name: ` ${was.name.toUpperCase()} ` });
    await home;
    assert.equal(s.kernel.worlds.get(id), null);
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM worlds_invites').n, 0);
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM worlds_invited').n, 0);
    await refused(again.request('worlds.redeem', { code }), /No world opens/);
  });
});
