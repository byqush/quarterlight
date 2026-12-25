// The card "Following Ann to ..." while the six seconds run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createParty } from '../client/party.js';

/** Whatever this test does not look at. */
const any = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => '' : any), apply: () => any });

/** The party of a page without a page: says(d) is what the server sends, cards all cards so far. */
function page() {
  const heard = {}, cards = [], sent = [], p = { hands: '', offline: false };
  createParty({
    app: {
      ui: new Proxy(any, { get: (_, key) => (key === 'occupied' ? (...but) => (but.includes(p.hands) ? '' : p.hands) : any[key]) }), audio: any, input: any, store: any, bus: any,
      net: { now: () => 1000, on: (kind, fn) => { heard[kind] = fn; }, request: async kind => { sent.push(kind); if (p.offline) throw new Error('offline'); return {}; } },
    },
    kit: any, people: any, friends: any,
    ask(d) { const card = { title: d.title, up: true }; cards.push(card); return () => { card.up = false; }; },
  });
  return Object.assign(p, { says: d => heard['social.party.move'](d), cards, sent, up: () => cards.map(c => c.up) });
}

test('a trip that is told twice keeps its card, and with it the keys', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const p = page(), trip = { by: 'Ann', world: { id: 'w1', name: 'Two Hammers' }, at: 7000, how: 'door' };
  p.says(trip);
  p.says({ ...trip });                                       // the server answers like this whoever asks how things stand
  assert.deepEqual(p.up(), [true]);
  assert.match(p.cards[0].title, /^Following Ann to .*Two Hammers$/);
  p.says({ ...trip, at: 9000 });
  assert.deepEqual(p.up(), [false, true], 'another trip has a card of its own');
  p.says({ off: true });
  assert.deepEqual(p.up(), [false, false]);
  p.says(trip);
  assert.deepEqual(p.up(), [false, false, true], 'what was called off can begin again');
});

test('whoever is writing or on their way asks for more time before the card comes, once', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const trip = { by: 'Ann', world: { id: 'w1', name: 'Two Hammers' }, at: 7000, how: 'door' };
  for (const hands of ['typing', 'travel']) {
    const p = page();
    p.hands = hands;
    p.says(trip);
    assert.deepEqual([p.sent, p.cards.length], [['social.party.wait'], 0]);
    p.says({ ...trip, at: 21000, waits: true });
    assert.deepEqual([p.sent.length, p.up()], [1, [true]], 'then it comes, also when they are still at it');
  }
  const looks = page();
  looks.hands = 'panel';
  looks.says(trip);
  assert.deepEqual([looks.sent, looks.up()], [[], [true]], 'a page that is only read hides no card');
  const old = page();
  Object.assign(old, { hands: 'typing', offline: true });
  old.says(trip);
  await new Promise(setImmediate);
  assert.deepEqual(old.up(), [true], 'without an answer the card comes with the six seconds it has');
});
