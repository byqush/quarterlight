// Spectacles and batteries over the real wire: the real server, and players without a browser.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { KINDS, LEAD_MS } from '../shared/messages.js';

const BATTERY = 'atmos:battery', DATA = { color: '#38d6c4', shape: 'ring', count: 3 };
let s, ann, bob, room, other, prop;

before(async () => {
  s = await server({ only: ['core', 'logic', 'atmos'], port: 9247 });
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  other = await s.kernel.worlds.create({ name: 'Elsewhere', template: 'core:void', ownerId: null, visibility: 'public' });
  await ann.enter('overglass');
  await bob.enter(other.id);
  [room] = s.kernel.rooms.byWorld(s.kernel.worlds.bySlug('overglass').id);
});
after(() => s.stop());

/** A battery at the feet of Ann. */
function put(data = DATA, dy = 0) {
  const p = [...room.players.values()].find(q => q.name === 'Ann');
  return room.props.add({ type: BATTERY, x: p.x + 1, y: p.y + dy, z: p.z, data }, { save: false });
}

test('two players in two worlds are told of the same show at the same moment, and somebody who arrives halfway too', async () => {
  assert.equal(s.kernel.use('atmos').spectacle('quarter', { name: 'Ann', color: '#38d6c4', text: 'found her nerve' }), true);
  const [a, b] = await Promise.all([ann.next('atmos.show'), bob.next('atmos.show')]);
  assert.deepEqual(a, b);
  assert.ok(a.at > s.kernel.now() && a.at <= s.kernel.now() + LEAD_MS);
  assert.equal(a.ms, KINDS.quarter.ms);
  const cleo = await s.client({ name: 'Cleo' });
  await cleo.enter('overglass');
  assert.deepEqual(await cleo.next('atmos.show'), a);
  assert.deepEqual(s.kernel.use('atmos').now(), a);
  await cleo.close();
});

test('everybody in the room gets the same rockets, and nobody fires faster than the battery cools', async () => {
  prop = put();
  await ann.next('prop.add', d => d.prop.id === prop.id);
  await bob.enter('overglass');
  await ann.request('prop.use', { id: prop.id });
  const [a, b] = await Promise.all([ann.next('atmos.rockets'), bob.next('atmos.rockets')]);
  assert.deepEqual(a, b);
  assert.deepEqual({ prop: a.prop, color: a.color, shape: a.shape, count: a.count }, { prop: prop.id, ...DATA });
  // A crafted client: twenty times at once, with a payload of its own, and with messages that only the server may send.
  const tries = await Promise.allSettled(Array.from({ length: 20 }, () => ann.request('prop.use', { id: prop.id, payload: { count: 900, seed: 1, force: true } })));
  assert.ok(tries.every(t => t.status === 'rejected' && /burning already/.test(t.reason.message)));
  await assert.rejects(ann.request('atmos.rockets', { ...a, at: 0 }));
  await assert.rejects(ann.request('atmos.show', { kind: 'finale' }));
  await sleep(150);
  assert.equal(ann.got('atmos.rockets').length, 0);
  assert.equal(bob.got('atmos.rockets').length, 0);
});

test('somebody who comes into the room while it burns sees the rest', async () => {
  const dora = await s.client({ name: 'Dora' });
  await dora.enter('overglass');
  assert.equal((await dora.next('atmos.rockets')).prop, prop.id);
  await dora.close();
});

test('settings that make no sense do not get in', () => {
  for (const data of [{ ...DATA, count: 500 }, { ...DATA, shape: 'dragon' }, { ...DATA, color: 'red' }]) assert.throws(() => put(data));
});

test('a wire lights it', async () => {
  const wired = put(), logic = s.kernel.use('logic');
  await sleep(1300);                                     // the machines look for things of other squads once a second
  ann.clear();
  logic.feed(room, wired.id, 'light');
  assert.equal((await ann.next('atmos.rockets')).prop, wired.id);
  logic.feed(room, wired.id, 'light');                   // while it burns a second pulse is nothing special
  await sleep(150);
  assert.equal(ann.got('atmos.rockets').length, 0);
});
