// Your name is yours: password, recovery code, devices, signing out and leaving for good, on a real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, call, sleep } from '../../../tools/testkit.mjs';
import { deviceOf, newCode, readCode } from '../../../server/kernel/users-secrets.js';

const PASS = 'correct horse', NEXT = 'battery staple';
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';

let s;
test.before(async () => { s = await server({ only: ['core', 'accounts'] }); await s.client({ name: 'Boss', password: PASS }); });
test.after(() => s.stop());

/** Another browser of the same person, without a socket. */
async function device(name, password = PASS) {
  const res = await s.http('POST', '/api/login', { name, password });
  assert.equal(res.status, 200, res.json?.error);
  return res.cookie;
}
const post = (cookie, path, body = {}) => s.http('POST', path, body, cookie);
const look = async cookie => (await s.http('GET', '/api/account', undefined, cookie)).json;
const signedIn = async cookie => (await s.http('GET', '/api/boot', undefined, cookie)).json.me !== null;
const inRoom = id => s.kernel.rooms.ofUser(id) !== null;
/** Resolves with the close code of a client's line, and fails when that takes longer than a second. */
const ended = client => Promise.race([
  new Promise(done => { if (client.ws.readyState === 3) done(client.ws._closeCode); else client.ws.once('close', done); }),
  sleep(1000).then(() => { throw new Error(`${client.name} is still connected after a second`); }),
]);

test('codes and devices are readable for people', () => {
  const code = newCode();
  assert.match(code, /^[A-Z0-9]{16}$/);
  assert.doesNotMatch(Array.from({ length: 200 }, newCode).join(''), /[0OB8IL12Z5S6U]/);
  assert.equal(readCode(` ${code.slice(0, 4).toLowerCase()} - ${code.slice(4, 8)}\u2013${code.slice(8)} `), code);
  for (const no of ['', 'short', 'O'.repeat(16), `${code}A`, null, 7, 'x'.repeat(5000)]) assert.equal(readCode(no), null);
  assert.equal(deviceOf(EDGE), 'Edge on Windows');
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'), 'Safari on Mac');
  assert.equal(deviceOf('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0'), 'Firefox on Android');
  assert.equal(deviceOf('<img src=x> Windows'), 'A browser on Windows');
  assert.equal(deviceOf(undefined), 'Unknown device');
});

test('a guest, then an account: the same browser stays the same device', async () => {
  const gus = await s.client({ name: 'Gus' }), before = await look(gus.cookie);
  assert.equal(before.guest, true); assert.equal(before.hasRecovery, false); assert.equal(before.recovered, false); assert.equal(before.devices.length, 1);
  assert.equal(before.devices[0].current, true);
  assert.match((await post(gus.cookie, '/api/account/password', { next: NEXT })).json.error, /guest/);
  assert.match((await post(gus.cookie, '/api/account/recovery', { password: PASS })).json.error, /guest/);

  const claimed = await post(gus.cookie, '/api/claim', { password: PASS }), after = await look(claimed.cookie);
  assert.equal(after.guest, false); assert.deepEqual(after.devices.map(d => d.id), before.devices.map(d => d.id));
  const changed = await post(claimed.cookie, '/api/account/password', { current: PASS, next: NEXT });
  assert.equal(changed.status, 200, changed.json.error);
  await sleep(150);
  assert.equal(gus.open, true, 'the line that was opened before the claim belongs to this browser still');
  assert.equal((await s.http('GET', '/api/account')).status, 401);
});

test('changing the password ends the other browsers with a reason, this one stays', async () => {
  const ann = await s.client({ name: 'Ann', password: PASS });
  await ann.enter('overglass');
  const other = await device('Ann'), third = await device('Ann');
  assert.equal((await look(other)).devices.length, 3);
  assert.equal((await look(other)).devices.filter(d => d.online).length, 1);
  for (const [body, says] of [[{ next: NEXT }, /enter your password/], [{ current: 'wrong', next: NEXT }, /not your password/], [{ current: PASS, next: 'short' }, /8 characters/], [{ current: PASS, next: PASS }, /already have/]]) {
    const res = await post(other, '/api/account/password', body);
    assert.ok(res.status >= 400); assert.match(res.json.error, says);
  }
  assert.equal(ann.open, true);
  const res = await post(other, '/api/account/password', { current: PASS, next: NEXT });
  assert.equal(res.status, 200); assert.equal(res.json.devices.length, 1);
  assert.equal(await ended(ann), 4001);
  assert.match(ann.kicked, /password of this name was changed/);
  assert.equal(inRoom(ann.me.id), false);
  assert.deepEqual([await signedIn(ann.cookie), await signedIn(third), await signedIn(other)], [false, false, true]);
  assert.equal((await s.http('POST', '/api/login', { name: 'Ann', password: PASS })).status, 401);

  const back = await s.client({ name: 'Ann', password: NEXT }), away = await device('Ann', NEXT);
  assert.equal((await post(back.cookie, '/api/account/password', { current: NEXT, next: PASS })).status, 200);
  await sleep(200);
  assert.equal(back.open, true); assert.equal(await signedIn(away), false);
});

test('a recovery code opens the door once and then allows a new password without the old one', async () => {
  const ben = await s.client({ name: 'Ben', password: PASS });
  assert.equal((await post(ben.cookie, '/api/account/recovery', { password: 'wrong' })).status, 403);
  const first = (await post(ben.cookie, '/api/account/recovery', { password: PASS })).json.code, { code } = (await post(ben.cookie, '/api/account/recovery', { password: PASS })).json;
  assert.match(code, /^[A-Z0-9]{16}$/); assert.notEqual(code, first);
  assert.equal((await look(ben.cookie)).hasRecovery, true);
  assert.ok(!JSON.stringify(s.kernel.db.all('SELECT * FROM users')).includes(code), 'only a hash is saved');
  const old = await s.http('POST', '/api/login', { name: 'Ben', password: first });
  assert.equal(old.status, 401); assert.match(old.json.error, /recovery code/);

  // Three browsers at the same moment: one gets in.
  const all = await Promise.all([1, 2, 3].map(() => s.http('POST', '/api/login', { name: 'ben', password: code.toLowerCase().replace(/(.{4})(?=.)/g, '$1-') })));
  assert.equal(all.filter(r => r.status === 200).length, 1);
  const { cookie } = all.find(r => r.status === 200), seen = await look(cookie);
  assert.equal(seen.recovered, true); assert.equal(seen.hasRecovery, false);
  assert.equal((await s.http('POST', '/api/login', { name: 'Ben', password: code })).status, 401);

  assert.match((await post(ben.cookie, '/api/account/password', { next: NEXT })).json.error, /enter your password/, 'only the browser that used the code may skip it');
  const changed = await post(cookie, '/api/account/password', { next: NEXT });
  assert.equal(changed.status, 200, changed.json.error); assert.equal(changed.json.recovered, false);
  assert.match((await post(cookie, '/api/account/password', { next: PASS })).json.error, /enter your password/, 'once');
  assert.equal(await ended(ben), 4001);
  assert.equal((await s.http('POST', '/api/login', { name: 'Ben', password: NEXT })).status, 200);
});

test('signing out: this browser quietly, another one with a reason', async () => {
  const cat = await s.client({ name: 'Cat', password: PASS });
  await cat.enter('overglass');
  const other = await device('Cat'), third = await device('Cat'), { devices } = await look(other), here = devices.find(d => d.online);
  assert.match((await post(other, '/api/account/signout', { id: devices[0].id })).json.error, /browser you are using/);
  assert.equal((await post(other, '/api/account/signout', { id: 'nonsense' })).status, 404);
  const stranger = await s.client({ name: 'Stranger', password: PASS });
  assert.equal((await post(stranger.cookie, '/api/account/signout', { id: here.id })).status, 404);
  assert.equal(cat.open, true);
  assert.equal((await post(other, '/api/account/signout', { id: here.id })).json.devices.length, 2);
  assert.equal(inRoom(cat.me.id), false);
  assert.equal(await ended(cat), 4001); assert.match(cat.kicked, /signed out from another/);
  assert.equal((await post(other, '/api/account/signout', { others: true })).json.devices.length, 1);
  assert.deepEqual([await signedIn(third), await signedIn(other)], [false, true]);

  const dan = await s.client({ name: 'Dan', password: PASS });
  await dan.enter('overglass');
  const quiet = await device('Dan');
  await post(quiet, '/api/logout');
  await sleep(100);
  assert.equal(dan.open, true, 'signing out elsewhere does not end this line');
  await post(dan.cookie, '/api/logout');
  assert.equal(inRoom(dan.me.id), false, 'gone from the room before the answer is here');
  assert.equal(await ended(dan), 1000); assert.equal(dan.kicked, null);

  const eve = await s.client({ name: 'Eve' });
  await post(eve.cookie, '/api/guest', { name: 'Fay' });
  assert.equal(await ended(eve), 4001); assert.match(eve.kicked, /Fay signed in with this browser/);
});

test('guessing is slow on every door, and all doors share one allowance', async t => {
  const own = await server({ only: ['core', 'accounts'] });          // wrong guesses also count for the address, which the other tests share
  t.after(() => own.stop());
  for (const [name, path, body] of [['Slow A', 'password', { current: 'no', next: NEXT }], ['Slow B', 'recovery', { password: 'no' }], ['Slow C', 'delete', { password: 'no' }]]) {
    const who = await own.client({ name, password: PASS });
    const tries = await Promise.all(Array.from({ length: 9 }, () => own.http('POST', `/api/account/${path}`, { ...body, name }, who.cookie)));
    assert.deepEqual([403, 429].map(code => tries.filter(r => r.status === code).length), [5, 4], path);
    assert.match(tries.find(r => r.status === 429).json.error, /wait \d+ second/);
    assert.equal((await own.http('POST', '/api/login', { name, password: PASS })).status, 429);
    assert.ok(own.kernel.users.get(who.me.id));
  }
});

test('leaving for good takes everything along and frees the name', async () => {
  const k = s.kernel, kim = await s.client({ name: 'Kim', password: PASS }), { id } = kim.me, friend = await s.client({ name: 'Friend' });
  const world = await k.worlds.create({ name: 'Kims place', template: 'core:void', ownerId: id, visibility: 'public' }), other = await k.worlds.create({ name: 'Not hers', template: 'core:void', ownerId: friend.me.id });
  k.worlds.setRole(other.id, id, 'editor');
  k.scores.define('test:board', { title: 'Test', order: 'high' });
  k.scores.submit('test:board', id, 12);
  k.wallet.grant(id, 40, 'test');
  k.store.set(`user:${id}`, 'note', 1);
  k.db.run("INSERT INTO stacks (id, user_id, item, qty, seq) VALUES ('i_test', ?, 'thing', 1, 999999)", id);
  await kim.enter(world.id); await friend.enter(world.id);
  const elsewhere = await device('Kim');
  assert.deepEqual((await look(elsewhere)).worlds, ['Kims place']);

  assert.match((await post(elsewhere, '/api/account/delete', { name: 'Kym', password: PASS })).json.error, /Type the name Kim/);
  assert.match((await post(elsewhere, '/api/account/delete', { name: 'Kim' })).json.error, /enter your password/);
  const heard = [];
  const offs = [k.bus.on('user:remove', ({ user }) => heard.push(['remove', user.name, k.users.get(id) === user, k.worlds.get(world.id) !== null, k.wallet.balance(id), k.inventory.list(id).length, k.rooms.ofUser(id), k.users.isOnline(id)])),
    k.bus.on('world:remove', () => heard.push(['world'])), k.bus.on('wallet:change', e => heard.push(['coins', e.amount]))];
  const res = await post(elsewhere, '/api/account/delete', { name: 'kim', password: PASS });
  offs.forEach(off => off());
  assert.equal(res.status, 200, res.json.error); assert.deepEqual(res.json, { me: null });
  assert.deepEqual(heard, [['remove', 'Kim', true, true, 40, 1, null, false], ['world'], ['coins', -40]]);
  assert.equal(await ended(kim), 4001); assert.match(kim.kicked, /deleted/);

  assert.deepEqual([k.users.get(id), k.users.byName('Kim'), k.users.card(id), k.worlds.get(world.id)], [null, null, null, null]);
  for (const table of ['stacks', 'scores', 'sessions', 'world_members']) assert.equal(k.db.get(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`, id).n, 0, table);
  assert.equal(k.db.get('SELECT count(*) AS n FROM kv WHERE scope = ?', `user:${id}`).n, 0);
  assert.equal(k.wallet.balance(id), 0); assert.equal(k.db.get('SELECT count(*) AS n FROM ledger WHERE user_id = ?', id).n, 2);
  assert.ok(!JSON.stringify(k.db.get('SELECT * FROM users WHERE id = ?', id)).includes('Kim'));
  assert.equal(await signedIn(elsewhere), false);
  assert.equal((await s.http('POST', '/api/login', { name: 'Kim', password: PASS })).status, 401);
  await sleep(100);
  assert.equal(friend.open, true); assert.equal(k.users.isOnline(id), false);
  const again = await s.client({ name: 'Kim' });
  assert.notEqual(again.me.id, id); assert.equal(again.me.name, 'Kim');
  assert.equal((await post(again.cookie, '/api/account/delete', { name: 'Kim' })).status, 200, 'a guest needs no password');
  assert.equal(await ended(again), 1000); assert.equal(again.kicked, null);
});

test('the only admin leaves last, and what is printed never contains a secret', async () => {
  const t = await server({ only: ['core', 'accounts'] }), lines = [], out = process.stdout.write, err = process.stderr.write;
  process.stdout.write = process.stderr.write = text => { lines.push(String(text)); return true; };
  let code, cookies = [], answers = [];
  try {
    const go = async (path, body, cookie) => { const r = await call(`${t.url}${path}`, { method: 'POST', body, cookie }); answers.push(path.endsWith('/recovery') ? '' : r.text); return r; };
    const boss = await go('/api/signup', { name: 'Boss', password: PASS }), user = await go('/api/signup', { name: 'User', password: PASS });
    cookies = [boss.cookie, user.cookie];
    assert.match((await go('/api/account/delete', { name: 'Boss', password: PASS }, boss.cookie)).json.error, /only one who runs/);
    code = (await go('/api/account/recovery', { password: PASS }, user.cookie)).json.code;
    answers.push((await call(`${t.url}/api/account`, { cookie: user.cookie })).text);
    assert.equal((await go('/api/account/delete', { name: 'User', password: PASS }, user.cookie)).status, 200);
    assert.equal((await go('/api/account/delete', { name: 'Boss', password: PASS }, boss.cookie)).status, 200);
    assert.equal((await go('/api/signup', { name: 'Boss', password: PASS })).json.me.role, 'admin', 'an empty house gets a new host');
    const all = lines.join('') + answers.join('');
    for (const secret of [code, PASS, 'scrypt$', ...cookies.map(c => c.split('=')[1])]) assert.ok(!all.includes(secret));
    assert.doesNotMatch(all, /[0-9a-f]{24}/, 'nothing that looks like a hash');
  } finally { process.stdout.write = out; process.stderr.write = err; await t.stop(); }
});
