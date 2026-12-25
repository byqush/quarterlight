// W05.4: the rules of a Raising, the drawer with the blueprints, and buildings that many hands raise.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { server } from '../../../tools/testkit.mjs';
import { makeCell } from '../../../shared/cells.js';
import { LIMITS } from '../../../shared/constants.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { LIMIT, MSG } from '../shared/ids.js';
import { STARTERS } from '../shared/starters.js';
import { clipCells, countCells, cutClip, emptyClip, mirrorClip, packClip, turnClip, unpackClip } from '../shared/clip.js';
import { LEAD_MS, POUR_MS, Progress, gapTo, nameList, noteOf, packBits, pourSize, readBits, timeline } from '../shared/raising.js';

const FLOOR = 8, ONLY = ['core', 'build'];
const rest = ms => new Promise(done => setTimeout(done, ms));
const refused = (promise, words) => assert.rejects(promise, err => { assert.match(err.message, words); assert.match(err.message, /^["A-Z].*[.?]$/s, 'a refusal is a sentence'); return true; });

/** A little house: walls of two kinds, stairs that show how it is turned, a bench and a lamp. */
function hut(w = 5, h = 4, d = 6) {
  const clip = emptyClip([w, h, d]), set = (x, y, z, c) => { clip.cells[x + w * (z + d * y)] = c; };
  for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (!x || !z || x === w - 1 || z === d - 1) set(x, y, z, makeCell(y % 2 ? 106 : 103));
  set(2, 0, d - 1, makeCell(103, 2, 2)); set(1, 1, 1, makeCell(126, 3, 1)); set(3, 1, 2, makeCell(103, 7, 3, true)); set(2, 1, d - 1, 0);
  clip.props.push({ type: 'core:bench', x: 2.5, y: 0, z: 1.6, yaw: 0.5, scale: 1, data: { color: '#a5532f' } }, { type: 'core:lamp-low', x: 1.5, y: 0, z: 3.5, yaw: 0, scale: 1.25, data: {} });
  return clip;
}
const wall = (n, num = 106) => { const clip = emptyClip([n, 1, 1]); clip.cells.fill(num); return clip; };

async function world(s, { build = 'everyone', owner = null, name = 'Yard' } = {}) {
  const w = await s.kernel.worlds.create({ name, template: 'core:studio', ownerId: owner, visibility: 'public', rules: { build } });
  return { w, room: () => s.kernel.rooms.byWorld(w.id)[0] };
}
const save = async (c, title, clip, shared = false) => (await c.request(MSG.SAVE, { title, clip: packClip(clip), shared })).card;
/** Pours until the building is complete, at the pace the server allows. */
async function pourAll(c, site, at) {
  for (;;) {
    const { left } = await c.request(MSG.POUR, { site, at });
    if (!left) return;
    await rest(POUR_MS + 15);
  }
}

// ── the rules ─────────────────────────────────────────────────────────────

test('progress knows what is missing and hands it out from the ground up', () => {
  const clip = hut(), cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, at = [10, 5, 20], get = (x, y, z) => cells.get(key(x, y, z)) ?? 0;
  cells.set(key(10, 5, 20), clip.cells[0]);
  const p = new Progress(clip, at, get);
  assert.equal(p.total, countCells(clip));
  assert.equal(p.left, p.total - 1, 'a block that is right already counts');
  assert.equal(p.look(10, 5, 20, 1), -1); assert.equal(p.look(10, 5, 20, 1), 0); assert.equal(p.look(10, 5, 20, clip.cells[0]), 1);
  assert.equal(p.look(9, 5, 20, 1), 0); assert.equal(p.look(12, 5, 22, 7), 0, 'the empty middle is nobody\'s business');
  let high = 0;
  while (p.left) {
    const next = p.next(7, [12, 5, 22]);
    assert.ok(next.length && next.length <= 28);
    for (let i = 0; i < next.length; i += 4) { assert.ok(next[i + 1] >= high); high = next[i + 1]; assert.equal(p.look(...next.slice(i, i + 4)), 1); }
  }
  assert.equal(p.level, clip.size[1]);
});

test('a pour takes the nearest free cells of the lowest layer, in order', () => {
  const clip = emptyClip([20, 2, 20]); clip.cells.fill(5);
  const p = new Progress(clip, [0, 4, 0], () => 0), near = [7.3, 4, 11.8], far = (x, z) => (x + 0.5 - near[0]) ** 2 + (z + 0.5 - near[2]) ** 2, free = (x, y, z) => (x + z) % 3 !== 0;
  const all = []; for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) if (free(x, 4, z)) all.push(far(x, z));
  const got = p.next(40, near, free), dist = []; for (let i = 0; i < got.length; i += 4) { assert.equal(got[i + 1], 4); assert.ok(free(got[i], 4, got[i + 2])); dist.push(far(got[i], got[i + 2])); }
  assert.deepEqual(dist, all.sort((a, b) => a - b).slice(0, 40));
  assert.equal(p.next(300, near, free).filter((_, i) => i % 4 === 1 && _ === 5).length, 300 - all.length, 'what the layer cannot give comes from the next one');
});

test('a pour is between 1 and 40 blocks', () => { assert.deepEqual([1, 240, 241, 4800, 262144].map(pourSize), [1, 1, 2, 20, 40]); });

test('the list of missing cells survives the way to the browser', () => {
  const flags = Uint8Array.from({ length: 1003 }, (_, i) => (i * 7919) % 5 === 0 ? 1 : 0), read = readBits(packBits(flags));
  flags.forEach((f, i) => assert.equal(read(i), f === 1));
});

test('distance to a site, names in a sentence, notes that climb', () => {
  assert.equal(gapTo([10, 8, 10], [4, 4, 4], 12, 8, 12), 0); assert.equal(gapTo([10, 8, 10], [4, 4, 4], 7, 8, 12), 3); assert.equal(gapTo([10, 8, 10], [4, 4, 4], 12, 20, 12), 8);
  assert.equal(nameList(['Ann']), 'Ann'); assert.equal(nameList(['Ann', 'Bob']), 'Ann and Bob'); assert.equal(nameList(['Ann', 'Bob', 'Cid', 'Dee'], 2), 'Ann, Bob, Cid and 3 others');
  for (const n of [1, 5, 16, 40]) for (let i = 1; i < n; i++) assert.ok(noteOf(i, n) >= noteOf(i - 1, n));
  assert.equal(noteOf(0, 1), noteOf(39, 40), 'the last note is always the highest');
});

test('the finale leaves out empty layers and never takes long', () => {
  const clip = emptyClip([2, 128, 2]); clip.cells[0] = 1; clip.cells[4 * 100] = 1;
  assert.deepEqual(timeline(clip).layers, [0, 100]);
  for (const s of STARTERS) { const t = timeline(unpackClip(s.clip())); assert.ok(t.length < 12000 && t.step >= 90, s.id); }
});

test('every starter is a building of known blocks and things that fits a person', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const { reg } = s.kernel, info = buildBlockInfo(reg);
  assert.ok(STARTERS.length >= 16);
  assert.equal(new Set(STARTERS.map(q => q.id)).size, STARTERS.length);
  for (const b of STARTERS) {
    const clip = unpackClip(b.clip());
    assert.deepEqual(clip.size, b.size, b.id);
    assert.ok(countCells(clip) > 100, `${b.id} is more than a sketch`);
    assert.ok(b.title && b.about && b.group, b.id);
    let light = false;
    for (const c of clip.cells) if (c) { assert.ok(info.defs[c & 1023], `${b.id}: block ${c & 1023}`); light ||= Boolean(info.defs[c & 1023].light); }
    assert.ok(light, `${b.id} shines at dusk`);
    for (const p of clip.props) assert.ok(reg.props.has(p.type), `${b.id}: ${p.type}`);
    assert.ok(clip.cells.subarray(0, clip.size[0] * clip.size[2]).some(c => c), `${b.id} stands on the ground`);
  }
});

// ── the drawer ────────────────────────────────────────────────────────────

test('what was cut out of a world, saved and loaded comes back turned and mirrored, cell by cell', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const { w, room } = await world(s), ann = await s.client({ name: 'Ann' }), clip = hut(), news = [];
  s.kernel.bus.on('build:blueprint', e => news.push(e));
  await ann.enter(w.slug);
  s.kernel.use('build').stamp(room(), 'build:gate', [20, FLOOR, 20]);
  ann.edit(clipCells(clip, [36, FLOOR, 40])); await rest(150);
  for (const p of clip.props) room().props.add({ ...p, x: p.x + 36, y: p.y + FLOOR, z: p.z + 40 });
  const box = { min: [36, FLOOR, 40], max: [40, FLOOR + 3, 45] }, cut = cutClip(room().voxels, box, room().props.all());
  const card = await save(ann, '  My   hut ', cut);
  assert.deepEqual(news, [{ userId: ann.me?.id ?? news[0].userId, id: card.id }]);
  assert.equal(card.blocks, countCells(clip)); assert.equal(card.things, 2); assert.equal(card.mine, true); assert.deepEqual(card.size, clip.size);
  const got = unpackClip((await ann.request(MSG.GET, { id: card.id })).clip);
  assert.deepEqual([...got.cells], [...clip.cells]);
  const { blocks, things } = s.kernel.use('build').stamp(room(), card.id, [80, FLOOR, 80], { rot: 3, mirror: 'x' });
  assert.equal(blocks, countCells(clip)); assert.equal(things, 2);
  const want = mirrorClip(turnClip(clip, 3), 'x'), have = cutClip(room().voxels, { min: [80, FLOOR, 80], max: [85, FLOOR + 3, 84] }, room().props.all());
  assert.deepEqual([...have.cells], [...want.cells]);
  const plain = list => list.map(p => [p.type, p.scale, JSON.stringify(p.data.color ?? null), ...[p.x, p.y, p.z, p.yaw].map(v => Math.round(v * 1000) / 1000)]).sort();
  assert.deepEqual(plain(have.props), plain(want.props));
});

test('strangers\' clips are refused or cleaned', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), good = packClip(hut()), send = clip => ann.request(MSG.SAVE, { title: 'X', clip });
  await refused(send({ ...good, v: 9 }), /unknown form/);
  await refused(send({ ...good, size: [999, 4, 6] }), /too large/);
  await refused(send({ ...good, size: [5, 4, 5] }), /damaged/);
  await refused(send({ ...good, cells: '%%%' }), /damaged/);
  await refused(send({ ...good, props: [{ type: 'core:bench', x: 900, y: 0, z: 0 }] }), /stands nowhere/);
  await refused(send({ ...good, props: Array.from({ length: LIMIT.clipProps + 1 }, () => good.props[0]) }), /too many things/);
  await refused(send(packClip(emptyClip([2, 2, 2]))), /nothing in there/);
  await assert.rejects(ann.request(MSG.SAVE, { title: '', clip: good })); await assert.rejects(ann.request(MSG.SAVE, { title: 'X'.repeat(99), clip: good }));
  const odd = hut(); odd.cells[0] = 1022; odd.props.push({ type: 'none:such', x: 1, y: 0, z: 1, yaw: 0, scale: 1, data: {} }, { type: 'build:cornerstone', x: 1, y: 0, z: 1, yaw: 0, scale: 1, data: { names: ['Fake'] } });
  const card = await save(ann, 'Odd', odd);
  assert.equal(card.blocks, countCells(odd) - 1); assert.equal(card.things, 2, 'unknown things and forged stones stay outside');
});

test('private ones stay private, and only the owner changes a blueprint', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), card = await save(ann, 'Secret hut', hut());
  await refused(bob.request(MSG.GET, { id: card.id }), /does not exist/); await refused(bob.request(MSG.EDIT, { id: card.id, title: 'Mine now' }), /does not exist/); await refused(bob.request(MSG.DROP, { id: card.id }), /does not exist/);
  assert.equal((await bob.request(MSG.LIST)).shared.length, 0);
  assert.equal((await ann.request(MSG.EDIT, { id: card.id, title: 'Open hut', shared: true })).card.shared, true);
  const [seen] = (await bob.request(MSG.LIST)).shared;
  assert.deepEqual([seen.title, seen.ownerName, seen.mine], ['Open hut', 'Ann', false]);
  assert.ok((await bob.request(MSG.GET, { id: card.id })).clip);
  await refused(bob.request(MSG.EDIT, { id: card.id, title: 'Mine now' }), /Only the person/); await refused(bob.request(MSG.DROP, { id: card.id }), /Only the person/);
  await refused(ann.request(MSG.DROP, { id: 'build:gate' }), /belong to everybody/); await refused(ann.request(MSG.GET, { id: 'bp_nothing' }), /does not exist/);
  await ann.request(MSG.DROP, { id: card.id });
  assert.equal((await ann.request(MSG.LIST)).mine.length, 0); await refused(bob.request(MSG.GET, { id: card.id }), /does not exist/);
});

test('the drawer has an end', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), card = await save(ann, 'One', wall(3)), r = s.kernel.db.get('SELECT * FROM build_blueprints WHERE id = ?', card.id);
  for (let i = 1; i < LIMIT.blueprints; i++) s.kernel.db.run(`INSERT INTO build_blueprints (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`, ...Object.values({ ...r, id: `bp_${i}` }));
  await refused(save(ann, 'One more', wall(3)), /nobody can keep more/);
});

// ── the Raising ───────────────────────────────────────────────────────────

test('who may call for a Raising, and where', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), owner = s.kernel.users.byName?.('Ann')?.id ?? s.kernel.db.get("SELECT id FROM users WHERE name = 'Ann'").id;
  const { w, room } = await world(s, { build: 'owner', owner });
  await ann.enter(w.slug); await bob.enter(w.slug);
  const p = [...room().players.values()][0], x = Math.floor(p.x), z = Math.floor(p.z), raise = (c, at, id = 'build:gate', more = {}) => c.request(MSG.RAISE, { id, at, turns: 0, mirror: '', ...more });
  await refused(raise(bob, [x, FLOOR, z - 10]), /may build here/);
  await refused(raise(ann, [x, FLOOR, 127]), /world ends/); await refused(raise(ann, [x, FLOOR + 0.5, z - 10]), /does not exist/); await refused(raise(ann, [x, FLOOR, z - 10], 'bp_none'), /does not exist/);
  await assert.rejects(raise(ann, [x, FLOOR, z - 10], 'build:gate', { mirror: 'q' }));
  const { site } = await raise(ann, [x, FLOOR, z - 10], 'build:gate', { turns: 1 });
  assert.deepEqual(site.size, [3, 9, 11]);
  assert.equal((await bob.next(MSG.SITE_NEWS)).site.id, site.id);
  await refused(raise(ann, [x + 1, FLOOR, z - 9]), /being raised there already/);
  for (let i = 1; i < LIMIT.sites; i++) await raise(ann, [x - 14 * i, FLOOR, z - 12]);
  await refused(raise(ann, [x, FLOOR, z + 6]), /Raisings in this world already/);
  await refused(bob.request(MSG.CALL_OFF, { site: site.id }), /can call it off/);
  await ann.request(MSG.CALL_OFF, { site: site.id });
  assert.deepEqual(await bob.next(MSG.SITE_GONE), { id: site.id, why: 'off' });
  await refused(ann.request(MSG.POUR, { site: site.id, at: [0, 0, 0] }), /is over/);
});

test('two people, one without the right to build, raise a building together', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), id = n => s.kernel.db.get('SELECT id FROM users WHERE name = ?', n).id;
  const { w, room } = await world(s, { build: 'owner', owner: id('Ann') }), raised = [];
  s.kernel.bus.on('build:raised', e => raised.push(e));
  await ann.enter(w.slug); await bob.enter(w.slug);
  const clip = hut(), card = await save(ann, 'Our hut', clip), [p] = room().players.values(), at = [Math.floor(p.x) + 4, FLOOR, Math.floor(p.z) - 3];
  const { site } = await ann.request(MSG.RAISE, { id: card.id, at, turns: 0, mirror: '' });
  assert.equal(site.total, countCells(clip));
  // a block placed by hand helps, and is written down for the one who placed it
  ann.edit([at[0], at[1], at[2], clip.cells[0]]);
  await rest(400);
  const seen = await bob.request(MSG.SITE, { site: site.id });
  assert.equal(seen.site.left, site.total - 1); assert.deepEqual([...unpackClip(seen.clip).cells], [...clip.cells]); assert.equal(readBits(seen.missing)(0), false); assert.equal(readBits(seen.missing)(1), true);

  const body = [...room().players.values()].find(q => q.user?.name === 'Bob' || q.name === 'Bob'), near = [body.x, body.y, body.z];
  body.teleport(at[0] - 40, FLOOR + 0.02, at[2]); await rest(100);
  await refused(bob.request(MSG.POUR, { site: site.id, at: near }), /too far away/);
  body.teleport(...near); await rest(100);
  assert.equal((await bob.request(MSG.POUR, { site: site.id, at: near })).placed, 1);
  assert.equal((await bob.request(MSG.POUR, { site: site.id, at: near })).placed, 0, 'two that arrive together after a bump in the line are one pour, and no reproach');
  await rest(POUR_MS + 20);

  // the two take turns until it stands
  ann.clear?.(); bob.clear?.();
  const heard = [ann, bob].map(c => c.next(MSG.FINALE, null, 60000)), started = Date.now();
  await Promise.allSettled([pourAll(ann, site.id, near), pourAll(bob, site.id, near)]);
  const [a, b] = await Promise.all(heard);
  assert.equal(a.startAt, b.startAt); assert.ok(a.startAt > started && a.startAt - Date.now() <= LEAD_MS + 50);
  assert.deepEqual(a.site.helpers.map(q => q.name).sort(), ['Ann', 'Bob']); assert.equal(a.site.helpers.reduce((n, q) => n + q.n, 0), site.total);
  await refused(ann.request(MSG.CALL_OFF, { site: site.id }), /nobody can stop it/);
  for (const c of [ann, bob]) assert.deepEqual(await c.next(MSG.SITE_GONE, null, 15000), { id: site.id, why: 'raised' });
  const have = cutClip(room().voxels, { min: at, max: at.map((v, i) => v + clip.size[i] - 1) }, room().props.all());
  assert.deepEqual([...have.cells], [...clip.cells]); assert.deepEqual(have.props.map(q => q.type).sort(), ['core:bench', 'core:lamp-low']);
  const stones = room().props.all().filter(q => q.type === 'build:cornerstone');
  assert.equal(stones.length, 1); assert.deepEqual([...stones[0].data.names].sort(), ['Ann', 'Bob']); assert.equal(stones[0].data.title, 'Our hut');
  assert.equal(raised.length, 1); assert.equal(raised[0].blueprintId, card.id); assert.deepEqual([...raised[0].userIds].sort(), [id('Ann'), id('Bob')].sort());
  await assert.rejects(ann.request('prop.place', { type: 'build:cornerstone', x: 40, y: FLOOR, z: 40, yaw: 0, scale: 1, data: { names: ['Fake'] } }), 'nobody sets a stone by hand');
});

test('a half-poured site survives a restart, and calling off leaves the blocks', async t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'quarterlight-plans-'));
  let s = await server({ only: ONLY, data }), slug, site, at, near, left;
  t.after(async () => { await s.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  {
    const { w, room } = await world(s); slug = w.slug;
    const ann = await s.client({ name: 'Ann', password: 'lantern-street-9' }); await ann.enter(slug);
    const [p] = room().players.values(); near = [p.x, p.y, p.z]; at = [Math.floor(p.x) + 3, FLOOR, Math.floor(p.z)];
    site = (await ann.request(MSG.RAISE, { id: (await save(ann, 'Row', wall(12))).id, at, turns: 0, mirror: '' })).site;
    for (let i = 0; i < 5; i++) { ({ left } = await ann.request(MSG.POUR, { site: site.id, at: near })); await rest(POUR_MS + 15); }
    assert.equal(left, 7);
    await s.stop();
  }
  s = await server({ only: ONLY, data });
  const bob = await s.client({ name: 'Bob' }); await bob.enter(slug);
  const { site: again } = await bob.next(MSG.SITE_NEWS);
  assert.deepEqual([again.id, again.left, again.total, again.helpers[0].name, again.helpers[0].n], [site.id, 7, 12, 'Ann', 5]);
  await pourAll(bob, site.id, near);
  assert.deepEqual((await bob.next(MSG.FINALE)).site.helpers.map(q => q.name), ['Bob', 'Ann']);
  await bob.next(MSG.SITE_GONE, null, 15000);
  const w = s.kernel.worlds.get?.(slug) ?? s.kernel.worlds.bySlug?.(slug), room = s.kernel.rooms.byWorld(w.id)[0];
  assert.deepEqual(room.props.all().find(q => q.type === 'build:cornerstone').data.names, ['Bob', 'Ann']);

  const next = (await bob.request(MSG.RAISE, { id: 'build:shelter', at: [at[0], FLOOR, at[2] + 6], turns: 0, mirror: '' })).site;
  await bob.request(MSG.POUR, { site: next.id, at: near });
  const count = () => countCells(cutClip(room.voxels, { min: next.at, max: next.at.map((v, i) => v + next.size[i] - 1) }));
  assert.ok(count() > 0); const before = count();
  await bob.request(MSG.CALL_OFF, { site: next.id }); await rest(100);
  assert.equal(count(), before); assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM build_sites').n, 0);
});

test('after a power cut the names on a Raising fit its blocks', async t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'quarterlight-plans-')), copies = [], servers = [];
  t.after(async () => { for (const q of servers) await q.stop(); for (const dir of [data, ...copies]) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const s = await server({ only: ONLY, data }); servers.push(s);
  /** What the disk holds at this moment, and a server that begins with it. */
  const cut = async slug => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quarterlight-plans-')); copies.push(dir);
    fs.cpSync(data, dir, { recursive: true });
    const q = await server({ only: ONLY, data: dir }); servers.push(q);
    const bob = await q.client({ name: 'Bob' }); await bob.enter(slug);
    return (await bob.next(MSG.SITE_NEWS)).site;
  };
  const { w, room } = await world(s), ann = await s.client({ name: 'Ann' }); await ann.enter(w.slug);
  const [p] = room().players.values(), near = [p.x, p.y, p.z], at = [Math.floor(p.x) + 3, FLOOR, Math.floor(p.z)];
  const { site } = await ann.request(MSG.RAISE, { id: (await save(ann, 'Row', wall(8))).id, at, turns: 0, mirror: '' }), pour = async n => { for (let i = 0; i < n; i++) { await ann.request(MSG.POUR, { site: site.id, at: near }); await rest(POUR_MS + 15); } };
  /** The last of these pours is not on the disk yet when this comes back, the others are. */
  const until = async n => { await rest(POUR_MS + 15); await pour(n - 1); while (!room().saved()) await rest(30); await ann.request(MSG.POUR, { site: site.id, at: near }); assert.equal(room().saved(), false); };
  await until(4);
  const first = await cut(w.slug);
  assert.deepEqual([first.left, first.helpers[0].n], [5, 3], 'who has poured 3 of the blocks that stand is named with 3');
  await until(4);
  const last = await cut(w.slug);
  assert.deepEqual([last.left, last.helpers[0].n, last.finale], [1, 7, 0], 'a building with a hole does not rise');
});

test('a server that goes down while a building rises finishes it when it is back', async t => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'quarterlight-plans-'));
  let s = await server({ only: ONLY, data });
  t.after(async () => { await s.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const { w, room } = await world(s), ann = await s.client({ name: 'Ann' }); await ann.enter(w.slug);
  const [p] = room().players.values(), near = [p.x, p.y, p.z], at = [Math.floor(p.x) + 3, FLOOR, Math.floor(p.z)];
  const { site } = await ann.request(MSG.RAISE, { id: (await save(ann, 'Kerb', wall(2))).id, at, turns: 0, mirror: '' });
  await pourAll(ann, site.id, near);
  await s.stop();
  s = await server({ only: ONLY, data });
  const again = await s.kernel.rooms.open(w.id, { keep: true });
  for (let i = 0; i < 100 && s.kernel.db.get('SELECT count(*) AS n FROM build_sites').n; i++) await rest(60);
  assert.deepEqual(again.props.all().filter(q => q.type === 'build:cornerstone').map(q => q.data.names), [['Ann']]);
});

test('the world itself can put down a blueprint without any player', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const { w } = await world(s), room = await s.kernel.rooms.open(w.id, { keep: true }), ann = await s.client({ name: 'Ann' }), card = await save(ann, 'Hut', hut()), build = s.kernel.use('build');
  assert.ok(build.stamp(room, 'build:cottage', [20, FLOOR, 20], { rot: 1 }).blocks > 100);
  assert.deepEqual(build.stamp(room, card.id, [50, FLOOR, 50]), { blocks: countCells(hut()), things: 2 });
  assert.throws(() => build.stamp(room, 'build:nothing', [0, 0, 0]), /does not exist/);
  assert.ok(room.voxels instanceof VoxelWorld);
});

test('a Raising rests while its caller may not build, unless somebody pours who may', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), cid = await s.client({ name: 'Cid' });
  const { w, room } = await world(s, { build: 'editors', owner: ann.me.id });
  s.kernel.worlds.setRole(w.id, bob.me.id, 'editor');
  for (const c of [ann, bob, cid]) await c.enter(w.slug);
  const p = room().players.get(bob.me.id), near = [p.x, p.y, p.z], at = [Math.floor(p.x) + 3, FLOOR, Math.floor(p.z)];
  const { site } = await bob.request(MSG.RAISE, { id: (await save(bob, 'Row', wall(12))).id, at, turns: 0, mirror: '' }), pour = async c => { await rest(POUR_MS + 15); return c.request(MSG.POUR, { site: site.id, at: near }); };
  room().edit([at[0] + 5, FLOOR, at[2], 103]);                                 // something of Ann's stands in its place
  assert.equal((await pour(cid)).placed, 1, 'a helper needs no right of their own');
  s.kernel.worlds.setRole(w.id, bob.me.id, 'visitor');
  await refused(pour(bob), /rests: you started it/); await refused(pour(cid), /rests: Bob started it and may not build here now/);
  s.kernel.worlds.setRole(w.id, bob.me.id, 'banned');
  await refused(pour(cid), /rests/);
  assert.equal(room().voxels.get(at[0] + 5, FLOOR, at[2]), 103);
  assert.equal((await pour(ann)).placed, 1, 'the owner may go on with it herself');
  s.kernel.worlds.setRole(w.id, bob.me.id, 'editor');
  assert.equal((await pour(cid)).placed, 1, 'and with his right it goes on');
});

test('in a full world nobody calls for a Raising in vain, and what did not fit in the end is told', async t => {
  const s = await server({ only: ONLY }); t.after(() => s.stop());
  const { w, room } = await world(s), ann = await s.client({ name: 'Ann' }); await ann.enter(w.slug);
  const [p] = room().players.values(), near = [p.x, p.y, p.z], at = [Math.floor(p.x) + 3, FLOOR, Math.floor(p.z)], clip = wall(2);
  clip.props.push(...hut().props.map((q, i) => ({ ...q, x: 0.5 + i, z: 0.5 })));
  const { id } = await save(ann, 'Kerb', clip), raise = () => ann.request(MSG.RAISE, { id, at, turns: 0, mirror: '' }), fill = n => { while (room().props.all().length < n) room().props.add({ type: 'core:lamp-low', x: 5 + Math.random() * 20, y: 40, z: 5 }); };
  fill(LIMITS.propsPerWorld - 2);
  await refused(raise(), /too full for it/);
  room().props.remove(room().props.all().at(-1).id);
  const { site } = await raise();
  fill(LIMITS.propsPerWorld - 1);                                               // meanwhile somebody else was busy
  await pourAll(ann, site.id, near);
  const said = await ann.next('notice', null, 15000);
  assert.equal(said.text, '"Kerb" stands without 2 things: this world is full. Take something away, then the missing things can be put down by hand.');
  assert.deepEqual(room().props.all('build:cornerstone').map(q => q.data.names), [['Ann']]);
});
