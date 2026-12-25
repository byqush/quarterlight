import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { server, sleep } from '../../../tools/testkit.mjs';
import { makeCell } from '../../../shared/cells.js';
import { BADGES, GROUPS, MOST_PER_EDIT } from '../shared/badges.js';
import { TELL } from '../shared/messages.js';
import { RULES } from '../server/badge-rules.js';
import { SECRETS, SECRET_RULES } from '../server/secret-badges.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), DATA = path.join(HERE, '..', '..', '..', '.tmp', 'W09.3', `data-${process.pid}`);
const HANDS = ['blocks', 'lamps', 'things', 'kinds', 'shapes', 'thing-kinds', 'built-with'];       // counters badges.js feeds itself
const soon = () => sleep(30);
const fresh = async (s, name, more) => { const c = await s.client({ name, ...more }); return { c, id: c.me.id }; };

test('the list: fifty and more, complete, and every one can be reached', () => {
  assert.ok(BADGES.length >= 50);
  const all = [...BADGES, ...SECRETS], groups = new Set([...GROUPS.map(g => g.id), 'secret']), tones = ['bulb', 'ember', 'rose', 'teal', 'sky', 'ash'];
  assert.equal(new Set(all.map(d => d.id)).size, all.length);
  assert.equal(new Set(all.map(d => d.title)).size, all.length);
  for (const g of GROUPS) assert.ok(BADGES.filter(d => d.group === g.id).length >= 5, g.id);
  const rules = [...RULES, ...SECRET_RULES], direct = new Set(rules.map(r => r.badge)), keys = new Set([...HANDS, ...rules.map(r => r.key)]);
  for (const d of all) {
    assert.match(d.id, /^accounts:[a-z0-9-]+$/);
    assert.ok(d.title && /[.?!]$/.test(d.blurb) && groups.has(d.group) && tones.includes(d.tone), d.id);
    assert.ok(fs.existsSync(path.join(ROOT, '..', '..', 'node_modules', 'lucide-static', 'icons', `${d.icon}.svg`)), `icon ${d.icon}`);
    assert.ok(d.key ? d.goal > 0 && keys.has(d.key) : direct.has(d.id) || d.id === 'accounts:ceiling', `no rule leads to ${d.id}`);
  }
  for (const r of rules) if (r.badge) assert.ok(all.some(d => d.id === r.badge), r.badge); else assert.ok(all.some(d => d.key === r.key), r.key);
});

test('what the rules know by heart still stands in the modules it comes from', () => {
  const read = file => { const f = path.join(ROOT, '..', file); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; };
  const letters = read('social/server/letters.js'), stage = read('worlds/shared/stage.js');
  if (letters) assert.ok(letters.includes("'social:gift'"), 'accounts:gift listens to this event');
  if (stage) for (const slug of ['picture-house', 'round-the-clock', 'model-room', 'desire-lines', 'night-bus', 'light-library']) assert.ok(stage.includes(`slug: '${slug}'`), slug);
});

test('secret badges stand in no file a browser can load', () => {
  const files = ['shared', 'client'].flatMap(dir => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map(f => path.join(ROOT, dir, f))).filter(f => fs.statSync(f).isFile());
  assert.ok(files.length > 10);
  for (const f of files) { const text = fs.readFileSync(f, 'utf8'); for (const d of SECRETS) for (const word of [d.id, d.title, d.blurb]) assert.ok(!text.includes(word), `${word} in ${f}`); }
});

test('every badge is handed out by the events of the platform', async () => {
  const s = await server({ only: ['core', 'accounts'] });
  try {
    const { kernel: k } = s, { id: me } = await fresh(s, 'Ann'), { id: bob } = await fresh(s, 'Bob');
    const svc = k.tryUse('accounts'), emit = (event, p) => k.bus.emit(event, p), many = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
    const user = k.users.get(me), world = (more = {}) => ({ id: 'w_1', slug: 'mine', name: 'Mine', ownerId: me, system: false, marks: {}, ...more });
    const realWorld = await k.worlds.create({ name: 'Mine', template: 'core:void', ownerId: me });
    const room = (w, n = 1) => ({ world: w, players: new Map(Array.from({ length: n }, (_, i) => [`p${i}`, {}])), props: { all: () => [] }, voxels: { size: [64, 64, 64] }, key: 'x:main' });
    const player = { id: me, user, x: 0, y: 0, z: 0, data: {}, send() {} }, their = { id: bob, x: 0.5, y: 0, z: 0, data: {} };
    const place = (type, x, data = {}) => emit('prop:place', { room: room(world()), prop: { id: `p${x}`, type, x, y: 1, z: 1, data }, player });
    const use = (type, id, data, r = room(world({ id: 'w_9' })), p = player) => emit('prop:use', { room: r, prop: { id, type, x: 0, y: 0, z: 0, data }, player: p });

    emit('user:claim', { user }); emit('user:update', { user, patch: { bio: 'Hello.' } }); emit('avatars:chosen', { userId: me });
    many(50, i => emit('accounts:met', { a: me, b: `u_${i}` })); many(20, i => emit('social:friend', { a: `u_${i}`, b: me })); many(10, i => emit('avatars:duo', { a: me, b: `u_${i}`, id: 'x' }));
    emit('social:party', { id: 'p', leader: me, members: [me, 'a', 'b', 'c'], left: null }); emit('social:row', { rowId: 'r', userId: me, joined: true }); emit('social:rally', { rowId: 'r', userId: me, worldId: 'w' });
    k.wallet.grant(me, 5, 'A start'); k.wallet.transfer(me, bob, 5, 'A gift in a letter'); emit('social:gift', { from: me, to: bob });

    const lamp = k.reg.blocks.all().find(b => b.light).num, nums = k.reg.blocks.all().map(b => b.num).slice(0, 60);
    many(255, i => { const cells = []; for (let c = 0; c < MOST_PER_EDIT + 20; c++) cells.push(c % 64, i % 64, (c >> 6) + 4 * (i >> 6), makeCell(i ? lamp : nums[c % 60], c % 8)); emit('edit', { room: room(world({ id: `w_${i >> 6}` })), userId: me, cells, count: 1 }); });
    for (const name of ['Cy', 'Di', 'Ed', 'Flo', 'Gus']) emit('edit', { room: room(world()), userId: (await s.http('POST', '/api/guest', { name })).json.me.id, cells: [1, 1, 1, makeCell(lamp)], count: 1 });
    many(200, i => place(k.reg.props.all()[i % 22].id, i)); place('core:portal', 900); place('core:neon', 901);
    emit('build:blueprint', { userId: me, id: 'b' }); emit('build:raised', { blueprintId: 'b', userIds: [me] }); emit('logic:kit', { room: null, userId: me, kit: 'x' });

    emit('worlds:ignite', { world: world(), userId: me }); emit('world:update', { world: world(), patch: { env: {} } }); emit('world:update', { world: world(), patch: { glow: 0.6 } });
    many(200, i => emit('room:join', { room: room(world()), player: { id: `v_${i}` } })); emit('room:join', { room: room(world(), 12), player: { id: bob } });
    many(50, i => emit('worlds:like', { worldId: realWorld.id, userId: `v_${i}` })); many(10, i => emit('worlds:like', { worldId: `w_${i}`, userId: me }));
    many(40, i => emit('room:join', { room: room(world({ id: `o_${i}`, ownerId: bob })), player }));
    many(10, i => emit('worlds:signed', { worldId: `o_${i}`, userId: me })); emit('worlds:signed', { worldId: realWorld.id, userId: bob });
    k.worlds.setRole(realWorld.id, bob, 'editor');
    const bobs = await k.worlds.create({ name: 'What would you BUILD?', template: 'core:void', ownerId: bob });
    k.worlds.setRole(bobs.id, me, 'editor'); k.worlds.update(realWorld.id, { name: 'What would you build' });

    many(10, i => emit('logic:win', { room: null, userId: me, worldId: `o_${i}` })); many(10, i => emit('logic:win', { room: null, userId: `v_${i}`, worldId: realWorld.id }));
    emit('race:finish', { userId: me, track: 't', ms: 1, place: 1, count: 2 }); emit('race:mile', { userId: me, ms: 1, place: 3 });
    many(5, i => emit('arcade:score', { userId: me, cabinet: `c${i}`, score: 1, record: i === 4 }));
    emit('combat:kill', { room: null, by: player, target: their, kind: 'x' }); emit('combat:wave', { room: null, wave: 10, players: [me] }); emit('motion:course', { userId: me, course: 'c', ms: 1, medal: 'bronze' });

    emit('shell:toured', { userId: me }); use('core:telescope', 't');
    const bench = room(world()); bench.players = new Map([[me, player], [bob, their]]);
    use('core:bench', 'b1', {}, bench, their); assert.equal(svc.badges(bob).some(b => b.id === 'accounts:bench'), false, 'one person alone shares nothing'); use('core:bench', 'b1', {}, bench);
    many(5, i => use('core:portal', `d${i}`, { world: `somewhere-${i}` })); use('core:portal', 'd9', { world: 'w_9' }); many(3, i => use('core:vending', `v${i}`));
    emit('accounts:place', { userId: me, mark: 'coin-plaque', n: 0 }); many(4, n => emit('accounts:place', { userId: me, mark: 'tram-stop', n })); many(6, n => emit('accounts:place', { userId: me, mark: 'market-stall', n }));
    for (const mark of ['arcade-door', 'club-door', 'arena-door', 'race-door', 'repair-door', 'underglass', 'amalgam-office']) emit('accounts:place', { userId: me, mark, n: 0 });
    for (const slug of ['picture-house', 'round-the-clock', 'model-room', 'desire-lines', 'night-bus', 'light-library']) emit('room:join', { room: room(world({ ownerId: null, system: true, slug })), player });
    many(10, i => emit('economy:sale', { itemId: 'x', price: 1, from: me, to: `v_${i}` })); many(10, i => emit('folk:quest', { userId: me, id: `q${i}` }));
    emit('club:drop', { room: { players: new Map([[me, player]]) }, count: 1 }); emit('hunt:clue', { userId: me, id: 'c' }); emit('hunt:quarter', { userId: me, quarter: 1, first: false });
    emit('hunt:given', { from: me, to: bob }); emit('hunt:finale', { userId: me }); many(10, () => emit('player:respawn', { room: null, player, reason: 'void' }));
    await sleep(4300);                                                                 // hands are written every four seconds

    const have = new Set(svc.badges(me).map(b => b.id)), missing = [...BADGES, ...SECRETS].map(d => d.id).filter(id => !have.has(id));
    assert.deepEqual(missing, []);
    const theirs = new Set(svc.badges(bob).map(b => b.id));
    assert.ok(theirs.has('accounts:bench') && theirs.has('accounts:trusted') && !theirs.has('accounts:gift'), 'who receives a gift did not give one');
  } finally { await s.stop(); }
});

test('what the earth tool moves is no block somebody has placed, and neither is taking it back', async () => {
  const s = await server({ only: ['core', 'accounts'] });
  try {
    const { c, id } = await fresh(s, 'Ann'), room = { world: { id: 'w_1' }, key: 'w_1:main', voxels: { size: [64, 64, 64] } }, grass = s.kernel.reg.blocks.get('core:grass').num;
    const edit = (z, cell) => s.kernel.bus.emit('edit', { room, userId: id, cells: Array.from({ length: 20 }, (_, x) => [x, 4, z, cell]).flat(), count: 20 }), blocks = async () => (await c.request('accounts.badges')).progress.blocks ?? 0;
    await c.request('accounts.earth', { on: true });
    edit(1, makeCell(grass)); edit(2, 0);
    assert.equal(await blocks(), 0);
    await c.request('accounts.earth', { on: false });
    edit(2, makeCell(grass)); edit(1, makeCell(grass));
    assert.equal(await blocks(), 0, 'the stroke taken back, and done once more');
    edit(3, makeCell(grass));
    assert.equal(await blocks(), 20, 'grass put down by hand is a block like any other');
    edit(2, makeCell(s.kernel.reg.blocks.get('core:stone-brick').num));
    assert.equal(await blocks(), 40, 'and so is a floor where a hill was cut away');
  } finally { await s.stop(); }
  for (const [id, file] of [['earth', 'build/client/company/earth.js'], ['ground', 'terrain/client/ground.js']]) {
    assert.match(fs.readFileSync(path.join(ROOT, '..', file), 'utf8'), new RegExp(`id: '${id}', title: `), 'client/badges.js knows the tool by this name');
  }
});

test('a record that jumps gives every badge on the way', async () => {
  const s = await server({ only: ['accounts'] });
  try {
    const { id } = await fresh(s, 'Ann'), world = { id: 'w_1', slug: 'mine', name: 'Mine', ownerId: id, system: false, marks: {} };
    await sleep(1000);                                                                 // the look back after coming in is over
    s.kernel.bus.emit('room:join', { room: { world, players: { size: 12 } }, player: { id: 'u_1' } });
    const have = s.kernel.tryUse('accounts').badges(id).map(b => b.id).filter(b => b.startsWith('accounts:crowd'));
    assert.deepEqual(have.sort(), ['accounts:crowd-12', 'accounts:crowd-5']);
  } finally { await s.stop(); }
});

test('true once, false afterwards, also after a restart; pins and progress stay', async () => {
  let s = await server({ only: ['accounts'], data: DATA }), cookie, id;
  try {
    const { c } = await fresh(s, 'Ann'), svc = s.kernel.tryUse('accounts');
    ({ cookie } = c); id = c.me.id;
    assert.equal(svc.award(id, 'accounts:introduced'), true);
    assert.equal(svc.award(id, 'accounts:introduced'), false);
    assert.equal(svc.award(id, 'accounts:no-such-thing'), false);
    assert.equal(svc.award('u_nobody', 'accounts:introduced'), false);
    const news = await c.next('accounts.badge');
    assert.equal(news.def.title, 'In Your Own Words'); assert.equal(news.count, 1); assert.equal(news.away, false);
    assert.throws(() => s.kernel.db.tx(() => { svc.award(id, 'accounts:made'); throw new Error('no'); }), /no/);
    await soon();
    assert.equal(c.got('accounts.badge').length, 0, 'nobody hears of what was taken back');
    s.kernel.bus.emit('accounts:met', { a: id, b: 'u_1' });
    assert.deepEqual(await c.next(TELL.progress), { progress: { met: 1 } });
    assert.deepEqual((await c.request('accounts.pins', { ids: ['accounts:introduced', 'accounts:introduced', 'accounts:made'] })).pins, ['accounts:introduced'], 'only what you own');
    await assert.rejects(c.request('accounts.pins', { ids: ['a', 'b', 'c', 'd'] }));
    await s.stop();

    s = await server({ only: ['accounts'], data: DATA });
    assert.equal(s.kernel.tryUse('accounts').award(id, 'accounts:introduced'), false);
    const again = await s.client({ name: 'Ann', cookie }), answer = await again.request('accounts.badges');
    assert.deepEqual(answer.pins, ['accounts:introduced']);
    assert.equal(answer.progress.met, 1);
    assert.deepEqual(answer.mine.map(b => b.id).sort(), ['accounts:introduced', 'accounts:met-1']);
    assert.equal(answer.holders['accounts:introduced'], 1);
  } finally { await s.stop(); fs.rmSync(DATA, { recursive: true, force: true }); }
});

test('what was earned while away is told at the next visit, once', async () => {
  const s = await server({ only: ['accounts'] });
  try {
    const { c, id } = await fresh(s, 'Ann'), svc = s.kernel.tryUse('accounts');
    await c.close(); await soon();
    assert.equal(svc.award(id, 'accounts:visitors-1'), true);
    await soon();
    await c.reconnect();
    const news = await c.next('accounts.badge');
    assert.equal(news.def.id, 'accounts:visitors-1'); assert.equal(news.away, true);
    await c.reconnect(); await sleep(900);
    assert.equal(c.got('accounts.badge').length, 0);
  } finally { await s.stop(); }
});

test('secrets reach only the one who earned them, and a card does not tell', async () => {
  const s = await server({ only: ['accounts'] });
  try {
    const { c: ann, id } = await fresh(s, 'Ann'), { c: bob } = await fresh(s, 'Bob'), svc = s.kernel.tryUse('accounts');
    await ann.enter('overglass'); await bob.enter('overglass');
    for (let i = 0; i < 9; i++) s.kernel.bus.emit('player:respawn', { room: null, player: { id }, reason: 'void' });
    await sleep(600);
    const words = SECRETS.flatMap(d => [d.title, d.blurb]), tells = text => words.filter(w => text.includes(w));
    const before = JSON.stringify([await ann.request('accounts.badges'), ann._inbox]);
    assert.deepEqual(tells(before), []); assert.ok(!before.includes('falls') && !before.includes('accounts:secret'), 'not even a counter');
    s.kernel.bus.emit('player:respawn', { room: null, player: { id }, reason: 'void' });
    assert.equal((await ann.next('accounts.badge')).def.title, 'Gravity, Explained');
    assert.equal((await ann.request('accounts.badges')).secrets.length, 1);
    await ann.request('accounts.pins', { ids: ['accounts:secret-2'] });
    const card = JSON.stringify([await bob.request('accounts.card', { id }), await bob.request('accounts.badges'), bob._inbox]);
    assert.deepEqual(tells(card), []); assert.match(card, /A secret/);
    assert.equal(svc.badges(id).length, 1);
  } finally { await s.stop(); }
});

test('building at full speed: one bundle every few seconds, every spot once', async () => {
  const s = await server({ only: ['core', 'accounts'] });
  try {
    const { kernel: k } = s, { c, id } = await fresh(s, 'Ann');
    const world = await k.worlds.create({ name: 'Yard', template: 'core:void', ownerId: id, visibility: 'public' });
    await c.enter(world.id);
    const block = k.reg.blocks.all().find(b => !b.hidden && !b.light && b.solid !== false).num, line = (y, z, cell) => Array.from({ length: 10 }, (_, x) => [x + 2, y, z, cell]).flat();
    const count = async () => (await c.request('accounts.badges')).progress.blocks;
    assert.equal((await c.edit([1, 40, 1, block])).ok, true);
    assert.equal((await c.next('accounts.badge', m => m.def.id === 'accounts:blocks-1', 800)).def.id, 'accounts:blocks-1', 'the first one comes at once');

    let writes = 0;
    const { run, get } = k.db, watch = fn => (sql, ...args) => { if (/^INSERT INTO accounts_(progress|marks)/.test(sql)) writes++; return fn(sql, ...args); };
    k.db.run = watch(run); k.db.get = watch(get);
    for (let i = 0; i < 120; i++) await c.edit(line(41 + (i % 12), 2 + Math.floor(i / 12), block));
    const bundles = writes;
    assert.ok(bundles <= 8, `${bundles} writes for 120 edits`);
    assert.equal(await count(), 1201, 'the answer knows what is not written yet');
    for (let i = 0; i < 6; i++) { await c.edit(line(41, 2, 0)); await c.edit(line(41, 2, block)); }
    assert.equal(await count(), 1201, 'taking away and putting back gets nobody anywhere');
    k.db.run = run; k.db.get = get;

    await c.edit(Array.from({ length: 900 }, (_, i) => [i % 30, 20, Math.floor(i / 30), block]).flat());
    assert.equal(await count(), 1201 + MOST_PER_EDIT, 'one stroke has a limit');
    k.rooms.byWorld(world.id)[0].edit([5, 5, 5, block]);
    assert.equal(await count(), 1201 + MOST_PER_EDIT, 'nobody is paid for what a machine builds');
    await c.close(); await soon();
    assert.equal(k.db.get('SELECT n FROM accounts_progress WHERE user_id = ? AND key = ?', id, 'blocks').n, 1201 + MOST_PER_EDIT, 'written when leaving');
  } finally { await s.stop(); }
});

test('two people who stand together have met; the places of the city are noticed', async () => {
  const s = await server({ only: ['accounts'] });
  try {
    const { c: ann, id } = await fresh(s, 'Ann'), { c: bob, id: other } = await fresh(s, 'Bob');
    await ann.enter('overglass'); await bob.enter('overglass');
    const { marks } = s.kernel.worlds.bySlug('overglass'), [stop] = marks['tram-stop'], put = (who, m, dx = 0) => s.kernel.rooms.playerOf(who).teleport(m.x + dx, m.y + 0.1, m.z);
    put(id, stop); put(other, stop, 40);
    await sleep(3500);
    assert.equal(s.kernel.tryUse('accounts').badges(id).some(b => b.id === 'accounts:met-1'), false, 'too far away');
    assert.equal((await ann.request('accounts.badges')).progress.stops, 1);
    put(other, stop, 2);
    assert.equal((await ann.next('accounts.badge', m => m.def.id === 'accounts:met-1', 6000)).def.title, 'Hello There');
    assert.equal((await bob.next('accounts.badge', m => m.def.id === 'accounts:met-1', 6000)).def.title, 'Hello There');
  } finally { await s.stop(); }
});

test('old accounts get what they had reached already', async () => {
  const s = await server({ only: ['core', 'accounts'] });
  try {
    const { kernel: k } = s, { c, id } = await fresh(s, 'Ann', { password: 'long enough' }), { c: bob } = await fresh(s, 'Bob');
    const world = await k.worlds.create({ name: 'Old', template: 'core:void', ownerId: id, visibility: 'public' });
    await bob.enter(world.id); await soon();
    for (const table of ['badges', 'progress', 'marks']) k.db.run(`DELETE FROM accounts_${table}`);
    await c.reconnect();
    const want = ['own-name', 'made', 'visitors-1'].map(b => `accounts:${b}`), missing = () => { const have = k.tryUse('accounts').badges(id).map(b => b.id); return want.filter(b => !have.includes(b)); };
    for (let i = 0; i < 100 && missing().length; i++) await sleep(50);
    assert.deepEqual(missing(), []);
  } finally { await s.stop(); }
});
