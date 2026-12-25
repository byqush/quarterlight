// A name is what people see: nobody wears the name of somebody else with an invisible sign in it. And nobody keeps the owner of a name out of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { ROOT } from '../../../tools/lib-args.mjs';
import { addressOf } from '../../../server/kernel/users-secrets.js';
import * as kernelUsers from '../../../server/kernel/users.js';
import * as forgotten from '../server/forgotten.js';

const { accountsOf } = forgotten, newPassword = (...of) => forgotten.newPassword(...of, kernelUsers);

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
  for (const name of ['KerneI', 'lda', 'Adm1n', 'Kerne1', 'Officia1', 'Co1lector', 'M0derator 3', 'GM', '\u041C\u041E\u0500', '\u13C0\u13B7']) assert.match((await guest(name)).json.error, /reserved/, name);
  for (const name of ['Captain Lull', 'Captain LuII', 'Captain LuII 2', 'Bo LarkIn', 'lmani Vesper', 'Sable Qui1l', 'Captain Lu11', 'Bo 1arkin']) assert.match((await guest(name)).json.error, /reserved/, `${name}: somebody who lives in the city`);
  for (const name of ['Lan', 'Lill', 'Luke', 'Paul L', 'Elia', 'Ella', 'KAI', 'Kal', 'Leila', 'Lella', 'Ali', 'All', 'Max 0', 'Max10', 'Boss 3']) assert.equal((await guest(name)).json.me?.name, name);
  // Nor is a 1 between letters anything else than the letter it looks like. Behind a name it stays a number, unless that very name is there.
  await s.client({ name: 'Carl', password: PASS });
  await s.client({ name: 'Mira', password: PASS });
  for (const [name, taken] of [['Car1', 'Carl'], ['M1ra', 'Mira'], ['1an', 'Ian'], ['Pau1', 'Paul'], ['C a r 1', 'Carl']]) assert.equal((await guest(name)).json.taken, taken, name);
  for (const name of ['Bob 1', 'Room 12', 'Max 1', 'R2D1', 'Unit 1b', 'Bobi', 'Leon11', 'Lila 1']) assert.equal((await guest(name)).json.me?.name, name);
  // With two of them each is read by itself. And whoever was here first keeps the name, also when it is the one with the 1.
  for (const name of ['Milani', 'Allen', 'Be1a']) await s.client({ name, password: PASS });
  for (const [name, taken] of [['Mi1an1', 'Milani'], ['M1l4n1', undefined], ['A11en', 'Allen'], ['Bela', 'Be1a'], ['Beia', 'Be1a']]) assert.equal((await guest(name)).json.taken, taken, name);
  assert.match((await s.http('POST', '/api/signup', { name: 'Bela', password: PASS })).json.error, /Bela looks too much like Be1a, and Be1a is here already/);
  const cat = await s.client({ name: 'Cat' });
  await assert.rejects(cat.request('me.update', { name: 'Boss\u{E0102}' }), /already has that name/);
  await assert.rejects(cat.request('me.update', { initials: '\u3164\u3164\u3164' }), /exactly three/);
  await assert.rejects(cat.request('me.update', { initials: '\u0406DA' }), /taken for good/);
  assert.equal(users._fold(' B\u034Foss-Man '), 'boss man');

  // Names of all the world go on being names, and whatever is invisible in them is simply left out.
  for (const name of ['DJ \u0421\u0430\u0448\u0430', '\u0421\u0430\u0448\u0430', 'DJ\u592A\u90CE', '\u0410\u043D\u043D\u0430 2', '\u0393\u03B9\u03CE\u03C1\u03B3\u03BF\u03C2', '\u00B5Fan', 'Zo\u00EB', '\u0905\u0928\u093F\u0924\u093E', 'Jos\u00E9-Maria']) assert.equal((await guest(name)).json.me?.name, name);
  assert.equal((await guest('Zed\uFE0F')).json.me.name, 'Zed');
});

test('spaces, accents and capitals make no second name', async t => {
  const s = await start(t), guest = name => s.http('POST', '/api/guest', { name }), signup = name => s.http('POST', '/api/signup', { name, password: PASS });
  const ann = await s.client({ name: 'Ann', password: PASS });
  await s.client({ name: 'Zoe', password: PASS });
  await s.client({ name: 'Paul 10', password: PASS });
  for (const [name, taken] of [['An n', 'Ann'], ['A n n', 'Ann'], ['a-n_N', 'Ann'], ['\u00C1nn', 'Ann'], ['A\u0301n\u0303 n', 'Ann'], ['\u0410 nn', 'Ann'], ['Zo\u00EB', 'Zoe'], ['Z\u00F8e', 'Zoe'], ['Z 0 e', 'Zoe'], ['PauI1 0', 'Paul 10'], ['Pau l 1O', 'Paul 10']]) assert.equal((await guest(name)).json.taken, taken, name);
  assert.match((await signup('An n')).json.error, /An n looks too much like Ann, and Ann is here already/, 'she reads whose name it is');
  assert.match((await signup('ANN')).json.error, /already taken/);
  for (const name of ['\u00CDda', 'I da', 'A d m i n', '\u00C4dmin 3']) assert.match((await guest(name)).json.error, /reserved/, name);
  for (const name of ['Anna', 'Hanne', 'KA I', 'Kal', '\u0905\u0928\u093F\u0924\u093E', '\u0905\u0928\u0924', '\u304B\u3093', '\u304C\u3093']) assert.equal((await guest(name)).json.me?.name, name, 'signs that are half of a letter stay');
  // Between guests the number comes by itself, and it is not the number somebody else has.
  assert.equal((await guest('Cat')).json.me.name, 'Cat');
  assert.equal((await guest('Cat2')).json.me.name, 'Cat2');
  assert.equal((await guest('C at')).json.me.name, 'C at 3');
  // She may write her own name as she likes. Whoever is spoken to is never somebody with a longer name.
  assert.equal((await ann.request('me.update', { name: 'An-N' })).me.name, 'An-N');
  assert.equal(s.kernel.users.byName('Ann a')?.name ?? null, null, '"/w Ann a coin" is not for Anna');
  assert.equal(s.kernel.users._isNameOf(ann.me, '\u00C1nn'), true);
  assert.equal(s.kernel.users._isNameOf(ann.me, 'Anna'), false);
});

test('a guest who loses the name to an account while away reads about it', async t => {
  const s = await start(t), gus = await s.client({ name: 'Zo\u00EB' });
  await gus.close();
  await sleep(100);
  await s.client({ name: 'Zoe', password: PASS });
  const back = await s.client({ cookie: gus.cookie });
  assert.equal(back.me.name, 'Zo\u00EB 2');
  await back.enter('overglass');
  assert.match((await back.next('notice', d => /took the name/.test(d.text), 6000)).text, /took the name Zoe while you were away, which looks like yours, so you are called Zo\u00EB 2 now/);
  // Whoever is here keeps it, and the other one reads whose name it looks like.
  await s.client({ name: 'Paul' });
  assert.match((await s.http('POST', '/api/signup', { name: 'Pau1', password: PASS })).json.error, /A guest called Paul is playing right now, and Pau1 looks too much like it/);
});

test('two such names from before both stay, and both still open their own door', async t => {
  const data = path.join(ROOT, '.tmp', 'L09', `data-spaces-${process.pid}`);
  let s = null;
  t.after(async () => { await s?.stop(); fs.rmSync(data, { recursive: true, force: true }); });
  s = await server({ only: ['core', 'accounts'], data });
  for (const name of ['Ann', 'Second', 'Third']) assert.equal((await s.http('POST', '/api/signup', { name, password: PASS })).status, 200);
  const ids = ['Ann', 'Second', 'Third'].map(name => s.kernel.users.byName(name).id);
  for (const [i, name, key] of [[1, 'An n', 'an n'], [2, '\u00C1nn', '\u00E1nn']]) s.kernel.db.run('UPDATE users SET name = ?, name_key = ?, look = ?, strokes = ? WHERE id = ?', name, key, key, key, ids[i]);
  s.kernel.db.run('UPDATE users SET plain = NULL, plain_strokes = NULL');                 // as in a database that has never been compared like this
  await s.stop();
  s = await server({ only: ['core', 'accounts'], data });
  for (const [i, name] of ['Ann', 'An n', '\u00C1nn'].entries()) {
    const { json, cookie } = await s.http('POST', '/api/login', { name, password: PASS });
    assert.deepEqual([json.me?.id, json.me?.name], [ids[i], name]);
    if (i === 1) {
      const c = await s.client({ name, password: PASS });
      assert.equal((await c.request('me.update', { name: 'AN N' })).me.name, 'AN N', 'she can still write it larger');
      await assert.rejects(c.request('me.update', { name: 'A nn' }), /looks too much like Ann/, 'but it is no way to come closer');
      assert.ok(cookie);
    }
  }
  assert.equal((await s.http('POST', '/api/guest', { name: 'A n n' })).json.taken, 'Ann');
});

test('whoever has forgotten everything gets a new password on this computer, with the server stopped', async t => {
  const data = path.join(ROOT, '.tmp', 'L09', `data-forgotten-${process.pid}`);
  let s = null;
  t.after(async () => { await s?.stop(); fs.rmSync(data, { recursive: true, force: true }); });
  assert.deepEqual(accountsOf(data), []);
  assert.match((await newPassword(data, 'Ann', NEXT)).text, /nobody has played on this computer/);
  assert.equal(fs.existsSync(data), false, 'and looking makes no database');
  s = await server({ only: ['core', 'accounts'], data });
  const ann = await s.client({ name: 'Ann', password: PASS }), code = (await s.http('POST', '/api/account/recovery', { password: PASS }, ann.cookie)).json.code;
  await s.client({ name: 'Bob', password: PASS });
  await s.http('POST', '/api/guest', { name: 'Gus' });
  const running = await newPassword(data, 'Ann', NEXT);
  assert.deepEqual([running.ok, /still running.*Nothing was changed/.test(running.text)], [false, true]);
  assert.equal((await s.http('POST', '/api/login', { name: 'Ann', password: PASS })).status, 200, 'the running server has noticed nothing');
  await s.stop();

  assert.deepEqual(accountsOf(data).map(p => [p.name, p.role]), [['Ann', 'admin'], ['Bob', 'user']]);
  for (const [name, password, why] of [['Nobody', NEXT, /Nobody here is called Nobody/], ['Gus', NEXT, /Gus is a guest/], ['Ann', 'short', /at least 8/], [null, NEXT, /Nobody here/]]) {
    const r = await newPassword(data, name, password);
    assert.deepEqual([r.ok, r.name], [false, null]);
    assert.match(r.text, why);
  }
  const done = await newPassword(data, ' ann ', NEXT);
  assert.deepEqual([done.ok, done.name], [true, 'Ann'], done.text);

  s = await server({ only: ['core', 'accounts'], data });
  const login = password => s.http('POST', '/api/login', { name: 'Ann', password });
  assert.equal((await login(PASS)).status, 401);
  assert.equal((await login(code)).status, 401, 'the paper has ended too');
  assert.equal((await s.http('GET', '/api/boot', undefined, ann.cookie)).json.me, null, 'and so has the browser that was signed in');
  const again = await s.client({ name: 'Ann', password: NEXT });
  assert.equal(again.me.role, 'admin');
  await again.enter('overglass');
  assert.deepEqual(await again.next('accounts.way'), { kind: 'own', world: null }, 'the way to a password of her own');
  assert.match((await again.next('notice', d => /new password/.test(d.text), 5000)).text, /If it was not you, somebody else has used this computer/, 'she runs the place: there is nobody else to talk to');
  await again.request('accounts.way', { kind: 'own' });
  assert.equal(s.kernel.store._for('accounts').get(`user:${again.me.id}`, 'reset', null), null, 'once');
  const [line] = (await again.request('accounts.log', {})).entries;
  assert.deepEqual([line.byName, line.action, line.targetName], ['The house', 'password', 'Ann']);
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
