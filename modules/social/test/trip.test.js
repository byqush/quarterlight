// The card "Following Ann to ..." while the six seconds run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createParty } from '../client/party.js';

/** Whatever this test does not look at. */
const any = new Proxy(() => {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => '' : any), apply: () => any });

/** The party of a page without a page: says(d) is what the server sends, cards all cards so far. */
function page() {
  const heard = {}, cards = [];
  createParty({
    app: { ui: any, audio: any, input: any, store: any, bus: any, net: { now: () => 1000, on: (kind, fn) => { heard[kind] = fn; }, request: async () => ({}) } },
    kit: any, people: any, friends: any,
    ask(d) { const card = { title: d.title, up: true }; cards.push(card); return () => { card.up = false; }; },
  });
  return { says: d => heard['social.party.move'](d), cards, up: () => cards.map(c => c.up) };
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
