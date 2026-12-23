// Voice: what the server passes on between two browsers, and what it does not. How it sounds is tested in a browser, not here.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';

let s, k, ann, bob, cat, blocked = new Set(), muted = null;
const pair = (a, b) => [a, b].sort().join(' ');
const NOTHING = /There is no voice between you two/;

before(async () => {
  s = await server({ only: ['core', 'social'] });
  k = s.kernel;
  k._provide(null, 'accounts', { blocked: (a, b) => blocked.has(pair(a, b)), clean: text => ({ ok: true, text }), muted: id => id === muted });
  [ann, bob, cat] = await Promise.all(['Ann', 'Bob', 'Cat'].map(name => s.client({ name, keepChunks: false })));
  for (const c of [ann, bob, cat]) await c.enter('overglass');
});
after(() => s?.stop());

const voice = (c, on) => c.request('social.voice.on', { on });
const signal = (from, to, data = { k: 'ask' }) => from.request('social.voice.signal', { to: to.me?.id ?? to, data });
/** What the others see of somebody's voice, after the next change of it. */
const seen = async (by, c) => (await by.next('player.update', d => d.id === c.me.id && 'voice' in (d.patch.extra ?? {}))).patch.extra.voice;

test('voice is off for everybody who comes in, and others see when it is on', async () => {
  await assert.rejects(signal(ann, bob), /Switch voice on first/);
  bob.clear();
  await voice(ann, true);
  assert.equal(await seen(bob, ann), true);
  await voice(ann, false);
  assert.equal(await seen(bob, ann), null);
});

test('signals pass only while both have voice on', async () => {
  await assert.rejects(signal(ann, bob), /Switch voice on first/);
  await voice(ann, true);
  await assert.rejects(signal(ann, bob), NOTHING);
  await voice(bob, true);
  bob.clear();
  await signal(ann, bob, { k: 'offer', n: 1, sdp: 'v=0' });
  assert.deepEqual(await bob.next('social.voice.signal'), { from: ann.me.id, data: { k: 'offer', n: 1, sdp: 'v=0' } });
  await voice(bob, false);
  await assert.rejects(signal(ann, bob), NOTHING);
  await voice(bob, true);
});

test('nobody else gets the signal, and nobody can write to himself or to a name that is not there', async () => {
  await voice(cat, true);
  cat.clear();
  await signal(ann, bob);
  await sleep(80);
  assert.equal(cat.got('social.voice.signal').length, 0);
  await assert.rejects(signal(ann, ann), NOTHING);
  await assert.rejects(signal(ann, 'u_nobody'), NOTHING);
});

test('too much in one signal is refused', async () => {
  await assert.rejects(signal(ann, bob, { k: 'offer', n: 1, sdp: 'x'.repeat(13000) }));
});

test('signals do not cross from one world to another, and voice is off after the change', async () => {
  const den = await k.worlds.create({ name: 'The Den', template: 'core:studio', ownerId: cat.me.id, visibility: 'public' });
  await cat.enter(den.id);
  await assert.rejects(signal(cat, ann), /Switch voice on first/);
  await voice(cat, true);
  ann.clear();
  await assert.rejects(signal(cat, ann), NOTHING);
  await assert.rejects(signal(ann, cat), NOTHING);
  assert.equal(ann.got('social.voice.signal').length, 0);
  await cat.enter('overglass');
});

test('a block ends the line on both sides at once, and the refusal does not say why', async () => {
  ann.clear(); bob.clear();
  blocked.add(pair(ann.me.id, bob.me.id));
  k.bus.emit('accounts:block', { userId: ann.me.id, otherId: bob.me.id, on: true });
  assert.deepEqual((await ann.next('social.voice.signal')).data, { k: 'end' });
  assert.deepEqual((await bob.next('social.voice.signal')).data, { k: 'end' });
  await assert.rejects(signal(ann, bob), NOTHING);
  await assert.rejects(signal(bob, ann), NOTHING);
  blocked.clear();
  await signal(ann, bob);
});

test('whoever may not talk gets no voice, and loses it when it happens later', async () => {
  muted = bob.me.id;
  ann.clear(); bob.clear();
  k.bus.emit('accounts:punished', { userId: bob.me.id, kind: 'mute', reason: 'Too loud.', until: Date.now() + 3600000 });
  assert.equal(typeof (await bob.next('social.voice.off')).reason, 'string');
  assert.equal(await seen(ann, bob), null);
  await assert.rejects(voice(bob, true), /muted for now/);
  await assert.rejects(signal(ann, bob), NOTHING);
  muted = null;
  await voice(bob, true);
});
