// The talk: every line there is, what is remembered over a restart, the limits of a day, gifts, the paper, topics of others, and the model that may stay away. Owner: W19.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import folkServer from '../server/index.js';
import { CARRIED, GREET, LINES, MOST, PLAIN, TASTE, cut, fill, inside } from '../server/lines/index.js';
import { tidy } from '../server/talk/model.js';
import { FAVOURS } from '../shared/favours.js';
import { PEOPLE, personOf } from '../shared/people.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const ONLY = ['core', 'hub', 'accounts', 'economy', 'folk'];
const LONGEST_NAME = 'W'.repeat(20), LONGEST_THING = 'x'.repeat(28);
/** Every text of a person as [place, text]. */
function all(record, at = '') {
  return Object.entries(record).flatMap(([key, v]) => (typeof v === 'string' ? [[`${at}${key}`, v]] : all(v, `${at}${key}.`)));
}

test('all fourteen have the full set of lines', () => {
  assert.deepEqual(Object.keys(LINES).sort(), PEOPLE.map(p => p.id).sort());
  const seen = new Map();
  for (const p of PEOPLE) {
    const b = LINES[p.id], count = (list, n, what) => assert.equal(list?.length, n, `${p.id}: ${what}`);
    count(b.first, 3, 'first'); count(b.greet, 5, 'greet'); count(b.talk, 6, 'talk'); count(b.friend, 3, 'friend'); count(b.grey, 2, 'grey'); count(b.bye, 2, 'bye');
    for (const piece of b.talk) count(piece, 3, 'a piece of small talk is said, answered, and answered again');
    assert.deepEqual(Object.keys(b.pals).sort(), [...p.pals].sort(), `${p.id} speaks about the two pals`);
    for (const key of ['ask', 'liked', 'plain', 'none']) assert.ok(b.gift[key], `${p.id}: gift.${key}`);
    assert.ok(b.close && b.given && b.done.includes('{what}') && b.recall.gift.includes('{what}') && b.recall.brought.includes('{what}') && b.take.other && TASTE[p.id], p.id);
    for (const g of [2, 3, 4]) assert.ok(b.greet[g].includes('{name}'), `${p.id} knows the name in greeting ${g}`);
    for (const f of FAVOURS) if (f.id.startsWith('folk:') && f.carry && f.who !== p.id && (f.carry.includes(p.id) || f.carry.includes('any'))) assert.ok(CARRIED[f.id] ? b.take[f.id] ?? b.take.other : b.take.other, `${p.id} takes ${f.id}`);
    for (const [place, text] of all(b)) {
      const filled = fill(text, { name: LONGEST_NAME, what: LONGEST_THING });
      assert.ok(filled.length <= MOST, `${p.id}.${place}: ${filled.length} letters`);
      assert.doesNotMatch(filled, /[{}]|\p{Extended_Pictographic}|  /u, `${p.id}.${place}`);
      assert.doesNotMatch(text, /\b(mouse|keyboard|right-click|left-click|E key|press E)\b/i, `${p.id}.${place} names no key`);
      if (!/^take\.other|^(bye|given)/.test(place)) { assert.ok(!seen.has(text), `${p.id}.${place} is also ${seen.get(text)}`); seen.set(text, `${p.id}.${place}`); }
    }
  }
});

test('voices keep their rules', () => {
  const spoken = id => all(LINES[id]).filter(([place]) => !/^talk\.\d\.1$/.test(place));             // without the answers of the player
  for (const [place, text] of spoken('ansel')) assert.match(text.replaceAll('{name}', ''), /\d|\bone\b|seven|eleven/i, `Ansel counts: ${place}`);
  for (const [place, text] of spoken('odile')) assert.doesNotMatch(text, /\?/, `Odile asks nothing: ${place}`);
  for (const [place, text] of spoken('gus')) assert.doesNotMatch(text, /!/, `Gus never raises his voice: ${place}`);
  for (const [place, text] of spoken('imani')) assert.doesNotMatch(text, /how are you/i, place);
});

test('the neighbours remember Ida: one small thing each, and nothing that nobody knows', () => {
  const about = id => all(LINES[id]).filter(([, text]) => /\bIda\b/.test(text)).map(([place]) => place);
  // Tam and Pell speak about her with friends, and Dot does not say whose name stands above hers. The others say it to anybody, in the second greeting.
  assert.deepEqual(about('tam'), ['friend.0']); assert.deepEqual(about('pell'), ['friend.0']); assert.deepEqual(about('dot'), []);
  for (const { id } of PEOPLE) if (!['tam', 'pell', 'dot'].includes(id)) assert.deepEqual(about(id), ['greet.1'], id);
  for (const { id } of PEOPLE) for (const [place, text] of all(LINES[id])) if (/\bIda\b/.test(text)) {
    assert.doesNotMatch(text, /\b(dead|died|death|gone|grave|poor|sad|miss her|disappeared|vanished|last time)\b/i, `${id}.${place} is not sad and claims nothing`);
    assert.doesNotMatch(text, /\b(her (hair|eyes|face|hands|coat|glasses)|tall|small woman|young|pretty)\b/i, `${id}.${place} does not say what she looks like`);
  }
  // The sun and the kettle: one person puts them side by side, and leaves it open.
  const kettle = Object.entries(LINES).flatMap(([id, book]) => all(book).filter(([, text]) => /kettle/i.test(text) && /\bsun\b/i.test(text)).map(([place]) => `${id}.${place}`));
  assert.deepEqual(kettle, ['ansel.talk.4.0']);
  assert.match(LINES.ansel.talk[4][2], /may be chance/);
});

test('words are filled, joined and cut', () => {
  assert.equal(fill('{name}: {what} {name}', { name: '{what}', what: '$&' }), '{what}: $& {what}');
  assert.equal(inside('Copper wire'), 'copper wire'); assert.equal(inside('The Twice-Struck Coin'), 'Twice-Struck Coin'); assert.equal(inside('Lamp'), 'lamp');
  assert.ok(cut(`${'word '.repeat(20)}end. ${'word '.repeat(30)}`).length <= MOST);
  const ok = text => ({ ok: true, text });
  assert.equal(tidy('<think>hm</think> "The tram is late.\nI like it."', ok), 'The tram is late. I like it.');
  for (const bad of ['', 'Ida is under the bridge, look there.', 'As an AI I cannot say that.', 'See http://x.example for more.', '*smiles* Good evening to you.', 'The last quarter is in the canal.']) assert.equal(tidy(bad, ok), null, bad);
  assert.equal(tidy('Something rude, really.', () => ({ ok: false, text: '' })), null);
  assert.ok(tidy('A long sentence about lamps. '.repeat(20), ok).length <= MOST);
});

/** Somebody in the city who can walk up to people. */
async function visitor(s, name, more = {}) {
  const c = await s.client({ name, ...more });
  await c.enter('overglass');
  const { kernel: k } = s, room = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0], me = room.players.get(c.me.id);
  const go = who => { const at = folkServer.folk.street.where(room, who); me.teleport(at.x + 1, at.y, at.z); };
  return {
    c, k, room, me, go,
    talk: who => { go(who); return c.request('folk.talk', { who }); },
    pick: (who, pick) => c.request('folk.choose', { who, pick }),
  };
}
/** Turns the calendar of one friendship back by some days. */
function daysPass(userId, who, days) {
  const m = folkServer.folk.memory(userId, 'talk', { people: {} }), one = m.people[who];
  one.day = '2000-01-01'; one.at -= days * 86400000;
  folkServer.folk.remember(userId, 'talk', m);
}

test('no line comes twice before all were heard', async () => {
  const s = await server({ only: ONLY });
  try {
    const { talk } = folkServer.folk, user = (await s.client({ name: 'Ann' })).me.id;
    const { createMemory } = await import('../server/talk/memory.js'), memory = createMemory(folkServer.folk);
    for (const count of [2, 3, 6]) {
      let before = -1;
      for (let round = 0; round < 5; round++) {
        const heard = [];
        for (let i = 0; i < count; i++) heard.push(memory.edit(user, 'juno', one => memory.pick(one, `test${count}`, count)));
        assert.equal(new Set(heard).size, count, `round ${round} of ${count}: ${heard}`);
        assert.notEqual(heard[0], before, 'and not the last one again at once');
        before = heard.at(-1);
      }
    }
    // friendship decides which greetings there are; days away decide first
    const greets = points => { const set = new Set(); for (let i = 0; i < 12; i++) set.add(memory.edit(user, 'gus', one => { one.points = points; one.at = s.kernel.now(); return memory.greeting(one); })); return [...set].sort(); };
    assert.deepEqual(greets(0), [0, 1]); assert.deepEqual(greets(10), [0, 1, 2]); assert.deepEqual(greets(50), [0, 1, 2, 3]);
    assert.equal(memory.edit(user, 'gus', one => { one.at = s.kernel.now() - 4 * 86400000; return memory.greeting(one); }), GREET.findIndex(g => g.days));
    assert.equal(talk.friendship(user, 'gus'), 50);
    // The second one is about Ida. It is among the first two for everybody, also for somebody who made friends with a present before the second hello.
    for (const [who, points] of [['odile', 0], ['coco', 12], ['wren', 60]]) {
      const two = [1, 2].map(() => memory.edit(user, who, one => { one.points = points; one.at = s.kernel.now(); return memory.greeting(one); }));
      assert.deepEqual(two.sort(), [0, 1], `${who}, ${points} points`);
    }
  } finally { await s.stop(); }
});

test('a talk: answers, limits of a day, a friend hears more', async () => {
  const s = await server({ only: ONLY });
  try {
    const ann = await visitor(s, 'Ann'), { k } = ann, me = ann.c.me.id, api = k.use('folk');
    const hello = await ann.talk('juno');
    assert.ok(LINES.juno.first.includes(hello.text));
    assert.ok(hello.options.length >= 2 && hello.options.length <= 4 && hello.options.at(-1).id === 'bye');
    const said = await ann.pick('juno', 'talk'), piece = LINES.juno.talk.find(([line]) => line === said.text);
    assert.ok(piece, said.text);
    assert.equal(said.options[0].label, piece[1]);
    assert.equal((await ann.pick('juno', 'reply')).text, piece[2]);
    assert.match((await ann.pick('juno', 'bye')).say, /\S/);

    // A script that talks two hundred times gets the points of one day, no more, and is slowed down on top.
    let through = 0;
    for (let i = 0; i < 200; i++) await ann.c.request(i % 2 ? 'folk.choose' : 'folk.talk', i % 2 ? { who: 'juno', pick: 'reply' } : { who: 'juno' }).then(() => through++, () => {});
    assert.ok(through >= 5);
    for (let i = 0; i < 200; i++) folkServer.folk.talk.befriend(me, 'juno', 1, 'talk');
    assert.equal(api.friendship(me, 'juno'), 3);
    for (let i = 0; i < 50; i++) folkServer.folk.talk.befriend(me, 'juno', 5, 'gift');
    assert.equal(api.friendship(me, 'juno'), 8);
    folkServer.folk.talk.befriend(me, 'juno', 12, 'favour');
    assert.equal(api.friendship(me, 'juno'), 20);
    daysPass(me, 'juno', 1);
    for (let i = 0; i < 200; i++) folkServer.folk.talk.befriend(me, 'juno', 1, 'talk');
    assert.equal(api.friendship(me, 'juno'), 23, 'the next day counts again');

    // What only friends hear is refused on the server, whatever is sent.
    await sleep(5200);
    await assert.rejects(ann.pick('juno', 'friend'), /well enough/);
    await assert.rejects(ann.pick('juno', 'close'), /well enough/);
    folkServer.folk.talk.befriend(me, 'juno', 60, 'favour');
    const told = new Set();
    for (let i = 0; i < 3; i++) told.add((await ann.pick('juno', 'friend')).text);
    assert.deepEqual([...told].sort(), [...LINES.juno.friend].sort());
    assert.equal((await ann.pick('juno', 'close')).text, LINES.juno.close);
    ann.me.teleport(ann.me.x + 40, ann.me.y, ann.me.z);
    await assert.rejects(ann.pick('juno', 'talk'), /closer/);
  } finally { await s.stop(); }
});

test('a gift is asked for twice, leaves once, and is remembered after a restart', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-w19-2-'));
  let s = await server({ only: ONLY, data });
  try {
    const ann = await visitor(s, 'Ann', { password: 'long enough 1' }), { k } = ann, me = ann.c.me.id;
    await ann.talk('ansel');
    assert.equal((await ann.pick('ansel', 'gift')).gifts, undefined, 'nothing to give');
    k.inventory.add(me, 'economy:brass-gear', 2);
    k.inventory.add(me, 'folk:pet-mutt', 1);
    // Like Ida's coin: friends may have it, but there is only one, and what is given to people of the city is gone.
    k.reg.items.add({ id: 'folk:test-only-one', title: 'The only one', kind: 'keepsake', rarity: 'unique', stack: 1, tradable: true });
    const only = k.inventory.add(me, 'folk:test-only-one', 1);
    const offer = await ann.pick('ansel', 'gift');
    assert.deepEqual(offer.gifts.map(g => [g.item, g.qty]), [['economy:brass-gear', 2]], 'companions are no gifts, and neither is a thing of which there is only one');
    for (const pick of [`give:${only.id}`, `gift-yes:${only.id}`]) await assert.rejects(ann.pick('ansel', pick), /cannot give/);
    assert.equal(k.inventory.count(me, 'folk:test-only-one'), 1);
    const { stack } = offer.gifts[0];
    // A browser that skips the question gets the question.
    const asked = await ann.pick('ansel', `gift-yes:${stack}`);
    assert.equal(asked.options[0].id, `gift-yes:${stack}`);
    assert.equal(k.inventory.count(me, 'economy:brass-gear'), 2);
    await ann.pick('ansel', 'keep');
    await ann.pick('ansel', `give:${stack}`);
    const twice = await Promise.allSettled([ann.pick('ansel', `gift-yes:${stack}`), ann.pick('ansel', `gift-yes:${stack}`)]);
    assert.equal(twice.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(twice.find(r => r.status === 'fulfilled').value.text, LINES.ansel.gift.liked);
    assert.equal(k.inventory.count(me, 'economy:brass-gear'), 1);
    await assert.rejects(ann.pick('ansel', 'gift'), /tomorrow/);
    assert.equal(k.use('folk').friendship(me, 'ansel'), 7, 'one for the talk, six for the right gift');

    // Something of somebody else, or nothing that exists.
    const bob = await visitor(s, 'Bob');
    await bob.talk('ansel');
    await assert.rejects(bob.pick('ansel', `give:${stack}`), /cannot give/);

    // A favour as well, for the paper seller.
    k.reg.kind('quests').add({ id: 'folk:test-restart', who: 'gus', title: 'A test', key: 'nothing', goal: 1, coins: 0, ask: 'a', hint: 'h', thanks: 't' });
    await ann.talk('gus');
    k.bus.emit('folk:quest', { userId: me, id: 'folk:gus-sign' });
    await s.stop();

    s = await server({ only: ONLY, data });
    const again = await visitor(s, 'Ann', { password: 'long enough 1' });
    assert.equal(again.c.me.id, me);
    const back = await again.talk('ansel');
    assert.equal(back.text, fill(LINES.ansel.recall.gift, { name: 'Ann', what: 'brass gear' }));
    const sign = await again.talk('gus');
    assert.equal(sign.text, fill(LINES.gus.recall['folk:gus-sign'], { name: 'Ann' }));
    assert.ok(sign.text.includes('Ann'));
    assert.notEqual((await again.talk('gus')).text, sign.text, 'said once');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true, maxRetries: 5 }); }
});

test('what is brought is taken in the voice of who gets it', async () => {
  const s = await server({ only: ONLY });
  try {
    const { talk } = folkServer.folk;
    assert.equal(talk.receive('tam', 'folk:fitch-round'), LINES.tam.take['folk:fitch-round']);
    assert.equal(talk.receive('tam', 'somebody:else'), LINES.tam.take.other);
    assert.equal(talk.receive('nobody', 'x'), PLAIN.other);
    const ann = await visitor(s, 'Ann'), me = ann.c.me.id;
    folkServer.folk.favours.quest({ id: 'folk:test-bring', who: 'odile', title: 'Test', key: 'carry', goal: 1, coins: 0, carry: ['tam'], ask: 'a', hint: 'h', thanks: 't' });
    folkServer.folk.favours.take(me, 'folk:test-bring');
    assert.equal((await ann.talk('tam')).text, LINES.tam.take.other);
    assert.equal((await ann.talk('tam')).text, fill(LINES.tam.recall.brought, { name: 'Ann', what: 'parcel' }));
    assert.ok(LINES.odile.first.includes((await ann.talk('odile')).text), 'a favour done is no reason to skip the introduction');
    assert.equal((await ann.talk('odile')).text, fill(LINES.odile.done, { name: 'Ann', what: 'Test' }));
  } finally { await s.stop(); }
});

test('another module adds a person and a topic', async () => {
  const s = await server({ only: ONLY });
  try {
    const ann = await visitor(s, 'Ann'), api = ann.k.use('folk'), at = folkServer.folk.street.where(ann.room, 'dot');
    let ready = true;
    const offTopic = api.topic({ id: 'test:one', who: 'dot', label: 'Ask about the test', when: () => ready, run: ({ userId }) => ({ text: `Hello ${userId}`, mood: 'sly' }) });
    const hello = await ann.talk('dot');
    assert.deepEqual(hello.options[0], { id: 'topic:test:one', label: 'Ask about the test', kind: 'say' });
    const answer = await ann.pick('dot', 'topic:test:one');
    assert.deepEqual([answer.text, answer.mood], [`Hello ${ann.c.me.id}`, 'sly']);
    ready = false;
    await assert.rejects(ann.pick('dot', 'topic:test:one'), /settled/);
    ready = true; offTopic();
    await assert.rejects(ann.pick('dot', 'topic:test:one'), /settled/);

    const offPerson = api.person({ id: 'test-guide', name: 'Tess Ting', trade: 'Tester', world: 'overglass', at: [at.x + 3, at.y, at.z, 0], lines: ['One.', 'Two.'] });
    const heard = new Set();
    for (let i = 0; i < 2; i++) heard.add((await ann.talk('test-guide')).text);
    assert.deepEqual([...heard].sort(), ['One.', 'Two.']);
    await assert.rejects(ann.pick('test-guide', 'talk'), /nothing to say/i);
    offPerson();
    await assert.rejects(ann.c.request('folk.talk', { who: 'test-guide' }), /here/);
  } finally { await s.stop(); }
});

test('Fitch shouts what happened here, and nothing else', async () => {
  const s = await server({ only: ONLY });
  try {
    const ann = await visitor(s, 'Ann'), { k } = ann, me = ann.c.me.id;
    assert.match((await ann.talk('fitch')).text, /./);
    assert.match((await ann.pick('fitch', 'news')).text, /^NOTHING HAPPENED!/);
    const hidden = await k.worlds.create({ name: 'Secret Cellar', template: k.reg.templates.where(t => !t.system)[0].id, ownerId: me, visibility: 'private' });
    k.bus.emit('worlds:ignite', { world: hidden, userId: me });
    k.bus.emit('arcade:score', { userId: me, cabinet: 'x', score: 12, record: false });
    assert.deepEqual(folkServer.folk.k.store.get('global', 'news', []), [], 'a private world and an ordinary score are no news');
    const bubble = ann.c.next('folk.bubble', () => true, 6000);
    k.bus.emit('motion:course', { userId: me, course: 'c', ms: 63400, medal: 'silver' });
    const b = await bubble;
    assert.equal(b.id, 'fitch'); assert.equal(b.text, 'Ann RUNS THE STAIRS IN 1:03! Medal: silver!');
    await ann.talk('fitch');
    assert.match((await ann.pick('fitch', 'news')).text, /^Ann RUNS THE STAIRS IN 1:03! Medal: silver! That was just now!$/);
    // A warning is over when the raid is.
    k.bus.emit('folk:raid', { state: 'start', world: ann.room.world, helpers: [] });
    k.bus.emit('folk:raid', { state: 'won', world: ann.room.world, helpers: [me] });
    assert.deepEqual(folkServer.folk.k.store.get('global', 'news').map(e => e.state ?? e.kind), ['won', 'course']);
  } finally { await s.stop(); }
});

test('the model: silent when off, for admins only, and never in the way', async () => {
  const s = await server({ only: ONLY }), real = globalThis.fetch, asked = [];
  let answer = () => { throw new Error('connection refused'); };
  globalThis.fetch = (url, opts) => { if (!String(url).includes(':11434')) return real(url, opts); asked.push([String(url), opts?.body ? JSON.parse(opts.body) : null]); return answer(opts, String(url)); };
  try {
    const boss = await visitor(s, 'Boss', { password: 'long enough 1' }), guest = await visitor(s, 'Guest');
    assert.equal(boss.k.users.get(boss.c.me.id).role, 'admin');
    await assert.rejects(guest.c.request('folk.model', { on: true }), /not allowed|password/i);
    assert.deepEqual(await boss.c.request('folk.model', {}), { on: false, name: '', models: [], error: '' });
    await guest.talk('gus'); await guest.pick('gus', 'talk');
    assert.equal(asked.length, 0, 'off: no request leaves');

    // On, but nobody there.
    assert.match((await boss.c.request('folk.model', { on: true })).error, /11434/);
    answer = async (opts, url) => new Response(JSON.stringify(url.endsWith('/api/tags') ? { models: [{ name: 'tiny:1b' }] } : { response: '"The tram rang twice. I like that."' }));
    assert.deepEqual(await boss.c.request('folk.model', {}), { on: true, name: 'tiny:1b', models: ['tiny:1b'], error: '' });
    const own = await guest.pick('gus', 'talk');
    assert.deepEqual([own.from, own.text], ['model', 'The tram rang twice. I like that.']);
    assert.ok(asked.every(([url]) => url.startsWith('http://127.0.0.1:11434/')));
    assert.ok(!JSON.stringify(asked).includes('Guest'), 'nothing about the player is sent');

    // Slow, and then rude: the book speaks.
    answer = async () => new Response(JSON.stringify({ response: 'Ida hides under the bridge by the canal.' }));
    assert.equal((await guest.pick('gus', 'talk')).from, 'book');
    answer = opts => new Promise((_, no) => opts.signal.addEventListener('abort', () => no(opts.signal.reason)));
    const from = Date.now(), slow = await guest.pick('gus', 'talk');
    assert.equal(slow.from, 'book'); assert.ok(LINES.gus.talk.some(([l]) => l === slow.text));
    assert.ok(Date.now() - from < 4000, `${Date.now() - from} ms`);
    const quick = Date.now();
    await guest.pick('gus', 'talk');
    assert.ok(Date.now() - quick < 500, 'nobody waits twice for a machine that is not there');
    assert.equal((await boss.c.request('folk.model', { on: false })).on, false);
    const n = asked.length;
    await guest.pick('gus', 'talk');
    assert.equal(asked.length, n);
  } finally { globalThis.fetch = real; await s.stop(); }
});

test('everybody has something they are glad about, and it can be bought here', async () => {
  const s = await server({});
  try {
    const { FOND } = await import('../server/lines/index.js'), things = s.kernel.reg.items.where(d => d.tradable !== false && !['artifact', 'pet'].includes(d.kind) && !d.data?.starter);
    for (const p of PEOPLE) {
      const words = [...p.likes, ...(FOND[p.id] ?? [])], liked = things.filter(d => words.some(w => d.kind === w || `${d.id} ${d.title}`.toLowerCase().includes(w)));
      assert.ok(liked.length, `${p.name} would be glad about something`);
      assert.ok(liked.length < things.length / 2 || p.id === 'coco' || p.id === 'wren', `${p.name} is not glad about everything (${liked.length} of ${things.length})`);
    }
    assert.ok(Math.max(...things.map(d => inside(d.title).length)) <= LONGEST_THING.length, 'names of things fit into the lines');
    assert.ok(personOf('juno'));
  } finally { await s.stop(); }
});
