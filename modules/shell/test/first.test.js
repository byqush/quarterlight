// The first steps on the real server: every step by the event that really means it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MSG, TOLD } from '../shared/ids.js';
import { NO_FIRST_VISIT, OWN_DOOR, PRIZE, STEPS, VISIT, VISIT_SHOP, WORKSHOP, nextStep, offered } from '../shared/steps.js';

const ALL = STEPS.map(s => s.id), PLAIN = ['walk', 'use', 'door'];
const TMP = path.resolve(import.meta.dirname, '../../../.tmp/W18.2');

/** Makes the server believe that the modules of the other squads are loaded, without needing their files. */
function pretend(kernel, { modules = ['avatars', 'worlds', 'build'], services = ['worlds'] } = {}) {
  const { list } = kernel.modules, { tryUse } = kernel;
  kernel.modules.list = () => [...list().filter(m => !modules.includes(m.id)), ...modules.map(id => ({ id, on: true, client: true }))];
  kernel.tryUse = name => (services.includes(name) ? {} : tryUse(name));
}
const tour = (c, has) => c.request(MSG.first, has ? { has } : {});
const news = (c, step) => c.next(MSG.first, t => t.done.includes(step));
const createWorld = (s, c, more = {}) => s.kernel.worlds.create({ name: `World of ${c.me.name}`, template: 'core:void', ownerId: c.me.id, ...more });
/** Goes into a world of somebody else. */
const visit = async (s, c) => c.enter((await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:void', ownerId: null, visibility: 'public' })).id);
const coins = (s, c) => s.kernel.wallet.balance(c.me.id);
const say = (c, step) => c.request(MSG.did, { step });
/** The long waits of this module last `most.ms` at most. */
function hurry(kernel, most) { const { _schedule } = kernel; kernel._schedule = (owner, ms, fn, repeat) => _schedule(owner, owner === 'shell' && !repeat ? Math.min(ms, most.ms) : ms, fn, repeat); }

async function onServer(fn, opts = {}) {
  const s = await server({ only: ['core', 'shell'], ...opts });
  try { return await fn(s); } finally { await s.stop(); }
}

/** Uses the nearest telescope of the terrace, as a page does it: it asks the server for the thing, and its guide says that something was used. silent: a page without a guide. */
async function telescope(s, c, silent = false) {
  const room = s.kernel.rooms.ofUser(c.me.id), scope = room.props.all('core:telescope')[0];
  s.kernel.rooms.playerOf(c.me.id).teleport(scope.x + 1, scope.y, scope.z);
  await c.next('you.warp');
  await c.request('prop.use', { id: scope.id });
  if (!silent) await say(c, 'use');
}

test('the steps are sound data', () => {
  assert.deepEqual(ALL, ['walk', 'use', 'look', 'door', 'world', 'block', 'coin']);
  for (const s of STEPS) for (const key of ['title', 'say', 'away', 'done']) assert.ok(s[key]?.length > 3 && s[key].length < 80, `${s.id}.${key}`);
  for (const words of [VISIT.say, OWN_DOOR.title, OWN_DOOR.say, OWN_DOOR.away]) assert.ok(words.length > 3 && words.length < 80, words);
  assert.ok(VISIT_SHOP.away.length < 80 && NO_FIRST_VISIT.includes(WORKSHOP), 'nobody is sent there, and whoever comes all the same is told what it is');
  for (const s of STEPS.filter(s => s.door)) for (const key of ['away', 'door']) assert.ok(s[key].includes('{home}') && !/go home/i.test(s[key]), `${s.id}.${key}: the button Go home leads to the city`);
  for (const s of STEPS) assert.ok(!['KeyK', 'KeyL', 'KeyM'].includes(s.key) || s.menu, `${s.id}: a gamepad has no button for this, so the way through the menu is named`);
  const door = STEPS.find(s => s.id === 'door');
  assert.notEqual(door.away, door.say, 'where no door stands, nobody may be sent to one');
  assert.deepEqual(offered(() => false).map(s => s.id), PLAIN);
  assert.deepEqual(offered((name, side) => side === 'client').map(s => s.id), ['walk', 'use', 'look', 'door']);       // nobody can place a block in a world that cannot be made
});

/** Takes one step after the other: at(done) says where somebody stands. Returns the order in which the guide speaks of them. */
function road(at, from = []) {
  const done = [...from], said = [];
  for (let step; (step = nextStep(STEPS, done, at(done))) && said.length < 20;) { said.push(step.id); done.push(step.id); }
  assert.equal(nextStep(STEPS, done, at(done)), null);
  return said;
}

test('the next step follows where somebody stands', () => {
  assert.deepEqual(road(() => ''), ALL, 'who follows the guide hears it in its order');
  assert.equal(nextStep(STEPS, ['walk', 'look'])?.id, 'use');
  // a world first, from the menu: at home the block and the coin, then in the city a door, and the small things last
  assert.deepEqual(road(done => (done.includes('coin') ? '' : 'home'), ['world']), ['block', 'coin', 'door', 'walk', 'use', 'look']);
  assert.equal(nextStep(STEPS, ['world'], '')?.id, 'door', 'back in the city before anything was built');
  // a door first
  assert.deepEqual(road(() => '', ['door']), ['world', 'block', 'coin', 'walk', 'use', 'look']);
  // past the mirror: nobody is held up by it, and it is not forgotten
  assert.equal(nextStep(STEPS, ['walk', 'use'])?.id, 'look');
  assert.equal(nextStep(STEPS, ['walk', 'use', 'door'])?.id, 'world');
  assert.equal(nextStep(STEPS, ALL.filter(id => id !== 'look'), 'home')?.id, 'look');
});

test('at home the guide speaks of the block, elsewhere of the way on', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const mine = await createWorld(s, ann);
  assert.equal((await news(ann, 'world')).step, 'door');
  await ann.enter(mine.id);
  assert.equal((await tour(ann)).step, 'block', 'and not a door that does not stand there');
  await ann.enter('overglass');
  assert.equal((await tour(ann)).step, 'door');
}));

test('the own door is shown until somebody stood in front of it, also after the last step', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' }), hub = s.kernel.worlds.bySlug('overglass');
  await ann.enter('overglass');
  const mine = await createWorld(s, ann);
  const dark = await tour(ann);
  assert.deepEqual([dark.lit, dark.seen, dark.hush], [[], false, 0]);
  for (const id of ['overglass', hub.id, mine.id]) assert.ok(dark.novisit.includes(id), 'doors that do not count as a visit');
  await s.kernel.worlds.update(mine.id, { visibility: 'public' });
  assert.deepEqual((await tour(ann)).lit, [mine.id]);
  const seen = await ann.request(MSG.did, { step: 'own' });
  assert.equal(seen.seen, true);
  assert.ok(!seen.done.includes('own') && !seen.paid, 'it is no step and earns nothing');
  await ann.close();
  const again = await s.client({ name: 'Ann', cookie: ann.cookie });
  await again.enter('overglass');
  assert.equal((await tour(again)).seen, true, 'never again');
}));

test('the end of the Hunt asks for some minutes of quiet, for this one player, also after a new page', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), quiet = ms => ms > 9 * 60000 && ms < 20 * 60000;
  await ann.enter('overglass');
  await bob.enter('overglass');
  s.kernel.bus.emit('hunt:finale', { userId: ann.me.id });
  assert.ok(quiet((await ann.next(MSG.first, t => t.hush > 0)).hush));
  assert.equal((await tour(bob)).hush, 0);
  await ann.close();
  const again = await s.client({ name: 'Ann', cookie: ann.cookie });
  await again.enter('overglass');
  assert.ok(quiet((await tour(again)).hush));
}));

test('without the other squads three steps remain, each by its real event, and the prize is paid once', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), toured = [];
  s.kernel.bus.on('shell:toured', e => toured.push(e.userId));
  await ann.enter('overglass');
  const { novisit, ...plain } = await tour(ann, []);
  assert.deepEqual(plain, { state: 'on', done: [], step: 'walk', steps: PLAIN, home: null, paid: false, seen: false, hush: 0, lit: [] });
  assert.ok(novisit.includes('overglass'));

  assert.equal((await ann.request(MSG.did, { step: 'walk' })).step, 'use');
  await telescope(s, ann);
  assert.equal((await news(ann, 'use')).step, 'door');
  assert.equal(coins(s, ann), 0);

  const world = await s.kernel.worlds.create({ name: 'Somewhere', template: 'core:void', ownerId: null, visibility: 'public' });
  await ann.enter(world.id);
  const end = await news(ann, 'door');
  assert.deepEqual([end.state, end.step, end.paid], ['finished', null, true]);
  assert.deepEqual([coins(s, ann), toured], [0, []], 'both wait until the badge and the coins of the last step have been seen');
  await say(ann, TOLD.sign);
  assert.deepEqual([coins(s, ann), toured], [PRIZE, []], 'the prize comes with the last sign');
  await say(ann, TOLD.sign);
  await say(ann, TOLD.rest);
  await say(ann, TOLD.rest);
  assert.deepEqual([coins(s, ann), toured], [PRIZE, [ann.me.id]], 'the badge when it is quiet');

  await ann.request(MSG.tour, { on: false });
  assert.equal((await ann.request(MSG.tour, { on: true })).state, 'finished');
  assert.equal(coins(s, ann), PRIZE);
  assert.equal(toured.length, 1);
}));

test('a door is not something to try, and arriving in Overglass is no door', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const room = s.kernel.rooms.ofUser(ann.me.id), door = room.props.all('core:portal').find(p => p.data.world);
  s.kernel.bus.emit('prop:use', { room, prop: door, player: s.kernel.rooms.playerOf(ann.me.id) });
  assert.deepEqual((await tour(ann)).done, []);
}));

test('a thing that opens something in the browser counts as used, by the word of the browser, which earns nothing', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  assert.deepEqual((await say(ann, 'use')).done, ['use']);
  assert.equal(coins(s, ann), 0);
}));

test('a page with the guide in it decides what was used, because it knows what its sentence asked for; for any other the server does', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  for (const c of [ann, bob]) await c.enter('overglass');
  await tour(ann, ['avatars']);
  await telescope(s, ann, true);
  assert.deepEqual((await tour(ann)).done, [], 'the telephone rings beside it, and nobody has picked up');
  await telescope(s, bob, true);
  assert.deepEqual((await tour(bob)).done, ['use']);
}));

test('no mark leads to the rooms of the Hunt or below the city, but whoever goes there has been through a door', () => onServer(async s => {
  assert.ok(NO_FIRST_VISIT.includes('repair-shop'));
  const ann = await s.client({ name: 'Ann' }), shop = NO_FIRST_VISIT.map(slug => s.kernel.worlds.bySlug(slug)).find(Boolean);       // whichever runs beside the core
  await ann.enter('overglass');
  for (const ref of [shop.slug, shop.id]) assert.ok((await tour(ann)).novisit.includes(ref), 'a door may carry the address or the id');
  await ann.enter(shop.id);
  assert.ok((await tour(ann)).done.includes('door'));
}));

test('all seven steps by their real events', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const first = await tour(ann, ['avatars', 'worlds', 'build']);
  assert.deepEqual([first.steps, first.step], [ALL, 'walk']);
  await ann.request(MSG.did, { step: 'walk' });
  await telescope(s, ann);
  assert.equal((await news(ann, 'use')).step, 'look');

  await ann.request('me.update', { color: '#112233' });
  assert.ok(!(await tour(ann)).done.includes('look'), 'a new colour is no new look');
  await ann.request('me.update', { avatar: { kind: 'person' } });
  assert.equal((await news(ann, 'look')).step, 'door');

  const other = await s.kernel.worlds.create({ name: 'Somewhere', template: 'core:void', ownerId: null, visibility: 'public', rules: { build: 'everyone' } });
  await ann.enter(other.id);
  assert.equal((await news(ann, 'door')).step, 'world');
  const [x, y, z] = other.spawn.map(Math.floor), brick = s.kernel.reg.blocks.all().find(b => !b.hidden).num;
  assert.ok((await ann.edit([x + 2, y + 3, z, brick])).ok);
  assert.ok(!(await tour(ann)).done.includes('block'), 'blocks in the world of somebody else do not count');

  const mine = await createWorld(s, ann);
  const made = await news(ann, 'world');
  assert.deepEqual([made.step, made.home], ['block', { id: mine.id, name: mine.name }]);
  assert.equal(coins(s, ann), 1, 'one coin for the marquee');

  await ann.enter(mine.id);
  assert.ok((await ann.edit([x + 2, y + 3, z, 0])).ok);
  assert.ok(!(await tour(ann)).done.includes('block'), 'taking away is not placing');
  assert.ok((await ann.edit([x + 2, y + 3, z, brick])).ok);
  assert.equal((await news(ann, 'block')).step, 'coin');

  s.kernel.bus.emit('worlds:ignite', { world: other, userId: ann.me.id });
  assert.ok(!(await tour(ann)).done.includes('coin'), 'the marquee of another world does not count');
  s.kernel.bus.emit('worlds:ignite', { world: mine, userId: ann.me.id });
  const end = await news(ann, 'coin');
  assert.deepEqual([end.state, end.step, end.paid, end.done], ['finished', null, true, ALL]);
  assert.equal(coins(s, ann), 1);
  await say(ann, TOLD.rest);
  assert.equal(coins(s, ann), 1 + PRIZE);
}));

test('steps count in any order, and publishing counts as lighting', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const mine = await createWorld(s, ann);
  assert.equal((await news(ann, 'world')).step, 'door');
  s.kernel.bus.emit('worlds:publish', { world: mine.id, userId: ann.me.id });
  assert.deepEqual((await news(ann, 'coin')).done, ['world', 'coin']);
  assert.equal((await ann.request(MSG.did, { step: 'walk' })).step, 'door');
}));

test('skipping is respected, steps still count, and taking up again goes on where it was', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const off = await ann.request(MSG.tour, { on: false });
  assert.deepEqual([off.state, off.done, off.step, off.steps, off.paid], ['skipped', [], null, PLAIN, false]);
  await ann.request(MSG.did, { step: 'walk' });
  await telescope(s, ann);
  assert.equal((await news(ann, 'use')).state, 'skipped');
  await ann.close();
  const again = await s.client({ name: 'Ann', cookie: ann.cookie });
  await again.enter('overglass');
  assert.equal((await tour(again)).state, 'skipped', 'still off after coming back');
  const on = await again.request(MSG.tour, { on: true });
  assert.deepEqual([on.state, on.step], ['on', 'door']);
}));

test('a browser cannot claim what it did not do', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  for (const step of ['coin', 'world', 'door', 'block', 'look', 'nonsense']) await assert.rejects(ann.request(MSG.did, { step }), /counted when it really happens/);
  await assert.rejects(ann.request(MSG.did, { step: { a: 1 } }));
  await assert.rejects(ann.request(MSG.tour, { on: 'yes' }));
  await assert.rejects(ann.request(MSG.first, { has: 'worlds' }));
  assert.deepEqual((await tour(ann)).done, []);
}));

test('whoever never says that it is quiet gets prize and badge a little later, and whoever leaves loses nothing', () => onServer(async s => {
  const most = { ms: 300 };
  hurry(s.kernel, most);
  const toured = [], done = async c => { await c.enter('overglass'); await tour(c, []); await say(c, 'walk'); await telescope(s, c); await visit(s, c); await news(c, 'door'); };
  s.kernel.bus.on('shell:toured', e => toured.push(e.userId));
  const [ann, bob] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Bob' })];
  await done(ann);
  for (let i = 0; i < 50 && !coins(s, ann); i++) await sleep(20);
  assert.deepEqual([coins(s, ann), toured], [PRIZE, []], 'one after the other here too');
  for (let i = 0; i < 50 && !toured.length; i++) await sleep(20);
  assert.deepEqual([coins(s, ann), toured], [PRIZE, [ann.me.id]]);

  most.ms = Infinity;
  await done(bob);
  assert.equal(coins(s, bob), 0);
  await bob.drop();
  for (let i = 0; i < 100 && !coins(s, bob); i++) await sleep(100);
  assert.equal(coins(s, bob), PRIZE, 'the coins at once');
  assert.equal(toured.length, 1);
  most.ms = 300;
  await bob.reconnect();
  for (let i = 0; i < 50 && toured.length < 2; i++) await sleep(100);
  assert.deepEqual(toured, [ann.me.id, bob.me.id], 'the badge when there is somebody to see it');
  assert.equal(coins(s, bob), PRIZE);
}));

test('a browser cannot hurry what nobody owes', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), toured = [];
  s.kernel.bus.on('shell:toured', e => toured.push(e));
  await ann.enter('overglass');
  for (const step of [TOLD.sign, TOLD.rest]) assert.equal((await say(ann, step)).state, 'on');
  assert.deepEqual([coins(s, ann), toured], [0, []]);
}));

test('a browser that hides its services ends early, but the prize waits for the rest', () => onServer(async s => {
  pretend(s.kernel);
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  assert.deepEqual((await tour(ann, [])).steps, PLAIN);
  await ann.request(MSG.did, { step: 'walk' });
  await telescope(s, ann);
  const mine = await createWorld(s, ann);
  await ann.enter(mine.id);
  assert.ok(!(await tour(ann, [])).done.includes('door'), 'to come home is no visit');
  await visit(s, ann);
  const early = await news(ann, 'door');
  assert.deepEqual([early.state, early.paid], ['finished', false]);
  assert.equal(coins(s, ann), 1);
  await ann.request('me.update', { avatar: { kind: 'person' } });
  s.kernel.bus.emit('edit', { room: { world: mine }, userId: ann.me.id, cells: Uint16Array.of(1, 1, 1, 1), count: 1 });
  s.kernel.bus.emit('worlds:ignite', { world: mine, userId: ann.me.id });
  assert.equal((await news(ann, 'coin')).paid, true);
  await say(ann, TOLD.rest);
  assert.equal(coins(s, ann), 1 + PRIZE);
}));

test('who owns worlds already does not start at zero', () => onServer(async s => {
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
  await createWorld(s, ann);
  await createWorld(s, bob, { visibility: 'public' });
  for (const c of [ann, bob]) s.kernel.store._for('shell').del(`user:${c.me.id}`, 'tour');       // as if the world were older than this module
  for (const c of [ann, bob]) await c.drop();
  await sleep(200);
  for (const c of [ann, bob]) await c.reconnect();
  assert.deepEqual((await tour(ann)).done, ['world']);
  assert.deepEqual((await tour(bob)).done, ['world', 'block', 'coin']);
}));

test('the economy pays when it is there, and nothing is paid twice after a restart', async () => {
  const data = path.join(TMP, `restart-${process.pid}`);
  fs.rmSync(data, { recursive: true, force: true });
  try {
    const { cookie, id } = await onServer(async s => {
      pretend(s.kernel);
      const paid = [], { tryUse } = s.kernel;
      s.kernel.tryUse = name => (name === 'economy' ? { reward: (userId, what, reason, key) => { paid.push([what.coins, key]); s.kernel.wallet.grant(userId, what.coins, reason, key); } } : tryUse(name));
      const ann = await s.client({ name: 'Ann' });
      await ann.enter('overglass');
      for (const step of ['use', 'look']) { if (step === 'use') await telescope(s, ann); else await ann.request('me.update', { avatar: { kind: 'person' } }); }
      const mine = await createWorld(s, ann);
      await ann.enter(mine.id);
      s.kernel.bus.emit('edit', { room: s.kernel.rooms.ofUser(ann.me.id), userId: ann.me.id, cells: Uint16Array.of(1, 1, 1, 1), count: 1 });
      s.kernel.bus.emit('worlds:ignite', { world: mine, userId: ann.me.id });
      await visit(s, ann);
      assert.equal((await ann.request(MSG.did, { step: 'walk' })).state, 'finished');
      await say(ann, TOLD.rest);
      assert.deepEqual(paid, [[1, `shell:marquee:${ann.me.id}`], [PRIZE, `shell:tour:${ann.me.id}`]]);
      return { cookie: ann.cookie, id: ann.me.id };
    }, { data });
    await onServer(async s => {
      const toured = [];
      s.kernel.bus.on('shell:toured', e => toured.push(e));
      const ann = await s.client({ name: 'Ann', cookie });
      await ann.enter('overglass');
      const now = await tour(ann, []);
      assert.deepEqual([now.state, now.paid], ['finished', true]);
      await ann.request(MSG.tour, { on: true });
      await telescope(s, ann);
      assert.equal(s.kernel.wallet.balance(id), 1 + PRIZE);
      // even when somebody lost the note about the tour itself
      s.kernel.store._for('shell').set(`user:${id}`, 'tour', { state: 'on', done: ALL });
      await ann.drop();
      await sleep(200);
      await ann.reconnect();
      assert.equal((await tour(ann, [])).state, 'finished');
      await say(ann, TOLD.rest);
      assert.equal(s.kernel.wallet.balance(id), 1 + PRIZE);
      assert.equal(toured.length, 1);
    }, { data });
  } finally { fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
});
