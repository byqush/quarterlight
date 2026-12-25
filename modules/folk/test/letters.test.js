// What Sterling Grist writes and when it lies in the tray: the rules for his letters, the pile for every moment, one's own door, and what a restart must not lose. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { LETTERS, WORDS, pile } from '../server/raid/letters.js';
import { PROP } from '../shared/ids.js';
import { TIME } from '../shared/raid.js';
import { server, sleep } from '../../../tools/testkit.mjs';

// The same rules at a quicker pace, as in raid.test.js. The server under test runs in this process and reads the same object.
Object.assign(TIME, { warnBell: 300, warn: 300, hang: 500, guard: 900, busy: 1100, won: 1200, gone: 1200, stamp: 700, alone: 900 });
const NEWS_MS = 1800000;                       // as in raid/tray.js: for so long he writes about what has just happened

const until = async (what, fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(20); } throw new Error(`waited in vain: ${what}`); };
const count = text => text.split(/\s+/).filter(Boolean).length;

async function city(opts = {}) {
  const s = await server({ only: ['core', 'hub', 'economy', 'folk'], verbose: !!process.env.LOUD, ...opts }), { kernel: k } = s;
  const part = (await import('../server/index.js')).default.folk, ann = await s.client({ name: 'Ann', password: 'lanterns at noon' });
  await ann.enter('overglass');
  const room = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0], c = part.raid.of(room), [tray] = room.props.all(PROP.tray), [bell] = room.props.all(PROP.bell);
  if (part.street) part.street.route = async (r, from, to) => [[to[0] + 0.6, to[1], to[2] + 0.6], to];         // everybody is quick here
  const me = name => [...room.players.values()].find(p => p.name === name), before = (p, prop) => p.teleport(prop.x, prop.y - 1, prop.z + 1.4, 0);
  return {
    s, k, ann, room, part, me, c, tray, bell, news: () => room.props.get(tray.id).data.news,
    /** Somebody walks up to the tray and takes out a letter. */
    read: who => { before(me(who.me.name), tray); return who.request('prop.use', { id: tray.id }); },
    ring: who => { before(me(who.me.name), bell); return who.request('prop.use', { id: bell.id }); },
  };
}
/** A visit of the Collectors, over before it is tiring: they lose their bags at once, or their hoods stay. */
async function visit(x, won) {
  x.c.rested = 0;
  await x.ring(x.ann);
  await until('they are out', () => x.c.course?.phase === 'on' && x.c.course.men.count());
  if (won) { for (const man of [...x.c.course.men.all()]) x.c.course.bag(man, x.me('Ann')); await until('won', () => x.c.held); } else { await until('two hoods', () => x.c.meters.size === 2); return; }
  await until('they are home', () => !x.c.course);
}

test('his letters are short, tidy and calm, and give nothing away', () => {
  for (const [id, { to, text }] of Object.entries(LETTERS)) {
    const words = count(to.replace('{world}', '')) + count(text);
    assert.ok(words <= WORDS, `${id}: ${words} words`);
    assert.match(to, /^(Dear (visitor|citizens)|To the owner of \{world\}),$/, id);
    assert.doesNotMatch(text, /[!{}\d]| {2}|\p{Extended_Pictographic}/u, `${id}: he never raises his voice and gives no date and no hour`);
    assert.doesNotMatch(text, /\b(mouse|keyboard|press|click|or else|warn|must not|punish|fine)\b/i, `${id}: no key, no threat`);
    assert.equal(text.split('\n\n').length, 2, `${id}: two thoughts, one after the other`);
    assert.doesNotMatch(text, /\b(dead|died|cups?|lamps?|chair|clock|drawer)\b/i, `${id}: nothing about her that nobody knows, nothing of a trial`);
  }
  // He respects her: whenever he names her, it is with everything that belongs to it.
  assert.deepEqual(Object.keys(LETTERS).filter(id => LETTERS[id].text.includes('Ida')).sort(), ['coins', 'minute']);
  for (const { text } of Object.values(LETTERS)) assert.equal(text.split('Ida').length, text.split('Miss Ida Arkwright').length);
});

test('the letter for this moment lies on top, and what he always thinks about lies under it', () => {
  assert.deepEqual(pile({}), ['bell', 'coins', 'minute']);
  assert.deepEqual(pile({ rung: true }), ['coins', 'minute']);
  assert.deepEqual(pile({ rung: true, held: true, hoods: true }), ['held', 'coins', 'minute'], 'one letter about one visit');
  assert.deepEqual(pile({ hoods: true }), ['hoods', 'bell', 'coins', 'minute']);
  for (const own of ['hooded', 'freed']) assert.deepEqual(pile({ own, hoods: true, rung: true }), [own, 'hoods', 'coins', 'minute'], 'the own door comes first');
  assert.deepEqual(pile({ rung: true, held: true, great: 'soon' }), ['larger', 'held', 'coins', 'minute'], 'a few doors before the great evening');
  assert.deepEqual(pile({ rung: true, great: 'now' }), ['lights', 'coins', 'minute']);
  assert.deepEqual(pile({ rung: true, great: 'once' }), ['coins', 'minute', 'lights']);
  const used = new Set([...pile({ own: 'hooded', held: true, great: 'soon' }), ...pile({ own: 'freed', hoods: true, great: 'now' })]);
  assert.deepEqual([...used].sort(), Object.keys(LETTERS).sort(), 'every letter lies there at some time');
});

test('the tray stands beside the bell, and after every visit another letter lies in it', async () => {
  const x = await city();
  try {
    const { s, ann, room, c, tray, bell } = x, ids = async (who, n) => { const list = []; for (let i = 0; i < n; i++) list.push((await x.read(who)).id); return list; };
    assert.equal(Math.round(Math.hypot(tray.x - bell.x, tray.z - bell.z) * 10), 20, 'near enough to be seen with the bell, far enough not to be taken for it');
    assert.equal(tray.y, bell.y); assert.equal(tray.yaw, bell.yaw);
    assert.ok(room.voxels.solid(Math.floor(tray.x), Math.floor(tray.y) - 1, Math.floor(tray.z)), 'on the counter');
    await assert.rejects(ann.request('prop.use', { id: tray.id }), /.+/, 'nobody reads it from the terrace');

    // Nothing has happened yet, and Ann has never rung.
    assert.equal(x.news(), 'rest');
    assert.deepEqual(await x.read(ann), { id: 'bell', n: 1, of: 3, to: LETTERS.bell.to, text: LETTERS.bell.text });
    assert.deepEqual(await ids(ann, 3), ['coins', 'minute', 'bell'], 'whoever puts it back finds the next one, and after the last one the first');

    // Held.
    await visit(x, true);
    assert.match(x.news(), /^held \d+$/);
    assert.deepEqual(await ids(ann, 3), ['held', 'coins', 'minute'], 'she has rung now');
    const bob = await s.client({ name: 'Bob' });
    await bob.enter('overglass');
    assert.deepEqual(await ids(bob, 4), ['held', 'bell', 'coins', 'minute'], 'Bob has not');
    await assert.rejects(x.ring(ann), /opens again in \d+ minutes\. Until then every door is safe\. A letter lies beside the bell\.$/);
    c.held -= NEWS_MS;
    assert.equal((await x.read(ann)).id, 'coins', 'after half an hour it is no news any more');
    await until('the lamp goes back to rest', () => x.news() === 'rest', 9000);

    // Lost.
    await visit(x, false);
    assert.deepEqual((await ids(ann, 2)).sort(), ['coins', 'minute'], 'while they are out nothing is lost yet');
    assert.equal(x.news(), 'rest');
    c.course.end();
    assert.equal(x.news(), 'hoods');
    assert.equal((await x.read(ann)).id, 'hoods');
    assert.equal((await x.read(bob)).id, 'hoods');
  } finally { await x.s.stop(); }
});

test('the owner of a door gets a letter of their own, and it waits for them', async () => {
  mkdirSync('.tmp/L19', { recursive: true });
  const data = mkdtempSync(path.resolve('.tmp/L19/data-'));
  let x = null;
  try {
    x = await city({ data });
    const world = await x.k.worlds.create({ name: 'Annville $& {world}', template: 'core:void', ownerId: x.me('Ann').id }), to = `To the owner of ${world.name},`;
    await visit(x, false);
    x.c.course.end();
    const [m] = x.c.meters.values(), bob = await x.s.client({ name: 'Bob' });
    x.room.props.update(m.door, { data: { world: world.id } });
    await bob.enter('overglass');
    const mine = await x.read(x.ann);
    assert.deepEqual([mine.id, mine.of, mine.to], ['hooded', 4, to]);
    assert.equal((await x.read(bob)).id, 'hoods', 'for everybody else it is one covered door of several');

    m.hung -= TIME.odile;                                                  // it has hung there long enough: Odile takes it down
    await until('the door is free', () => !x.c.meters.has(m.id), 9000);
    await x.s.stop();                                                      // Ann has not been there since, and the server was off

    x = await city({ data });
    const letters = [await x.read(x.ann), await x.read(x.ann), await x.read(x.ann)], [her] = x.room.players.values();
    assert.deepEqual(letters.map(l => l.id), ['freed', 'hoods', 'coins'], 'and he still knows that she has rung');
    assert.equal(letters[0].to, to);
    const saved = x.part.memory(her.id, 'office', null);
    assert.equal(saved.rung, true); assert.equal(saved.freed.world, world.id); assert.ok(saved.freed.told > 0);
    // Read long ago, a world that belongs to somebody else by now, and one that is gone: three times nothing to write to her about.
    for (const freed of [{ ...saved.freed, told: saved.freed.told - NEWS_MS }, { world: x.k.worlds.bySlug('overglass').id, told: 0 }, { world: 'nowhere', told: 0 }]) {
      x.part.remember(her.id, 'office', { rung: true, freed });
      const letter = await x.read(x.ann);
      assert.ok(letter.id !== 'freed' && letter.of === 3 && letter.to.startsWith('Dear'), JSON.stringify(letter));
    }
  } finally { await x?.s.stop(); rmSync(data, { recursive: true, force: true }); }
});
