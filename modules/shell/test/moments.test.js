// Hints, countdown, board and handbook: the parts that need no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HintQueue, OWN, named, taughtNow } from '../client/moments/hints.js';
import { GO_MS, countAt } from '../client/moments/count.js';
import { bulbsAround, glowOf, lettersPerLine } from '../client/moments/big.js';
import { cellText, compareValues, orderPeople, pickColumns } from '../client/moments/board.js';
import { excerpt, helpPages, parseHelp, searchPages, wordsOf } from '../../../client/kernel/ui-overlays.js';
import { STEPS } from '../shared/steps.js';

// ── hints ─────────────────────────────────────────────────────────────────

function queue() {
  const seen = new Set();
  return { q: new HintQueue({ seen: id => seen.has(id), remember: id => seen.add(id) }), seen };
}
const say = (id, more = {}) => ({ id, text: id, keys: [], once: true, ms: 5000, ...more });
/** Lets time pass in steps like the real watcher. Returns what is shown at the end. */
function run(q, from, to, blocked = false) { let now = null; for (let t = from; t <= to; t += 200) now = q.tick(t, blocked); return now?.id ?? null; }

test('one hint at a time, in the order they came, with a pause between them', () => {
  const { q } = queue();
  assert.equal(q.offer(say('a'), 0), true);
  assert.equal(q.offer(say('b'), 0), true);
  assert.equal(run(q, 200, 4800), 'a');
  assert.equal(run(q, 5000, 5600), null);
  assert.equal(run(q, 5800, 7000), 'b');
});

test('once means once, and only what was on screen long enough counts as seen', () => {
  const { q, seen } = queue();
  q.offer(say('a'), 0);
  run(q, 200, 800);
  assert.equal(seen.has('a'), false);
  run(q, 1000, 2000);
  assert.equal(seen.has('a'), true);
  run(q, 2200, 9000);
  assert.equal(q.offer(say('a'), 9000), false);
  assert.equal(q.offer(say('a', { once: false }), 9000), true);
});

test('the queue is short, and what waited too long is dropped unseen', () => {
  const { q, seen } = queue();
  assert.deepEqual(['a', 'b', 'c', 'd'].map(id => q.offer(say(id), 0)), [true, true, true, false]);
  assert.equal(run(q, 200, 13000, true), null);
  assert.equal(run(q, 13200, 14000), null);
  assert.equal(seen.size, 0);
  assert.equal(q.offer(say('a'), 15000), true);
});

test('a big moment hides the hint and stops its time', () => {
  const { q } = queue();
  q.offer(say('a', { ms: 3000 }), 0);
  assert.equal(run(q, 200, 1200), 'a');
  assert.equal(run(q, 1400, 6000, true), null);
  assert.equal(run(q, 6200, 7400), 'a');
  assert.equal(run(q, 7600, 9000), null);
});

test('a hint whose situation is over goes, urgent ones go first, and what the player can do already is not said', () => {
  const { q } = queue();
  let wet = true;
  q.offer(say('calm'), 0);
  q.offer(say('swim', { soon: true, still: () => wet }), 0);
  assert.equal(run(q, 200, 400), 'swim');
  wet = false;
  run(q, 600, 4000);
  assert.equal(run(q, 4200, 4600), 'calm');
  q.offer(say('fall', { soon: true }), 4600);
  assert.equal(run(q, 4800, 4800), 'fall', 'an urgent one takes the place of small talk');
  q.offer(say('later'), 4600);
  q.drop('later');
  assert.equal(q.waiting.length, 0);
});

test('on a small screen a hint goes the moment it is of no use, elsewhere it may be read to its end', () => {
  for (const small of [true, false]) {
    const { q } = queue();
    let dragging = false;
    q.offer(say('build', { still: () => !dragging }), 0);
    assert.equal(q.tick(200, false, false, small)?.id, 'build');
    dragging = true;
    assert.equal(q.tick(400, false, false, small)?.id ?? null, small ? null : 'build');
  }
});

test('hints never repeat what the first steps teach right now', () => {
  const tour = { state: 'on', done: [], step: 'use' };
  assert.equal(taughtNow(tour, ['interact.use']), true);
  assert.equal(taughtNow(tour, ['jump']), false);
  assert.equal(taughtNow(tour, []), false);
  assert.equal(taughtNow({ ...tour, step: 'door' }, ['jump'], 'door'), true);
  assert.equal(taughtNow({ ...tour, state: 'skipped' }, ['interact.use']), false);
  assert.equal(taughtNow(null, ['interact.use']), false);
});

test('the hints of the shell are complete', () => {
  assert.equal(new Set(OWN.map(d => d.id)).size, OWN.length);
  assert.ok(OWN.length >= 8 && OWN.length <= 13, `${OWN.length} hints`);
  for (const d of OWN) {
    assert.equal(typeof d.when, 'function', d.id);
    if (typeof d.text === 'string') assert.ok(named(d.text).length > 0, `${d.id} names a key`);
    if (d.touch) assert.equal(named(d.touch).length, 0, `${d.id} names no key on a touch screen`);
    if (d.step) assert.ok(STEPS.some(s => s.id === d.step), d.id);
  }
});

// ── countdown ─────────────────────────────────────────────────────────────

test('the countdown shows the right number at every moment and says when to look again', () => {
  const at = left => { const { show, next, over } = countAt(left, 3); return [show, next, over]; };
  assert.deepEqual(at(5000), [null, 2000, false]);
  assert.deepEqual(at(3000), [3, 1000, false]);
  assert.deepEqual(at(2999), [3, 999, false]);
  assert.deepEqual(at(2000), [2, 1000, false]);
  assert.deepEqual(at(1), [1, 1, false]);
  assert.deepEqual(at(0), [0, GO_MS, false]);
  assert.deepEqual(at(-GO_MS), [null, 0, true]);
});

test('two players whose countdown began at different times reach every number together', () => {
  const until = 100000, walk = now => { const seen = []; for (;;) { const { show, next, over } = countAt(until - now, 3); if (over) return seen; if (show !== null) seen.push([show, show === 3 ? 0 : now]); now += next; } };
  assert.deepEqual(walk(96100.5).slice(1), walk(97230.25).slice(1));
  assert.deepEqual(walk(96100.5).map(s => s[0]), [3, 2, 1, 0]);
});

// ── the big sign ──────────────────────────────────────────────────────────

test('bulbs sit on the edge at even distances and light up from the bottom to the top', () => {
  const bulbs = bulbsAround(900, 220, 24);
  assert.ok(bulbs.length > 80 && bulbs.length < 110, String(bulbs.length));
  for (const b of bulbs) assert.ok(b.x === 0 || b.x === 900 || b.y === 0 || b.y === 220);
  assert.equal(new Set(bulbs.map(b => `${b.x.toFixed(2)},${b.y.toFixed(2)}`)).size, bulbs.length);
  assert.ok(bulbs.every(b => b.at >= 0 && b.at <= 1));
  assert.equal(bulbs.find(b => b.y === 220 && Math.abs(b.x - 450) < 0.01).at, 0);
  assert.equal(bulbs.find(b => b.y === 0 && Math.abs(b.x - 450) < 0.01).at, 1);
  assert.equal(glowOf(0, 0), 0);
  assert.equal(glowOf(1, 5000), 1);
  assert.ok(glowOf(0, 1000) > glowOf(1, 1000));
  assert.ok(lettersPerLine('A LONG TITLE THAT NEEDS TWO LINES') < 24);
});

// ── the board ─────────────────────────────────────────────────────────────

const person = (name, values = [], more = {}) => ({ id: name.toLowerCase(), name, me: false, friend: false, party: false, values, ...more });
const names = list => list.map(p => p.name);

test('without a ranking: you, your party, your friends, then everybody by name', () => {
  const list = [person('Zoe'), person('Ben'), person('Mia', [], { friend: true }), person('Tom', [], { party: true }), person('Yan', [], { me: true })];
  assert.deepEqual(names(orderPeople(list, [])), ['Yan', 'Tom', 'Mia', 'Ben', 'Zoe']);
  assert.ok(orderPeople(list, []).every(p => p.rank === null));
});

test('the first column with sort decides, equal scores share a place, and whoever has none comes last', () => {
  const cols = [{ id: 'team' }, { id: 'score', sort: 'high' }, { id: 'time', sort: 'low' }];
  const out = orderPeople([person('Ann', ['', 3, 1]), person('Bob', ['', null, 1]), person('Cid', ['', 12, 9]), person('Dee', ['', 3, 5]), person('Eve', ['', 0, 5])], cols);
  assert.deepEqual(names(out), ['Cid', 'Ann', 'Dee', 'Eve', 'Bob']);
  assert.deepEqual(out.map(p => p.rank), [1, 2, 2, 4, null]);
  assert.deepEqual(names(orderPeople([person('Ann', [61.2]), person('Bob', [null]), person('Cid', [58.9])], [{ id: 't', sort: 'low' }])), ['Cid', 'Ann', 'Bob']);
});

test('values are compared and written sensibly', () => {
  assert.ok(compareValues('1:09', '1:10', 'low') < 0);
  assert.ok(compareValues(null, 1, 'low') > 0 && compareValues(null, 1, 'high') > 0);
  assert.deepEqual([1234, 0, 1.005, null, undefined, NaN, true, false, 'x'.repeat(40)].map(cellText), ['1,234', '0', '1', '', '', '', '✓', '', 'x'.repeat(24)]);
});

test('columns stand in their order, a broken when() hides its column, and the ranking is never cut off', () => {
  const failed = [], defs = [{ id: 'c', order: 3, sort: 'high' }, { id: 'a', order: 1 }, { id: 'b', order: 2 }, { id: 'off', when: () => false }, { id: 'bad', when() { throw new Error('no'); } }];
  assert.deepEqual(pickColumns(defs, 5, d => failed.push(d.id)).map(c => c.id), ['a', 'b', 'c']);
  assert.deepEqual(failed, ['bad']);
  assert.deepEqual(pickColumns(defs, 2).map(c => c.id), ['a', 'c']);
});

// ── the handbook ──────────────────────────────────────────────────────────

test('help text: paragraphs, lists and keys', () => {
  assert.deepEqual(parseHelp('Press [[jump]] twice.\nThen wait.\n\n- one\n- two [[a.b]]\n  goes on\n\nEnd'), [
    { type: 'p', parts: ['Press ', { key: 'jump' }, ' twice. Then wait.'] },
    { type: 'list', items: [['one'], ['two ', { key: 'a.b' }, ' goes on']] },
    { type: 'p', parts: ['End'] },
  ]);
  assert.deepEqual(parseHelp('Three things:\r\n- one').map(b => b.type), ['p', 'list']);
  assert.deepEqual(parseHelp('- a\n- b')[0].items.length, 2);
  assert.deepEqual(parseHelp('[[ jump ]]'), [{ type: 'p', parts: [{ key: 'jump' }] }]);
  assert.deepEqual(parseHelp('<b>5 - 3 [[ nothing</b>'), [{ type: 'p', parts: ['<b>5 - 3 [[ nothing</b>'] }]);
});

test('odd bodies never break the handbook', () => {
  for (const odd of [undefined, null, {}, '', '  \n ', () => { throw new Error('no'); }, true]) assert.deepEqual(parseHelp(odd), []);
  assert.equal(parseHelp(['One', 'Two']).length, 2);
  assert.deepEqual(parseHelp(() => 'Made on demand'), [{ type: 'p', parts: ['Made on demand'] }]);
  const pages = helpPages([{ id: 'x', title: 'X', body: 'Text' }, { id: 'none', title: 'Empty', body: '' }, { id: 'untitled', body: 'Text' }, null, { id: 's', title: 'S', group: 'Start here', body: 'Press [[social.chat]].' }]);
  assert.deepEqual(pages.map(p => [p.id, p.group]), [['s', 'Start here'], ['x', 'More']]);
  assert.equal(pages[0].text, 'Press chat.');
});

test('search finds words anywhere, titles first, and shows the sentence around them', () => {
  const pages = helpPages([{ id: 'a', title: 'Doors', body: 'Walk through. You can glide too.' }, { id: 'b', title: 'Glide', body: 'Hold it in the air.' }]);
  assert.deepEqual(searchPages(pages, wordsOf(' GLIDE ')).map(p => p.id), ['b', 'a']);
  assert.deepEqual(searchPages(pages, wordsOf('walk glide')).map(p => p.id), ['a']);
  assert.deepEqual(searchPages(pages, wordsOf('zebra')), []);
  const long = `${'word '.repeat(60)}needle ${'more '.repeat(60)}`.trim(), cut = excerpt(long, ['needle']);
  assert.ok(cut.includes('needle') && cut.startsWith('… ') && cut.endsWith(' …') && cut.length < 130, cut);
  assert.equal(excerpt('Short.', ['short']), 'Short.');
});
