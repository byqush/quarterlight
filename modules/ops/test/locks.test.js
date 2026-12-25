// Going back to a copy never gives a lock back: passwords, recovery codes and signed-in browsers stay as they are now. On real data folders, without a browser.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { newPassword } from '../../accounts/server/forgotten.js';
import * as users from '../../../server/kernel/users.js';
import { ROOT } from '../../../tools/lib-args.mjs';
import { server } from '../../../tools/testkit.mjs';
import { backQuestion } from '../client/vault.js';
import { DATABASE, newName, swapIn } from '../server/copies.js';
import { deskOf } from '../server/files.js';

const OLD = 'the old password', NEW = 'the new password', SET = 'set by the host';

/** A data folder in which some people have accounts, a copy of it, and what happened after that copy. */
async function place(t) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-locks-')), live = path.join(data, DATABASE), { copies } = deskOf(data), p = { data, live };
  t.after(() => fs.rmSync(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  p.run = async (fn, only = ['core', 'accounts']) => { const s = await server({ only, data }); try { return await fn(s); } finally { await s.stop(); } };
  p.login = (s, name, password) => s.http('POST', '/api/login', { name, password });
  p.inside = async (s, cookie) => (await s.http('GET', '/api/account', undefined, cookie)).status;
  p.log = s => s.kernel.db.all('SELECT action, detail FROM accounts_log ORDER BY id').map(e => `${e.action}: ${e.detail}`);
  p.file = name => path.join(copies, name);

  await p.run(async s => {
    await s.client({ name: 'Host', password: 'password of the host' });
    for (const name of ['Olga', 'Tom', 'Gone', 'Left']) await s.client({ name, password: OLD });
    [p.olga, p.tom, p.left] = await Promise.all(['Olga', 'Tom', 'Left'].map(async name => (await p.login(s, name, OLD)).cookie));
    p.guest = (await s.http('POST', '/api/guest', { name: 'Gus' })).cookie;
    p.claims = (await s.http('POST', '/api/guest', { name: 'Clea' })).cookie;
    p.code = (await s.http('POST', '/api/account/recovery', { password: OLD }, p.olga)).json?.code;
  });
  fs.mkdirSync(copies, { recursive: true });
  p.copy = newName(data, 'hand');
  await p.run(async s => {
    s.kernel.db.raw.exec(`VACUUM INTO '${p.file(p.copy).replaceAll('\\', '/')}'`);
    s.kernel.bus.emit('ops:copied', { file: p.copy, bytes: 1, kind: 'hand' });
    p.fresh = (await p.login(s, 'Olga', OLD)).cookie;
    await s.http('POST', '/api/account/password', { current: OLD, next: NEW }, p.fresh);
    await s.http('POST', '/api/account/delete', { name: 'Gone', password: OLD }, (await p.login(s, 'Gone', OLD)).cookie);
    await s.http('POST', '/api/account/signout', { others: true }, (await p.login(s, 'Left', OLD)).cookie);
    await s.http('POST', '/api/claim', { password: NEW }, p.claims);
    p.late = (await s.http('POST', '/api/guest', { name: 'Late Guest' })).cookie;
  });
  /** What holds for everybody after every way back that knows the present. */
  p.locked = async (s, when) => {
    const got = {
      thief: await p.inside(s, p.olga), old: (await p.login(s, 'Olga', OLD)).status, code: (await p.login(s, 'Olga', p.code)).status, new: (await p.login(s, 'Olga', NEW)).status, fresh: await p.inside(s, p.fresh),
      left: await p.inside(s, p.left), leftOwn: (await p.login(s, 'Left', OLD)).status, claimed: (await p.login(s, 'Clea', NEW)).status, claimedRole: s.kernel.users.byName('Clea').role, guest: await p.inside(s, p.guest),
    };
    assert.deepEqual(got, { thief: 401, old: 401, code: 401, new: 200, fresh: 200, left: 401, leftOwn: 200, claimed: 200, claimedRole: 'user', guest: 200 }, when);
  };
  return p;
}

test('nobody gets an old password, an ended session or a used code back, neither on the way back nor on the way forward', async t => {
  const p = await place(t);
  assert.ok(p.code, 'there was a recovery code');
  assert.equal((await newPassword(p.data, 'Tom', SET, users)).ok, true);
  const tom = async (s, when) => assert.deepEqual([await p.inside(s, p.tom), (await p.login(s, 'Tom', OLD)).status, (await p.login(s, 'Tom', SET)).status], [401, 401, 200], when);
  const back = swapIn(p.data, p.copy);
  assert.equal(back.ok, true, back.text);
  assert.doesNotMatch(back.text, /count again/);
  await p.run(async s => {
    await p.locked(s, 'back');
    await tom(s, 'back');
    assert.equal((await p.login(s, 'Gone', OLD)).status, 200, 'the question says that deleted accounts are back');
    assert.equal(await p.inside(s, p.late), 401);
    const lines = p.log(s);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^back: .*Accounts deleted since are back\. Passwords and sign-ins stayed as they were last\.$/);
    const c = await s.client({ name: 'Tom', password: SET });
    await c.enter('overglass');
    assert.match((await c.next('notice', d => /new password/.test(d.text), 10000)).text, /set on the computer this place runs on/, 'nobody sets a password behind his back');
  });
  const forth = swapIn(p.data, back.kept);
  assert.equal(forth.ok, true, forth.text);
  await p.run(async s => {
    await p.locked(s, 'forward');
    await tom(s, 'forward');
    assert.equal(await p.inside(s, p.late), 200, 'a guest who came after the copy has no other way in');
    assert.equal((await p.login(s, 'Gone', OLD)).status, 401);
  });
});

test('whoever is newer than the copy reads to which moment everything went back, at the sign-in too, for a month', async t => {
  const p = await place(t), { past } = deskOf(p.data), boot = async (s, cookie) => (await s.http('GET', '/api/boot', undefined, cookie)).json, wrong = async (s, name) => { const a = await p.login(s, name, NEW); assert.equal(a.status, 401); return a.json.error; };
  const run = fn => p.run(fn, ['core', 'accounts', 'ops']);
  let carla;
  await run(async s => {
    carla = (await s.http('POST', '/api/signup', { name: 'Carla', password: NEW })).cookie;
    assert.equal((await boot(s)).back, undefined);
    assert.doesNotMatch(await wrong(s, 'Nobody'), /went back/);
  });
  assert.equal(swapIn(p.data, p.copy).ok, true);
  await run(async s => {
    const { me, back } = await boot(s, carla);
    assert.deepEqual([me, /^\d+ \w+, \d\d:\d\d$/.test(back.to), Math.abs(back.at - Date.now()) < 60000], [null, true, true]);
    assert.equal((await boot(s, p.fresh)).back, undefined, 'the copy knows her, so nothing has happened to her');
    const text = await wrong(s, 'Carla');
    assert.ok(text.includes(`This place went back to ${back.to}: whoever came later than that creates the account once more.`), text);
    assert.equal(await wrong(s, 'Host'), text, 'the same for a name that exists: nobody learns here who has an account');
    fs.writeFileSync(past, JSON.stringify({ to: Date.now() - 40 * 86400000, at: Date.now() - 31 * 86400000 }));
    assert.deepEqual([(await boot(s, carla)).back, /went back/.test(await wrong(s, 'Carla'))], [undefined, false], 'after a month it is no news any more');
    fs.writeFileSync(past, 'half a fi');
    assert.equal((await boot(s, carla)).back, undefined);
  });
});

test('a copy from an older Quarterlight has fewer columns, and keeps the locks all the same', async t => {
  const p = await place(t), db = new DatabaseSync(p.file(p.copy));
  const steps = [...fs.readFileSync(path.join(ROOT, 'server/kernel/users.js'), 'utf8').matchAll(/^ +'((?:ALTER TABLE (?:users|sessions)|UPDATE sessions SET id|CREATE (?:UNIQUE )?INDEX (?:sessions_id|users_))[^']*)'/gm)].map(m => m[1]);
  assert.ok(steps.length > 10);
  for (const [, name] of steps.join('\n').matchAll(/INDEX (\w+)/g)) db.exec(`DROP INDEX ${name}`);
  for (const [, table, column] of steps.join('\n').matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+)/g)) db.exec(`ALTER TABLE ${table} DROP COLUMN ${column}`);
  for (const step of steps) assert.equal(db.prepare('DELETE FROM migrations WHERE step = ?').run(createHash('sha256').update(`0:${step}`).digest('hex').slice(0, 24)).changes, 1, step);
  db.close();
  const back = swapIn(p.data, p.copy);
  assert.equal(back.ok, true, back.text);
  assert.doesNotMatch(back.text, /count again/);
  await p.run(async s => {
    await p.locked(s, 'back');
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM sessions WHERE id IS NULL').n, 0, 'every browser can be signed out');
  });
  // The other way round: the old one stands there and was never started, and the newer one comes back.
  const forth = swapIn(p.data, back.kept);
  assert.equal(forth.ok, true, forth.text);
  await p.run(s => p.locked(s, 'forward'));
});

test('out of an older database that was never started, every browser still gets a number of its own', async t => {
  const p = await place(t), db = new DatabaseSync(p.live);
  db.exec('DROP INDEX sessions_id; ALTER TABLE sessions DROP COLUMN id');
  db.close();
  const back = swapIn(p.data, p.copy);
  assert.equal(back.ok, true, back.text);
  assert.doesNotMatch(back.text, /count again/);
  await p.run(async s => {
    await p.locked(s, 'back');
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM sessions WHERE id IS NULL').n, 0, 'without one a new password would not sign it out');
  });
});

test('a damaged database has no locks to give: going back works, and the answer and the log say what counts', async t => {
  const p = await place(t), bytes = fs.readFileSync(p.live);
  fs.writeFileSync(p.live, bytes.fill(255, bytes.length >> 1, (bytes.length >> 1) + 12288));
  const back = swapIn(p.data, p.copy);
  assert.equal(back.ok, true, back.text);
  assert.match(back.text, /The passwords and sign-ins of that time count again\.$/);
  await p.run(async s => {
    assert.equal((await p.login(s, 'Olga', OLD)).status, 200);
    assert.match(p.log(s).join('\n'), /The passwords and sign-ins of that time count again/);
  });
});

test('a copy laid in by hand: the log says that old passwords count, and tools/password.mjs repairs one, also after a copy that knew better', async t => {
  const p = await place(t);
  assert.equal(swapIn(p.data, p.copy).ok, true);            // the note that locks were carried over is in this database, and in every copy of it
  const second = newName(p.data, 'hand', Date.now() + 5000);
  await p.run(async s => {
    s.kernel.db.raw.exec(`VACUUM INTO '${p.file(second).replaceAll('\\', '/')}'`);
    s.kernel.bus.emit('ops:copied', { file: second, bytes: 1, kind: 'hand' });
    await s.http('POST', '/api/account/password', { current: OLD, next: NEW }, (await p.login(s, 'Tom', OLD)).cookie);
  });
  for (const side of ['', '-wal', '-shm']) fs.rmSync(p.live + side, { force: true });
  fs.copyFileSync(p.file(second), p.live);
  assert.equal((await newPassword(p.data, 'Tom', SET, users)).ok, true);
  await p.run(async s => {
    assert.deepEqual([await p.inside(s, p.tom), (await p.login(s, 'Tom', OLD)).status, (await p.login(s, 'Tom', NEW)).status, (await p.login(s, 'Tom', SET)).status], [401, 401, 401, 200]);
    assert.equal((await p.login(s, 'Olga', NEW)).status, 200, 'what was carried over before is in the copy');
    const lines = p.log(s).filter(l => l.startsWith('back:'));
    assert.equal(lines.length, 2);
    assert.match(lines[1], /The passwords and sign-ins of that time count again/);
  });
});

test('after a copy laid in by hand, a newer copy keeps its newer passwords, whether the old one was started or not, and what was changed since goes on being carried', async t => {
  const p = await place(t), newer = newName(p.data, 'hand', Date.now() + 5000);
  await p.run(async s => {
    s.kernel.db.raw.exec(`VACUUM INTO '${p.file(newer).replaceAll('\\', '/')}'`);
    s.kernel.bus.emit('ops:copied', { file: newer, bytes: 1, kind: 'hand' });
  });
  const byHand = (file = p.copy) => { for (const side of ['', '-wal', '-shm']) fs.rmSync(p.live + side, { force: true }); fs.copyFileSync(p.file(file), p.live); };
  for (const started of [false, true]) {
    byHand();
    if (started) await p.run(async s => assert.equal((await p.login(s, 'Olga', OLD)).status, 200, 'the old password counts, as the log says'));
    const on = swapIn(p.data, newer);
    assert.equal(on.ok, true, on.text);
    assert.match(on.text, /The passwords and sign-ins of that time count again\.$/);
    await p.run(async s => {
      await p.locked(s, started ? 'by hand and started' : 'by hand');
      assert.match(p.log(s).filter(l => l.startsWith('back:')).at(-1), /of that time count again/);
      if (started) await s.http('POST', '/api/account/password', { current: OLD, next: SET }, (await p.login(s, 'Left', OLD)).cookie);
    });
  }
  // From here on nothing is behind any more: the first copy is older than all of this.
  const back = swapIn(p.data, p.copy);
  assert.doesNotMatch(back.text, /count again/);
  await p.run(async s => assert.deepEqual([(await p.login(s, 'Left', OLD)).status, (await p.login(s, 'Left', SET)).status, (await p.login(s, 'Olga', OLD)).status], [401, 200, 401]));
  const forth = swapIn(p.data, back.kept);
  assert.doesNotMatch(forth.text, /count again/);
  await p.run(async s => assert.deepEqual([(await p.login(s, 'Left', OLD)).status, (await p.login(s, 'Left', SET)).status], [401, 200]));
  // Locks that were carried over are as new as the database they came from: that one, kept as a copy, knows nothing newer.
  byHand(newer);
  const old = swapIn(p.data, p.copy);
  assert.doesNotMatch(old.text, /count again/);
  await p.run(async s => { await s.http('POST', '/api/account/password', { current: NEW, next: SET }, (await p.login(s, 'Olga', NEW)).cookie); });
  assert.doesNotMatch(swapIn(p.data, old.kept).text, /count again/);
  await p.run(async s => assert.deepEqual([(await p.login(s, 'Olga', NEW)).status, (await p.login(s, 'Olga', SET)).status], [401, 200]));
});

test('the question before going back says what happens to passwords, sign-ins and deleted accounts', () => {
  const text = backQuestion('today, 21:40', 3);
  for (const words of [/Passwords stay as they are now/, /signed out stays signed out/, /Accounts deleted since then are back/, /moderator/]) assert.match(text, words);
});
