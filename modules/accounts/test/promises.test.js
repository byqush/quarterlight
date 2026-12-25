// What this module promises in words, kept in deed: nobody learns of a report about themselves, the role of the host comes to this computer only,
// a name with a password is never handed out in silence, and the farewell is not disturbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep, call } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';

const PASS = 'a long password', FAR = '203.0.113.7';
const start = async (t, only = ['core', 'accounts']) => { const s = await server({ only }); t.after(() => s.stop()); return s; };
const join = async (s, name, password) => { const c = await s.client({ name, password }); await c.enter('overglass'); return c; };
/** Every message of this kind from now on. */
const heard = (c, type) => { const got = [], add = c._receive.bind(c); c._receive = (t, d) => { if (t === type) got.push(d); add(t, d); }; return got; };
const refused = (promise, pattern) => assert.rejects(promise, err => { assert.match(err.message, pattern); return true; });
const desk = async (c, state = 'open') => { const { reports, open } = await c.request('accounts.desk', { state }); return { targets: reports.map(r => r.targetName), open }; };
const report = (c, kind, id) => c.request('accounts.report', { kind, id, reason: 'unkind' });
const log = async c => (await c.request('accounts.log', {})).entries;

test('one admin: a report about her stays out of her sight, and the reporter is told so before sending', async t => {
  const s = await start(t), ann = await join(s, 'Ann', PASS), bob = await join(s, 'Bob');
  const world = await s.kernel.worlds.create({ name: 'Annville', template: 'core:void', ownerId: ann.me.id, visibility: 'public' });
  await sleep(100);
  const news = heard(ann, 'accounts.news');

  assert.deepEqual(await bob.request('accounts.readers', { kind: 'user', id: ann.me.id }), { alone: 'them', who: 'Ann', staff: true });
  assert.deepEqual(await bob.request('accounts.readers', { kind: 'world', id: world.id }), { alone: 'them', who: 'Ann', staff: false });
  assert.deepEqual(await report(bob, 'user', ann.me.id), { again: false, watched: false, alone: 'them' });
  assert.deepEqual(await report(bob, 'world', world.id), { again: false, watched: false, alone: 'them' });
  await sleep(100);
  assert.deepEqual(news, [], 'not even a message that something has changed');
  assert.deepEqual(await desk(ann), { targets: [], open: 0 });
  assert.deepEqual((await ann.request('accounts.person', { id: ann.me.id })).reports, []);
  for (const { id } of s.kernel.db.all('SELECT id FROM accounts_reports')) await refused(ann.request('accounts.settle', { report: id, outcome: 'nothing' }), /not there/);
  s.kernel.worlds.remove(world.id);
  assert.deepEqual(await desk(ann), { targets: [], open: 0 }, 'deleting the world does not open the report about it');

  // Somebody else looks after the place from now on, and finds what has waited.
  const milo = await join(s, 'Milo', PASS);
  assert.equal(milo.me.role, 'user');
  await ann.request('accounts.role', { id: milo.me.id, role: 'mod' });
  assert.equal((await bob.request('accounts.readers', { kind: 'user', id: ann.me.id })).alone, null);
  assert.deepEqual(await desk(milo), { targets: ['Ann', 'Annville'], open: 2 });
  for (const r of (await milo.request('accounts.desk', {})).reports) await milo.request('accounts.settle', { report: r.id, outcome: 'nothing' });
  assert.deepEqual((await log(milo)).map(e => e.action), ['settle', 'settle', 'role']);
  assert.deepEqual((await log(ann)).map(e => e.action), ['role'], 'the log does not tell her either');
  assert.deepEqual((await desk(ann, 'done')).targets, []);
});

test('two admins: each finds the reports about the other one, never their own', async t => {
  const s = await start(t), ann = await join(s, 'Ann', PASS), olga = await join(s, 'Olga', PASS), bob = await join(s, 'Bob');
  await ann.request('accounts.role', { id: olga.me.id, role: 'admin' });
  assert.equal((await bob.request('accounts.readers', { kind: 'user', id: ann.me.id })).alone, null);
  assert.deepEqual(await report(bob, 'user', ann.me.id), { again: false, watched: true, alone: null });
  await report(bob, 'user', olga.me.id);
  assert.deepEqual([await desk(ann), await desk(olga)], [{ targets: ['Olga'], open: 1 }, { targets: ['Ann'], open: 1 }]);
  const [about] = (await olga.request('accounts.desk', {})).reports;
  await olga.request('accounts.punish', { id: ann.me.id, kind: 'warn', reason: 'Unkind words', report: about.id });
  assert.equal((await log(olga))[0].detail, `Unkind words (report ${about.id})`);
  assert.equal((await log(ann))[0].detail, 'Unkind words', 'she reads the reason, not that a report led to it');
  // An admin who is banned cannot read anything.
  await olga.request('accounts.punish', { id: ann.me.id, kind: 'ban', minutes: 60, reason: 'Enough' });
  assert.equal((await bob.request('accounts.readers', { kind: 'user', id: olga.me.id })).alone, 'them');
});

test('where only guests play, the form says that nobody reads it yet', async t => {
  const s = await start(t), bob = await join(s, 'Bob'), cat = await join(s, 'Cat');
  assert.deepEqual(await bob.request('accounts.readers', { kind: 'user', id: cat.me.id }), { alone: 'nobody', staff: false });
  await refused(bob.request('accounts.readers', { kind: 'user', id: bob.me.id }), /That is you/);
  assert.equal((await report(bob, 'user', cat.me.id)).alone, 'nobody');
  const ann = await join(s, 'Ann', PASS);
  assert.deepEqual(await ann.request('accounts.readers', { kind: 'user', id: cat.me.id }), { alone: null, staff: false }, 'her own report lands on her own desk');
  assert.deepEqual(await desk(ann), { targets: ['Cat'], open: 1 }, 'it has waited');
});

test('the role goes to the first account made on this computer, and the window says how to take it', async t => {
  const s = await start(t), { users, log: out } = s.kernel, lines = [], { warn } = out;
  out.warn = (...a) => lines.push(a.join(' '));
  t.after(() => { out.warn = warn; });
  assert.equal((await users._signup('Fern', PASS, FAR)).role, 'user');
  assert.equal((await users._claim(users._guest('Finn', FAR), PASS, FAR)).role, 'user');
  assert.equal(lines.length, 1, 'said once');
  assert.match(lines[0], new RegExp(`Fern .*nobody looks after this place yet.*http://127\\.0\\.0\\.1:${s.port}/`));
  const ann = await join(s, 'Ann');
  const { json } = await call(`${s.url}/api/claim`, { method: 'POST', body: { password: PASS }, cookie: ann.cookie });
  assert.equal(json.me.role, 'admin', 'others with an account do not stand in the way');
  assert.equal((await users._signup('Second', PASS, '127.0.0.1')).role, 'user');
});

test('whoever looks after the place is told once what that means', async t => {
  const s = await start(t), ann = await join(s, 'Ann');
  await call(`${s.url}/api/claim`, { method: 'POST', body: { password: PASS }, cookie: ann.cookie });
  assert.equal((await ann.next('accounts.host')).now, true, 'in the same moment');
  const again = await join(s, 'Ann', PASS);
  assert.equal((await again.next('accounts.host')).now, false, 'until the card was closed');
  await again.request('accounts.host');
  await again.close();
  const later = await join(s, 'Ann', PASS), bob = await join(s, 'Bob', PASS), told = [...[later, bob].map(c => heard(c, 'accounts.host'))];
  await sleep(200);
  assert.deepEqual(told, [[], []]);
  assert.equal(later._inbox.some(m => m.t === 'accounts.host') || bob._inbox.some(m => m.t === 'accounts.host'), false);
});

test('whoever leaves as the only one here is told that nobody runs the place then', async t => {
  const s = await start(t), ann = await s.client({ name: 'Ann', password: PASS }), gus = await s.client({ name: 'Gus' });
  assert.equal((await ann.request('accounts.last')).last, true, 'a guest looks after nothing');
  await assert.rejects(gus.request('accounts.last'));
  await s.client({ name: 'Bob', password: PASS });
  assert.equal((await ann.request('accounts.last')).last, false, 'now the kernel asks her to name somebody first');
});

test('a name with a password asks "is that you?"; a guest\'s name gets a number', async t => {
  const s = await start(t), guest = body => s.http('POST', '/api/guest', body), people = () => s.kernel.db.get('SELECT count(*) AS n FROM users').n;
  await s.client({ name: 'Vera', password: PASS });
  const before = people(), no = await guest({ name: 'Vera' });
  assert.equal(no.status, 409);
  assert.deepEqual(no.json, { error: 'Vera has a password. Is that you?', taken: 'Vera', free: 'Vera 2' });
  assert.equal(no.cookie, ''); assert.equal(people(), before, 'nothing was made');
  assert.equal((await guest({ name: 'vera', another: false })).json.taken, 'Vera');
  assert.equal((await guest({ name: 'Vera', another: true })).json.me.name, 'Vera 2');
  assert.equal((await guest({ name: 'Vera' })).json.free, 'Vera 3');
  assert.equal((await guest({ name: 'Wim' })).json.me.name, 'Wim');
  assert.equal((await guest({ name: 'Wim' })).json.me.name, 'Wim 2');
});

test('in the browser: the card of the host, and a farewell that nothing disturbs', { timeout: 175000 }, async t => {
  const s = await start(t);
  await play({ server: s, world: 'overglass', name: 'Vera', quality: 0, size: [1280, 800] }, async ({ page, app, wait }) => {
    // The menu asks about the recovery code in the same moment: the card waits until that is answered, and also while the code is being printed.
    await app(async app => { await app.http.post('/api/claim', { password: 'a long password' }); app.ui.dialog({ title: 'Print a code?', actions: [{ id: 'ok', label: 'Print' }] }); });
    const card = page.locator('.dialog', { hasText: 'You look after this place now' });
    await sleep(1500);
    assert.equal(await card.count(), 0, 'one card at a time');
    await app(app => { app.ui.closeAll(); app.use('accounts').you('account'); });
    await sleep(1500);
    assert.equal(await card.count(), 0, 'not over the page with the code');
    await app(app => app.ui.closeAll());
    await card.waitFor({ timeout: 15000 });
    // Waved away it stays away in this visit, whatever happens to the server, and comes back with the next one: a visit is a tab.
    await page.keyboard.press('Escape');
    const { me } = await app(app => ({ me: app.store.get('me').id })), hello = () => app(() => new Promise(resolve => { const off = window.app.bus.on('net:back', () => { off?.(); resolve(); }); }));
    const back = hello();
    s.kernel.net._userSockets(me)[0].terminate();
    await back;
    await sleep(4500);
    assert.equal(await card.count(), 0, 'not again after a new connection');
    await app(() => sessionStorage.removeItem('ql.accounts.host'));
    const again = hello();
    s.kernel.net._userSockets(me)[0].terminate();
    await again;
    await card.waitFor({ timeout: 20000 });
    await card.getByRole('button', { name: 'Print a recovery code' }).click();
    const secret = page.locator('.accounts-account input[name=password]');
    await secret.waitFor();
    await wait(() => document.activeElement?.name === 'password');
    await page.keyboard.type(PASS);
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'I have written it down' }).waitFor();             // she does not say so, and leaves with the code still on the page
    await app(app => {
      app.ui.closeAll();
      window.dials = 0; window.kept = 0; window.told = [];
      const { toast } = app.ui;
      app.ui.toast = (text, ...more) => { window.told.push(text); return toast(text, ...more); };
      setInterval(() => { if (/place is kept/.test(document.body.innerText)) window.kept++; }, 60);
      window.WebSocket = class extends WebSocket { constructor(...a) { super(...a); window.dials++; } };
      app.use('accounts').you('account');
    });
    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.locator('.dialog input[type=text]').fill('Vera');
    await page.locator('.dialog input[type=password]').fill(PASS);
    await page.getByRole('button', { name: 'Delete for good' }).click();
    await wait(() => document.body.innerText.includes('GOODNIGHT, VERA'));
    await sleep(1800);                                             // the farewell lasts 4.6 s, then the title comes
    assert.equal(await app(() => window.dials), 0, 'the browser does not knock again after leaving');
    assert.equal(await app(() => window.kept), 0, 'no place is kept for somebody who has just left for good');
    assert.deepEqual(await app(() => window.told), [], 'and nobody is reminded of a code that opens nothing any more');
    assert.equal(await page.locator('#ql-halt').count(), 0);
  });
});
