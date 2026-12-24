// What no single part owns: the module starts, its service is complete, and shared numbers agree with the kernel.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { HOLD_MS } from '../../../server/kernel/rooms-line.js';
import { TIME, copyNumber, gradeOf } from '../shared/messages.js';

let s;
before(async () => { s = await server({ only: ['core', 'net'] }); });
after(() => s?.stop());

test('the module and the kernel agree how long a place is kept', () => assert.equal(TIME.hold, HOLD_MS));

test('the service has everything that is promised', () => {
  const net = s.kernel.use('net');
  for (const name of ['gather', 'copies', 'watchers', 'watch', 'unwatch', 'health', 'refused']) assert.equal(typeof net[name], 'function', name);
  assert.deepEqual(net.refused(), []);
});

test('copies are numbered, private rounds are not', () => {
  assert.deepEqual(['main', 'main-2', 'main-17', 'duel-1', 'mainly'].map(copyNumber), [1, 2, 17, null, null]);
});

test('a line is graded by its worst side', () => {
  const line = { online: true, ping: 20, jitter: 4, late: 0 };
  assert.equal(gradeOf(line), 'good');
  assert.equal(gradeOf({ ...line, jitter: 60 }), 'fair');
  assert.equal(gradeOf({ ...line, late: 0.5 }), 'poor');
  assert.equal(gradeOf({ ...line, online: false }), 'gone');
});

test('somebody whose line breaks is marked until they are back', async () => {
  const [a, b] = [await s.client({ name: 'Ann' }), await s.client({ name: 'Ben' })];
  await a.enter('overglass');
  await b.enter('overglass');
  a.ws.terminate();
  const { patch } = await b.next('player.update', d => d.id === a.me.id && d.patch.extra?.lost, 3000);
  assert.ok(patch.extra.lost > s.kernel.now() + TIME.hold - 3000);
  await a.reconnect();
  await b.next('player.update', d => d.id === a.me.id && d.patch.extra?.lost === null, 3000);
});
