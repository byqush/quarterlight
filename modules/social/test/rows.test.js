import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { COLOURS, DEFAULT_LOOK, FIELDS, SIGNS, brightest, cleanLook } from '../shared/banner.js';
import { MOST, TIME } from '../shared/messages.js';
import { mixes, soundsOfficial, tagSoundsOfficial } from '../server/names.js';

const LOOK = { field: 'waves', a: '#0d1020', b: '#38d6c4', sign: 'cat', c: '#f5ecdd' };
const OTHER = { field: 'checks', a: '#a8322f', b: '#241a38', sign: 'moon', c: '#ff7a3d' };
let s, k, n = 0;

before(async () => { s = await server({ only: ['core', 'social'] }); k = s.kernel; });
after(() => s?.stop());

/** Signs somebody in past the front door, which lets only a few new people per minute in from one address. */
async function person(name, guest = false) {
  const user = guest ? k.users._guest(name, '10.1.1.1') : await k.users._signup(name, 'correct horse', '10.1.1.1');
  let cookie = '';
  k.users._startSession({ headers: {} }, { setHeader: (key, value) => { [cookie] = value.split(';'); } }, user);
  return s.client({ name, cookie, keepChunks: false });
}
const row = c => k.use('social').row(c.me.id);
/** The Row as this person sees it, asked afresh. */
const see = async c => (await c.request('social.row.get')).row;
const rankOf = async (c, who) => (await see(c)).members.find(m => m.id === who.me.id)?.rank;

async function found(c, more = {}) {
  n++;
  return (await c.request('social.row.found', { name: `Test Row ${n}`, tag: `T${n}`, motto: 'We fix things', look: LOOK, ...more })).row;
}
async function bring(captain, who) {
  await captain.request('social.row.invite', { to: who.me.id });
  const card = await who.next('social.row.invited');
  return (await who.request('social.row.answer', { row: card.row.id, yes: true })).row;
}
/** Rows full of people without a hundred sign-ins. */
function crowd(rowId, count) {
  const ids = [];
  for (let i = 0; i < count; i++) {
    const { id } = k.users._guest(`Extra ${n}-${i}`, `10.0.0.${i}`);
    ids.push(id);
  }
  return ids;
}

test('a banner that can be drawn comes out of anything', () => {
  for (const bad of [null, 'x', 7, [], { field: 'nope', a: 'red', sign: '__proto__', c: '#fff' }]) assert.deepEqual(cleanLook(bad), DEFAULT_LOOK);
  assert.deepEqual(cleanLook({ ...LOOK, extra: 1 }), LOOK);
  assert.equal(brightest(LOOK), '#f5ecdd');
  assert.equal(brightest({ ...LOOK, c: '#0d1020' }), '#38d6c4');
  assert.equal(FIELDS.length, 8); assert.equal(SIGNS.length, 12); assert.equal(COLOURS.length, 12);
});

test('founding a Row needs a password, a free name and a free tag', async () => {
  const ann = await person('Founder Ann'), bob = await person('Founder Bob'), gus = await person('Guest Gus', true);
  await assert.rejects(found(gus), /password/);
  assert.equal(row(ann), null);
  assert.equal(await see(ann), null);
  const made = await found(ann, { name: 'Neon Nights', tag: 'neon' });
  assert.equal(made.name, 'Neon Nights'); assert.equal(made.tag, 'NEON'); assert.equal(made.rank, 'captain');
  assert.equal(made.color, '#f5ecdd'); assert.deepEqual(made.look, LOOK); assert.equal(made.rallyAt, 0);
  assert.deepEqual(row(ann), { id: made.id, name: 'Neon Nights', tag: 'NEON', color: '#f5ecdd' });
  await assert.rejects(found(ann), /in a Row already/);
  await assert.rejects(found(bob, { name: 'NEON  nights' }), /already is a Row/);
  await assert.rejects(found(bob, { name: 'neon-nights' }), /already is a Row/);
  await assert.rejects(found(bob, { tag: 'NeOn' }), /belongs to Neon Nights/);
  await sleep(5200);                                         // the limit for founding is six tries in thirty seconds
  await assert.rejects(found(bob, { tag: 'a b' }), /letters or digits/);
  await bob.request('social.row.found', { name: 'Harbour Lamps', tag: 'HL', motto: '', look: { field: 'x' } });
  assert.deepEqual((await see(bob)).look, DEFAULT_LOOK, 'a broken banner is replaced by a good one');
  assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM social_rows').n, 2);
});

test('names of the house and names without letters are refused', async () => {
  const cat = await person('Namer Cat');
  await assert.rejects(found(cat, { name: 'Moderators' }), /reserved/);
  await assert.rejects(found(cat, { tag: 'mod' }), /tag MOD is reserved/);
  await assert.rejects(found(cat, { name: '...' }), /two letters/);
  await assert.rejects(found(cat, { name: '<b>Row</b>' }), /simple punctuation/);
  await assert.rejects(found(cat, { name: 'ab' }), /at least 3/);
  assert.equal(await see(cat), null);
});

test('nobody can choose a name or a tag that looks like the sign of those who look after the place', () => {
  const no = ['Mods', 'Mods 4', 'The Mods', 'M o d s', 'M0ds', 'Mods\u034f', 'M\u043eds', 'Adm!n', 'ModTeam', 'Mod Squad', 'Quarterlight Team', 'QuarterIight', 'Official Row', 'Team', 'GM', 'Ida', 'Sterling',
    'SuperMods', 'Community Mods', 'Rnods', 'Moderation', 'M\u041e\u0500s', '\ua4df\ua4f3\ua4d3\ua4e2'];
  for (const name of no) assert.ok(soundsOfficial(name), `${name} must be refused`);
  for (const name of ['Modern Art', 'Idaho', 'Team 7', 'Model Makers', 'Commodore', 'Nomads', 'Admiralty', 'Badminton', 'Unofficial', 'Modern Romance', 'LDA', 'Sterling Silver', 'Stafford Lads', 'Night Shift', '\u041d\u043e\u0447\u043d\u0430\u044f \u0441\u043c\u0435\u043d\u0430']) assert.ok(!soundsOfficial(name), `${name} is nobody's sign`);
  for (const tag of ['MOD', 'M0D', 'MODS', 'ADM', 'TEAM', 'GM', 'IDA', '\u041cOD', 'MOD2', '1MOD', 'GM1', 'ADM7', 'M\u041e\u0500', '\ua4df\ua4f3\ua4d3', '\u13aa\u13a0\u13b7']) assert.ok(tagSoundsOfficial(tag), `${tag} must be refused`);
  for (const tag of ['MODE', 'NITE', 'T1', '1984', 'R2D2', 'TEA', 'LDA']) assert.ok(!tagSoundsOfficial(tag));
});

test('one word is written in one alphabet, so that no letter can stand in for another one', async () => {
  for (const text of ['M\u0555D', 'MO\u15de', 'M\u0665D', 'M\u0398D', 'Ir\u043en']) assert.ok(mixes(text), `${text} mixes two alphabets`);
  for (const text of ['Night \u0421\u043c\u0435\u043d\u0430', 'DJ\u592a\u90ce', 'T\u30b7\u30e3\u30c4', 'Caf\u00e9 9', '\u03bcChip', '\u0391\u03b8\u03ae\u03bd\u03b1']) assert.ok(!mixes(text), `${text} is an honest name`);
  const zoe = await person('Alphabet Zoe');
  await assert.rejects(found(zoe, { tag: 'M\u0555D' }), /mixes two alphabets/);
  await assert.rejects(found(zoe, { name: 'H\u0430rbour Lights' }), /mixes two alphabets/);
  await assert.rejects(found(zoe, { tag: 'MOD2' }), /reserved/);
  assert.equal(await see(zoe), null);
});

test('two Rows cannot look the same, and a Row from before a rule keeps its name when only the banner changes', async () => {
  const ada = await person('Twin Ada'), ben = await person('Twin Ben');
  await found(ada, { name: 'Iron Herons', tag: 'HERO' });
  await assert.rejects(found(ben, { name: 'Ir\u043en Her\u043ens' }), /called Iron Herons, and the two look the same/);
  await assert.rejects(found(ben, { tag: 'HER0' }), /tag HERO belongs to Iron Herons, and HER0 looks the same/);
  const made = await found(ben, { name: 'Lamp\u034f Post' });
  assert.equal(made.name, 'Lamp Post', 'what cannot be seen is not part of a name');
  const old = k.db.get('SELECT * FROM social_rows WHERE id = ?', made.id);
  await assert.rejects(ben.request('social.row.change', { name: 'Harbour Staff' }), /reserved/);
  assert.deepEqual(k.db.get('SELECT * FROM social_rows WHERE id = ?', made.id), old);
  const fold = k.users._fold;
  k.users._fold = () => 'mods';                              // now every name is one that may not be chosen
  try {
    await assert.rejects(ben.request('social.row.change', { name: 'Lamp Posts' }), /reserved/);
    assert.equal((await ben.request('social.row.change', { name: 'Lamp Post', tag: made.tag, motto: 'Still here', look: OTHER })).row.motto, 'Still here');
  } finally { k.users._fold = fold; }
  await ben.request('social.row.leave');
  assert.equal((await found(ben, { name: 'LDA', tag: 'LDA' })).name, 'LDA', 'a capital L is not the I of Ida');
  await ben.request('social.row.leave');
  assert.equal((await found(ben, { name: 'Lamp Post', tag: made.tag })).tag, made.tag, 'a name that was given up is free again');
});

test('invite, accept, decline, and who may invite', async () => {
  const cap = await person('Inviter'), mia = await person('Mia', true), noa = await person('Noa'), out = await person('Outsider');
  const { id } = await found(cap);
  const events = [], off = k.bus.on('social:row', e => events.push(e));
  await assert.rejects(out.request('social.row.invite', { to: mia.me.id }), /not in a Row/);
  await assert.rejects(cap.request('social.row.invite', { to: cap.me.id }), /That is you/);
  await assert.rejects(cap.request('social.row.invite', { to: 'u_nobody' }), /no account here/);
  await assert.rejects(mia.request('social.row.answer', { row: id, yes: true }), /run out/);

  await cap.request('social.row.invite', { to: mia.me.id });
  const card = await mia.next('social.row.invited');
  assert.equal(card.from.name, 'Inviter'); assert.equal(card.size, 1);
  assert.deepEqual(Object.keys(card.row).sort(), ['color', 'id', 'look', 'motto', 'name', 'tag']);
  await assert.rejects(cap.request('social.row.invite', { to: mia.me.id }), /not answered yet/);
  assert.equal((await mia.request('social.row.answer', { row: id, yes: true })).row.rank, 'member');
  await assert.rejects(mia.request('social.row.answer', { row: id, yes: true }), /run out/, 'an invitation counts once');
  assert.deepEqual(events, [{ rowId: id, userId: mia.me.id, joined: true }]);
  off();

  await assert.rejects(mia.request('social.row.invite', { to: noa.me.id }), /captain and the keepers/);
  await assert.rejects(cap.request('social.row.invite', { to: mia.me.id }), /in your Row already/);
  await cap.request('social.row.invite', { to: noa.me.id });
  await noa.request('social.row.answer', { row: id, yes: false });
  assert.match((await cap.next('notice', d => /Noa/.test(d.text))).text, /rather not/);
  await assert.rejects(cap.request('social.row.invite', { to: noa.me.id }), /said no/);
  await found(noa);
  await assert.rejects(cap.request('social.row.invite', { to: noa.me.id }), /another Row/);
  await out.close();
  await sleep(100);
  await assert.rejects(cap.request('social.row.invite', { to: out.me.id }), /not online right now/);
});

test('an invitation dies with the rank of whoever sent it', async () => {
  const cap = await person('Rank Cap'), kim = await person('Rank Kim'), leo = await person('Rank Leo');
  const { id } = await found(cap);
  await bring(cap, kim);
  await cap.request('social.row.rank', { id: kim.me.id, rank: 'keeper' });
  await kim.request('social.row.invite', { to: leo.me.id });
  await cap.request('social.row.kick', { id: kim.me.id });
  await assert.rejects(leo.request('social.row.answer', { row: id, yes: true }), /can no longer do that/);
  assert.equal(row(leo), null);
});

test('a block between the question and the yes holds', async () => {
  const cap = await person('Block Cap'), leo = await person('Block Leo'), { id } = await found(cap);
  await cap.request('social.row.invite', { to: leo.me.id });
  k._provide('test', 'accounts', { blocked: () => true });
  try { await assert.rejects(leo.request('social.row.answer', { row: id, yes: true }), /^Error: Block Cap cannot be reached\.$/); } finally { k._release('test'); }
  assert.equal(row(leo), null);
});

test('ranks: what captain, keeper and member may do', async () => {
  const cap = await person('Order Cap'), kip = await person('Order Kip'), ken = await person('Order Ken'), mo = await person('Order Mo'), out = await person('Order Out');
  await found(cap);
  for (const c of [kip, ken, mo]) await bring(cap, c);
  for (const c of [kip, ken]) await cap.request('social.row.rank', { id: c.me.id, rank: 'keeper' });
  assert.deepEqual((await see(mo)).members.map(m => m.rank), ['captain', 'keeper', 'keeper', 'member']);

  for (const c of [kip, mo]) {
    await assert.rejects(c.request('social.row.change', { motto: 'Mine now' }), /Only the captain/);
    await assert.rejects(c.request('social.row.rank', { id: ken.me.id, rank: 'member' }), /Only the captain/);
    await assert.rejects(c.request('social.row.rank', { id: c.me.id, rank: 'captain' }), /Only the captain/);
  }
  await assert.rejects(mo.request('social.row.kick', { id: kip.me.id }), /captain and the keepers/);
  await assert.rejects(kip.request('social.row.kick', { id: ken.me.id }), /only send members away/);
  await assert.rejects(kip.request('social.row.kick', { id: cap.me.id }), /only send members away/);
  await assert.rejects(kip.request('social.row.kick', { id: out.me.id }), /is not in your Row/);
  await assert.rejects(cap.request('social.row.kick', { id: cap.me.id }), /leave the Row/);
  await assert.rejects(cap.request('social.row.rank', { id: cap.me.id, rank: 'member' }), /needs a captain/);
  await assert.rejects(cap.request('social.row.rank', { id: out.me.id, rank: 'keeper' }), /is not in your Row/);
  await assert.rejects(out.request('social.row.leave'), /not in a Row/);

  mo.clear();
  await kip.request('social.row.kick', { id: mo.me.id });
  assert.deepEqual(await mo.next('social.row'), { row: null });
  assert.equal(row(mo), null);
  await cap.request('social.row.kick', { id: ken.me.id });
  assert.equal((await see(cap)).members.length, 2);

  await cap.request('social.row.rank', { id: kip.me.id, rank: 'captain' });
  assert.equal(await rankOf(cap, kip), 'captain');
  assert.equal(await rankOf(cap, cap), 'keeper', 'there is exactly one captain');
  await cap.request('social.row.leave');
  assert.equal(await see(cap), null);
});

test('a captain who leaves is followed by the longest-serving keeper, then member; the last one out dissolves the Row', async () => {
  const cap = await person('Heir Cap'), old = await person('Heir Old'), kay = await person('Heir Kay'), kit = await person('Heir Kit');
  const { id, name, tag } = await found(cap);
  for (const c of [old, kay, kit]) { await bring(cap, c); await sleep(5); }
  await cap.request('social.row.rank', { id: kit.me.id, rank: 'keeper' });
  await cap.request('social.row.rank', { id: kay.me.id, rank: 'keeper' });
  await cap.request('social.row.leave');
  assert.equal(await rankOf(old, kay), 'captain', 'the keeper who has been here longest, not the member who is older');
  await kay.request('social.row.leave');
  assert.equal(await rankOf(old, kit), 'captain');
  await kit.request('social.row.leave');
  assert.equal(await rankOf(old, old), 'captain', 'without keepers a member follows');
  assert.equal(k.db.get('SELECT rank FROM social_row_members WHERE user_id = ?', old.me.id).rank, 'captain');
  await old.request('social.row.leave');
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_rows WHERE id = ?', id).n, 0);
  await assert.rejects(cap.request('social.row.get', { id }), /does not exist/);
  assert.equal((await cap.request('social.row.found', { name, tag, motto: '', look: LOOK })).row.name, name, 'the name is free again');
});

test('changing the Row: taken names, own name in another spelling, everybody hears of it', async () => {
  const cap = await person('Change Cap'), mem = await person('Change Mem'), other = await person('Change Other');
  await found(cap, { name: 'Tin Whistles', tag: 'TIN' });
  await found(other, { name: 'Copper Owls', tag: 'OWL' });
  await bring(cap, mem);
  await assert.rejects(cap.request('social.row.change', { name: 'copper owls' }), /already is a Row/);
  await assert.rejects(cap.request('social.row.change', { tag: 'owl' }), /belongs to/);
  await mem.enter('overglass');
  await cap.enter('overglass');
  await sleep(150);
  cap.clear(); mem.clear();
  await cap.request('social.row.change', { name: 'TIN WHISTLES', tag: 'tw', look: OTHER });
  const news = await mem.next('social.row', d => d.row.name === 'TIN WHISTLES');
  assert.equal(news.row.tag, 'TW'); assert.deepEqual(news.row.look, OTHER); assert.equal(news.row.motto, 'We fix things');
  await cap.next('player.update', d => d.id === mem.me.id && d.patch.extra?.row?.tag === 'TW');
  assert.deepEqual(row(mem), { id: news.row.id, name: 'TIN WHISTLES', tag: 'TW', color: '#ff7a3d' });
  await other.request('social.row.change', { tag: 'TIN' });
});

test('several changes at once are one message', async () => {
  const cap = await person('Merge Cap'), mem = await person('Merge Mem');
  await found(cap);
  await bring(cap, mem);
  await sleep(200);
  mem.clear();
  await Promise.all([1, 2, 3, 4].map(i => cap.request('social.row.change', { motto: `Version ${i}` })));
  await sleep(300);
  assert.equal(mem.got('social.row').length, 1);
  assert.equal(mem.got('social.row')[0].row.motto, 'Version 4');
});

test('who moves is told to the Row in a small message', async () => {
  const cap = await person('Move Cap'), mem = await person('Move Mem');
  await found(cap);
  await bring(cap, mem);
  await cap.enter('overglass');
  await sleep(1200);
  cap.clear();
  await mem.enter('overglass');
  const { places } = await cap.next('social.row.places', d => d.places[mem.me.id]?.state === 'here');
  assert.equal(places[mem.me.id].world.name, 'Overglass');
  cap.clear();
  await mem.close();
  await cap.next('social.row.places', d => d.places[mem.me.id]?.state === 'offline');
});

test('worlds: only the owner links, only staff of the Row, at most six, and Go asks the world', async () => {
  const cap = await person('World Cap'), kip = await person('World Kip'), mem = await person('World Mem');
  await found(cap);
  for (const c of [kip, mem]) await bring(cap, c);
  await cap.request('social.row.rank', { id: kip.me.id, rank: 'keeper' });
  const make = (who, name, visibility = 'public') => k.worlds.create({ name, template: 'core:void', ownerId: who.me.id, visibility });
  const hall = await make(kip, 'Kip Hall', 'private'), shed = await make(mem, 'Mem Shed'), mine = await make(cap, 'Cap Yard');

  await assert.rejects(cap.request('social.row.link', { world: hall.id, on: true }), /Only the owner/);
  await assert.rejects(mem.request('social.row.link', { world: shed.id, on: true }), /captain and the keepers/);
  await assert.rejects(cap.request('social.row.link', { world: 'w_nothing', on: true }), /no longer here/);
  assert.deepEqual((await kip.request('social.row.get')).yours, [{ id: hall.id, name: 'Kip Hall' }]);
  await kip.request('social.row.link', { world: hall.id, on: true });
  await cap.request('social.row.link', { world: mine.id, on: true });
  assert.deepEqual((await see(mem)).worlds.map(w => [w.name, w.by, w.open, w.own]), [['Kip Hall', 'World Kip', false, false], ['Cap Yard', 'World Cap', true, false]]);
  assert.deepEqual((await kip.request('social.row.get')).yours, []);

  await assert.rejects(mem.request('social.row.go', { world: hall.id }), /private/);
  await assert.rejects(mem.request('social.row.go', { world: shed.id }), /does not belong/);
  await mem.request('social.row.go', { world: mine.id });
  await mem.next('world.enter', d => d.world.id === mine.id, 15000);
  await assert.rejects(mem.request('social.row.go', { world: mine.id }), /already/);

  await assert.rejects(mem.request('social.row.link', { world: mine.id, on: false }), /Only its owner/);
  for (let i = 0; i < MOST.rowWorlds - 2; i++) await cap.request('social.row.link', { world: (await make(cap, `Yard ${i}`)).id, on: true });
  const seventh = await make(cap, 'One too many');
  await assert.rejects(cap.request('social.row.link', { world: seventh.id, on: true }), /room for 6/);

  k.worlds.remove(mine.id);
  assert.ok(!(await see(cap)).worlds.some(w => w.id === mine.id), 'a deleted world leaves the list');
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_row_worlds WHERE world_id = ?', mine.id).n, 0);
  k.worlds.setRole(hall.id, mem.me.id, 'owner');
  assert.equal((await see(mem)).worlds.find(w => w.id === hall.id).own, true, 'a world that changes hands inside the Row stays');
  await mem.request('social.row.link', { world: hall.id, on: false });
  assert.ok(!(await see(mem)).worlds.some(w => w.id === hall.id));
  await cap.request('social.row.leave');
  assert.equal((await see(kip)).worlds.length, 0, 'whoever leaves takes the own worlds along');
});

test('a Row holds a hundred people', async () => {
  const cap = await person('Full Cap'), late = await person('Full Late');
  const { id } = await found(cap);
  await cap.request('social.row.invite', { to: late.me.id });
  const rows = k.use('social'), ids = crowd(id, MOST.rowMembers - 1);
  // Straight through the front door would take a hundred browsers, so the Row is filled in the database and read again after a restart of the part.
  k.db.tx(() => ids.forEach((user, i) => k.db.run('INSERT INTO social_row_members VALUES (?, ?, ?, ?)', user, id, 'member', i + 1)));
  const { createRows } = await import('../server/rows.js');
  const handlers = new Map(), stub = {
    k: { ...k, bus: { on: () => () => {}, once: () => {}, emit: () => 0 }, props: { handle() {} }, worlds: { ...k.worlds, guard() {} }, users: k.users, rooms: k.rooms, after: () => {} },
    on: (name, fn) => handlers.set(name, fn), nameOf: x => k.users.get(x)?.name ?? 'Somebody', person: x => k.users.card(x), mayReach() {}, clean: t => t, mayTalk() {}, whereIs: () => ({}), tell() {}, note() {},
  };
  const full = createRows(stub), ctx = c => ({ user: k.users.get(c.me.id), room: null });
  assert.equal(full.members(id).length, MOST.rowMembers);
  assert.equal(full.members(id)[0].id, cap.me.id, 'captain first');
  assert.throws(() => handlers.get('social.row.invite')(ctx(cap), { to: late.me.id }), /holds 100 people/);
  k.db.run('DELETE FROM social_row_members WHERE row_id = ? AND user_id <> ?', id, cap.me.id);
  assert.equal(rows.row(late.me.id), null);
});

test('of() does not touch the database', async () => {
  const cap = await person('Fast Cap'), none = await person('Fast None');
  await found(cap);
  const { get, all, run } = k.db;
  let calls = 0;
  for (const name of ['get', 'all', 'run']) { const real = k.db[name]; k.db[name] = (...a) => { calls++; return real(...a); }; }
  const prepare = k.db.raw.prepare, statements = [];
  k.db.raw.prepare = function (sql) { statements.push(sql); return prepare.call(this, sql); };
  try {
    for (let i = 0; i < 1000; i++) { row(cap); row(none); }
  } finally { Object.assign(k.db, { get, all, run }); delete k.db.raw.prepare; }
  assert.equal(calls, 0); assert.equal(statements.length, 0);
  assert.equal(row(cap), row(cap), 'the same object every time');
});

test('a deleted account leaves the Row, and a captain is followed', async () => {
  const cap = await person('Gone Cap'), mem = await person('Gone Mem');
  await found(cap);
  await bring(cap, mem);
  const { id } = cap.me;
  await cap.close();
  k.bus.emit('user:remove', { user: k.users.get(id) });
  k.db.run('DELETE FROM users WHERE id = ?', id);
  const now = await see(mem);
  assert.equal(now.rank, 'captain');
  assert.deepEqual(now.members.map(m => m.id), [mem.me.id]);
  assert.equal(k.db.get('SELECT count(*) AS n FROM social_row_members WHERE user_id = ?', id).n, 0);
});

test('the page of another Row shows no members and no places', async () => {
  const cap = await person('Page Cap'), out = await person('Page Out', true);
  const { id } = await found(cap);
  const { row: page } = await out.request('social.row.get', { id });
  assert.equal(page.size, 1); assert.equal(page.captain.name, 'Page Cap');
  assert.ok(!('members' in page) && !('worlds' in page) && !('rank' in page));
  await assert.rejects(out.request('social.row.get', { id: 'row_none' }), /does not exist/);
});

test('the banner in the world belongs to the Row of whoever hangs it and follows its changes', async () => {
  const cap = await person('Cloth Cap'), kip = await person('Cloth Kip'), out = await person('Cloth Out', true);
  const { id } = await found(cap);
  await bring(cap, kip);
  const world = await k.worlds.create({ name: 'Cloth House', template: 'core:studio', ownerId: cap.me.id, visibility: 'public', rules: { build: 'everyone' } });
  await cap.enter(world.id);
  await out.enter(world.id);
  const at = { type: 'social:banner', x: 40, y: 8, z: 40 };
  await assert.rejects(out.request('prop.place', at), /belongs to a Row/);
  const { prop } = await cap.request('prop.place', { ...at, data: { row: 'row_of_somebody_else', look: OTHER } });
  assert.deepEqual(prop.data, { row: id, look: LOOK }, 'the server decides whose banner it is');

  await assert.rejects(cap.request('prop.update', { id: prop.id, patch: { data: { look: OTHER } } }), /cannot build/);
  await assert.rejects(out.request('prop.update', { id: prop.id, patch: { data: { row: '' } } }), /cannot build/);
  await cap.request('prop.update', { id: prop.id, patch: { x: 42 } });
  await cap.request('prop.update', { id: prop.id, patch: { yaw: 1, data: prop.data } });

  out.clear();
  const t0 = Date.now();
  await cap.request('social.row.change', { look: OTHER });
  const news = await out.next('prop.update', d => d.id === prop.id && d.patch.yaw === undefined);        // the turn before may reach Out only now
  assert.ok(Date.now() - t0 < 1000, 'within a second');
  assert.deepEqual(news.patch.data.look, OTHER);

  // Nobody there: the change is made up for when the world opens again.
  const [room] = k.rooms.byWorld(world.id);
  await Promise.all([cap.enter('overglass'), out.enter('overglass')]);
  room.close();
  await cap.request('social.row.change', { look: LOOK });
  const again = await k.rooms.open(world.id);
  assert.deepEqual(again.props.get(prop.id).data.look, LOOK);
  for (const c of [cap, kip]) await c.request('social.row.leave');
  assert.deepEqual(again.props.get(prop.id).data.look, LOOK, 'the cloth of a dissolved Row keeps hanging');
});

test('a Rally is remembered for the rest of the Row', async () => {
  const cap = await person('Horn Cap');
  const { id } = await found(cap);
  await sleep(150);
  cap.clear();
  const t = k.now();
  k.bus.emit('social:rally', { rowId: id, userId: cap.me.id, worldId: 'w' });
  assert.ok((await cap.next('social.row', d => d.row?.rallyAt)).row.rallyAt >= t + TIME.rallyRest);
});
