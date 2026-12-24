// The seams between the five parts: definitions both sides agree on, the walk by the clock, a first talk and a first favour. Owner: L19.
import test from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { check } from '../../../shared/schema.js';
import core from '../../core/shared/index.js';
import folk from '../shared/index.js';
import { FAVOURS } from '../shared/favours.js';
import { MSG, SCHEMA } from '../shared/ids.js';
import { PEOPLE, personOf } from '../shared/people.js';
import { lasts, poseAt, stand, walk } from '../shared/walk.js';
import { server } from '../../../tools/testkit.mjs';

test('fourteen people, each with a place, a voice and at least two favours', () => {
  assert.equal(PEOPLE.length, 14);
  for (const key of ['id', 'name', 'mark']) assert.equal(new Set(PEOPLE.map(p => p[key])).size, 14, key);
  for (const p of PEOPLE) {
    assert.ok(p.voice && p.want && p.trade && p.recipe, p.id);
    for (const pal of p.pals) assert.ok(personOf(pal), `${p.id} knows ${pal}`);
    assert.ok(FAVOURS.filter(f => f.who === p.id).length >= 2, `${p.id} asks for something`);
  }
});

test('favours are complete', () => {
  assert.equal(new Set(FAVOURS.map(f => f.id)).size, FAVOURS.length);
  for (const f of FAVOURS) {
    assert.ok(personOf(f.who) && f.title && f.ask && f.hint && f.thanks && f.key && f.goal > 0, f.id);
    if (f.carry) { assert.equal(f.carry.length, f.goal, f.id); for (const to of f.carry) assert.ok(to === 'any' || (personOf(to) && to !== f.who), f.id); }
  }
});

test('definitions and schemas hold', () => {
  const reg = new Registries();
  blocks(reg); core(reg); folk(reg);
  for (const p of reg.props.where(d => d.id.startsWith('folk:'))) assert.ok(check(p.schema ?? {}, p.data ?? {}).ok, `${p.id}: the defaults fit the schema`);
  for (const name of Object.values(MSG)) assert.match(name, /^folk\./);
  for (const name of Object.keys(SCHEMA)) assert.ok(MSG[name], name);
});

test('a walk is a function of the clock', () => {
  const leg = walk([[0, 1, 0], [10, 1, 0], [10, 1, 5]], 1000, { v: 2 }), out = {};
  assert.equal(lasts(leg), 7500);
  assert.deepEqual({ ...poseAt(leg, 0, out) }, { x: 0, y: 1, z: 0, yaw: -Math.PI / 2, speed: 0, there: false });
  assert.equal(poseAt(leg, 3500, out).x, 5); assert.equal(out.speed, 2);
  assert.equal(poseAt(leg, 7000, out).z, 2); assert.equal(Math.abs(out.yaw), Math.PI);
  assert.deepEqual([poseAt(leg, 99999, out).z, out.there, out.speed], [5, true, 0]);
  assert.equal(poseAt(stand(1, 2, 3, 0.5), 5, out).yaw, 0.5);
});

test('somebody is met, asks for a favour, and a bouquet arrives', async () => {
  const s = await server({ only: ['core', 'hub', 'folk'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('overglass');
    const { kernel: k } = s, api = k.use('folk'), room = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0], me = [...room.players.values()][0], done = k.bus.next('folk:quest', 5000);
    const go = async who => { const { p } = room.state.get(`folk.p.${who}`), [x, y, z] = p.at(-1); me.teleport(x + 1, y, z); return ann.request('folk.talk', { who }); };
    await assert.rejects(ann.request('folk.talk', { who: 'nobody' }));
    const quest = { id: 'folk:test-carry', who: 'odile', title: 'Test', key: 'carry', goal: 1, coins: 0, carry: ['tam'], ask: 'a', hint: 'h', thanks: 't' }, off = k.reg.kind('quests').where(f => f.who === 'odile');
    for (const f of off) f.needs = ['no-such-module'];
    api.quest(quest);
    const scene = await go('odile'), wish = scene.options.find(o => o.kind === 'favour');
    assert.equal(wish?.id, 'favour:folk:test-carry');
    const asked = await ann.request('folk.choose', { who: 'odile', pick: wish.id });
    assert.equal((await ann.request('folk.favours')).open.length, 0, 'whoever has only listened has promised nothing');
    assert.equal(asked.options[0].id, 'promise:folk:test-carry');
    assert.ok((await ann.request('folk.choose', { who: 'odile', pick: asked.options[0].id })).end);
    assert.equal((await ann.request('folk.favours')).open[0].where.person, 'tam');
    await go('tam');
    assert.equal((await done).id, 'folk:test-carry');
    assert.equal((await ann.request('folk.favours')).open.length, 0);
    assert.ok(api.friendship(me.id, 'odile') >= 12);
  } finally { await s.stop(); }
});
