// Blocking and the four settings, as other people feel them: over the real socket, with the real social module. Owner: W09.5.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { ROOT } from '../../../tools/lib-args.mjs';
import { createGate } from '../server/gate.js';

const PORT = 9950, PASS = 'a long password';
const DATA = path.join(ROOT, '.tmp', 'W09.5', `data-${process.pid}`);
const NO = name => `${name} cannot be reached.`;

let s, k, boss, ann, fay, stu;                     // boss: the admin, fay: a friend of Ann, stu: a stranger
const start = async () => {
  s = await server({ only: ['core', 'accounts', 'social', 'economy', 'worlds'], port: PORT, data: DATA });
  k = s.kernel;
  // The gate is tested, not the trade itself: until the economy answers to this message, the test does.
  const probe = await s.client({ name: 'Probe' });
  const answer = await probe.request('economy.trade', { user: 'u_nobody' }).catch(err => err.message);
  if (/does not know that request/.test(answer)) k.net.on('economy.trade', { schema: { user: 'id' } }, () => ({}));
  await probe.close();
};
/** The sentence of a refusal, or null when it went through. */
const refusal = promise => promise.then(() => null, err => err.message);
/** Did the message get as far as its handler? What the handler thinks of it (too many invitations, no Row) is not our business here. */
const reaches = async (promise, name) => (await refusal(promise)) !== NO(name);
const whisper = (from, to, text = 'psst') => from.request('social.say', { channel: 'whisper', to: to.me.id, text });
const setting = async (who, key, value) => {
  await who.request('accounts.privacy', { patch: { [key]: value } });
  if (key === 'where') await who.request('social.share', { on: value !== 'nobody' });          // what the tab does
};
const seen = async (viewer, who) => (await viewer.request('accounts.card', { id: who.me.id })).card.world?.name ?? null;

before(async () => {
  fs.rmSync(DATA, { recursive: true, force: true });
  await start();
  boss = await s.client({ name: 'Olga', password: PASS });
  ann = await s.client({ name: 'Ann' });
  fay = await s.client({ name: 'Fay' });
  stu = await s.client({ name: 'Stu' });
  for (const c of [boss, ann, fay, stu]) await c.enter('overglass');
  await fay.request('social.friend.ask', { to: ann.me.id });
  await ann.request('social.friend.answer', { from: fay.me.id, yes: true });
});
after(async () => {
  await s?.stop();
  fs.rmSync(DATA, { recursive: true, force: true });
});

test('each setting decides who gets through: everyone, friends, nobody', async () => {
  const doors = {
    whisper: from => whisper(from, ann),
    invite: from => from.request('social.party.invite', { to: ann.me.id }),
    trade: from => from.request('economy.trade', { user: ann.me.id }),
  };
  for (const [key, knock] of Object.entries(doors)) {
    for (const [circle, friend, stranger] of [['everyone', true, true], ['friends', true, false], ['nobody', false, false]]) {
      await setting(ann, key, circle);
      assert.equal(await reaches(knock(fay), 'Ann'), friend, `${key}, ${circle}: the friend`);
      assert.equal(await reaches(knock(stu), 'Ann'), stranger, `${key}, ${circle}: the stranger`);
    }
    await setting(ann, key, 'everyone');
  }
  assert.ok(await ann.next('social.line', l => l.channel === 'whisper' && l.from.id === stu.me.id), 'what is allowed also arrives');
});

test('a whisper cannot be smuggled past the setting', async () => {
  await setting(ann, 'whisper', 'nobody');
  const say = (channel, text, to) => refusal(stu.request('social.say', { channel, text, ...(to && { to }) }));
  assert.equal(await say('here', '/w Ann hello'), NO('Ann'));
  assert.equal(await say('whisper', '/w ann hello', fay.me.id), NO('Ann'));
  assert.notEqual(await say('whisper', '/p hello', ann.me.id), NO('Ann'), 'a line for the party is no whisper');
  assert.equal(await say('here', 'hello Ann'), null, 'talking aloud is not whispering');
  assert.equal(await refusal(fay.request('social.letter.send', { to: ann.me.id, text: 'Dear Ann', coins: 0, gifts: [], key: 'a1' })), NO('Ann'));
  await setting(ann, 'whisper', 'everyone');
  assert.equal(await refusal(fay.request('social.letter.send', { to: ann.me.id, text: 'Dear Ann', coins: 0, gifts: [], key: 'a2' })), null);
});

test('where you are: on the card and in the list of friends', async () => {
  const listed = async () => (await fay.request('social.friends')).friends.find(f => f.id === ann.me.id).place.world?.name ?? null;
  await fay.enter((await k.worlds.create({ name: 'Elsewhere', template: 'core:void', ownerId: fay.me.id, visibility: 'public' })).id);
  for (const [circle, friend, stranger] of [['everyone', 'Overglass', 'Overglass'], ['friends', 'Overglass', null], ['nobody', null, null]]) {
    await setting(ann, 'where', circle);
    assert.equal(await seen(fay, ann), friend, `${circle}: the friend`);
    assert.equal(await listed(), friend, `${circle}: the list of the friend`);
    assert.equal(await seen(stu, ann), stranger, `${circle}: the stranger`);
    assert.equal(k.users.card(ann.me.id).worldId !== null, circle === 'everyone', `${circle}: what every other module may tell`);
  }
  await fay.enter('overglass');
});

test('the switch in the list of friends and the setting never contradict each other', async () => {
  const where = async () => (await ann.request('accounts.privacy')).privacy.where;
  await ann.request('social.share', { on: true });
  assert.equal(await where(), 'friends');
  await ann.request('social.share', { on: false });
  assert.equal(await where(), 'nobody');
  await setting(ann, 'where', 'everyone');
  assert.equal(await where(), 'everyone');
});

test('a block works both ways, at once, and only its owner hears of it', async () => {
  await sleep(300);
  for (const c of [ann, stu]) c.clear();
  await ann.request('accounts.block', { id: stu.me.id, on: true });
  assert.deepEqual((await ann.next('accounts.blocked', null, 500)).ids, [stu.me.id]);
  assert.equal(await refusal(whisper(stu, ann)), NO('Ann'));
  assert.equal(await refusal(whisper(ann, stu)), NO('Stu'));
  assert.equal(await refusal(stu.request('economy.trade', { user: ann.me.id })), NO('Ann'));
  assert.equal(await seen(stu, ann), null);
  await sleep(400);
  const told = stu._inbox.filter(m => typeof m.type === 'string');
  assert.deepEqual(told.filter(m => m.type.startsWith('accounts.')), [], 'nothing from this module');
  assert.ok(!JSON.stringify(told.filter(m => m.type !== 'social.line')).includes(ann.me.id), `nothing names Ann: ${JSON.stringify(told).slice(0, 400)}`);
  const card = (await stu.request('accounts.card', { id: ann.me.id })).card;
  assert.equal(card.blocked, false, 'the card does not tell either');
  assert.deepEqual((await stu.request('accounts.blocks')).ids, []);
});

test('blocked and "nobody" read exactly the same', async () => {
  const una = await s.client({ name: 'Una' });
  await ann.request('accounts.block', { id: una.me.id, on: true });
  const whenBlocked = await refusal(whisper(una, ann));
  await ann.request('accounts.block', { id: una.me.id, on: false });
  await setting(ann, 'whisper', 'nobody');
  const whenNobody = await refusal(whisper(una, ann));
  await setting(ann, 'whisper', 'everyone');
  assert.deepEqual([whenBlocked, whenNobody], [NO('Ann'), NO('Ann')]);
  await una.close();
});

test('staff stay reachable for everything but whispers', async () => {
  await ann.request('accounts.block', { id: boss.me.id, on: true });
  assert.equal(await refusal(whisper(boss, ann)), NO('Ann'));
  assert.equal(await refusal(whisper(ann, boss)), NO('Olga'));
  assert.equal(await refusal(boss.request('economy.trade', { user: ann.me.id })), null);
  assert.equal(await seen(boss, ann), 'Overglass');
  await boss.request('social.say', { channel: 'here', text: 'please keep the door free' });          // what staff say in the room still arrives
  assert.equal((await ann.next('social.line', d => d.text?.includes('the door'))).text, 'please keep the door free');
  await ann.request('accounts.block', { id: boss.me.id, on: false });
  assert.equal(await refusal(whisper(boss, ann)), null);
});

test('nonsense is refused with a sentence', async () => {
  assert.equal(await refusal(ann.request('accounts.block', { id: ann.me.id, on: true })), 'That is you.');
  assert.match(await refusal(ann.request('accounts.block', { id: 'u_nobody', on: true })), /no longer here/);
  assert.equal(await refusal(ann.request('accounts.block', { id: 'u_nobody', on: false })), null);
  assert.match(await refusal(ann.request('accounts.privacy', { patch: { whisper: 'aliens' } })), /everyone, friends, nobody/);
});

test('settings and blocks survive a restart, and end with a deleted person', async () => {
  const gone = await s.client({ name: 'Gil' });
  await ann.request('accounts.block', { id: gone.me.id, on: true });
  await setting(ann, 'trade', 'friends');
  const cookies = [ann.cookie, stu.cookie, gone.cookie];
  await s.stop();
  await start();
  ann = await s.client({ name: 'Ann', cookie: cookies[0] });
  stu = await s.client({ name: 'Stu', cookie: cookies[1] });
  assert.deepEqual(new Set((await ann.next('accounts.blocked')).ids), new Set([stu.me.id, gone.me.id]), 'the list comes by itself');
  assert.equal((await ann.request('accounts.privacy')).privacy.trade, 'friends');
  assert.equal(await refusal(whisper(stu, ann)), NO('Ann'));

  const deleted = await s.http('POST', '/api/account/delete', { name: 'Gil' }, cookies[2]);
  assert.equal(deleted.status, 200, deleted.text);
  assert.deepEqual((await ann.request('accounts.blocks')).ids, [stu.me.id]);
  await ann.request('accounts.block', { id: stu.me.id, on: false });
  assert.equal(await refusal(whisper(stu, ann)), null, 'and unblocking opens the way again');
});

test('the gate costs nothing for messages outside its table', () => {
  let hook = null;
  createGate({ k: { net: { use: fn => { hook = fn; } }, users: { get: () => null } } }, () => true);
  const ctx = { user: { id: 'u_a' } }, data = { x: 1 }, N = 1e6;
  for (let i = 0; i < 1e5; i++) hook(ctx, 'clock', data);
  const t = performance.now();
  for (let i = 0; i < N; i++) hook(ctx, 'prop.place', data);
  const each = (performance.now() - t) / N * 1e6;
  assert.ok(each < 1000, `${each.toFixed(0)} ns per message`);
});
