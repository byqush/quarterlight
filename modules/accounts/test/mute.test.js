// What a mute, an address ban and a second report really do: a muted person writes nowhere, a closed address is closed, and nothing that was reported is lost.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';

const PASS = 'a long password';
let s, boss, watcher;
const refused = (promise, pattern) => assert.rejects(promise, err => { assert.match(err.message, pattern); return true; });
const mute = (who, minutes = 60) => boss.request('accounts.punish', { id: who.me.id, kind: 'mute', minutes, reason: 'You insulted people here' });

before(async () => {
  s = await server({ only: ['core', 'accounts', 'social', 'worlds', 'build'] });
  boss = await s.client({ name: 'Boss', password: PASS });
  watcher = await s.client({ name: 'Watcher' });
  await boss.enter('overglass');
});
after(() => s.stop());

test('a muted person writes nothing that others read, and goes on building', async () => {
  const bad = await s.client({ name: 'Rowdy', password: PASS }), { props } = s.kernel.reg;
  const world = await s.kernel.worlds.create({ name: 'Rowdy land', template: 'core:void', ownerId: bad.me.id, visibility: 'public' }), [x, y, z] = world.spawn;
  await bad.enter(world.id); await watcher.enter(world.id);
  const place = (type, data, dx = 2) => bad.request('prop.place', { type, x: x + dx, y, z, ...(data && { data }) });
  const change = (id, patch) => bad.request('prop.update', { id, patch }), settings = patch => bad.request('world.settings', { id: world.id, patch }), me = patch => bad.request('me.update', patch);
  await me({ bio: 'I build towers' });
  const { prop: sign } = await place('core:neon', { text: 'WELCOME' });
  await mute(bad);
  watcher.clear();

  const NO = /muted for another hour.*You insulted people here.*until then/;
  for (const patch of [{ name: 'Ann is a liar' }, { bio: 'Ann is a liar' }, { initials: 'BAD' }]) await refused(me(patch), NO);
  await refused(place('core:neon', { text: 'ANN IS A LIAR' }), NO);
  await refused(place('core:notice-board', { title: 'ANN' }), NO);
  await refused(place('core:crate', { label: 'LIAR' }), NO);
  await refused(change(sign.id, { data: { text: 'ANN IS A LIAR' } }), NO);
  for (const patch of [{ name: 'Ann is a liar' }, { blurb: 'About Ann' }, { tags: ['ann lies'] }]) await refused(settings(patch), NO);
  const template = s.kernel.reg.templates.all().find(t => !t.system && !t.hidden).id;
  await refused(bad.request('worlds.create', { name: 'Ann is a liar', template, seed: 1 }), NO);
  await refused(bad.request('build.save', { title: 'Ann is a liar', clip: {} }), NO);
  await sleep(50);
  assert.deepEqual([watcher.got('player.update'), watcher.got('prop.add'), watcher.got('prop.update'), watcher.got('world.update')], [[], [], [], []]);

  // "You can still play, build": everything that is no new word.
  assert.equal((await me({ color: '#112233', name: 'Rowdy', bio: '' })).me.bio, '');
  assert.equal((await change(sign.id, { x: x + 3, data: { ...sign.data, color: '#ff0000' } })).prop.data.color, '#ff0000');
  assert.equal((await settings({ name: 'Rowdy land', blurb: '', visibility: 'unlisted' })).world.visibility, 'unlisted');
  const portal = (await place('core:portal', { world: 'overglass' })).prop;
  assert.equal(portal.data.world, 'overglass', 'the address of a world is no writing');
  for (const type of ['core:neon', 'core:notice-board', 'core:crate']) await place(type, structuredClone(props.get(type).data));

  // Taking a sign away and undoing that is building too. A second one of the same is not.
  await bad.request('prop.remove', { ids: [sign.id] });
  await place('core:neon', { text: 'WELCOME', color: '#00ff00' });
  await refused(place('core:neon', { text: 'WELCOME' }), NO);

  const { sanctions } = await boss.request('accounts.person', { id: bad.me.id }).then(p => ({ sanctions: p.history }));
  await boss.request('accounts.lift', { id: sanctions[0].id });
  assert.equal((await place('core:neon', { text: 'SORRY ANN' })).prop.data.text, 'SORRY ANN');
  await watcher.enter('overglass');
});

test('a closed address is closed for everybody who is there and everybody who comes back, except staff', async t => {
  const from = { ip: '203.0.113.7' };
  s.kernel.http._server.prependListener('connection', c => { if (from.ip) Object.defineProperty(c, 'remoteAddress', { value: from.ip }); });
  t.after(() => { from.ip = null; });
  const [bad, spare, older, mod] = [await s.client({ name: 'Bandit' }), await s.client({ name: 'Spare' }), await s.client({ name: 'Older' }), await s.client({ name: 'Milo', password: PASS })];
  for (const c of [bad, spare, mod]) await c.enter('overglass');
  await older.enter('overglass'); await older.close(); await sleep(100);
  from.ip = '203.0.113.8';
  const far = await s.client({ name: 'Far' });
  await far.enter('overglass');
  await boss.request('accounts.role', { id: mod.me.id, role: 'mod' });

  const answer = await boss.request('accounts.punish', { id: bad.me.id, kind: 'ban', minutes: 60, reason: 'Threats here', address: true });
  assert.deepEqual([answer.address, answer.others], [true, 1]);
  assert.match((await spare.next('kicked', null, 1000)).reason, /from your address for another hour, because somebody.*was banned.*Threats here/);
  await sleep(100);
  assert.deepEqual([bad, spare, mod, far].map(c => c.open), [false, false, true, true]);

  from.ip = '203.0.113.7';
  const back = await s.client({ name: 'Older', cookie: older.cookie });
  await assert.rejects(back.request('social.say', { channel: 'here', text: 'here again' }));
  assert.match(back.kicked, /from your address/);
  assert.equal(s.kernel.users.isOnline(older.me.id), false);
  from.ip = null;
  const elsewhere = await s.client({ name: 'Older', cookie: older.cookie });
  await elsewhere.enter('overglass');
  assert.equal(elsewhere.open, true, 'only the address is closed, the guest is not lost');
});

test('with IPv6 the whole line is closed, because its addresses change every day', async t => {
  const from = { ip: '2001:db8:1:2:aaaa::1' };
  s.kernel.http._server.prependListener('connection', c => { if (from.ip) Object.defineProperty(c, 'remoteAddress', { value: from.ip }); });
  t.after(() => { from.ip = null; });
  const bad = await s.client({ name: 'Bandit Six' });
  await bad.enter('overglass');
  from.ip = '2001:db8:1:2:bbbb::7';
  const spare = await s.client({ name: 'Spare Six' });
  await spare.enter('overglass');
  from.ip = '2001:db8:1:3::1';
  const far = await s.client({ name: 'Far Six' });
  await far.enter('overglass');
  assert.equal((await boss.request('accounts.punish', { id: bad.me.id, kind: 'ban', minutes: 60, reason: 'Threats here', address: true })).others, 1);
  for (let i = 0; i < 50 && spare.open; i++) await sleep(100);        // on a busy computer the end of a line takes its time
  assert.deepEqual([spare.open, far.open], [false, true]);
  from.ip = '2001:db8:1:2:cccc::9';
  assert.equal((await s.http('POST', '/api/guest', { name: 'Fresh Six' })).status, 403);
});

test('a second report about the same person is added to the first one, and staff hear of it', async () => {
  const ann = await s.client({ name: 'Ann' }), bad = await s.client({ name: 'Mean' });
  await ann.enter('overglass'); await bad.enter('overglass');
  const say = text => bad.request('social.say', { channel: 'here', text }), report = (reason, text) => ann.request('accounts.report', { kind: 'user', id: bad.me.id, reason, text });
  const desk = async () => (await boss.request('accounts.desk', {})).reports.filter(r => r.targetId === bad.me.id);
  await say('you are silly');
  assert.equal((await report('unkind', 'first words')).again, false);
  assert.equal((await report('unkind', 'first words')).added, false, 'sent twice, because the answer got lost');
  await say('I know that you live in Mill Lane 4');
  await sleep(50);
  boss.clear();
  const { again, added, watched } = await report('threat', 'he wrote where I live');
  assert.deepEqual([again, added, watched], [true, true, true]);
  assert.equal((await boss.next('accounts.news', null, 1000)).added, true);
  const [r, ...more] = await desk();
  assert.equal(more.length, 0, 'still one report');
  assert.equal(r.text, 'first words\n\nLater: Threats, or asking for private things. he wrote where I live');
  assert.deepEqual(r.evidence.said.map(l => l.text), ['you are silly', 'I know that you live in Mill Lane 4']);
  assert.equal(r.evidence.where.name, 'Overglass');

  boss.clear();
  assert.equal((await report('threat', 'he wrote where I live')).added, false, 'the same once more is nothing new');
  await sleep(50);
  assert.deepEqual(boss.got('accounts.news'), []);
  s.kernel.db.run('UPDATE accounts_reports SET text = ? WHERE id = ?', 'x'.repeat(3900), r.id);
  s.kernel.net._forgive(ann.me.id);
  await refused(report('other', 'y'.repeat(200)), /cannot get any longer/);
});
