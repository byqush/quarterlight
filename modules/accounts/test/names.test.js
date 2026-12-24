// A name is what people see: nobody wears the name of somebody else with an invisible sign in it. And nobody keeps the owner of a name out of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { ROOT } from '../../../tools/lib-args.mjs';
import { addressOf } from '../../../server/kernel/users-secrets.js';

const PASS = 'a long password', NEXT = 'another long password';
const start = async (t, opts = {}) => { const s = await server({ only: ['core', 'accounts'], ...opts }); t.after(() => s.stop()); return s; };

test('a name that looks like another one is that name', async t => {
  const s = await start(t), { users } = s.kernel, guest = name => s.http('POST', '/api/guest', { name });
  await s.client({ name: 'Boss', password: PASS });
  await s.client({ name: 'Cap', password: PASS });
  for (const name of ['Boss\u034F', 'Bo\uFE0Fss', 'Boss\uFE0E', '\u3164Boss', 'Boss\u{E0100}', 'B\u200Doss', '\uA4D0\uA4F3\uA4E2\uA4E2']) assert.equal((await guest(name)).json.taken, 'Boss', JSON.stringify(name));
  assert.equal((await guest('\u0421\u0430\u0440')).json.taken, 'Cap', 'a word of nothing but twins');
  for (const name of ['B\u043Ess', 'B\u03BFss', 'Bo\u0585ss', 'B\u07C0ss']) assert.match((await guest(name)).json.error, /two alphabets/, JSON.stringify(name));
  for (const name of ['Admin\u034F', 'Mod\u{E0101} 7', '\u13A0dmin']) assert.match((await guest(name)).json.error, /reserved|two alphabets/, JSON.stringify(name));
  assert.match((await guest('\u3164\u3164')).json.error, /2 to 20/, 'nobody is called nothing');
  assert.equal((await s.http('POST', '/api/signup', { name: 'Boss\u{E0101}', password: PASS })).status, 400);
  // A capital I is a small l to everybody who reads it. But a name in capitals, or one with a capital L, is a name of its own.
  await s.client({ name: 'Paul', password: PASS });
  await s.client({ name: 'Ian', password: PASS });
  for (const [name, taken] of [['PauI', 'Paul'], ['Pau\u01C0', 'Paul'], ['lan', 'Ian'], ['ian', 'Ian'], ['B0ss', 'Boss']]) assert.equal((await guest(name)).json.taken, taken, name);
  for (const name of ['KerneI', 'lda', 'Adm1n', 'M0derator 3', 'GM', '\u041C\u041E\u0500', '\u13C0\u13B7']) assert.match((await guest(name)).json.error, /reserved/, name);
  for (const name of ['Lan', 'Elia', 'Ella', 'KAI', 'Kal', 'Leila', 'Lella', 'Ali', 'All', 'Max 0', 'Max10', 'Boss 3']) assert.equal((await guest(name)).json.me?.name, name);
  const cat = await s.client({ name: 'Cat' });
  await assert.rejects(cat.request('me.update', { name: 'Boss\u{E0102}' }), /already has that name/);
  await assert.rejects(cat.request('me.update', { initials: '\u3164\u3164\u3164' }), /exactly three/);
  await assert.rejects(cat.request('me.update', { initials: '\u0406DA' }), /taken for good/);
  assert.equal(users._fold(' B\u034Foss-Man '), 'boss man');

  // Names of all the world go on being names, and whatever is invisible in them is simply left out.
  for (const name of ['DJ \u0421\u0430\u0448\u0430', '\u0421\u0430\u0448\u0430', 'DJ\u592A\u90CE', '\u0410\u043D\u043D\u0430 2', '\u0393\u03B9\u03CE\u03C1\u03B3\u03BF\u03C2', '\u00B5Fan', 'Zo\u00EB', '\u0905\u0928\u093F\u0924\u093E', 'Jos\u00E9-Maria']) assert.equal((await guest(name)).json.me?.name, name);
  assert.equal((await guest('Zed\uFE0F')).json.me.name, 'Zed');
});

test('names from before: everybody can still sign in, and only a twin gets a number', async t => {
  const data = path.join(ROOT, '.tmp', 'L09', `data-names-${process.pid}`);
  let s = null;
  t.after(async () => { await s?.stop(); fs.rmSync(data, { recursive: true, force: true }); });
  s = await server({ only: ['core', 'accounts'], data });
  const make = name => s.http('POST', '/api/signup', { name, password: PASS });
  for (const name of ['Boss', 'Twin', 'Lone', 'Toma', 'Rusa']) assert.equal((await make(name)).status, 200);
  const before = { Twin: 'Boss\u034F', Lone: 'Zoe\uFE0F', Rusa: '\u0422\u043E\u043C\u0430' }, ids = {};
  for (const [now, old] of Object.entries(before)) {
    ids[now] = s.kernel.users.byName(now).id;
    s.kernel.db.run('UPDATE users SET name = ?, name_key = ? WHERE id = ?', old, old.toLowerCase(), ids[now]);
  }
  s.kernel.db.run('UPDATE users SET look = NULL');
  await s.stop();
  s = await server({ only: ['core', 'accounts'], data });
  const login = async name => { const r = await s.http('POST', '/api/login', { name, password: PASS }); return r.json.me && [r.json.me.id, r.json.me.name]; };
  assert.deepEqual(await login('Boss\u034F'), [ids.Twin, 'Boss 2'], 'the way it was always typed');
  assert.deepEqual(await login('Boss 2'), [ids.Twin, 'Boss 2'], 'and the way it reads now');
  assert.equal((await login('Boss'))[1], 'Boss');
  assert.deepEqual(await login('Zoe'), [ids.Lone, 'Zoe'], 'nobody else looks like that, so there is no number');
  assert.deepEqual(await login(before.Rusa), [ids.Rusa, before.Rusa], 'an honest name in another alphabet stays, also beside its twin');
  assert.equal((await login('Toma'))[1], 'Toma');
  const twin = await s.client({ name: 'Boss 2', password: PASS });
  await twin.enter('overglass');
  assert.match((await twin.next('notice', d => /Boss 2/.test(d.text), 5000)).text, /looked exactly like another/);
});

test('a stranger who guesses waits, and the owner of the name does not', async t => {
  const s = await start(t), from = { ip: null };
  s.kernel.http._server.prependListener('connection', c => { if (from.ip) Object.defineProperty(c, 'remoteAddress', { value: from.ip }); });
  const as = async (ip, where, body, cookie) => { from.ip = ip; try { return await s.http('POST', where, body, cookie); } finally { from.ip = null; } };
  const ANN = '203.0.113.20', HIM = '203.0.113.66', wrong = name => as(HIM, '/api/login', { name, password: 'no no no no' });
  const ann = await as(ANN, '/api/signup', { name: 'Ann', password: PASS });
  const still = performance.now();
  t.mock.method(performance, 'now', () => still);           // the first pause is one second, and a busy machine takes longer than that for one try
  assert.deepEqual([await wrong('Ann'), await wrong('ann'), await wrong('Ann\u034F'), await wrong('Ann\uFE0F'), await wrong('-Ann'), await wrong('Ann')].map(r => r.status), [401, 401, 401, 401, 401, 429], 'another way of writing it is no new allowance');
  assert.equal((await as(ANN, '/api/account/recovery', { password: PASS }, ann.cookie)).status, 200);
  assert.equal((await as(ANN, '/api/login', { name: 'Ann', password: PASS })).status, 200);
  assert.equal((await wrong('Ann')).status, 429, 'her success forgives him nothing');
  // Somebody in the same house shares her address, but not her open browser.
  for (let i = 0; i < 6; i++) await as(ANN, '/api/login', { name: 'Ann', password: 'no no no no' });
  assert.equal((await as(ANN, '/api/login', { name: 'Ann', password: PASS })).status, 429);
  const prove = password => as(ANN, '/api/account/recovery', { password }, ann.cookie);
  assert.equal((await prove(PASS)).status, 200, 'she can still print a code, change her password or leave');
  for (let i = 0; i < 5; i++) assert.equal((await prove('no no no no')).status, 403);
  assert.equal((await prove(PASS)).status, 429, 'and an open browser is no place to guess either');
  assert.deepEqual(['203.0.113.7', '::1', 'fe80::1:2', '2001:db8:1:2:3:4:5:6', '2001:db8::7', '2001:db8:1:2::9'].map(addressOf), ['203.0.113.7', '::1', 'fe80::1:2', '2001:db8:1:2', '2001:db8:0:0', '2001:db8:1:2']);
});

test('a new password ends the recovery code that somebody else may have printed', async t => {
  const s = await start(t), post = (where, body, cookie) => s.http('POST', where, body, cookie), login = password => post('/api/login', { name: 'Ann', password });
  const ann = await s.client({ name: 'Ann', password: PASS }), thief = await login(PASS), { code } = (await post('/api/account/recovery', { password: PASS }, thief.cookie)).json;
  const changed = await post('/api/account/password', { current: PASS, next: NEXT }, ann.cookie);
  assert.deepEqual([changed.status, changed.json.hasRecovery, changed.json.recoveryAt], [200, false, null], 'so the page offers to print a new one');
  assert.equal((await login(code)).status, 401);
  assert.equal((await login(NEXT)).status, 200);
});

test('when nothing can be written, closing a page stops nobody else', async t => {
  const s = await start(t), { db, log, users } = s.kernel, ann = await s.client({ name: 'Ann' }), ben = await s.client({ name: 'Ben' });
  await ann.enter('overglass'); await ben.enter('overglass');
  const said = [], { error } = log, offline = s.kernel.bus.next('user:offline', 2000);
  log.error = (...words) => said.push(words.join(' '));
  db.raw.exec('PRAGMA query_only = 1');                    // every write is refused at once, as on a full disk
  try {
    ben.ws.close(1000);
    assert.equal((await offline).user.name, 'Ben', 'the others hear of it all the same');
    await sleep(50);
  } finally { db.raw.exec('PRAGMA query_only = 0'); log.error = error; }
  assert.match(said.join('\n'), /last here could not be saved/);
  assert.ok(Date.now() - users.get(ben.me.id).seen < 5000);
  assert.equal(ann.open, true);
  assert.equal(await ann.request('clock', { c: 1 }).then(r => r.c), 1);
});
