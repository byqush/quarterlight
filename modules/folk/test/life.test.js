// What small life needs from the server: the grain box, the ways of the passers-by, and four things for builders that leave nothing behind. Owner: W19.4.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../../../shared/schema.js';
import { CROWD, FLOCK, PROPS, REACH, STREET, SWARM, WAYS } from '../shared/defs/life.js';
import { HOUSE, PROP } from '../shared/ids.js';
import { doorsOf, pairs } from '../server/life.js';
import { LINES } from '../server/lines/index.js';
import { server, sleep } from '../../../tools/testkit.mjs';

let s, k, ann, bob, city;
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const player = c => k.rooms.playerOf(c.me.id);
async function until(fn, what, ms = 25000) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) assert.fail(`waited in vain for ${what}`); await sleep(50); } }

before(async () => {
  s = await server({ only: ['core', 'hub', 'folk'] });
  k = s.kernel;
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  city = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0];
});
after(() => s?.stop());

test('the settings of every prop fit their schema at both ends, and nonsense does not', () => {
  const ends = { [PROP.pigeons]: { count: FLOCK, reach: REACH }, [PROP.moths]: { count: SWARM }, [PROP.passers]: { count: CROWD, length: STREET }, [PROP.cat]: { reach: REACH } };
  for (const def of PROPS) {
    assert.ok(check(def.schema, def.data).ok, def.id);
    for (const [key, [least, most]] of Object.entries(ends[def.id] ?? {})) {
      for (const v of [least, most]) assert.ok(check(def.schema, { ...def.data, [key]: v }).ok, `${def.id} ${key} ${v}`);
      for (const v of [least - 1, most + 1, 'many', null, Infinity]) assert.equal(check(def.schema, { ...def.data, [key]: v }).ok, false, `${def.id} ${key} ${v}`);
    }
    for (const field of def.fields ?? []) assert.ok(field.key in def.data, `${def.id} ${field.key}`);
  }
});

test('grain box, pigeons and two cats stand in the city and belong to the house', () => {
  const of = type => city.props.all(type);
  assert.deepEqual([of(PROP.grain).length, of(PROP.pigeons).length, of(PROP.cat).length], [1, 1, 2]);
  for (const type of [PROP.grain, PROP.pigeons, PROP.cat]) for (const p of of(type)) assert.equal(p.by, HOUSE);
  const [box] = of(PROP.grain), [flock] = of(PROP.pigeons);
  assert.ok(Math.hypot(box.x - flock.x, box.z - flock.z) < 6, 'the birds live beside their box');
});

test('the crack Juno tells about lies before her feet, on slabs, and can be read by whoever stands there', () => {
  const [crack, ...more] = city.props.all(PROP.crack), juno = city.world.marks['folk-flower-seller'][0], yaw = juno.data.yaw;
  assert.ok(crack && !more.length && crack.by === HOUSE);
  const x = crack.x - juno.x, z = crack.z - juno.z, out = x * Math.sin(yaw) + z * Math.cos(yaw);
  assert.ok(out > 0.9 && out < 2 && Math.hypot(x, z) < 2, 'in front of her, within two metres');
  assert.equal(crack.yaw, yaw, 'its near end points to the visitor');
  const under = city.voxels.get(Math.floor(crack.x), Math.round(crack.y) - 1, Math.floor(crack.z)), here = city.voxels.get(Math.floor(crack.x), Math.round(crack.y), Math.floor(crack.z));
  assert.ok(under && !here, 'on the ground, and nothing stands on it');
  assert.ok(LINES.juno.greet[1].includes('NOT YET'), 'her sentence and the strip say the same');
});

test('a handful is seen by everybody, thrown often it is told seldom and never refused', async () => {
  const [box] = city.props.all(PROP.grain), go = c => player(c).teleport(box.x + Math.sin(box.yaw) * 1.5, box.y, box.z + Math.cos(box.yaw) * 1.5);
  go(ann);
  await sleep(50);
  const seen = bob.next('prop.update', m => m.id === box.id), used = [], off = k.bus.on('prop:use', e => used.push(e.prop.type));
  await ann.request('prop.use', { id: box.id });
  await seen;
  const first = city.props.get(box.id).data.thrown;
  assert.ok(Math.abs(first - k.now()) < 2000);
  for (let i = 0; i < 5; i++) await ann.request('prop.use', { id: box.id });
  assert.equal(city.props.get(box.id).data.thrown, first, 'one message is enough for a second and a half');
  assert.equal(used.length, 6, 'every handful counts');
  off?.();
  await assert.rejects(bob.request('prop.use', { id: box.id }), 'not from the other end of the city');
});

test('passers-by walk from door to door, on ways that lie on the ground', async () => {
  const { doors, ways } = await until(() => { const w = city.state.get(WAYS); return w?.ways.length >= 5 && w; }, 'ways');
  assert.ok(doors.length >= 10);
  for (const [i, a] of doors.entries()) for (const b of doors.slice(i + 1)) assert.ok(flat(a, b) >= 9);
  for (const { p } of ways) {
    for (const end of [p[0], p.at(-1)]) assert.ok(doors.some(d => flat(d, end) < 1.7), 'a way begins and ends at a door');
    assert.ok(flat(p[0], p.at(-1)) >= 22);
    for (const [x, y, z] of p) assert.ok([x, y, z].every(Number.isFinite));
  }
  assert.ok(JSON.stringify({ doors, ways }).length < 8000, 'small enough to be told to everybody who arrives');
});

test('doors that are neighbours or worlds apart are no pair', () => {
  const doors = [[0, 0, 0, 0], [10, 0, 0, 0], [40, 0, 0, 0], [400, 0, 0, 0]], found = pairs(doors);
  assert.ok(found.length > 0);
  for (const [a, b] of found) assert.ok(flat(a, b) >= 24 && flat(a, b) <= 74);
  assert.deepEqual(pairs([[0, 0, 0, 0]]), []);
  assert.deepEqual(doorsOf({ voxels: { size: [64, 64, 64] }, props: { all: () => [] } }), [], 'a city without doors has no passers-by');
});

test('all of it can be placed, changed and taken away in a world of one\'s own, and nothing stays behind', async () => {
  const world = await k.worlds.create({ name: 'Yard', template: 'core:void', ownerId: ann.me.id, visibility: 'private' });
  await ann.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0], me = player(ann), was = room.props.all().length;
  const change = { [PROP.pigeons]: { count: 20, reach: 9 }, [PROP.cat]: { coat: 'cream', cushion: '#ff7a3d' }, [PROP.moths]: { count: 12, color: '#ff7a3d' }, [PROP.passers]: { count: 8, length: 40 } };
  for (const [type, data] of Object.entries(change)) {
    const { prop } = await ann.request('prop.place', { type, x: me.x + 2, y: me.y, z: me.z + 2 }), id = prop?.id ?? room.props.all(type)[0].id;
    await ann.request('prop.update', { id, patch: { data } });
    for (const [key, v] of Object.entries(data)) assert.equal(room.props.get(id).data[key], v, `${type} ${key}`);
    await assert.rejects(ann.request('prop.update', { id, patch: { data: { ...data, count: 9999, coat: 'plaid' } } }), type);
    await ann.request('prop.remove', { ids: [id] });
    assert.equal(room.props.get(id), null, type);
  }
  assert.equal(room.props.all().length, was);
  assert.deepEqual(Object.keys(room.state.all()).filter(key => key.startsWith('folk.')), []);
});
