// A party outlives a restart of the server. Three servers, one after the other, on the same data.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { dropData, freshData } from '../../../tools/lib-server.mjs';
import { TIME } from '../shared/messages.js';
import { FRESH } from '../server/party-keep.js';

const DATA = path.resolve(freshData(`social-keep-${process.pid}`));
const cookies = {};
let s = null, k = null;

const start = async only => { s = await server({ only, data: DATA }); k = s.kernel; };
/** The same person as before the restart. */
async function comes(name) {
  const c = await s.client({ name, keepChunks: false, ...(cookies[name] && { cookie: cookies[name] }) });
  cookies[name] = c.cookie;
  return c;
}
async function join(leader, other) {
  await leader.request('social.party.invite', { to: other.me.id });
  const { party } = await other.next('social.party.invited', d => !d.off);
  await other.request('social.party.answer', { party, yes: true });
}
const partyOf = c => k.use('social').party(c.me.id);
async function until(what, why, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (what()) return;
  assert.fail(`waited in vain: ${why}`);
}

test('the party stands again after a restart, and the next door does not separate the friends', async t => {
  t.after(async () => { await s?.stop(); dropData(DATA); });
  const move = TIME.partyMove;
  TIME.partyMove = 300;
  t.after(() => { TIME.partyMove = move; });

  await start(['core', 'social']);
  let ann = await comes('Ann'), bob = await comes('Bob');
  const den = await k.worlds.create({ name: 'The Den', template: 'core:studio', ownerId: ann.me.id, visibility: 'private' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  await join(bob, ann);
  await bob.request('social.party.lead', { id: ann.me.id });
  await ann.enter(den.id);
  await until(() => k.rooms.ofUser(bob.me.id)?.world.id === den.id, 'Bob follows');
  await sleep(120);                                                           // what is new is written down once, a moment later
  const before = partyOf(ann);
  await s.stop();

  await start(['core', 'social']);
  bob = await comes('Bob');
  await bob.enter('overglass');                                               // by himself he does not get into the private world
  assert.deepEqual(partyOf(bob), before, 'the same party with the same leader');
  ann = await comes('Ann');
  await ann.enter(den.id);
  await until(() => k.rooms.ofUser(bob.me.id)?.world.id === den.id, 'whoever stood beside the leader is brought back');
  assert.equal(bob.got('social.party.over').length, 0);
  await s.stop();

  await start(['core']);                                                      // the night goes by
  k.store._for('social').set('global', 'parties.alive', k.now() - FRESH - 1000);
  await s.stop();

  await start(['core', 'social']);
  [ann, bob] = [await comes('Ann'), await comes('Bob')];
  assert.equal(partyOf(ann), null, 'the party of another evening does not come back by itself');
  for (const c of [ann, bob]) await c.request('social.party.get');
  const over = await ann.next('social.party.over');
  assert.deepEqual(over, { text: 'The server was restarted, and the party ended.', going: false, who: ['Bob'] });
  assert.deepEqual(await ann.request('social.party.back'), { asked: 1 });
  assert.deepEqual(await bob.request('social.party.back'), { asked: 0 }, 'both had the same idea, and that is a yes');
  assert.deepEqual(partyOf(bob).members.sort(), [ann.me.id, bob.me.id].sort());
});
