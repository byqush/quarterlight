// Reports, measures, the desk and its log, over the real socket. One server for most of it, a second start of the same data for what must survive.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep, call } from '../../../tools/testkit.mjs';
import { ROOT } from '../../../tools/lib-args.mjs';
import { isOwnAddress } from '../server/safety.js';
import { createHeard } from '../server/heard.js';

const r13 = s => s.replace(/[a-z]/gi, c => { const base = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base); });
const HATE = r13('avttre'), RUDE = r13('shpx');
const PASS = 'a long password';
const PORT = 9940;
const DATA = path.join(ROOT, '.tmp', 'W09.4', `data-${process.pid}`);

let s, ida, mod, ann, bob;               // ida: the admin (first account), mod: a moderator, ann and bob: players
const refused = (promise, pattern) => assert.rejects(promise, err => { assert.match(err.message, pattern); return true; });
const join = async (name, password) => { const c = await s.client({ name, password }); await c.enter('overglass'); return c; };
const ids = list => list.map(x => x.id);

before(async () => {
  s = await server({ only: ['core', 'accounts', 'social', 'worlds'], port: PORT, data: DATA });
  ida = await join('Olga', PASS);
  mod = await join('Milo', PASS);
  ann = await join('Ann', PASS);
  bob = await join('Bob');
  await ida.request('accounts.role', { id: mod.me.id, role: 'mod' });
});
after(async () => {
  await s.stop();
  fs.rmSync(DATA, { recursive: true, force: true });
});

test('a report carries what the server heard, and nobody else\'s whispers', async () => {
  await bob.request('social.say', { channel: 'here', text: 'nobody likes your tower' });
  await bob.request('social.say', { channel: 'here', text: `what a ${RUDE} tower` });
  await bob.request('social.say', { channel: 'whisper', to: ann.me.id, text: 'go away, Ann' });
  await bob.request('social.say', { channel: 'here', text: '/w Milo a secret for Milo' });
  await refused(bob.request('social.say', { channel: 'here', text: `you ${HATE}` }), /hurt people/);

  const answer = await ann.request('accounts.report', { kind: 'user', id: bob.me.id, reason: 'unkind', text: `he said ${HATE}`, evidence: { said: [{ text: 'invented' }] }, said: ['invented'] });
  assert.deepEqual(answer, { again: false, watched: true, alone: null });
  await mod.next('accounts.news', d => d.open === 1);

  const { reports, open } = await mod.request('accounts.desk', { state: 'open' });
  assert.equal(open, 1);
  const [r] = reports;
  assert.deepEqual(r.evidence.said.map(l => [l.channel, l.text]), [['here', 'nobody likes your tower'], ['here', `what a ${RUDE[0]}*** tower`], ['whisper', 'go away, Ann']]);
  assert.equal(r.text, `he said ${HATE}`, 'whoever reports may repeat the words');
  assert.equal(r.evidence.where.name, 'Overglass');
  assert.equal(r.by.name, 'Ann');
  assert.deepEqual(r.first, { kind: 'warn', minutes: null });
  assert.ok(!JSON.stringify(reports).includes('secret') && !JSON.stringify(reports).includes('invented'));
});

test('a letter counts as heard only when it arrived, and only for the one who got it', async () => {
  const eve = await join('Eve'), fay = await join('Fay');
  const letter = (text, key) => eve.request('social.letter.send', { to: fay.me.id, text, coins: 0, gifts: [], key });
  await refused(letter('a letter that never arrives', 'k1'), /friends/);
  await eve.request('social.friend.ask', { to: fay.me.id });
  await fay.request('social.friend.answer', { from: eve.me.id, yes: true });
  await letter('I know where you build', 'k2');
  assert.equal((await letter('I know where you build', 'k2')).again, true);
  await sleep(30);
  await fay.request('accounts.report', { kind: 'user', id: eve.me.id, reason: 'threat' });
  await bob.request('accounts.report', { kind: 'user', id: eve.me.id, reason: 'other' });
  const reports = (await mod.request('accounts.desk', {})).reports.filter(r => r.targetId === eve.me.id);
  const said = name => reports.find(r => r.by.name === name).evidence.said.map(l => [l.channel, l.text]);
  assert.deepEqual(said('Fay'), [['letter', 'I know where you build']]);
  assert.deepEqual(said('Bob'), []);
  for (const r of reports) await mod.request('accounts.settle', { report: r.id, outcome: 'nothing' });
  await eve.close(); await fay.close();
});

test('whispering a lot does not push out what was said aloud, and memory stays small', () => {
  let hook = null, now = 0;
  const room = { key: 'city', world: { name: 'Overglass', visibility: 'public' }, players: new Map() };
  const heard = createHeard({
    safety: { muted: () => false }, privacy: { allows: () => true }, data: { blocks: { between: () => false } },
    k: { tryUse: () => null, now: () => now, every() {}, bus: { on() {} }, net: { use(fn) { hook = fn; } }, users: { isOnline: () => true, byName: () => null } },
  });
  const say = (channel, text, to) => { now += 10; hook({ user: { id: 'u_eve' }, room }, 'social.say', { channel, text, to }); };
  say('here', 'nobody wants you here');
  for (let i = 0; i < 40; i++) say('whisper', `line ${i}`, 'u_friend');
  assert.deepEqual(heard.of('u_eve', 'u_ann').map(l => l.text), ['nobody wants you here']);
  assert.deepEqual(heard.of('u_eve', 'u_friend').map(l => l.text), ['nobody wants you here', ...Array.from({ length: 12 }, (_, i) => `line ${28 + i}`)]);
  for (let n = 0; n < 20; n++) for (let i = 0; i < 12; i++) say('whisper', 'more', `u_${n}`);
  assert.ok(Array.from({ length: 20 }, (_, n) => heard.of('u_eve', `u_${n}`).length - 1).reduce((x, y) => x + y) < 72);
  assert.deepEqual(heard.of('u_eve', 'u_ann').map(l => l.text), ['nobody wants you here']);
  now += 700000;
  assert.deepEqual(heard.of('u_eve', 'u_ann'), []);
});

test('one open report per person and target; odd targets are refused', async () => {
  assert.equal((await ann.request('accounts.report', { kind: 'user', id: bob.me.id, reason: 'spoil' })).again, true);
  await refused(ann.request('accounts.report', { kind: 'user', id: ann.me.id, reason: 'other' }), /That is you/);
  await refused(ann.request('accounts.report', { kind: 'user', id: 'u_nobody', reason: 'other' }), /no longer here/);
  await refused(ann.request('accounts.report', { kind: 'world', id: 'w_nowhere', reason: 'look' }), /not here/);
  assert.equal((await mod.request('accounts.desk', {})).open, 1);
});

test('guests and players get nothing from the desk', async () => {
  const orders = {
    'accounts.desk': {}, 'accounts.find': { text: 'a' }, 'accounts.person': { id: ann.me.id }, 'accounts.punish': { id: ann.me.id, kind: 'warn', reason: 'because' },
    'accounts.lift': { id: 1 }, 'accounts.settle': { report: 1, outcome: 'nothing' }, 'accounts.hide': { world: 'w_x', reason: 'because' }, 'accounts.log': {}, 'accounts.role': { id: ann.me.id, role: 'admin' },
  };
  for (const [type, data] of Object.entries(orders)) {
    await refused(ann.request(type, data), /not allowed/);
    await refused(bob.request(type, data), /not allowed|password/);
  }
  await refused(mod.request('accounts.role', { id: ann.me.id, role: 'mod' }), /not allowed/);
});

test('moderators cannot touch staff, nobody can touch themselves', async () => {
  await refused(mod.request('accounts.punish', { id: ida.me.id, kind: 'warn', reason: 'because' }), /Only an admin/);
  await refused(mod.request('accounts.punish', { id: mod.me.id, kind: 'warn', reason: 'because' }), /yourself/);
  await refused(ida.request('accounts.punish', { id: ida.me.id, kind: 'ban', minutes: 5, reason: 'because' }), /yourself/);
  await refused(ida.request('accounts.role', { id: ida.me.id, role: 'user' }), /your own role/);
  await refused(ida.request('accounts.role', { id: bob.me.id, role: 'mod' }), /password/);
});

test('a warning tells, settles the report, thanks the reporter without details', async () => {
  const [r] = (await mod.request('accounts.desk', {})).reports;
  await mod.request('accounts.punish', { id: bob.me.id, kind: 'warn', reason: 'Unkind words', report: r.id });
  assert.equal((await bob.next('accounts.warned')).reason, 'Unkind words');
  const { text } = await ann.next('notice', d => /report/.test(d.text));
  assert.match(text, /looked at/); assert.doesNotMatch(text, /warn/i);
  assert.equal((await mod.request('accounts.desk', {})).open, 0);
  const [done] = (await mod.request('accounts.desk', { state: 'done' })).reports;
  assert.deepEqual([done.id, done.outcome, done.doneBy], [r.id, 'acted', 'Milo']);
  await refused(ida.request('accounts.settle', { report: r.id, outcome: 'nothing' }), /Milo has settled/);
  await refused(ida.request('accounts.punish', { id: bob.me.id, kind: 'warn', reason: 'again', report: r.id }), /settled/);
});

test('a mute holds at once, is told again after a reload, and ends by itself', async () => {
  const { sanction } = await mod.request('accounts.punish', { id: bob.me.id, kind: 'mute', minutes: 60, reason: 'Shouting' });
  assert.equal((await bob.next('accounts.muted')).reason, 'Shouting');
  await refused(bob.request('social.say', { channel: 'here', text: 'hello?' }), /muted/);
  await bob.reconnect();
  await bob.enter('overglass');
  assert.equal((await bob.next('accounts.muted')).id, sanction.id);

  await mod.request('accounts.lift', { id: sanction.id });
  assert.equal((await bob.next('accounts.muted')).until, null);
  await bob.request('social.say', { channel: 'here', text: 'thank you' });
  await refused(mod.request('accounts.lift', { id: sanction.id }), /over already/);

  const lifted = s.kernel.bus.next('accounts:lifted', 4000);
  await mod.request('accounts.punish', { id: bob.me.id, kind: 'mute', minutes: 1, reason: 'Shouting again' });
  assert.equal((await bob.next('accounts.muted')).reason, 'Shouting again');
  const real = performance.now.bind(performance);
  performance.now = () => real() + 61000;                                // a minute passes, and stays passed: a clock that jumps back would confuse the limits
  assert.equal((await lifted).kind, 'mute');
  assert.equal((await bob.next('accounts.muted')).until, null);
  await bob.request('social.say', { channel: 'here', text: 'sorry about that' });
});

test('sent out within a second; they may come back', async () => {
  const cat = await join('Cat');
  await mod.request('accounts.punish', { id: cat.me.id, kind: 'kick', reason: 'Breaking things' });
  const { reason } = await cat.next('kicked', null, 1000);
  assert.match(reason, /Breaking things/);
  await cat.reconnect();
  await cat.close();
  await sleep(150);
  await refused(mod.request('accounts.punish', { id: cat.me.id, kind: 'kick', reason: 'Once more' }), /not online/);
});

test('a ban ends the line and every session, and says reason and end at the door', async () => {
  const dan = await join('Dan', PASS);
  await refused(mod.request('accounts.punish', { id: dan.me.id, kind: 'ban', reason: 'Threats' }), /how long/);
  const { address } = await mod.request('accounts.punish', { id: dan.me.id, kind: 'ban', minutes: 2880, reason: 'Threats', address: true });
  assert.equal(address, false, 'this computer is never kept out');
  assert.match((await dan.next('kicked', null, 1000)).reason, /banned for 2 days.*Threats/);
  await assert.rejects(dan.reconnect());
  const door = await call(`${s.url}/api/login`, { method: 'POST', body: { name: 'Dan', password: PASS } });
  assert.equal(door.status, 403);
  assert.match(door.json.error, /banned for (another day|2 more days)\. The reason: Threats\./);
  assert.equal((await call(`${s.url}/api/guest`, { method: 'POST', body: { name: 'Somebody' } })).status, 200, 'others at this address come in');
});

test('an address is kept out only when it is somebody else\'s', () => {
  const { users, db } = s.kernel, active = s.kernel.now() + 60000;
  for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '127.8.8.8', '']) assert.equal(isOwnAddress(ip), true, ip);
  assert.equal(isOwnAddress('203.0.113.7'), false);
  const add = address => db.run("INSERT INTO accounts_sanctions (user_id, kind, reason, by_name, at, until, address) VALUES ('u_gone', 'ban', 'Test', 'x', 1, ?, ?)", active, address);
  add('203.0.113.7'); add('127.0.0.1');
  assert.throws(() => users._guest('Eve', '203.0.113.7'), /banned/);
  assert.throws(() => users._guest('Eve', '::ffff:203.0.113.7'), /banned/);
  assert.ok(users._guest('Eve', '127.0.0.1'));
});

test('hateful signs and world names are refused with a sentence, ordinary ones stay untouched', async () => {
  const world = await s.kernel.worlds.create({ name: 'Annville', template: 'core:studio', ownerId: ann.me.id });
  const settings = patch => ann.request('world.settings', { id: world.id, patch });
  await refused(settings({ name: `${HATE} town` }), /name hurts people/);
  await refused(settings({ name: `${RUDE} town` }), /does not belong in a name/);
  await refused(settings({ blurb: `no ${HATE}s` }), /hurt people/);
  assert.equal((await settings({ name: 'Scunthorpe Pier', blurb: `a ${RUDE} good pier`, tags: ['calm'] })).world.name, 'Scunthorpe Pier');
  assert.equal(s.kernel.worlds.get(world.id).blurb, `a ${RUDE[0]}*** good pier`);

  await ann.enter(world.id);
  const [x, y, z] = world.spawn;
  const type = s.kernel.reg.props.all().find(d => d.schema?.text && !d.hidden).id;
  const sign = data => ann.request('prop.place', { type, x: x + 2, y, z, data });
  await refused(sign({ text: HATE }), /cannot stand here/);
  const { prop } = await sign({ text: 'WET  PAINT!!', color: '#ff8800' });
  assert.equal(prop.data.text.replace(/\s+/g, ' '), 'WET PAINT!!');
  await refused(ann.request('prop.update', { id: prop.id, patch: { data: { text: [...HATE].join('.') } } }), /cannot stand here/);
  assert.equal((await ann.request('prop.update', { id: prop.id, patch: { data: { text: `oh ${RUDE}` } } })).prop.data.text, `oh ${RUDE[0]}***`);
});

test('a world taken off the map stays there until staff allow it again', async () => {
  const world = await s.kernel.worlds.create({ name: 'Bad Taste', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
  const { again } = await bob.request('accounts.report', { kind: 'world', id: world.id, reason: 'look' });
  assert.equal(again, false);
  const r = (await mod.request('accounts.desk', {})).reports.find(x => x.targetId === world.id);
  assert.equal(r.evidence.world.name, 'Bad Taste'); assert.equal(r.person.name, 'Ann');
  await mod.request('accounts.hide', { world: world.id, reason: 'Pictures nobody should see', report: r.id });
  const live = s.kernel.worlds.get(world.id);
  assert.equal(live.visibility, 'unlisted');
  await refused(ann.request('world.settings', { id: world.id, patch: { visibility: 'public' } }), /out of the atlas/);
  await refused(ann.request('worlds.ignite', { world: world.id }), /out of the atlas/);
  s.kernel.worlds.update(world.id, { visibility: 'public' });            // another module by mistake
  await sleep(50);
  assert.equal(live.visibility, 'unlisted');
  await refused(mod.request('world.settings', { id: world.id, patch: { visibility: 'public', name: 'much too long '.repeat(12) } }), /./);
  s.kernel.worlds.update(world.id, { visibility: 'public' });            // a change by staff that was refused opens nothing
  await sleep(50);
  assert.equal(live.visibility, 'unlisted');
  await mod.request('world.settings', { id: world.id, patch: { visibility: 'public' } });
  await sleep(50);
  assert.equal(live.visibility, 'public');
});

test('everything is in the log, and the log cannot be changed', async () => {
  const { entries } = await mod.request('accounts.log', {}), acts = entries.map(e => e.action);
  for (const act of ['role', 'warn', 'mute', 'lift', 'kick', 'ban', 'hide', 'show']) assert.ok(acts.includes(act), act);
  assert.ok(entries.every(e => e.byName && e.targetName));
  assert.throws(() => s.kernel.db.run("UPDATE accounts_log SET detail = 'x'"), /append-only/);
  assert.throws(() => s.kernel.db.run('DELETE FROM accounts_log'), /append-only/);
});

test('finding people and reading their page', async () => {
  const { people } = await mod.request('accounts.find', { text: 'da' });
  assert.deepEqual(people.map(p => [p.name, p.banned]), [['Dan', true]]);
  assert.ok(ids((await mod.request('accounts.find', { text: '' })).people).includes(bob.me.id));
  assert.equal((await mod.request('accounts.find', { text: '%' })).people.length, 0);
  const page = await mod.request('accounts.person', { id: people[0].id });
  assert.equal(page.ban.reason, 'Threats'); assert.equal(page.history.length, 1); assert.equal(page.whyNot, null);
  assert.match((await mod.request('accounts.person', { id: ida.me.id })).whyNot, /Only an admin/);
});

test('bans and mutes survive a restart', async () => {
  await mod.request('accounts.punish', { id: bob.me.id, kind: 'mute', minutes: 0, reason: 'For good' });
  const cookie = bob.cookie;
  await s.stop();
  s = await server({ only: ['core', 'accounts', 'social', 'worlds'], port: PORT, data: DATA });
  const again = await s.client({ name: 'Bob', cookie });
  await again.enter('overglass');
  assert.deepEqual(await again.next('accounts.muted').then(d => [d.until, d.reason]), [0, 'For good']);
  await refused(again.request('social.say', { channel: 'here', text: 'hello?' }), /muted/);
  assert.equal((await call(`${s.url}/api/login`, { method: 'POST', body: { name: 'Dan', password: PASS } })).status, 403);
});
