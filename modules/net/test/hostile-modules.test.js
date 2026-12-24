// Every message and every thing of every module that is there, attacked while somebody honest plays on. Owner: W08.3.
//
//   node --test modules/net/test/hostile-modules.test.js
//   QL_HOSTILE=logic,economy QL_SEED=5 node --test ...        only these modules (with what they require), and the same run again
//
// A module that is new is attacked without a change here. A hole that is known and written down in docs/requests stands in KNOWN until its owner has closed it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { besiege } from './hostile.mjs';

const only = process.env.QL_HOSTILE?.split(',') ?? null, FOLDER = fileURLToPath(new URL('../../', import.meta.url));
const present = readdirSync(FOLDER).filter(id => existsSync(`${FOLDER}/${id}/module.json`) && (!only || only.includes(id)));

/** module -> why its round fails today. */
const KNOWN = {};

let siege;
before(async () => { siege = await besiege({ only }); });
after(() => siege?.end());

for (const id of present) {
  test(`${id}: whatever is sent to it, nobody else notices`, { todo: KNOWN[id] }, async t => {
    const m = siege.k.modules.list().find(x => x.id === id);
    assert.ok(m?.on, `${id} does not run: ${m?.reason}`);
    const from = siege.sent, n = await siege.messages(h => h.owner === id, 30), ops = await siege.frames(h => h.owner === id, 30), things = await siege.things(id, 2);
    await siege.mingle(h => h.owner === id, 14);
    t.diagnostic(`${n} messages, ${ops.length} binary operations, ${things} things, ${siege.sent - from} tries`);
    await siege.verdict(id);
  });
}

test('no message, no operation and no module was left out', t => {
  const theirs = siege.listens().filter(h => h.owner && present.includes(h.owner));
  assert.deepEqual(theirs.filter(h => !siege.tried.has(h.type)).map(h => h.type), []);
  if (!only) assert.deepEqual(siege.listens().filter(h => h.owner && !present.includes(h.owner)).map(h => h.type), []);
  // How deep it went: the others only ever said no, which is right for many of them, but QL_DEEP=1 shows why when the attack should get further.
  const texts = theirs.filter(h => typeof h.type === 'string'), never = texts.filter(h => !siege.asked.has(h.type)).map(h => h.type);
  t.diagnostic(`${texts.length - never.length} of ${texts.length} messages were answered with yes at least once`);
  if (process.env.QL_DEEP) for (const type of never) t.diagnostic(`${type}: ${[...siege.noes.get(type) ?? []].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, n]) => `${n}x ${e}`).join(' | ')}`);
});
