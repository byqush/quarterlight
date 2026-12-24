// Every message, every binary operation and every kind of rubbish against the kernel itself, while somebody honest plays on. Owner: W08.3.
//
//   node --test modules/net/test/hostile-kernel.test.js          QL_SEED=5 repeats a run
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { OP } from '../../../shared/protocol.js';
import { Forge, SEED, ask, besiege, nested, write, Raw } from './hostile.mjs';

let siege;
before(async () => { siege = await besiege({ only: ['core', 'net'] }); });
after(() => siege?.end());
const ofKernel = h => !h.owner;

test('the same seed makes the same payloads', () => {
  const rule = { id: 'id', at: 'vec3', note: 'text:1..40', n: 'int:0..9?', list: { list: 'num', max: 4 } }, make = seed => {
    const forge = new Forge(seed);
    return Array.from({ length: 50 }, (_, i) => write(i % 3 ? forge.nearly(rule) : i % 2 ? forge.valid(rule) : forge.absurd()));
  };
  assert.deepEqual(make(SEED), make(SEED));
  assert.notDeepEqual(make(SEED), make(SEED + 1));
});

test('every message of the kernel, in every wrong way', async t => {
  const n = await siege.messages(ofKernel, 60);
  t.diagnostic(`${n} messages, ${siege.sent} tries`);
  for (const type of ['clock', 'travel', 'prop.place', 'prop.use']) assert.ok(siege.tried.has(type), `"${type}" was attacked`);
  await siege.verdict('messages of the kernel');
});

test('the same messages in any order', async () => {
  await siege.mingle(ofKernel, 25);
  await siege.verdict('messages of the kernel in any order');
});

test('binary frames: cut short, too long, wrong counts, numbers that are none, and operations that do not exist', async () => {
  const done = await siege.frames(ofKernel, 200);
  for (const op of [OP.PSTATE, OP.EDITS, OP.ESTATE]) assert.ok(done.includes(op), `operation ${op} was attacked`);
  await siege.verdict('binary frames');
});

test('text that is no message', async () => {
  await siege.rubbish();
  await siege.verdict('rubbish');
});

test('things of the core: placed, changed and used in every wrong way', async () => {
  assert.ok(await siege.things('core', 3) > 0);
  await siege.verdict('things of the core');
});

test('twenty thousand brackets are answered at once, wherever they stand', async () => {
  const deep = new Raw(nested(20000));
  await siege.post(siege.owner);
  for (const h of siege.listens().filter(x => typeof x.type === 'string')) {
    siege.k.net._forgive(siege.owner.me.id);
    const t = performance.now();
    const answers = await Promise.all([ask(siege.owner, h.type, deep), ...Object.keys(h.schema).slice(0, 6).map(key => ask(siege.owner, h.type, { [key]: deep }))]);
    assert.ok(answers.every(a => !a.lost), `${h.type} went silent`);
    assert.ok(performance.now() - t < 3000, `${h.type} took ${Math.round(performance.now() - t)} ms`);
  }
  await siege.verdict('deep nesting');
});

test('a message and an operation that nobody has told this test about are attacked by themselves', async () => {
  const { k } = siege, heard = { text: 0, bytes: 0 };
  k.net.on('fresh.message', { schema: { id: 'id', n: 'int:0..5' } }, (ctx, { n }) => { heard.text++; return { n }; });
  k.net.binary(20, {}, () => { heard.bytes++; });
  const fresh = h => h.type === 'fresh.message' || h.type === 20;
  assert.equal(await siege.messages(fresh, 20), 1);
  assert.deepEqual(await siege.frames(fresh, 10), [20]);
  assert.ok(heard.text > 0 && heard.bytes > 0, JSON.stringify(heard));
  await siege.verdict('new messages');
});

test('nothing the kernel listens to was left out', () => {
  const left = siege.listens().filter(h => ofKernel(h) && !siege.tried.has(h.type)).map(h => h.type);
  assert.deepEqual(left, []);
});

test('the attack notices a server that breaks', async () => {
  const { k } = siege;
  k.net.on('fresh.broken', { schema: { n: 'num' } }, (ctx, { n }) => n.not.there);
  await siege.messages(h => h.type === 'fresh.broken', 6);
  await assert.rejects(siege.verdict('a broken handler'), err => /unexpected error/.test(err.message) && err.message.includes(`QL_SEED=${SEED}`));
  await siege.verdict('afterwards');
});
