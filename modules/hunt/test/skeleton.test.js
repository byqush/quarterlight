// The seams between the parts: who found what, the gift, private rounds, and that nothing tells an answer. Owner: L13.
import test from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { check } from '../../../shared/schema.js';
import core from '../../core/shared/index.js';
import hunt from '../shared/index.js';
import { MSG, SLUG } from '../shared/ids.js';
import { server } from '../../../tools/testkit.mjs';

test('definitions hold', () => {
  const reg = new Registries();
  blocks(reg); core(reg); hunt(reg);
  for (const p of reg.props.where(d => d.id.startsWith('hunt:'))) assert.ok(check(p.schema ?? {}, p.data ?? {}).ok || !p.schema, `${p.id}: the defaults fit the schema`);
  for (const b of reg.blocks.where(d => d.id.startsWith('hunt:'))) assert.ok(b.num >= 850 && b.num <= 899, b.id);
  for (const name of Object.values(MSG)) assert.match(name, /^hunt\./);
});

test('finding, earning, giving and the end, each once and in no other way', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' }), api = s.kernel.use('hunt'), heard = [];
    for (const e of ['hunt:clue', 'hunt:quarter', 'hunt:given', 'hunt:finale']) s.kernel.bus.on(e, p => heard.push([e, p]));
    const [a, b] = ['Ann', 'Bob'].map(n => s.kernel.users.byName(n).id);
    assert.equal((await ann.request(MSG.page, {})).started, false);
    assert.equal(api.clue(a, 'first'), true); assert.equal(api.clue(a, 'first'), false);
    assert.equal((await ann.next(MSG.news)).first, true);
    assert.equal((await ann.request(MSG.page, {})).started, true);
    assert.deepEqual(api.quarters(a), []);
    assert.equal(api.gift(b, { id: 'baker', name: 'The baker' }, 'Eat something.'), true);
    assert.equal(api.gift(b, { id: 'baker', name: 'The baker' }), false);
    assert.deepEqual(api.quarters(b), ['fourth']);
    assert.equal(api.leaders(5)[0].name, 'Bob');
    assert.equal(heard.filter(([e]) => e === 'hunt:clue').length, 1);
    assert.deepEqual(heard.find(([e]) => e === 'hunt:quarter')[1], { userId: b, quarter: 'fourth', first: true });
    const page = await bob.request(MSG.page, {});
    assert.equal(page.quarters[0].from.name, 'The baker'); assert.equal(page.holds, true);
  } finally { await s.stop(); }
});

test('what the journal leads to is named like a place, not like an order', async () => {
  const s = await server({ only: ['core', 'hunt', 'race', 'build'] });
  try {
    const ann = await s.client({ name: 'Ann' }), a = s.kernel.users.byName('Ann').id, api = s.kernel.use('hunt'), labels = [];
    const add = q => s.kernel.db.run('INSERT INTO hunt_quarters (user_id, quarter, at, place) VALUES (?, ?, 1, 1)', a, q);
    const look = async () => { const { next } = await ann.request(MSG.page, {}); assert.ok(next.text); if (next.go) labels.push(next.go.label); };
    await look(); api.clue(a, 'first'); await look();
    await ann.enter(SLUG.shop); await look();
    add('memory'); await look(); add('craft'); await look();
    s.kernel.bus.emit('race:mile', { userId: a, ms: 1, place: 1, helped: true, stops: 1 }); await look();
    add('nerve'); await look(); add('fourth'); await look();
    assert.ok(labels.length >= 6, labels.join());
    for (const l of labels) assert.doesNotMatch(l, /^(To|Take|Go|Show)\b/, l);
  } finally { await s.stop(); }
});

test('nothing under server/ is served, and the worlds of the Hunt stand', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    for (const f of ['index.js', 'traces.js', 'memory.js', 'nerve.js', 'craft.js', 'finale.js']) assert.ok((await fetch(`${s.url}/modules/hunt/server/${f}`)).status >= 400, f);
    for (const slug of Object.values(SLUG)) assert.ok(s.kernel.worlds.bySlug(slug), slug);
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(SLUG.shop);
  } finally { await s.stop(); }
});
