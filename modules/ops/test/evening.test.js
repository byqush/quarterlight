// The button "Begin the evening" in the control room, with the people of the city really there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { server, sleep } from '../../../tools/testkit.mjs';
import { MSG } from '../shared/ids.js';

test('the host begins the evening of every lamp, and only the host', async t => {
  const s = await server({ only: ['core', 'economy', 'folk', 'accounts', 'ops'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann', password: 'a long secret' }), bob = await s.client({ name: 'Bob' }), great = s.kernel.use('folk.great');
  await ann.enter('overglass');
  await assert.rejects(bob.request(MSG.great, {}), /not allowed|Add a password/);
  assert.equal(great.now(), null);
  assert.match((await ann.request(MSG.great, {})).text, /^(The lamps go out|It begins as soon as)/);
  for (let i = 0; i < 200 && !great.now(); i++) await sleep(50);
  assert.equal(great.now()?.by, 'Ann');
  assert.match((await ann.request(MSG.great, {})).text, /on already/);
});

test('without the people of the city the button says so', async t => {
  const s = await server({ only: ['core', 'ops'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann', password: 'a long secret' });
  await assert.rejects(ann.request(MSG.great, {}), /people of the city are not here/);
});
