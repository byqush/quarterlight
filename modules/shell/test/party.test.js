// The frames of the party: what they say about somebody who has gone ahead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createParty } from '../client/hud/party.js';

/** The frames with everything around them that they ask, and a clock that is moved by hand. */
function stage(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = 100000;
  t.mock.method(performance, 'now', () => clock);
  const bus = {}, net = {}, here = new Set(['mia']), world = { id: 'w_1' };
  const h = (tag, attrs, ...kids) => {
    const el = { tag, kids: [], children: [], style: { setProperty() {} }, classList: { toggle() {} }, append(...more) { el.children.push(...more); }, insertBefore(kid) { el.children.push(kid); }, remove() {} };
    el.kids = kids.flat();
    return el;
  };
  const app = {
    ui: { h, icon: () => h('i'), hud: ({ mount }) => { const el = h('div'); mount(el); app.box = el.children[0]; return { show() {} }; } },
    bus: { on: (id, fn) => { bus[id] = fn; } }, net: { on: (id, fn) => { net[id] = fn; } },
    store: { get: k => (k === 'me' ? { id: 'me' } : world) }, players: { get: id => (here.has(id) ? { extra: {} } : null) },
  };
  const party = createParty({ app });
  return {
    bus, net, here, world,
    at: (id, name) => party.set({ leader: 'mia', members: [{ id: 'me' }, { id: 'mia', name: 'Mia', color: 'red', online: true, world: { id, name } }] }),
    where: () => app.box.children[0].kids[1].kids[1].textContent,
    async wait(ms) { clock += ms; t.mock.timers.tick(ms); await null; },
  };
}

test('whoever has just gone ahead is on the way, not in another room of this world', async t => {
  const s = stage(t);
  s.at('w_1', 'Meadow');
  assert.equal(s.where(), '');
  s.here.delete('mia');
  s.bus['player:leave']({ player: { id: 'mia' } });
  await s.wait(100);
  assert.equal(s.where(), 'on the way');
  s.at('w_2', 'Harbour');
  assert.equal(s.where(), 'Harbour', 'as soon as the server knows where, that is said');
  s.at('w_1', 'Meadow');
  await s.wait(20000);
  assert.equal(s.where(), 'another room of this world', 'after a while it is true');
});

test('a party that travels together says so of whoever arrives later, and alone nobody does', async t => {
  const s = stage(t);
  s.here.delete('mia');
  s.at('w_1', 'Meadow');
  s.bus['world:enter']();
  assert.equal(s.where(), 'another room of this world');
  s.net['social.party.move']({ by: 'Mia', world: { id: 'w_2' } });
  await s.wait(8000);
  s.bus['world:enter']();
  assert.equal(s.where(), 'on the way');
  s.here.add('mia');
  s.bus['player:join']({ player: { id: 'mia' } });
  assert.equal(s.where(), '');
});
