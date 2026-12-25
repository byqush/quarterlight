// Copies of everything: made while people build, checked, listed, let go of, and put back. Owner: W20.2.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { DATABASE, RESERVE, checkDatabase, dropCopy, listCopies, newName, prune, swapIn, writeNote } from '../server/copies.js';
import { KEEP } from '../shared/ids.js';
import { COPY_NAME, deskOf, takeWish, writeJson } from '../server/files.js';
import { createCopier, createHand } from '../server/vault.js';
import { MSG } from '../shared/ids.js';

const temp = [];
const folder = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-vault-')); temp.push(dir); return dir; };
const wipe = dir => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

let s, k, host, bob;
before(async () => {
  s = await server({ only: ['core', 'ops'] });
  k = s.kernel;
  host = await s.client({ name: 'Host', password: 'the first one is admin' });
  bob = await s.client({ name: 'Bob' });
});
after(async () => { await s?.stop(); temp.forEach(wipe); });

const vault = () => host.request(MSG.vault, {});
const fileOf = (dataDir, name) => path.join(deskOf(dataDir).copies, name);
/** A data folder with a database in which one word is written, as if a server had stopped there. */
function place(word, { dirty = false } = {}) {
  const dir = folder(), db = new DatabaseSync(path.join(dir, DATABASE));
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE migrations (m TEXT); CREATE TABLE users (id TEXT); CREATE TABLE worlds (id TEXT, system INTEGER); CREATE TABLE word (w TEXT)');
  db.prepare('INSERT INTO word VALUES (?)').run(word);
  if (!dirty) { db.close(); return dir; }
  const crashed = folder();                                // the files as they lie there after a power cut, the word still in the -wal
  for (const f of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, f), path.join(crashed, f));
  db.close();
  return crashed;
}
const wordIn = file => { const db = new DatabaseSync(file, { readOnly: true }); try { return db.prepare('SELECT w FROM word').get().w; } finally { db.close(); } };
function copyOf(from, to, kind, at = Date.now()) {
  fs.mkdirSync(deskOf(to).copies, { recursive: true });
  const name = newName(to, kind, at);
  fs.copyFileSync(path.join(from, DATABASE), fileOf(to, name));
  writeNote(to, name, { at, label: '', worlds: 1, people: 1 });
  return name;
}

test('a copy made while people build is whole and opens in a second server with the same worlds', async () => {
  const world = await k.worlds.create({ name: 'Copied Corner', template: 'core:meadow', ownerId: host.me.id });
  await host.enter(world.id);
  const [x, , z] = k.worlds.get(world.id).size.map(n => n * 16), heard = k.bus.next('ops:copied');
  let building = true, strokes = 0;
  const work = (async () => { while (building) { const r = await host.edit(Array.from({ length: 200 }, (_, i) => [x + i % 20, 60 + strokes % 20, z + Math.floor(i / 20), 1 + strokes % 5]).flat()); assert.ok(r.ok); strokes++; await sleep(5); } })();
  await sleep(1500);                                       // so that something of it is on the disk already
  const state = await host.request(MSG.keep, { label: 'Before the feast' }, 20000);
  building = false;
  await work;

  const [copy] = state.copies, news = await heard;
  assert.equal(copy.kind, 'hand'); assert.equal(copy.label, 'Before the feast'); assert.equal(copy.worlds, 1); assert.ok(copy.people >= 2);
  assert.match(copy.file, COPY_NAME); assert.ok(copy.bytes > 50000);
  assert.deepEqual(news, { file: copy.file, bytes: copy.bytes, kind: 'hand' });
  assert.equal(state.busy, false); assert.equal(state.last.ok, true); assert.equal(state.launcher, false); assert.ok(state.free > 0); assert.ok(state.next > 0 && state.next <= 3600000);
  assert.deepEqual(checkDatabase(fileOf(s.dataDir, copy.file)), { ok: true, text: 'This copy is whole.' });
  assert.deepEqual(fs.readdirSync(deskOf(s.dataDir).copies).sort(), [copy.file, `${copy.file.slice(0, -3)}.json`].sort(), 'nothing half is left lying around');

  const data = folder();
  fs.copyFileSync(fileOf(s.dataDir, copy.file), path.join(data, DATABASE));
  const twin = await server({ only: ['core', 'ops'], data });
  try {
    assert.deepEqual(twin.kernel.worlds.list({ system: false }).map(w => [w.id, w.name]), k.worlds.list({ system: false }).map(w => [w.id, w.name]));
    const room = await twin.kernel.rooms.open(world.id), cell = room.voxels.get(x, 60, z);
    assert.ok(cell >= 1 && cell <= 5, 'what was built up to then is in it');
    const again = await twin.client({ name: 'Host', password: 'the first one is admin' });
    assert.equal(again.me.id, host.me.id);
  } finally { await twin.stop(); }
});

test('a copy made by hand has what was built in the moment before', async () => {
  const world = await k.worlds.create({ name: 'Last Second', template: 'core:void', ownerId: host.me.id });
  await host.enter(world.id);
  assert.ok((await host.edit([40, 40, 40, 3])).ok);
  assert.equal(k.rooms.byWorld(world.id)[0].saved(), false, 'it is not on the disk yet');
  const { copies: [copy] } = await host.request(MSG.keep, { label: '' }, 20000), db = new DatabaseSync(fileOf(s.dataDir, copy.file), { readOnly: true });
  try { assert.equal(db.prepare('SELECT count(*) AS n FROM world_chunks WHERE world_id = ? AND cx = 1 AND cy = 1 AND cz = 1').get(world.id).n, 1); } finally { db.close(); }
  dropCopy(s.dataDir, copy.file);
});

test('the question before going back names what else goes back', async () => {
  const { backQuestion } = await import('../client/vault.js'), text = backQuestion('today, 21:40', 3);
  for (const word of ['worlds', 'coins', 'letters', 'accounts', 'banned', 'log', 'today, 21:40', '3 people are here']) assert.ok(text.includes(word), word);
  assert.doesNotMatch(backQuestion('today, 21:40', 1), /people are here/);
});

test('only an admin hears anything about copies', async () => {
  for (const [name, data] of [['vault', {}], ['keep', { label: '' }], ['drop', { file: 'hand-1.db' }], ['back', { file: 'hand-1.db', seconds: 0 }]]) await assert.rejects(bob.request(MSG[name], data), /password to your name|not allowed/);
  const res = await s.http('GET', `/modules/ops/server/copies.js`, undefined, host.cookie);
  assert.equal(res.status, 404);
});

test('going back asks the launcher, and only for a copy that is whole', async () => {
  const { copies: [copy] } = await vault();
  await assert.rejects(host.request(MSG.back, { file: '../quarterlight.db', seconds: 0 }), /not there any more/);
  await assert.rejects(host.request(MSG.back, { file: copy.file, seconds: 0 }), /START\.bat/);
  const beat = () => writeJson(deskOf(s.dataDir).launcher, { v: 1, pid: process.pid, at: Date.now(), started: Date.now(), open: false, port: s.port, crashes: [] });
  beat();
  const torn = newName(s.dataDir, 'hand');
  fs.writeFileSync(fileOf(s.dataDir, torn), fs.readFileSync(fileOf(s.dataDir, copy.file)).subarray(0, 40000));
  assert.equal((await vault()).copies.find(c => c.file === torn).damaged, false, 'nobody has looked into it yet');
  await assert.rejects(host.request(MSG.back, { file: torn, seconds: 0 }), /damaged.*Nothing was changed/);
  const seen = (await vault()).copies;
  assert.deepEqual([seen.find(c => c.file === torn).damaged, seen.find(c => c.file === copy.file).damaged], [true, false], 'from now on the list says so');
  assert.equal((await host.request(MSG.drop, { file: torn })).copies.some(c => c.file === torn), false);
  await assert.rejects(host.request(MSG.drop, { file: torn }), /not there any more/);

  beat();
  const told = bob.next(MSG.closing, d => d.at !== null), { at } = await host.request(MSG.back, { file: copy.file, seconds: 0 });
  assert.match((await told).why, /goes back to \d+ \w+, \d\d:\d\d/);
  assert.equal((await told).back, true, 'nobody is promised that everything is saved');
  assert.ok(Math.abs(at - k.now()) < 2000);
  const wish = await (async () => { for (let i = 0; i < 80; i++) { const w = takeWish(s.dataDir); if (w) return w; await sleep(25); } })();
  assert.equal(wish.do, 'restore'); assert.equal(wish.file, copy.file);
  writeJson(deskOf(s.dataDir).outcome, { id: wish.id, do: 'restore', ok: false, text: 'It did not work out.', at: Date.now() + 1000 });
  assert.equal((await vault()).last.text, 'It did not work out.');
  await host.request(MSG.stay, {}).catch(() => {});
  fs.rmSync(deskOf(s.dataDir).launcher, { force: true });
});

test('copies are made by themselves when something changed, and not when the disk is almost full', async () => {
  const hand = createHand(k.log), kinds = () => listCopies(s.dataDir).map(c => c.kind);
  try {
    let free = RESERVE;
    const copier = createCopier(k, hand, { free: () => free });
    await assert.rejects(copier.copy('hand'), /No copy was made: it needs .* only 200 MB are free/);
    assert.equal(copier.state().last.ok, false);
    assert.equal(copier.state().busy, false);

    free = null;                                           // a disk that does not say is not taken for full
    const age = (file, ms) => writeNote(s.dataDir, file, { at: Date.now() - ms, label: '', worlds: 0, people: 0 });
    const second = createCopier(k, hand, { free: () => free });
    assert.equal(await second.look(), null, 'a fresh server waits a little first');
    age(copyFrom('hourly'), 2 * 3600000);
    const first = await second.look();
    assert.match(first, /^daily-/, 'the first one of a day is kept for a week');
    age(first, 61 * 60000);
    if (new Date(Date.now() - 61 * 60000).toDateString() === new Date().toDateString()) {
      await settle();
      const quiet = await second.look();
      if (quiet) age(quiet, 61 * 60000);                   // the server itself had something to write
      k.store.set('global', 'a change', Math.random());
      assert.match(await second.look(), /^hourly-/);
      assert.equal(await second.look(), null, 'not again within the hour');
    }
    assert.ok(kinds().includes('daily'));
  } finally { await hand.close(); }

  function copyFrom(kind) { const name = newName(s.dataDir, kind, Date.now() - 7200000); fs.copyFileSync(fileOf(s.dataDir, listCopies(s.dataDir)[0].file), fileOf(s.dataDir, name)); return name; }
  async function settle() { await sleep(1300); }
});

test('of each kind only the newest stay', () => {
  const dir = folder(), from = place('x');
  for (let i = 0; i < 14; i++) for (const kind of Object.keys(KEEP)) copyOf(from, dir, kind, Date.now() - i * 60000);
  const oldest = listCopies(dir).filter(c => c.kind === 'before').at(-1).file;
  prune(dir, [oldest]);
  const left = listCopies(dir);
  for (const [kind, n] of Object.entries(KEEP)) assert.equal(left.filter(c => c.kind === kind).length, kind === 'before' ? n + 1 : n, kind);
  assert.ok(left.some(c => c.file === oldest), 'one that is needed is spared');
  assert.ok(left.every((c, i) => !i || left[i - 1].at >= c.at), 'newest first');
  // Damaged ones, and newer than all the others: they must not push out what one can still go back to.
  const whole = left.filter(c => c.kind === 'before').map(c => c.file);
  for (let i = 0; i < 5; i++) { const file = newName(dir, 'before', Date.now() + i * 1000); fs.writeFileSync(fileOf(dir, file), 'rubble'); writeNote(dir, file, { at: Date.now() + i * 1000, label: '', worlds: null, people: null, damaged: true }); }
  prune(dir, [oldest]);
  const after = listCopies(dir).filter(c => c.kind === 'before');
  assert.deepEqual([after.filter(c => !c.damaged).map(c => c.file), after.filter(c => c.damaged).length], [whole, KEEP.before]);
  assert.equal(dropCopy(dir, '../x.db'), false);
  assert.deepEqual(listCopies(path.join(dir, 'nowhere')), []);
  assert.deepEqual(listCopies(undefined), []);
});

test('going back puts the copy in place and keeps what was there, also what only stood in the -wal', () => {
  const dir = place('today', { dirty: true }), file = copyOf(place('yesterday'), dir, 'daily', Date.now() - 86400000);
  assert.ok(fs.existsSync(path.join(dir, `${DATABASE}-wal`)));
  const r = swapIn(dir, file);
  assert.equal(r.ok, true, r.text);
  assert.match(r.text, /back at the copy of/);
  assert.equal(wordIn(path.join(dir, DATABASE)), 'yesterday');
  assert.equal(fs.existsSync(path.join(dir, `${DATABASE}-wal`)), false, 'the old -wal would have been read into it');
  assert.match(r.kept, /^before-/);
  assert.equal(wordIn(fileOf(dir, r.kept)), 'today');
  assert.equal(checkDatabase(fileOf(dir, r.kept)).ok, true);
  assert.equal(listCopies(dir).find(c => c.file === r.kept).kind, 'before');

  const back = swapIn(dir, r.kept);                        // and the way forward again
  assert.equal(back.ok, true, back.text);
  assert.equal(wordIn(path.join(dir, DATABASE)), 'today');
  assert.ok(listCopies(dir).some(c => c.file === r.kept));
});

test('looking at a copy leaves no trace beside it', () => {
  const dir = place('today'), good = copyOf(place('yesterday'), dir, 'hand'), folderOf = path.dirname(fileOf(dir, good)), was = fs.readdirSync(folderOf).sort();
  assert.equal(checkDatabase(fileOf(dir, good)).ok, true);
  assert.deepEqual(fs.readdirSync(folderOf).sort(), was);
});

test('a damaged, missing or foreign copy changes nothing and says why', () => {
  const dir = place('today', { dirty: true }), good = copyOf(place('yesterday'), dir, 'hand'), live = path.join(dir, DATABASE);
  const all = () => fs.readdirSync(dir, { recursive: true }).sort().map(f => { const full = path.join(dir, f); return fs.statSync(full).isFile() ? [f, fs.readFileSync(full).toString('base64')] : f; });
  const bytes = fs.readFileSync(fileOf(dir, good));
  const put = (name, data) => { fs.writeFileSync(fileOf(dir, name), data); return name; };
  const holed = Buffer.from(bytes); holed.fill(0xa5, 4096, 9000);
  const other = folder(), db = new DatabaseSync(path.join(other, 'o.db')); db.exec('CREATE TABLE recipes (r TEXT)'); db.close();
  const bad = {
    [put('hand-torn.db', bytes.subarray(0, 6000))]: /damaged/, [put('hand-holed.db', holed)]: /damaged/, [put('hand-text.db', 'this is a letter, not a database')]: /does not begin like a database/,
    [put('hand-empty.db', '')]: /damaged/, [put('hand-other.db', fs.readFileSync(path.join(other, 'o.db')))]: /not a Quarterlight database/,
    'hand-gone.db': /not there any more/, '../quarterlight.db': /not the name of a copy/, 'hand-1.db/../../x.db': /not the name/, '': /not the name/,
  };
  const was = all();
  for (const [file, why] of Object.entries(bad)) {
    const r = swapIn(dir, file);
    assert.equal(r.ok, false, file); assert.equal(r.kept, null); assert.match(r.text, why); assert.match(r.text, /Nothing was changed/);
  }
  for (const odd of [undefined, null, 7, {}]) assert.equal(swapIn(dir, odd).ok, false);
  assert.equal(swapIn(undefined, good).ok, false);
  assert.deepEqual(all(), was, 'not one byte is different');

  const user = new DatabaseSync(live);                     // a server that still runs
  user.exec('PRAGMA journal_mode = WAL'); user.prepare('SELECT * FROM word').all();
  try { const r = swapIn(dir, good); assert.equal(r.ok, false); assert.match(r.text, /still in use/); } finally { user.close(); }
  assert.equal(wordIn(live), 'today');
});

test('a database that is itself damaged is still kept, and the copy takes its place', () => {
  const dir = place('today'), file = copyOf(place('yesterday'), dir, 'hourly'), live = path.join(dir, DATABASE);
  fs.writeFileSync(live, 'only rubble is left of this');
  const r = swapIn(dir, file);
  assert.equal(r.ok, true, r.text);
  assert.equal(wordIn(live), 'yesterday');
  assert.equal(fs.readFileSync(fileOf(dir, r.kept), 'utf8'), 'only rubble is left of this');
  assert.equal(checkDatabase(fileOf(dir, r.kept)).ok, false);
  assert.deepEqual(listCopies(dir).map(c => [c.file, c.damaged]).sort(), [[r.kept, true], [file, false]].sort(), 'and nobody is offered the rubble');
  // A hole in the middle opens and closes like a whole one, and shows only to somebody who reads everything.
  const more = new DatabaseSync(live);
  more.exec('CREATE TABLE much (t TEXT)');
  for (let i = 0; i < 400; i++) more.prepare('INSERT INTO much VALUES (?)').run('x'.repeat(500));
  more.close();
  const bytes = fs.readFileSync(live);
  fs.writeFileSync(live, bytes.fill(255, bytes.length >> 1, (bytes.length >> 1) + 12288));
  const { kept } = swapIn(dir, file);
  assert.equal(listCopies(dir).find(c => c.file === kept).damaged, true);
  fs.rmSync(live);
  assert.deepEqual([swapIn(dir, file)].map(x => [x.ok, x.kept]), [[true, null]], 'and when there is none at all');
});
