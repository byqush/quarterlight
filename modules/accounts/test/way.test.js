// The way back is offered before it is needed, once, after the first success; and the log says when an earlier copy was taken.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';
import { ROOT } from '../../../tools/lib-args.mjs';
import { Bus } from '../../../shared/bus.js';
import { createStore } from '../../../client/kernel/store.js';
import { createNote } from '../client/note.js';
import { createWay } from '../client/way.js';

const PASS = 'a long password';
const start = async (t, opts = { only: ['core', 'accounts'] }) => { const s = await server(opts); t.after(() => s.stop()); return s; };
/** Every message of this kind from now on. */
const heard = (c, type) => { const got = [], add = c._receive.bind(c); c._receive = (t, d) => { if (t === type) got.push(d); add(t, d); }; return got; };
const world = (s, c, name) => s.kernel.worlds.create({ name, template: 'core:void', ownerId: c.me.id });

test('a guest is asked for a password after the first world, an account for the recovery code after the first badge, each once', async t => {
  const s = await start(t), host = await s.client({ name: 'Olga', password: PASS }), ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob', password: PASS });
  const asked = { host: heard(host, 'accounts.way'), ann: heard(ann, 'accounts.way'), bob: heard(bob, 'accounts.way') };
  for (const c of [host, ann, bob]) await c.enter('overglass');
  s.kernel.bus.emit('avatars:chosen', { userId: bob.me.id });
  await sleep(150);
  assert.deepEqual([asked.host.length, asked.ann.length, asked.bob.length], [0, 0, 0], 'nobody is asked at the door');

  await world(s, ann, 'Annville'); await world(s, bob, 'Bobtown'); await world(s, host, 'Olgarth');
  for (const c of [ann, bob, host]) s.kernel.tryUse('accounts').award(c.me.id, 'accounts:made');
  await sleep(150);
  assert.deepEqual(asked.ann, [{ kind: 'password', world: 'Annville' }]);
  assert.deepEqual(asked.bob, [{ kind: 'code', world: null }]);
  assert.deepEqual(asked.host, [], 'whoever looks after the place reads it on the card of the host');

  // What nobody has answered comes again; what was answered does not, not even after the next badge.
  await ann.request('accounts.way', { kind: 'password' });
  for (const c of [ann, bob]) s.kernel.tryUse('accounts').award(c.me.id, 'accounts:met-1');
  await sleep(150);
  assert.deepEqual([asked.ann.length, asked.bob.length], [1, 2]);
  await bob.request('accounts.way', { kind: 'code' });
  s.kernel.tryUse('accounts').award(bob.me.id, 'accounts:gift');
  await sleep(150);
  assert.equal(asked.bob.length, 2);
});

test('the question about the password waits for the first light, and a card nobody answered comes back once, another evening', async t => {
  const s = await start(t, { only: ['core', 'accounts', 'worlds'] }), svc = s.kernel.tryUse('accounts');
  await s.client({ name: 'Olga', password: PASS });
  const ann = await s.client({ name: 'Ann' }), asked = heard(ann, 'accounts.way'), store = s.kernel.store._for('accounts'), scope = `user:${ann.me.id}`;
  await ann.enter('overglass');
  const mine = await world(s, ann, 'Annville');
  svc.award(ann.me.id, 'accounts:made');
  await sleep(150);
  assert.deepEqual(asked, [], 'her world is dark, and the coin is the next thing');
  await ann.request('worlds.ignite', { world: mine.id });
  await sleep(150);
  assert.deepEqual(asked, [{ kind: 'password', world: 'Annville' }]);

  const again = async badge => { asked.length = 0; svc.award(ann.me.id, badge); await sleep(150); return asked.length; };
  await ann.request('accounts.way', { kind: 'password', missed: true });
  assert.equal(await again('accounts:met-1'), 0, 'not on the same evening');
  store.set(scope, 'missed', { password: Date.now() - 86400000 });
  assert.equal(await again('accounts:gift'), 1, 'but on the next one');
  await ann.request('accounts.way', { kind: 'password', missed: true });
  store.set(scope, 'missed', { password: Date.now() - 86400000 });
  assert.equal(await again('accounts:row'), 0, 'and then never again');
});

test('breaking one machine is no fight won: a cleared wave is, and another player knocked out', async t => {
  const s = await start(t), svc = s.kernel.tryUse('accounts'), has = c => svc.badges(c.me.id).some(b => b.id === 'accounts:duel');
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  s.kernel.bus.emit('combat:kill', { room: null, by: ann.me.id, target: 'machine-1', kind: 'rustler' });
  s.kernel.bus.emit('combat:kill', { room: null, by: ann.me.id, target: ann.me.id, kind: 'player' });
  await sleep(50);
  assert.equal(has(ann), false);
  s.kernel.bus.emit('combat:kill', { room: null, by: ann.me.id, target: bob.me.id, kind: 'player' });
  s.kernel.bus.emit('combat:wave', { room: null, wave: 1, players: [bob.me.id] });
  await sleep(50);
  assert.deepEqual([has(ann), has(bob)], [true, true]);
});

test('a badge for coming in was not earned while somebody was away', async t => {
  const s = await start(t), made = await s.http('POST', '/api/signup', { name: 'Vera', password: PASS });
  assert.equal(made.status, 200);
  await sleep(50);
  const c = await s.client({ cookie: made.cookie });
  await c.enter('overglass');
  const news = await c.next('accounts.badge');
  assert.deepEqual([news.def.id, news.away], ['accounts:own-name', false]);
});

test('whoever leaves for good or signs out has the answer before the line ends', async t => {
  const s = await start(t), codes = [];
  for (const [name, route, body] of [['Kim', '/api/account/delete', { name: 'Kim' }], ['Lou', '/api/logout', {}]]) {
    const c = await s.client({ name });
    await c.enter('overglass');
    const [socket] = s.kernel.net._userSockets(c.me.id), before = Date.now();
    let ended = 0;
    socket.on('close', code => { ended = Date.now(); codes.push(code); });
    assert.equal((await s.http('POST', route, body, c.cookie)).status, 200);
    assert.equal(ended, 0, `${name}: the answer first`);
    await sleep(1200);
    assert.ok(ended > before, `${name}: then the line`);
  }
  assert.equal(codes.length, 2);
});

test('after going back to an earlier copy the log says so, and only then', async t => {
  const data = path.join(ROOT, '.tmp', 'r-accounts', `data-${process.pid}`), file = path.join(data, 'quarterlight.db'), kept = path.join(data, 'kept.db');
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  const run = async fn => { const s = await server({ only: ['core', 'accounts'], data }); try { return await fn(s); } finally { await s.stop(); } };
  const lines = s => s.kernel.db.all('SELECT action, by_name AS name, detail FROM accounts_log ORDER BY id').map(e => ({ ...e }));
  let cookie = '';

  await run(async s => { const c = await s.client({ name: 'Olga', password: PASS }); cookie = c.cookie; });
  assert.ok(fs.existsSync(file), 'the database is where this test looks for it');
  await run(async s => {
    assert.deepEqual(lines(s), [], 'an ordinary start says nothing');
    s.kernel.db.raw.exec(`VACUUM INTO '${kept.replaceAll('\\', '/')}'`);
    s.kernel.bus.emit('ops:copied', { file: 'kept.db', bytes: 1, kind: 'hand' });
    const c = await s.client({ cookie }), bob = await s.client({ name: 'Bob' });
    await c.request('accounts.punish', { id: bob.me.id, kind: 'warn', reason: 'Unkind words' });
    assert.equal(lines(s).length, 1);
  });
  for (const side of ['', '-wal', '-shm']) fs.rmSync(file + side, { force: true });
  fs.copyFileSync(kept, file);
  await run(async s => {
    const [line, ...more] = lines(s);
    assert.deepEqual([line.action, line.name, more.length], ['back', 'The house', 0]);
    assert.match(line.detail, /^Everything is as it was on \d+ \w+, \d\d:\d\d\. What was written here after that is gone/);
  });
  await run(async s => assert.equal(lines(s).length, 1, 'once'));
});

test('in Node: only the question of the menu about the code counts, and nobody is asked in the middle of a step', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let clock = 0;
  t.mock.method(performance, 'now', () => clock);
  const bus = new Bus(), store = createStore(), listeners = {}, sent = [], cards = [], hands = { word: '', others: false, builds: false, prompt: null };
  const app = {
    bus, store, player: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, can: () => hands.builds }, log: { debug() {} }, interact: { current: () => hands.prompt },
    input: { _typing: () => false, actions: () => [{ id: 'social.yes', keys: ['KeyY'], pad: 'Right', usable: false }, { id: 'social.no', keys: ['KeyN'], pad: 'Left', usable: false }, { id: 'logic.wires', keys: ['KeyN'], pad: 'Left', usable: true }] },
    tryUse: () => ({ ask: d => { const card = { ...d, up: true }; cards.push(card); return () => { card.up = false; }; } }),
    net: { on: (type, fn) => { listeners[type] = fn; }, request: async (type, d) => { sent.push(d.missed ? `${d.kind} missed` : d.kind); } },
    ui: { occupied: (...but) => (but.includes(hands.word) ? '' : hands.word), root: { matches: () => false, querySelector: q => (hands.others && q.includes('.social-ask') ? {} : null) }, toast() {}, dialog: () => assert.fail('nothing opens by itself') },
  };
  const a = { app };
  a.note = createNote(a);
  createWay({ ...a, badges: { badMoment: () => false, coming: () => false }, panel: { open() {} } });
  const run = (ms, each = () => {}) => { for (const end = clock + ms; clock < end;) { clock += 400; each(); t.mock.timers.tick(400); } };

  // Whoever signs in with an account has not been asked anything, and "Not now" to a blueprint is no answer about a code.
  store.set('me', { id: 'u_ann', name: 'Ann', guest: false });
  bus.emit('dialog:close', { action: 'later' });
  assert.deepEqual(sent, []);
  // The menu asks right after the password. Its "Not now" counts, once.
  store.set('me', { id: 'u_bob', name: 'Bob', guest: true });
  store.set('mode', 'play');
  store.set('me', { id: 'u_bob', name: 'Bob', guest: false });
  bus.emit('dialog:close', { action: 'later' });
  bus.emit('dialog:close', { action: 'later' });
  assert.deepEqual(sent, ['code']);

  listeners['accounts.way']({ kind: 'code', world: null });
  run(90000, () => { app.player.x += 1; });
  assert.deepEqual(cards, [], 'not while somebody walks');
  bus.emit('world:enter', { world: { ownerId: 'u_bob' } });
  run(200000);
  assert.deepEqual(cards, [], 'and not while somebody looks at a new world of their own');
  bus.emit('build:edit', {});
  for (const [key, value, why] of [['builds', true, 'where N opens the wires'], ['prompt', { id: 'coin' }, 'with a thing to use in front of one'], ['others', true, 'beside an invitation'], ['word', 'race', 'in a race']]) {
    const calm = hands[key];
    hands[key] = value;
    run(60000);
    assert.deepEqual(cards, [], `not ${why}`);
    hands[key] = calm;
    if (key === 'prompt') app.player.x += 1;
  }
  run(20000, () => { app.player.x += 1; });
  run(1200);
  assert.deepEqual(cards, [], 'and not at the first stop');
  run(2400);
  assert.deepEqual(cards.map(c => [c.title, c.yes, c.no, c.up]), [['A way back for Bob', 'Print a recovery code', 'Later', true]]);

  // An invitation comes while it stands: it steps aside, unanswered, and stands again when that is over. Nobody presses a key on it: that is said to the server.
  hands.others = true;
  run(800);
  assert.equal(cards[0].up, false);
  hands.others = false;
  run(20000);
  assert.deepEqual([cards.length, cards[1].up], [2, true]);
  assert.deepEqual(sent, ['code'], 'nothing is settled yet');
  cards[1].onGone();
  assert.deepEqual(sent, ['code', 'code missed']);
});

test('in the browser: the question comes in a quiet moment, and "Later" is an answer', { timeout: 170000 }, async t => {
  const s = await start(t, { only: ['core', 'accounts', 'worlds', 'social'] });
  await s.client({ name: 'Olga', password: PASS });
  await play({ server: s, world: 'overglass', name: 'Ann', quality: 0, size: [1280, 800] }, async ({ page, app }) => {
    const me = await app(app => app.store.get('me').id), store = async kind => {
      for (let i = 0; i < 60; i++) { if (s.kernel.store._for('accounts').get(`user:${me}`, 'asked', []).includes(kind)) return true; await sleep(100); }
      return false;
    };
    const { id } = await s.kernel.worlds.create({ name: 'Annville', template: 'core:void', ownerId: me });
    await app((app, world) => app.net.request('worlds.ignite', { world }), id);
    s.kernel.tryUse('accounts').award(me, 'accounts:made');
    const card = page.locator('.social-ask', { hasText: 'Keep the name Ann?' });
    await sleep(8000);
    assert.equal(await card.count(), 0, 'not in the middle of the moment itself');
    await card.waitFor({ timeout: 100000 });
    assert.match(await card.innerText(), /Annville belongs to Ann, and only this browser knows who Ann is/);
    assert.equal(await page.locator('.dialog').count(), 0, 'it opens nothing');
    await sleep(2200);                                         // sooner than that it counts as a slip
    await page.keyboard.press('n');
    assert.equal(await store('password'), true);

    // The other answer leads straight to the field.
    await app(app => app.use('accounts').you('account'));
    await page.locator('.accounts-account input[type=password]').fill(PASS);
    await page.getByRole('button', { name: 'Keep this name' }).click();
    await page.getByRole('button', { name: 'Print a recovery code' }).waitFor();
    assert.equal(await store('code'), true, 'the page has just shown it: nobody asks again');
  });
});
