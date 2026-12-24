// The garage: what a cart may weigh, who owns what, what the server refuses, and the way from the plinth in the city to a seat in the yard. Owner: W14.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { CART, MSG, PROP } from '../shared/ids.js';
import { BODIES, HORNS, PAINTS, PARTS, PLAIN, ROW_LOOKS, TRAILS, firstLook, lookOf, missing, partOf, shownLook } from '../shared/defs/carts.js';
import { BAY, BOARDS, DOOR, G, ROW, SPAWN } from '../shared/site.js';
import { drawCart } from '../client/garage/models.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) { const v = fn(); if (v) return v; } return null; };
const roomOf = (s, c) => s.kernel.rooms.all().find(r => r.players.has(c.me.id));
const refused = async (promise, words) => { await assert.rejects(promise, err => { for (const w of words) assert.match(err.message, w); return true; }); };

test('six bodies, each light enough, in three materials', () => {
  assert.equal(BODIES.length, 6);
  for (const b of BODIES) {
    const d = drawCart(THREE, { ...shownLook(b.id), number: 88 });
    assert.ok(d.triangles <= 1500, `${b.id}: ${d.triangles} triangles`);
    assert.ok(Object.keys(d.body).length <= 3, b.id);
  }
});

test('a look is always whole, whatever was saved', () => {
  assert.deepEqual(lookOf(null), lookOf(PLAIN));
  const odd = lookOf({ body: 'zeppelin', paint: 'red', trim: 7, trail: 'fire', horn: null, number: 1e9 });
  assert.ok(BODIES.some(b => b.id === odd.body) && PAINTS.some(([hex]) => hex === odd.paint) && TRAILS.some(t => t.id === odd.trail) && HORNS.some(t => t.id === odd.horn));
  assert.ok(Number.isInteger(odd.number) && odd.number >= 0 && odd.number <= 99);
  for (const look of [PLAIN, firstLook('somebody'), ...ROW_LOOKS]) assert.equal(missing(look, []).length, 0, 'free to begin with');
  assert.equal(PARTS.filter(p => p.kind === 'body' && p.price === 0).length, 3);
  for (const p of PARTS) assert.ok(p.price !== null || p.earn, `${p.id} says how one gets it`);
});

test('not owned: refused with its price. Bought: once, whatever the finger does', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' }), { wallet } = s.kernel, id = ann.me.id, swan = partOf('body:swan');
    const { look, owned } = await ann.request(MSG.garage, {});
    assert.deepEqual(owned, []);
    await refused(ann.request(MSG.look, { look: { ...look, body: 'swan' } }), [new RegExp(swan.title), new RegExp(String(swan.price))]);
    await refused(ann.request(MSG.look, { look: { ...look, body: 'float' } }), [/Mile/]);
    await refused(ann.request(MSG.buy, { part: 'body:float' }), [/Mile/]);
    await refused(ann.request(MSG.buy, { part: 'body:zeppelin' }), [/does not have/]);
    const had = wallet.balance(id);
    if (had) wallet.spend(id, had, 'test', 'test:empty');
    await refused(ann.request(MSG.buy, { part: swan.id }), [new RegExp(String(swan.price)), /you have 0/]);
    assert.deepEqual((await ann.request(MSG.garage, {})).owned, [], 'nothing bought without coins');
    wallet.grant(id, 500, 'test', 'test:coins');
    const both = await Promise.all([ann.request(MSG.buy, { part: swan.id }), ann.request(MSG.buy, { part: swan.id })]);
    for (const d of both) assert.deepEqual(d.owned, [swan.id]);
    await ann.request(MSG.buy, { part: swan.id });
    assert.equal(wallet.balance(id), 500 - swan.price);
    assert.equal((await ann.request(MSG.look, { look: { ...look, body: 'swan' } })).look.body, 'swan');
  } finally { await s.stop(); }
});

test('what is earned comes from the races, and only once', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' }), { bus } = s.kernel, userId = ann.me.id, mine = async () => (await ann.request(MSG.garage, {})).owned.sort(), by = why => PARTS.filter(p => p.by === why).map(p => p.id);
    bus.emit('race:finish', { userId, track: 'change', ms: 89000, place: 1, count: 1 });
    assert.deepEqual(await mine(), [], 'alone one is always first');
    bus.emit('race:finish', { userId, track: 'mile', ms: 90000, place: 2, count: 2 });
    bus.emit('race:finish', { userId, track: 'mile', ms: 90000, place: 2, count: 2 });
    assert.deepEqual(await mine(), by('mile'));
    bus.emit('race:finish', { userId, track: 'change', ms: 59000, place: 1, count: 3 });
    assert.deepEqual(await mine(), [...by('mile'), ...by('gold'), ...by('first')].sort());
  } finally { await s.stop(); }
});

test('from the plinth into a cart in the yard, seen by a friend, and still there after a restart', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'race-garage-'));
  let s = await server({ only: ['core', 'race'], data });
  try {
    let ann = await s.client({ name: 'Ann', password: 'four wheels' });
    await ann.enter('overglass');
    const city = roomOf(s, ann), plinth = city.props.all(PROP.display)[0];
    assert.ok(plinth, 'the plinth stands in Overglass');
    city.players.get(ann.me.id).teleport(plinth.x, plinth.y, plinth.z + 2.2, 0);
    await sleep(200);
    const used = ann.request('prop.use', { id: plinth.id });
    const seat = await ann.next(MSG.seat, d => d.id, 12000), answer = await used, yard = roomOf(s, ann), cart = yard.ents.get(seat.id);
    assert.equal(yard.world.slug, 'chutes');
    assert.equal(answer.world, yard.world.id);
    assert.equal(cart.owner, ann.me.id);

    const bob = await s.client({ name: 'Bob' });
    await bob.enter('chutes');
    const { look } = await ann.request(MSG.garage, {}), next = { ...look, body: 'teacup', number: 42 };
    await ann.request(MSG.look, { look: next });
    assert.equal(cart.state.look.number, 42, 'the cart one sits in changes at once');
    await bob.next('ent.state', d => d.id === cart.id && d.patch.look?.number === 42);

    await s.stop();
    s = await server({ only: ['core', 'race'], data });
    ann = await s.client({ name: 'Ann', password: 'four wheels' });
    assert.deepEqual((await ann.request(MSG.garage, {})).look, next);
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('five carts in the row, always, and nothing stands where people arrive', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const room = roomOf(s, ann), inRow = () => room.ents.all(CART).filter(c => !c.owner && Math.abs(c.z - ROW.z) < 1 && Math.abs(c.x - ROW.x) < ROW.by * 2.5);
    assert.equal(inRow().length, ROW.count);
    const cart = inRow()[2];
    room.players.get(ann.me.id).teleport(cart.x, G, cart.z + 1.5, 0);
    await sleep(150);
    await ann.request(MSG.sit, { id: cart.id });
    room.data.raceCarts.place(cart, { x: ROW.x, y: G, z: ROW.z - 20, yaw: 0 });
    assert.ok(await until(() => inRow().length === ROW.count), 'a taken cart is replaced');
    await ann.request(MSG.leave, {});
    assert.ok(cart.gone, 'and the taken one goes when it is left');
    const free = [[SPAWN[0], SPAWN[2]], [DOOR.x, DOOR.z - 2], [BAY.x, BAY.z - 4], ...BOARDS.map(b => [b.x, b.z + 2]), ...[-2, -1, 0, 1, 2].map(i => [ROW.x + i * ROW.by, ROW.z])];
    for (const [x, z] of free) { assert.ok(room.space.fits(x, G + 0.01, z), `room at ${x}, ${z}`); assert.ok(room.space.drop({ x, y: G + 1, z, width: 0.6, height: 1.8 }, 3) < 1.05, `floor at ${x}, ${z}`); }
  } finally { await s.stop(); }
});
