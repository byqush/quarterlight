// The server core: database, accounts, HTTP, coins, items, scores and the module loader, on a real server with its own data folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createKernel } from '../server/kernel/index.js';
import { Client } from '../tools/lib-client.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, '.tmp'), { recursive: true });
const TMP = mkdtempSync(join(ROOT, '.tmp', 'server-core-'));
test.after(() => rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

let folders = 0;
const folder = () => join(TMP, `f${++folders}`);

/** Writes a folder of modules: { race: { requires, shared, worlds, server, client } } with source texts. */
function modules(defs) {
  const dir = folder();
  for (const [id, { requires, json, ...parts }] of Object.entries(defs)) {
    const files = { 'module.json': json ?? JSON.stringify({ id, title: id.toUpperCase(), requires }) };
    if (parts.shared) files['shared/index.js'] = parts.shared;
    if (parts.worlds) files['server/worlds.js'] = parts.worlds;
    if (parts.server) files['server/index.js'] = parts.server;
    if (parts.client) files['client/index.js'] = parts.client;
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, id, name)), { recursive: true });
      writeFileSync(join(dir, id, name), text);
    }
  }
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Starts a kernel, notes what is sent to users, and closes it with the test. Expected failures are kept out of the output. */
async function start(t, opts = {}) {
  const kernel = await createKernel({ port: 0, dataDir: folder(), modulesDir: modules({}), quiet: true, ...opts });
  t.after(() => kernel.close());
  kernel.sent = [];
  const toUser = kernel.net.toUser;
  kernel.net.toUser = (id, type, data) => { kernel.sent.push({ id, type, data }); return toUser(id, type, data); };
  return kernel;
}
/** Runs fn while errors of the log are collected instead of printed. */
async function hushed(fn) {
  const write = process.stderr.write, lines = [];
  process.stderr.write = text => { lines.push(String(text)); return true; };
  try { await fn(); } finally { process.stderr.write = write; }
  return lines.join('');
}

function call(kernel, method, path, { body, raw, cookie, headers = {} } = {}) {
  return new Promise((done, stop) => {
    const data = raw ?? (body === undefined ? null : JSON.stringify(body)), { port } = kernel.config;
    const req = http.request({ host: '127.0.0.1', port, method, path, agent: false, headers: {
      ...(method !== 'GET' && { origin: `http://127.0.0.1:${port}` }), ...(data !== null && { 'content-type': 'application/json' }), ...(cookie && { cookie }), ...headers } }, res => {
      const parts = [];
      res.on('data', p => parts.push(p)).on('end', () => {
        const text = Buffer.concat(parts).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* a file */ }
        done({ status: res.statusCode, headers: res.headers, text, json, cookie: res.headers['set-cookie']?.[0].split(';')[0] });
      });
    });
    req.on('error', stop);
    req.end(data ?? undefined);
  });
}
const post = (kernel, path, body, cookie) => call(kernel, 'POST', path, { body, cookie });
const guest = async (kernel, name) => { const r = await post(kernel, '/api/guest', { name }); assert.equal(r.status, 200, r.text); return { ...r.json.me, cookie: r.cookie }; };

// ── database ────────────────────────────────────────────────────────────────
test('nested transactions: an inner failure takes back only its own part', async t => {
  const { db } = await start(t);
  db.migrate(['CREATE TABLE things (n INTEGER)']);
  const all = () => db.all('SELECT n FROM things ORDER BY n').map(r => r.n), heard = [];
  db.tx(() => {
    db.run('INSERT INTO things VALUES (1)'); db._after(() => heard.push('outer'));
    assert.throws(() => db.tx(() => {
      db.run('INSERT INTO things VALUES (2)'); db._after(() => heard.push('inner'));
      db.tx(() => { db.run('INSERT INTO things VALUES (3)'); });
      throw new Error('no');
    }), /no/);
    assert.deepEqual(heard, []);
    db.tx(() => db.run('INSERT INTO things VALUES (4)'));
  });
  assert.deepEqual(all(), [1, 4]); assert.deepEqual(heard, ['outer']);
  assert.throws(() => db.tx(() => { db.tx(() => db.run('INSERT INTO things VALUES (5)')); throw new Error('all'); }), /all/);
  assert.throws(() => db.tx(async () => { db.run('INSERT INTO things VALUES (6)'); }), /synchronous/);
  assert.deepEqual(all(), [1, 4]);
  assert.equal(db.tx(() => 'result'), 'result');
});

test('while another program holds the file: a short lock is waited for, a long one does not freeze the game', async t => {
  const kernel = await start(t), { db } = kernel, other = new DatabaseSync(join(kernel.config.dataDir, 'quarterlight.db'));
  t.after(() => { try { other.close(); } catch { /* closed already */ } });
  const patience = () => db.get('PRAGMA busy_timeout').timeout, write = () => kernel.store.set('global', 'n', 1), turn = () => new Promise(done => setImmediate(done));
  const took = fn => { const t0 = performance.now(); fn(); return performance.now() - t0; }, locked = fn => took(() => assert.throws(fn, /locked/));
  assert.equal(patience(), 1500, 'below the four seconds after which a page gives up a silent line, and long enough for a lock of a second');
  other.exec('BEGIN IMMEDIATE');
  const hasty = locked(() => db._brief(write)), many = took(() => { for (let i = 0; i < 40; i++) assert.throws(() => db._brief(write), /locked/); });
  assert.equal(patience(), 1500);
  const first = locked(write);
  assert.ok(first > 1200, `the first one waits: ${first} ms`);      // a busy computer makes it longer, so the others are compared with it
  assert.ok(hasty < first / 2, 'what is tried again anyway does not wait');
  assert.ok(locked(write) + locked(() => db.tx(write)) < first / 2, 'nothing waits twice in one turn');
  await turn();
  assert.equal(patience(), 750, 'then less and less');
  for (let i = 0; i < 4; i++) { locked(write); await turn(); }
  assert.equal(patience(), 0, 'and in the end not at all, or every write of a long evening would stop everybody for a moment');
  assert.ok(many < first / 2, `forty worlds that want to be saved do not wait one after the other: ${many} ms`);
  other.exec('ROLLBACK');
  write();
  assert.equal(patience(), 1500, 'and as before once a write works');
});

test('the last message with the same key wins, unless it was rolled back', async t => {
  const { db } = await start(t), heard = [];
  db.tx(() => {
    db._after(() => heard.push('a1'), 'a'); db._after(() => heard.push('b')); db._after(() => heard.push('a2'), 'a');
    try { db.tx(() => { db._after(() => heard.push('a3'), 'a'); throw new Error(); }); } catch { /* wanted */ }
  });
  assert.deepEqual(heard, ['b', 'a2']);
});

test('migrations run once per module, keep their order and name the culprit', async t => {
  const dataDir = folder(), a = await start(t, { dataDir });
  a.db._migrate('race', ['CREATE TABLE race_laps (n INTEGER)', 'INSERT INTO race_laps VALUES (1)', 'INSERT INTO race_laps VALUES (1)']);
  a.db._migrate('race', ['CREATE TABLE race_cars (n INTEGER)']);
  assert.throws(() => a.db._migrate('race', ['CREATE TABLE cars (n INTEGER)']), /race_/);
  assert.throws(() => a.db._migrate('race', ['CREATE TABLE race_bad (n INTEGER); INSERT INTO nowhere VALUES (1)']), /migration of "race"/);
  assert.equal(a.db.get("SELECT count(*) AS n FROM sqlite_master WHERE name = 'race_bad'").n, 0);
  await a.close();
  const b = await start(t, { dataDir });
  b.db._migrate('race', ['CREATE TABLE race_laps (n INTEGER)', 'INSERT INTO race_laps VALUES (1)', 'INSERT INTO race_laps VALUES (1)', 'INSERT INTO race_laps VALUES (9)']);
  assert.deepEqual(b.db.all('SELECT n FROM race_laps').map(r => r.n), [1, 1, 9]);
});

test('saved values are private to a module and can be claimed once', async t => {
  const k = await start(t), race = k.store._for('race'), club = k.store._for('club');
  race.set('global', 'x', { deep: [1, null] }); club.set('global', 'x', 2);
  assert.deepEqual(race.get('global', 'x'), { deep: [1, null] }); assert.equal(club.get('global', 'x'), 2);
  assert.equal(race.get('global', 'none', 7), 7);
  assert.equal(race.claim('user:u1', 'gift', 1), true); assert.equal(race.claim('user:u1', 'gift', 2), false); assert.equal(race.get('user:u1', 'gift'), 1);
  race.set('user:u1', 'b', false); assert.deepEqual(race.all('user:u1'), { b: false, gift: 1 });
  race.del('user:u1', 'b'); assert.equal(race.get('user:u1', 'b'), undefined);
  assert.throws(() => race.set('player:1', 'x', 1), /scope/); assert.throws(() => race.set('global', 'x', undefined), /JSON/);
  race.set('world:w1', 'x', 1); k.bus.emit('world:remove', { world: { id: 'w1' } }); assert.deepEqual(race.all('world:w1'), {});
});

// ── people ──────────────────────────────────────────────────────────────────
test('guests get their name, or a number behind it', async t => {
  const k = await start(t);
  assert.equal((await guest(k, '  Ann   Lee ')).name, 'Ann Lee');
  assert.equal((await guest(k, 'ann lee')).name, 'ann lee 2');
  assert.equal((await guest(k, 'ANN-LEE')).name, 'ANN-LEE 3');
  assert.equal((await guest(k, 'Zoë')).name, 'Zoë'); assert.equal((await guest(k, '小林さん')).name, '小林さん'); assert.equal((await guest(k, 'अनिता')).name, 'अनिता');
  await guest(k, 'abcdefghijklmnopqrst'); assert.equal((await guest(k, 'abcdefghijklmnopqrst')).name, 'abcdefghijklmnopqr 2');
  for (const name of ['A', 'x'.repeat(21), '<b>x</b>', 'a/b', '--', 'Ida', 'i d a', 'Collector 12', 'Sterling_Grist', 'ADMIN', 'Quarterlight', 'quarterlight7', 'a\u0301\u0301\u0301\u0301']) {
    const r = await post(k, '/api/guest', { name }); assert.equal(r.status, 400, name); assert.match(r.json.error, /^[A-Z].*\.$/);
  }
  const me = await guest(k, 'Bo');
  assert.equal(me.role, 'guest'); assert.equal(me.guest, true); assert.equal(me.initials, 'BOO'); assert.match(me.color, /^#[0-9a-f]{6}$/); assert.equal(me.avatar, null);
  assert.notEqual((await guest(k, 'Idana')).initials, 'IDA');
});

test('sign-up, claim, login and logout', async t => {
  const k = await start(t), events = [];
  for (const e of ['user:signup', 'user:claim']) k.bus.on(e, ({ user }) => events.push(`${e} ${user.name}`));
  const boss = await post(k, '/api/signup', { name: 'Boss', password: 'long enough' });
  assert.equal(boss.json.me.role, 'admin'); assert.equal(boss.json.me.pass, undefined);
  assert.match(boss.headers['set-cookie'][0], /; HttpOnly; SameSite=Strict; Max-Age=\d{8}$/);
  assert.equal((await post(k, '/api/signup', { name: 'second', password: 'long enough' })).json.me.role, 'user');
  assert.match((await post(k, '/api/signup', { name: 'BOSS', password: 'long enough' })).json.error, /taken/);
  assert.match((await post(k, '/api/signup', { name: 'Third', password: 'short' })).json.error, /8 characters/);

  const ann = await guest(k, 'Ann');
  k.wallet.grant(ann.id, 25, 'test');
  const claimed = await post(k, '/api/claim', { password: ' two  spaces ' }, ann.cookie);
  assert.equal(claimed.json.me.id, ann.id); assert.equal(claimed.json.me.role, 'user'); assert.equal(claimed.json.me.guest, false); assert.equal(k.wallet.balance(ann.id), 25);
  assert.equal((await call(k, 'GET', '/api/boot', { cookie: ann.cookie })).json.me, null, 'the guest session ended');
  assert.equal((await post(k, '/api/claim', { password: 'another one' }, claimed.cookie)).status, 400);
  assert.equal((await post(k, '/api/claim', { password: 'another one' })).status, 401);
  assert.deepEqual(events, ['user:signup Boss', 'user:signup second', 'user:claim Ann']);

  assert.equal((await post(k, '/api/login', { name: 'ann', password: 'two spaces' })).status, 401);
  const back = await post(k, '/api/login', { name: 'ANN', password: ' two  spaces ' });
  assert.equal(back.json.me.id, ann.id);
  const out = await post(k, '/api/logout', {}, back.cookie);
  assert.deepEqual(out.json, { me: null });
  assert.equal((await call(k, 'GET', '/api/boot', { cookie: back.cookie })).json.me, null);
  assert.equal((await call(k, 'GET', '/api/boot', { cookie: claimed.cookie })).json.me.id, ann.id, 'other browsers stay signed in');
});

test('an account takes its name from a guest who left, not from one who plays', async t => {
  const k = await start(t), ann = await guest(k, 'Ann');
  k.users._online(ann.id, 1);
  assert.match((await post(k, '/api/signup', { name: 'ann', password: 'long enough' })).json.error, /guest is playing/);
  k.users._online(ann.id, -1);
  assert.equal((await post(k, '/api/signup', { name: 'ann', password: 'long enough' })).json.me.name, 'ann');
  assert.equal(k.users.get(ann.id).name, 'Ann 2');
});

test('a guest who types their own name at the title goes on as themselves, with a password or without', async t => {
  const k = await start(t), gil = await guest(k, 'Gil');
  k.wallet.grant(gil.id, 25, 'test');
  const same = await post(k, '/api/guest', { name: ' gil ' }, gil.cookie);
  assert.deepEqual([same.json.me.id, same.json.me.name], [gil.id, 'Gil'], 'PLAY with the own name');
  assert.equal((await post(k, '/api/guest', { name: 'Gil' }, gil.cookie)).json.me.id, gil.id, 'an answer that got lost on the way must not lock the guest out');
  assert.match((await post(k, '/api/signup', { name: 'Gil', password: 'short' }, same.cookie)).json.error, /8 characters/);
  k.users._online(gil.id, 1);                                    // another tab still plays: it is the same person
  const kept = await post(k, '/api/signup', { name: 'gil', password: 'long enough' }, same.cookie);
  k.users._online(gil.id, -1);
  assert.deepEqual([kept.json.me.id, kept.json.me.name, kept.json.me.guest, k.wallet.balance(gil.id)], [gil.id, 'Gil', false, 25]);
  assert.equal((await post(k, '/api/login', { name: 'Gil', password: 'long enough' })).json.me.id, gil.id);

  // The name alone opens nothing, and another name is another person.
  const mia = await guest(k, 'Mia');
  assert.notEqual((await post(k, '/api/guest', { name: 'Mia' })).json.me.id, mia.id);
  assert.notEqual((await post(k, '/api/guest', { name: 'Mia', another: true }, mia.cookie)).json.me.id, mia.id);
  const noa = await post(k, '/api/signup', { name: 'Noa', password: 'long enough' }, mia.cookie);
  assert.notEqual(noa.json.me.id, mia.id);
  assert.equal(k.users.get(mia.id).guest, true);
  assert.equal((await post(k, '/api/guest', { name: 'Noa' }, noa.cookie)).status, 409, 'a name with a password still asks');
});

test('one name, many sign-ups at the same moment: one account, one admin', async t => {
  const k = await start(t);
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => post(k, '/api/signup', { name: i % 2 ? 'Same' : 'sAME', password: 'long enough' })));
  assert.equal(all.filter(r => r.status === 200).length, 1);
  const more = await Promise.all(Array.from({ length: 4 }, (_, i) => post(k, '/api/signup', { name: `Other ${i}x`, password: 'long enough' })));
  assert.ok(more.every(r => r.json.me.role === 'user'));
});

test('whoever comes through a tunnel or a proxy does not sit here: the first account made that way runs nothing', async t => {
  const k = await start(t), join = (name, headers) => call(k, 'POST', '/api/signup', { body: { name, password: 'long enough' }, headers }).then(r => r.json.me.role);
  for (const [i, sign] of ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'x-real-ip', 'cf-connecting-ip'].entries()) assert.equal(await join(`Far ${i}x`, { [sign]: '203.0.113.7' }), 'user', sign);
  assert.equal(await join('Here', {}), 'admin', 'the first one who sits at this computer runs the place');
});

test('sessions survive a restart; only a hash of the token is on disk', async t => {
  const dataDir = folder(), a = await start(t, { dataDir }), ann = await guest(a, 'Ann'), token = ann.cookie.split('=')[1];
  assert.equal(token.length, 43);
  const rows = a.db.all('SELECT * FROM sessions');
  assert.equal(rows.length, 1); assert.ok(!JSON.stringify(rows).includes(token)); assert.equal(rows[0].hash, createHash('sha256').update(token).digest('hex'));
  a.users.update(ann.id, { color: '#ABCDEF', bio: 'hello', avatar: { hat: 1 }, initials: 'abc' });
  await a.close();
  const b = await start(t, { dataDir }), { me } = (await call(b, 'GET', '/api/boot', { cookie: ann.cookie })).json;
  assert.equal(me.id, ann.id); assert.deepEqual([me.color, me.bio, me.avatar, me.initials], ['#abcdef', 'hello', { hat: 1 }, 'ABC']);
  b.db.run('UPDATE sessions SET seen = 1');
  assert.equal((await call(b, 'GET', '/api/boot', { cookie: ann.cookie })).json.me, null, 'an old session has ended');
  for (const cookie of [ann.cookie.slice(0, -1), `${ann.cookie}x`, ann.cookie.split('=')[0], '=;;=', 'a=b']) assert.equal((await call(b, 'GET', '/api/boot', { cookie })).json.me, null);
});

test('guessing passwords gets slow, also when all guesses come at once', async t => {
  const k = await start(t);
  await post(k, '/api/signup', { name: 'Ann', password: 'long enough' });
  const tries = await Promise.all(Array.from({ length: 20 }, (_, i) => post(k, '/api/login', { name: 'ann', password: `guess ${i}` })));
  assert.equal(tries.filter(r => r.status === 401).length, 5); assert.equal(tries.filter(r => r.status === 429).length, 15);
  const right = await post(k, '/api/login', { name: 'Ann', password: 'long enough' });
  assert.equal(right.status, 429); assert.match(right.json.error, /wait \d+ second/);
  const ghost = await post(k, '/api/login', { name: 'nobody', password: 'x' });
  assert.equal(ghost.status, 401); assert.equal(ghost.json.error, tries.find(r => r.status === 401).json.error);
});

test('changing a user: one live object, checked values, one admin stays', async t => {
  const k = await start(t), boss = (await post(k, '/api/signup', { name: 'Boss', password: 'long enough' })).json.me, ann = await guest(k, 'Ann'), live = k.users.get(ann.id), seen = [];
  k.bus.on('user:update', ({ user, patch }) => seen.push([user === live, patch]));
  k.users.update(ann.id, { name: 'Anna', color: '#112233' });
  assert.equal(live.name, 'Anna'); assert.equal(k.users.byName('ANNA'), live); assert.equal(k.users.byName('ann'), null);
  assert.deepEqual(seen, [[true, { name: 'Anna', color: '#112233' }]]);
  assert.deepEqual(k.sent, [{ id: ann.id, type: 'me', data: { patch: { name: 'Anna', color: '#112233' } } }]);
  for (const patch of [{ name: 'boss' }, { name: 'Ida' }, { color: 'red' }, { initials: 'AB' }, { initials: 'IDA' }, { avatar: 'x'.repeat(9000) }, { role: 'mod' }]) assert.throws(() => k.users.update(ann.id, patch), e => e.expose);
  assert.throws(() => k.users.update(boss.id, { role: 'user' }), /only admin/);
  assert.throws(() => k.db.tx(() => { k.users.update(ann.id, { bio: 'x' }); k.users.update(ann.id, { color: '#000000' }); throw new Error('undo'); }), /undo/);
  assert.equal(live.bio, ''); assert.equal(live.color, '#112233');
  k.db.tx(() => { k.users.update(ann.id, { bio: 'x' }); k.users.update(ann.id, { color: '#000000' }); });
  assert.deepEqual({ ...k.db.get('SELECT bio, color FROM users WHERE id = ?', ann.id) }, { bio: 'x', color: '#000000' });
});

test('presence and the public card', async t => {
  const k = await start(t), ann = await guest(k, 'Ann'), heard = [];
  k.bus.on('user:online', ({ user }) => heard.push(`+${user.name}`)); k.bus.on('user:offline', ({ user }) => heard.push(`-${user.name}`));
  k.users._online(ann.id, 1); k.users._online(ann.id, 1); k.users._online(ann.id, -1); assert.equal(k.users.isOnline(ann.id), true);
  assert.deepEqual(k.users.online().map(u => u.name), ['Ann']);
  k.users._online(ann.id, -1); k.users._online(ann.id, -1); assert.deepEqual(heard, ['+Ann', '-Ann']);
  assert.deepEqual(Object.keys(k.users.card(ann.id)).sort(), ['avatar', 'color', 'id', 'initials', 'name', 'online', 'role', 'worldId']);
  assert.equal(k.users.card('nobody'), null); assert.equal(k.users.get(undefined), null);
});

test('over the socket: people change themselves but not their role, and a kick ends the line', async t => {
  const k = await start(t), ann = await Client.connect({ url: `http://127.0.0.1:${k.config.port}`, name: 'Ann' });
  t.after(() => ann.close());
  assert.equal(k.users.isOnline(ann.me.id), true); assert.equal(ann.hello.me.id, ann.me.id);
  const { me } = await ann.request('me.update', { name: 'Anna', color: '#0A0B0C', avatar: { hat: 2 }, role: 'admin' });
  assert.deepEqual([me.name, me.color, me.avatar, me.role], ['Anna', '#0a0b0c', { hat: 2 }, 'guest']);
  await assert.rejects(ann.request('me.update', { name: 'Ida' }), /reserved/); await assert.rejects(ann.request('me.update', { initials: 'AB' }), /three letters/);
  const offline = k.bus.next('user:offline', 3000);
  k.users.kick(ann.me.id, 'Enough for today.');
  assert.equal((await offline).user.id, ann.me.id); assert.equal(k.users.isOnline(ann.me.id), false);
});

// ── HTTP ────────────────────────────────────────────────────────────────────
test('routes: parameters, schema, roles, rate and errors', async t => {
  const modulesDir = modules({ demo: { server: `export default { setup(k) {
    k.http.route('POST', '/api/demo/:id/:word', { role: 'user', schema: { n: 'int:1..5' } }, c => ({ params: c.params, body: c.body, name: c.user.name }));
    k.http.route('GET', '/api/demo/list', { schema: { limit: 'int:1..9?', on: 'bool?' } }, c => c.query);
    k.http.route('GET', '/api/demo/:id', {}, c => ({ id: c.params.id, q: c.query.q }));
    k.http.route('GET', '/api/fail', {}, () => k.fail('Not today.'));
    k.http.route('GET', '/api/crash', {}, async () => { throw new Error('secret detail'); });
    k.http.route('GET', '/api/slow', { rate: [3, 60] }, () => undefined);
  } }` } });
  const k = await start(t, { modulesDir }), user = (await post(k, '/api/signup', { name: 'Ann', password: 'long enough' })), visitor = await guest(k, 'Bob');
  assert.deepEqual((await post(k, '/api/demo/7/%C3%A9%20x', { n: 3, extra: 1 }, user.cookie)).json, { params: { id: '7', word: 'é x' }, body: { n: 3 }, name: 'Ann' });
  assert.equal((await post(k, '/api/demo/7/x', { n: 9 }, user.cookie)).json.error, 'N must be between 1 and 5.');
  assert.equal((await post(k, '/api/demo/7/x', { n: 1 })).status, 401); assert.equal((await post(k, '/api/demo/7/x', { n: 1 }, visitor.cookie)).status, 403);
  assert.deepEqual((await call(k, 'GET', '/api/demo/list?limit=4&on=true&junk=1')).json, { limit: 4, on: true });
  assert.deepEqual((await call(k, 'GET', '/api/demo/42?q=a%26b')).json, { id: '42', q: 'a&b' });
  assert.equal((await call(k, 'DELETE', '/api/demo/42')).status, 405); assert.equal((await call(k, 'GET', '/api/nothing')).status, 404); assert.equal((await post(k, '/api/nothing', {})).status, 404);
  assert.deepEqual([(await call(k, 'GET', '/api/fail')).status, (await call(k, 'GET', '/api/fail')).json], [400, { error: 'Not today.' }]);
  const log = await hushed(async () => {
    const crash = await call(k, 'GET', '/api/crash'); assert.equal(crash.status, 500); assert.ok(!crash.text.includes('secret'));
  });
  assert.match(log, /demo.*GET \/api\/crash: secret detail/);
  const codes = []; for (let i = 0; i < 5; i++) codes.push((await call(k, 'GET', '/api/slow')).status);
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
});

test('bodies: size, type and broken JSON', async t => {
  const k = await start(t), name = 'x'.repeat(70000);
  assert.equal((await post(k, '/api/guest', { name })).status, 413);
  assert.equal((await call(k, 'POST', '/api/guest', { raw: JSON.stringify({ name }), headers: { 'transfer-encoding': 'chunked' } })).status, 413);
  assert.equal((await call(k, 'POST', '/api/guest', { raw: '{oops' })).status, 400);
  assert.equal((await call(k, 'POST', '/api/guest', { raw: 'name=Ann', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status, 415);
  for (const body of [null, [], 'x', 5, { name: 5 }, {}]) assert.equal((await post(k, '/api/guest', body)).status, 400);
  assert.equal((await guest(k, 'Ann')).name, 'Ann');
});

test('other sites are refused: origin and host', async t => {
  const k = await start(t), { port } = k.config, from = headers => call(k, 'POST', '/api/guest', { body: { name: 'Ann' }, headers }).then(r => r.status);
  assert.equal(await from({ origin: 'http://evil.example' }), 403); assert.equal(await from({ origin: 'null' }), 403); assert.equal(await from({ origin: `http://127.0.0.1:${port + 1}` }), 403);
  assert.equal(await from({ origin: `https://127.0.0.1:${port}` }), 403); assert.equal(await from({ origin: `http://localhost:${port}` }), 403, 'another name is another origin');
  assert.equal(await from({ origin: `http://localhost:${port}`, host: `localhost:${port}` }), 200); assert.equal(await from({ origin: `http://[::1]:${port}`, host: `[::1]:${port}` }), 200);
  for (const host of ['evil.example', `evil.example:${port}`, '127.0.0.1.evil.example', 'localhost.evil', '192.168.1.5', 'local host']) assert.equal((await call(k, 'GET', '/api/boot', { headers: { host } })).status, 403, host);
  assert.equal(await from({ origin: 'http://evil.example', host: 'evil.example' }), 403);
  // Reading is refused as well: it would use up what the player's own browser may ask for. The page itself can be linked from everywhere.
  const read = (headers, path = '/api/boot') => call(k, 'GET', path, { headers }).then(r => r.status);
  for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'http://evil.example' }]) assert.equal(await read(headers), 403, JSON.stringify(headers));
  for (const headers of [{}, { 'sec-fetch-site': 'same-origin' }, { 'sec-fetch-site': 'none' }]) assert.equal(await read(headers), 200, JSON.stringify(headers));
  assert.equal(await read({ 'sec-fetch-site': 'cross-site' }, '/?invite=abc'), 200, 'a link to the page works from everywhere');
  assert.equal(k.http._allowed({ headers: { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}` } }), true);
  assert.equal(k.http._allowed({ headers: { host: `127.0.0.1:${port}`, 'sec-fetch-site': 'cross-site' } }), false);
  const own = Object.values(networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address, allowed = host => k.http._allowed({ headers: { host } });
  if (own) { assert.equal(allowed(own), false); k.config.host = '0.0.0.0'; assert.equal(allowed(`${own}:${port}`), true); }
  assert.equal(allowed('evil.example'), false);
});

test('only public files are served, whatever the address looks like', async t => {
  const modulesDir = modules({ demo: { shared: 'export default () => {};', client: 'export default {};', server: 'export default {}; // secret' } });
  writeFileSync(join(modulesDir, 'demo', 'client', '.hidden'), 'secret'); mkdirSync(join(modulesDir, 'demo', 'client', 'server')); writeFileSync(join(modulesDir, 'demo', 'client', 'server', 'x.js'), 'secret');
  const k = await start(t, { modulesDir }), get = path => call(k, 'GET', path);
  const page = await get('/shared/bus.js');
  assert.equal(page.status, 200); assert.equal(page.headers['content-type'], 'text/javascript; charset=utf-8'); assert.equal(page.headers['cache-control'], 'no-cache'); assert.equal(page.headers['x-content-type-options'], 'nosniff');
  const same = await call(k, 'GET', '/shared/bus.js', { headers: { 'if-none-match': page.headers.etag } }); assert.equal(same.status, 304); assert.equal(same.text, '');
  const head = await call(k, 'HEAD', '/shared/bus.js'); assert.equal(head.text, ''); assert.equal(head.headers['content-length'], page.headers['content-length']);
  assert.equal((await get('/modules/demo/client/index.js')).status, 200); assert.equal((await get('/modules/demo/shared/index.js?v=1')).status, 200);
  const three = await get('/vendor/three/build/three.module.js'); assert.equal(three.status, 200); assert.match(three.headers['cache-control'], /max-age=\d{6}/);
  assert.equal((await get('/vendor/@fontsource/bungee/package.json')).status, 200);
  for (const path of ['/package.json', '/server/main.js', '/data/quarterlight.db', '/shared', '/shared/', '/client/', '/modules/demo/module.json', '/modules/demo/server/index.js',
    '/shared/../package.json', '/shared/%2e%2e/package.json', '/shared/%2e%2e%2fpackage.json', '/shared/..%2fpackage.json', '/shared/..%5cpackage.json', '/shared/..\\package.json', '/shared/%252e%252e/package.json',
    '/shared//bus.js', '/shared/bus.js/', '/shared/bus.js.', '/shared/bus.js%20', '/shared/bus.js::$DATA', '/shared/bus.js%00.png', '/shared/C:/Windows/win.ini', '/shared/CON', '/shared/nul.js',
    '/modules/demo/client/../server/index.js', '/modules/demo/client/..%2fserver/index.js', '/modules/demo/client/server/x.js', '/modules/demo/client/SERVER/x.js', '/modules/demo/client/.hidden',
    '/modules/demo/Server/index.js', '/modules/../server/client/main.js', '/vendor/ws/index.js', '/vendor/playwright-core/package.json', '/vendor/three', '/vendor/@fontsource/package.json', '/vendor/three/../ws/index.js',
    '/.git/config', '/client/.gitignore', '//shared/bus.js', '/%', '/shared/%ff', 'shared/bus.js', 'http://127.0.0.1/shared/bus.js', '/shared/BUS~1.JS']) {
    const r = await get(path); assert.ok(r.status === 404 || r.status === 400, `${path} answered ${r.status}`); assert.ok(!r.text.includes('secret'));
  }
});

test('the page has a strict policy that names its import map', async t => {
  const k = await start(t), page = await call(k, 'GET', '/');
  const api = (await call(k, 'GET', '/healthz')).headers['content-security-policy'];
  assert.match(api, /default-src 'self'; script-src 'self';/); assert.match(api, /frame-ancestors 'none'/); assert.match(api, /style-src 'self'; style-src-attr 'unsafe-inline'/);
  if (page.status === 404) return t.skip('client/index.html does not exist yet');
  const map = /<script\b[^>]*importmap[^>]*>([\s\S]*?)<\/script>/i.exec(page.text)[1], hash = createHash('sha256').update(map).digest('base64');
  assert.ok(page.headers['content-security-policy'].includes(`script-src 'self' 'sha256-${hash}'`)); assert.equal(page.headers['content-type'], 'text/html; charset=utf-8');
});

test('health, metrics and the boot answer', async t => {
  const k = await start(t);
  assert.equal((await call(k, 'GET', '/healthz')).json.ok, true);
  k.metrics.time('work', () => 5); k.metrics.count('coins', 3); k.metrics.gauge('rooms', 2);
  const m = (await call(k, 'GET', '/metrics')).json;
  assert.equal(m.timings.work.count, 1); assert.equal(m.counters.coins, 3); assert.equal(m.gauges.rooms, 2); assert.ok(m.counters['http.requests'] >= 2);
  const boot = (await call(k, 'GET', '/api/boot')).json;
  assert.equal(boot.server.name, 'Quarterlight'); assert.equal(boot.me, null); assert.deepEqual(boot.modules, []);
});

// ── coins, items, scores ────────────────────────────────────────────────────
test('coins: many spends at once, never below zero, keys pay once', async t => {
  const modulesDir = modules({ demo: { server: `export default { setup(k) { k.http.route('POST', '/api/buy', { role: 'guest', rate: [1000, 1] }, c => ({ ok: k.wallet.spend(c.user.id, 7, 'demo') })); } }` } });
  const k = await start(t, { modulesDir }), ann = await guest(k, 'Ann'), bob = await guest(k, 'Bob'), { wallet } = k;
  wallet.grant(ann.id, 100, 'start');
  const all = await Promise.all(Array.from({ length: 40 }, () => post(k, '/api/buy', {}, ann.cookie)));
  assert.equal(all.filter(r => r.json.ok).length, 14); assert.equal(wallet.balance(ann.id), 2);

  assert.equal(wallet.grant(bob.id, 50, 'gift', 'gift:bob'), 50); assert.equal(wallet.grant(bob.id, 50, 'gift', 'gift:bob'), 50);
  assert.equal(wallet.spend(bob.id, 20, 'hat', 'hat:bob'), true); assert.equal(wallet.spend(bob.id, 20, 'hat', 'hat:bob'), true); assert.equal(wallet.balance(bob.id), 30);
  assert.equal(wallet.spend(bob.id, 500, 'car', 'car:bob'), false); wallet.grant(bob.id, 470, 'found'); assert.equal(wallet.spend(bob.id, 500, 'car', 'car:bob'), true, 'a refused spend does not use up its key');
  assert.match(await hushed(async () => {
    assert.equal(wallet.spend(ann.id, 20, 'hat', 'hat:bob'), false); assert.equal(wallet.spend(bob.id, 50, 'gift', 'gift:bob'), false); assert.equal(wallet.grant(ann.id, 50, 'gift', 'gift:bob'), 2);
  }), /already used for something else/);
  wallet.grant(ann.id, 8, 'x'); assert.equal(wallet.transfer(ann.id, bob.id, 4, 'tip', 'tip1'), true); assert.equal(wallet.transfer(ann.id, bob.id, 4, 'tip', 'tip1'), true);
  assert.equal(wallet.transfer(ann.id, bob.id, 40, 'tip'), false); assert.equal(wallet.transfer(ann.id, ann.id, 1, 'tip'), false);
  assert.deepEqual([wallet.balance(ann.id), wallet.balance(bob.id)], [6, 4]);
  for (const bad of [-1, 1.5, NaN, Infinity, '5', undefined]) assert.throws(() => wallet.spend(ann.id, bad, 'x'), /whole number/);
  assert.throws(() => wallet.grant('nobody', 5, 'x'), /no user/);
  assert.throws(() => k.db.run('UPDATE ledger SET amount = 1'), /append-only/); assert.throws(() => k.db.run('DELETE FROM ledger'), /append-only/);
  assert.equal(k.db.get('SELECT count(*) AS n FROM (SELECT user_id, sum(amount) AS s FROM ledger GROUP BY user_id) a JOIN wallets w USING (user_id) WHERE a.s <> w.balance').n, 0);
  assert.deepEqual(wallet.history(bob.id, 1).map(h => [h.amount, h.balance, h.reason, h.other]), [[4, 4, 'tip', ann.id]]);
});

test('coins: a cancelled transaction pays nobody and tells nobody', async t => {
  const k = await start(t), ann = await guest(k, 'Ann'), events = [];
  k.bus.on('wallet:change', e => events.push(e));
  assert.throws(() => k.db.tx(() => { k.wallet.grant(ann.id, 10, 'x', 'once'); throw new Error('stop'); }));
  assert.equal(k.wallet.balance(ann.id), 0); assert.deepEqual(events, []); assert.deepEqual(k.sent, []);
  k.wallet.grant(ann.id, 10, 'x', 'once');
  assert.deepEqual(events, [{ userId: ann.id, amount: 10, balance: 10, reason: 'x' }]); assert.deepEqual(k.sent, [{ id: ann.id, type: 'wallet', data: { balance: 10, amount: 10, reason: 'x' } }]);
});

const ITEMS = { demo: { shared: `export default reg => reg.items.addAll([
  { id: 'demo:brick', title: 'Brick', kind: 'material', rarity: 'common', stack: 50 },
  { id: 'demo:hat', title: 'Hat', kind: 'wearable', rarity: 'rare', slot: 'head' }, { id: 'demo:cap', title: 'Cap', kind: 'wearable', rarity: 'rare', slot: 'head' }]);` } };

test('items: stacks merge, single things keep their identity', async t => {
  const k = await start(t, { modulesDir: modules(ITEMS) }), { inventory: inv } = k, ann = (await guest(k, 'Ann')).id, bob = (await guest(k, 'Bob')).id, events = [];
  for (const e of ['item:add', 'item:remove', 'item:equip']) k.bus.on(e, p => events.push([e, p]));
  const first = inv.add(ann, 'demo:brick', 30); assert.equal(inv.add(ann, 'demo:brick', 10).id, first.id); inv.add(ann, 'demo:brick', 70);
  assert.deepEqual(inv.list(ann).map(s => s.qty), [50, 50, 10]); assert.equal(inv.count(ann, 'demo:brick'), 110);
  assert.equal(inv.add(ann, 'demo:brick', 1, { meta: { signed: 'Bob' } }).qty, 1, 'different meta does not merge');
  assert.equal(inv.remove(ann, 'demo:brick', 200), false); assert.equal(inv.remove(ann, 'demo:brick', 61), true); assert.deepEqual(inv.list(ann).map(s => s.qty), [50]);

  const hat = inv.add(ann, 'demo:hat', 1, { meta: { nr: 7 }, key: 'hat' }); assert.equal(inv.add(ann, 'demo:hat', 1, { key: 'hat' }), null); assert.equal(inv.count(ann, 'demo:hat'), 1);
  const cap = inv.add(ann, 'demo:cap');
  inv.equip(ann, hat.id); inv.equip(ann, cap.id); assert.deepEqual(inv.equipped(ann), { head: { item: 'demo:cap', stack: cap.id, meta: null } });
  inv.equip(ann, hat.id); assert.throws(() => inv.equip(ann, first.id), e => e.expose); assert.throws(() => inv.equip(bob, hat.id), e => e.expose);
  k.sent.length = 0; events.length = 0;
  assert.equal(inv.move(hat.id, bob), true); assert.equal(inv.move(hat.id, bob), false);
  assert.deepEqual(inv.get(hat.id), { id: hat.id, item: 'demo:hat', qty: 1, meta: { nr: 7 }, equipped: null, userId: bob }); assert.deepEqual(inv.equipped(ann), {});
  assert.deepEqual(k.sent.map(m => [m.id, m.type]), [[ann, 'items'], [bob, 'items']]); assert.deepEqual(events.map(e => e[0]), ['item:equip', 'item:remove', 'item:add']);
  assert.equal(inv.move(first.id, bob, 20), true); assert.equal(inv.move(first.id, bob, 31), false); assert.deepEqual([inv.count(ann, 'demo:brick'), inv.count(bob, 'demo:brick')], [30, 20]);
  inv.setMeta(hat.id, { nr: 8 }); assert.deepEqual(inv.get(hat.id).meta, { nr: 8 });
  inv.equip(bob, hat.id); inv.unequip(bob, 'head'); assert.deepEqual(inv.equipped(bob), {}); inv.equip(bob, hat.id); inv.remove(bob, 'demo:hat'); assert.deepEqual(inv.equipped(bob), {});
  for (const bad of [0, -1, 1.5, NaN]) assert.throws(() => inv.add(ann, 'demo:brick', bad)); assert.throws(() => inv.add(ann, 'demo:none'), /no item/);
  k.sent.length = 0; k.db.tx(() => { for (let i = 0; i < 10; i++) inv.add(ann, 'demo:brick', 1); });
  assert.equal(k.sent.length, 1, 'one transaction, one message'); assert.equal(k.sent[0].data.items.at(0).qty, 40);
});

test('scores: the best one counts, ties go to the earlier player', async t => {
  const k = await start(t), [a, b, c] = await Promise.all(['Ann', 'Bob', 'Cid'].map(n => guest(k, n).then(u => u.id))), { scores } = k, events = [];
  k.bus.on('score', e => events.push(e));
  scores.define('demo:high', { title: 'High', order: 'high' }); scores.define('demo:time', { title: 'Time', order: 'low', format: 'time' });
  assert.deepEqual(scores.submit('demo:high', a, 100), { best: true, rank: 1 }); assert.deepEqual(scores.submit('demo:high', b, 100), { best: true, rank: 2 }); assert.deepEqual(scores.submit('demo:high', c, 150, { lap: 2 }), { best: true, rank: 1 });
  assert.deepEqual(scores.submit('demo:high', a, 90), { best: false, rank: 2 }); assert.deepEqual(scores.submit('demo:high', a, 100), { best: false, rank: 2 });
  assert.deepEqual(scores.top('demo:high').map(r => [r.rank, r.name, r.score]), [[1, 'Cid', 150], [2, 'Ann', 100], [3, 'Bob', 100]]); assert.deepEqual(scores.top('demo:high', 1)[0].meta, { lap: 2 });
  scores.submit('demo:time', a, 61.5); scores.submit('demo:time', b, 59.25); scores.submit('demo:time', a, 58); assert.deepEqual(scores.top('demo:time').map(r => r.initials), ['ANN', 'BOB']);
  assert.equal(scores.rank('demo:time', c), 0); assert.deepEqual(scores.boards().map(x => [x.id, x.format, x.players]), [['demo:high', 'number', 3], ['demo:time', 'time', 2]]);
  assert.deepEqual(events[0], { board: 'demo:high', userId: a, score: 100, best: true, rank: 1 });
  assert.throws(() => scores.submit('demo:none', a, 1), /not defined/); assert.throws(() => scores.submit('demo:high', a, NaN), /number/);
});

// ── modules ─────────────────────────────────────────────────────────────────
const NOTE = (id, extra = '') => `export default { setup(k) { (globalThis.qlNotes ??= []).push('setup ${id}'); ${extra} }, start() { globalThis.qlNotes.push('start ${id}'); }, stop() { globalThis.qlNotes.push('stop ${id}'); } };`;

test('modules start in order, stop in reverse, and --only brings what is required', async t => {
  globalThis.qlNotes = [];
  const modulesDir = modules({ alpha: { requires: ['zed'], server: NOTE('alpha', "k.use('zed').hi();") }, zed: { server: NOTE('zed', "k.provide('zed', { hi() { globalThis.qlNotes.push('hi'); } });") }, other: { server: NOTE('other') } });
  const k = await start(t, { modulesDir, only: ['alpha'] });
  assert.deepEqual(k.modules.list().map(m => m.id), ['zed', 'alpha']); assert.throws(() => k.use('nothing'), /service "nothing"/); assert.equal(k.tryUse('nothing'), null);
  await k.close();
  assert.deepEqual(globalThis.qlNotes, ['setup zed', 'setup alpha', 'hi', 'start zed', 'start alpha', 'stop alpha', 'stop zed']);
});

test('broken modules are switched off with a reason, the others run', async t => {
  globalThis.qlNotes = [];
  const modulesDir = modules({
    fine: { server: NOTE('fine'), client: 'export default {};' }, lost: { requires: ['nowhere'] }, ringa: { requires: ['ringb'] }, ringb: { requires: ['ringa'] }, wrong: { json: '{ "id": "other" }' }, text: { json: '{' },
    syntax: { server: 'export default {' }, throws: { shared: "export default reg => reg.items.add({ id: 'throws:x' });", client: 'export default {};', server: "export default { setup(k) { k.provide('ghost', 1); k.every(1, () => {}); throw new Error('boom'); } };" },
    needs: { requires: ['throws'], server: NOTE('needs') }, half: { shared: "export default reg => { reg.items.add({ id: 'half:x' }); throw new Error('halfway'); };" }, late: { server: "export default { start() { return Promise.reject(new Error('late')); } };" },
    twice: { shared: "export default reg => { reg.blocks.add({ id: 'twice:a', num: 1021, title: 'A', category: 'x', color: '#ffffff' }); reg.blocks.add({ id: 'twice:b', num: 1021, title: 'B', category: 'x', color: '#ffffff' }); };" },
  });
  let k;
  await hushed(async () => { k = await start(t, { modulesDir }); });
  const why = Object.fromEntries(k.modules.list().map(m => [m.id, m.reason]));
  assert.equal(why.fine, null); assert.match(why.lost, /requires "nowhere", which does not exist/); assert.match(why.ringa, /ringa -> ringb -> ringa/); assert.match(why.ringb, /requires itself/); assert.match(why.wrong, /folder name/); assert.match(why.text, /module\.json/);
  assert.match(why.syntax, /setup failed/); assert.match(why.throws, /setup failed: boom/); assert.match(why.needs, /requires "throws", which is switched off/); assert.match(why.half, /halfway/); assert.match(why.late, /start failed: late/); assert.match(why.twice, /block number 1021/);
  assert.equal(k.tryUse('ghost'), null); assert.equal(k.reg.items.has('half:x'), false); assert.equal(k.reg.blocks.has('twice:a'), false); assert.equal(k.reg.items.has('throws:x'), true);
  assert.deepEqual((await call(k, 'GET', '/api/boot')).json.modules, [{ id: 'fine', title: 'FINE', shared: false, client: true }, { id: 'throws', title: 'THROWS', shared: true, client: false }]);
  assert.deepEqual(globalThis.qlNotes, ['setup fine', 'start fine']);
});

test('a module that fails again and again is switched off, everything it registered ends', async t => {
  globalThis.qlNotes = [];
  const modulesDir = modules({ bad: { server: `export default { setup(k) { k.bus.on('tick', () => { globalThis.qlNotes.push(1); throw new Error('again'); }); k.http.route('GET', '/api/bad', {}, () => 1); k.provide('bad', {}); }, stop() { globalThis.qlNotes.push('stopped'); } }` } });
  const k = await start(t, { modulesDir }), other = [];
  k.bus.on('tick', () => other.push(1));
  const log = await hushed(async () => { for (let i = 0; i < 300; i++) k.bus.emit('tick'); });
  assert.equal(globalThis.qlNotes.filter(x => x === 1).length, 201); assert.equal(globalThis.qlNotes.at(-1), 'stopped'); assert.equal(other.length, 300);
  assert.ok(log.split('\n').length < 12, 'the log stays calm'); assert.equal(k.modules._active('bad'), false); assert.equal((await call(k, 'GET', '/api/bad')).status, 503); assert.equal(k.tryUse('bad'), null);
  assert.match(k.modules.list()[0].reason, /more than 200 errors/);
});

test('timers and listeners belong to their module and end with it', async t => {
  const modulesDir = modules({ clock: { server: `export default { setup(k) { let n = 0; k.provide('clock', { count: () => n }); const off = k.every(5, () => { n++; if (n === 3) off(); }); k.after(5, async () => { throw new Error('late'); }); k.bus.once('x', () => { n += 100; }); } }` } });
  const k = await start(t, { modulesDir });
  await hushed(() => new Promise(done => setTimeout(done, 80)));
  assert.equal(k.use('clock').count(), 3); assert.equal(k.modules.list()[0].errors, 1);
  k.bus.emit('x'); k.bus.emit('x'); assert.equal(k.use('clock').count(), 103);
});

test('a start that fails cleans up, and closing twice is fine', async t => {
  const first = await start(t), dataDir = folder();
  await assert.rejects(createKernel({ port: first.config.port, dataDir, modulesDir: modules({}), quiet: true }), /already in use/);
  const again = await start(t, { dataDir });
  await Promise.all([again.close(), again.close()]);
  await again.close();
  for (let i = 0; i < 5; i++) { const k = await createKernel({ port: 0, dataDir, modulesDir: modules({}), quiet: true }); assert.ok(k.config.port > 0); await k.close(); }
});
