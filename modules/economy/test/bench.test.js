// W11.3: the workbench is honest, loose parts are found once, and toys work where they can.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { server, sleep } from '../../../tools/testkit.mjs';
import { TMP } from '../../../tools/lib-args.mjs';
import { ARTIFACTS } from '../shared/artifacts.js';
import { MATERIALS, TOYS } from '../shared/goods.js';
import { BENCH, RECIPES, fewestToSave, recipeOf, saved, timesPossible } from '../shared/recipes.js';
import { LOOT, choose, walk } from '../server/parts.js';
import { stallAt } from '../server/places.js';
import { rng } from '../../../shared/rng.js';
import { chrysanthemumStars, climb, lanternAt, rocketStars } from '../client/toys.js';

// ── what everybody sees ───────────────────────────────────────────────────
test('an effect is the same for everybody who knows its seed and the time', () => {
  const kinds = new Set();
  for (let seed = 1; seed < 80; seed++) {
    const one = rocketStars(seed);
    kinds.add(one.kind);
    assert.deepEqual(one, rocketStars(seed));
    for (const star of [...one.stars, ...chrysanthemumStars(seed).stars]) assert.ok(star.move.every(Number.isFinite) && star.life > 0 && star.life < 6);
    assert.ok(Math.max(...one.stars.map(x => x.delay + x.life)) < 3.4, `${one.kind} burns longer than the server keeps it`);
  }
  assert.equal(kinds.size, 5, 'every kind of rocket turns up');
  assert.equal(climb(0), 0);
  assert.equal(climb(1), 1);
  const lantern = { at: [10, 40, 10], drift: [6, -4], seed: 1234 };
  assert.deepEqual(lanternAt(lantern, 0, 72), [10, 40, 10]);
  for (let t = 1, low = 40; t <= 72; t++) { const [, y] = lanternAt(lantern, t, 72); assert.ok(y > low); low = y; }
  assert.ok(lanternAt(lantern, 30, 72)[1] > 60, 'after half a minute it is high up, also for somebody who has only just come');
  assert.ok(Math.abs(lanternAt(lantern, 72, 72)[1] - 104) < 0.5);
});

// ── recipes on paper ──────────────────────────────────────────────────────
const ITEMS = new Map([...MATERIALS, ...TOYS, ...ARTIFACTS].map(d => [d.id, d]));

test('every toy, better parts and every artifact that is made have a recipe of things that exist', () => {
  for (const r of RECIPES) for (const { item, qty } of [r.makes, ...r.from]) { assert.ok(ITEMS.has(item), `${r.id}: ${item}`); assert.ok(Number.isInteger(qty) && qty > 0); }
  for (const t of TOYS) assert.ok(recipeOf(t.id), t.id);
  for (const a of ARTIFACTS) assert.equal(!!recipeOf(a.id), a.data.from === 'made', a.id);
  assert.equal(new Set(RECIPES.map(r => r.makes.item)).size, RECIPES.length, 'one recipe for one thing');
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
  assert.ok(RECIPES.length >= 18);
});

/** What a thing is worth in work: the parts it is made of, down to those nobody can make. Fails when a recipe needs what it makes. */
function worth(item, above = []) {
  assert.ok(!above.includes(item), `${item} is made of itself: ${[...above, item].join(' > ')}`);
  const r = recipeOf(item);
  return r ? r.from.reduce((sum, p) => sum + p.qty * worth(p.item, [...above, item]), 0) / r.makes.qty : ITEMS.get(item).price;
}

test('no chain of making and taking apart ends with more than it began with', () => {
  // Give everything its worth in work. If making never adds worth and taking apart always loses some, then no order of steps can gain anything.
  for (const r of RECIPES) {
    const into = r.from.reduce((sum, p) => sum + p.qty * worth(p.item), 0), out = r.makes.qty * worth(r.makes.item);
    assert.ok(out <= into + 1e-9, `${r.id} makes worth out of nothing`);
  }
  for (const toy of TOYS) for (let n = 1; n <= 200; n++) {
    const back = saved(toy.id, n), value = back.reduce((sum, p) => sum + p.qty * worth(p.item), 0);
    assert.ok(value <= n * worth(toy.id) / 2 + 1e-9, `${n} ${toy.id} give back too much`);
    assert.equal(back.length > 0, n >= fewestToSave(toy.id), `${n} ${toy.id}`);
  }
  // And the same by trying: long random walks from a full bag.
  const r = rng(7), sum = bag => [...bag].reduce((s, [item, n]) => s + n * worth(item), 0);
  for (let round = 0; round < 40; round++) {
    const bag = new Map([...MATERIALS, ...TOYS].map(d => [d.id, r.int(0, 60)])), start = new Map(bag), full = sum(bag), count = id => bag.get(id) ?? 0;
    let undone = 0;
    for (let step = 0; step < 400; step++) {
      const one = r.pick(RECIPES);
      if (r.chance(0.5)) {
        const times = timesPossible(one, count);
        if (times < 1) continue;
        for (const p of one.from) bag.set(p.item, count(p.item) - p.qty * times);
        bag.set(one.makes.item, count(one.makes.item) + one.makes.qty * times);
      } else if (one.group === 'toys' && count(one.makes.item)) {
        const n = r.int(1, count(one.makes.item)), back = saved(one.makes.item, n);
        if (!back.length) continue;
        bag.set(one.makes.item, count(one.makes.item) - n);
        for (const p of back) bag.set(p.item, count(p.item) + p.qty);
        undone++;
      }
      assert.ok([...bag.values()].every(n => n >= 0));
    }
    assert.ok(sum(bag) <= full + 1e-6);
    const more = [...bag].some(([id, n]) => n > (start.get(id) ?? 0)), less = [...start].some(([id, n]) => count(id) < n);
    if (more || undone) assert.ok(less, 'something came from nothing');
  }
});

test('making a toy costs less than buying it, and only toys can be taken apart', () => {
  for (const toy of TOYS) { const r = recipeOf(toy.id), cost = r.from.reduce((sum, p) => sum + p.qty * ITEMS.get(p.item).price, 0); assert.ok(cost < toy.price * r.makes.qty, `${toy.id}: ${cost}`); }
  assert.equal(saved('economy:relay', 5), null);
  assert.equal(saved('economy:second-dawn', 1), null);
  assert.equal(saved('economy:nothing', 1), null);
});

// ── walking on paper ──────────────────────────────────────────────────────
test('parts lie where one can walk to, under the open sky, away from the spawn', () => {
  const size = [96, 32, 96], solid = new Uint8Array(1024), liquid = new Uint8Array(1024), cells = new Set();
  solid[1] = 1; liquid[2] = 1;
  const water = (x, z) => x >= 60 && x < 63, key = (x, y, z) => `${x},${y},${z}`;
  const get = (x, y, z) => (y < 4 ? (water(x, z) ? (y < 2 ? 1 : 2) : 1) : cells.has(key(x, y, z)) ? 1 : 0);
  const v = { size, info: { solid, liquid }, get, solid: (x, y, z) => solid[get(x, y, z)] === 1, top(x, z) { for (let y = 31; y >= 0; y--) if (solid[get(x, y, z)]) return y + 1; return 0; } };
  for (let x = 10; x < 30; x++) for (let z = 10; z < 30; z++) cells.add(key(x, 9, z));          // a roof
  const steps = walk(v, [40.5, 4, 40.5], { nodes: 20000, slice: 500 });
  let out, slices = 0;
  do { out = steps.next(); slices++; } while (!out.done);
  assert.ok(slices > 5, 'the work is spread over several ticks');
  assert.ok(out.value.every(([x]) => x < 60), 'nobody swims for it');
  for (let n = 0; n < 60; n++) {
    const got = choose(v, out.value, [40, 4, 40], 3, rng(n));
    assert.ok(got.length >= 1);
    for (const [x, y, z] of got) { assert.equal(y, 4); assert.ok(!(x >= 10 && x < 30 && z >= 10 && z < 30), 'not under a roof'); assert.ok(Math.hypot(x - 40, z - 40) >= 26); }
  }
});

// ── with the real server ──────────────────────────────────────────────────
const DATA = path.join(TMP, 'W11.3', `test-${process.pid}`), PASS = 'lanterns at noon';
let s, k, eco, ann, bob, world;
const count = (c, item) => k.inventory.count(c.me.id, `economy:${item}`);
const put = (c, item, qty = 1) => eco.give(c.me.id, `economy:${item}`, qty);
const stackOf = (c, item) => k.inventory.list(c.me.id).find(x => x.item === `economy:${item}`);
const bagOf = c => JSON.stringify(k.inventory.list(c.me.id).map(x => [x.item, x.qty, x.meta]).sort());
const roomOf = c => k.rooms.ofUser(c.me.id), body = c => k.rooms.playerOf(c.me.id);
const place = (c, x, y, z, yaw = 0) => body(c).teleport(x, y, z, yaw);

async function begin() {
  s = await server({ only: ['core', 'economy'], data: DATA });
  k = s.kernel; eco = k.use('economy');
  ann = await s.client({ name: 'Ann', password: PASS });
  bob = await s.client({ name: 'Bob', password: PASS });
}
before(async () => { fs.rmSync(DATA, { recursive: true, force: true }); await begin(); });
after(async () => { await s?.stop(); fs.rmSync(DATA, { recursive: true, force: true }); });

function toBench(c) { const p = stallAt(roomOf(c), 'bench'); place(c, p.x + Math.sin(p.yaw) * 1.6, p.y, p.z + Math.cos(p.yaw) * 1.6); }

test('the bench stands in the market and makes things out of parts', async () => {
  for (const c of [ann, bob]) await c.enter('overglass');
  const benches = roomOf(ann).props.all(BENCH);
  assert.equal(benches.length, 1);
  toBench(ann);
  put(ann, 'copper-wire', 7); put(ann, 'marquee-bulb', 3);
  const { made, left } = await ann.request('economy.make', { recipe: 'sparkler', times: 3 });
  assert.deepEqual([made.item, made.qty], ['economy:sparkler', 9]);
  assert.deepEqual([count(ann, 'sparkler'), count(ann, 'copper-wire'), count(ann, 'marquee-bulb')], [9, 1, 0]);
  assert.equal(left['economy:second-dawn'], 1);
  const opened = await ann.request('prop.use', { id: benches[0].id });
  assert.equal(opened.left['economy:twice-struck-coin'], 50);
});

test('a craft that fails has taken nothing', async () => {
  toBench(ann);
  put(ann, 'velvet', 1);
  const before = bagOf(ann);
  await assert.rejects(ann.request('economy.make', { recipe: 'popper' }), /1 more: Spring/);
  await assert.rejects(ann.request('economy.make', { recipe: 'pocket-horn', times: 20 }), /more/);
  await assert.rejects(ann.request('economy.make', { recipe: 'gold' }), /does not know/);
  await assert.rejects(ann.request('economy.make', { recipe: 'popper', times: 21 }));
  put(ann, 'copper-wire', 1);
  const rich = bagOf(ann), p = body(ann);
  place(ann, p.x + 12, p.y, p.z);
  await assert.rejects(ann.request('economy.make', { recipe: 'spring' }), /too far/);
  await assert.rejects(ann.request('economy.undo', { stack: stackOf(ann, 'sparkler').id, qty: 3 }), /too far/);
  assert.equal(bagOf(ann), rich);
  assert.notEqual(rich, before);
});

test('an artifact: numbered, one at a time, and the edition ends without taking parts', async () => {
  toBench(bob);
  const parts = recipeOf('economy:twice-struck-coin').from;
  const fill = () => { for (const p of parts) eco.give(bob.me.id, p.item, p.qty * 2); };
  fill();
  await assert.rejects(bob.request('economy.make', { recipe: 'twice-struck-coin', times: 2 }), /one at a time/);
  const { made, left } = await bob.request('economy.make', { recipe: 'twice-struck-coin' });
  assert.deepEqual(made.meta, { no: 1, of: 50 });
  assert.equal(left['economy:twice-struck-coin'], 49);
  assert.equal(eco.history('economy:twice-struck-coin', 1)[0].how, 'made at a workbench');
  while (eco.left('economy:twice-struck-coin') > 0) put(ann, 'twice-struck-coin');
  const before = bagOf(bob);
  await assert.rejects(bob.request('economy.make', { recipe: 'twice-struck-coin' }), /no more/);
  assert.equal(bagOf(bob), before);
});

test('The Second Dawn takes the coin with the latest number, and there is only one', async () => {
  const need = recipeOf('economy:second-dawn').from;
  for (const c of [ann, bob]) { toBench(c); for (const p of need) if (p.item !== 'economy:twice-struck-coin') eco.give(c.me.id, p.item, p.qty); }
  const mine = k.inventory.list(ann.me.id).filter(x => x.item === 'economy:twice-struck-coin').map(x => x.meta.no), latest = Math.max(...mine);
  const { made } = await ann.request('economy.make', { recipe: 'second-dawn' });
  assert.deepEqual(made.meta, { no: 1, of: 1 });
  assert.ok(!k.inventory.list(ann.me.id).some(x => x.item === 'economy:twice-struck-coin' && x.meta.no === latest));
  assert.equal(count(ann, 'twice-struck-coin'), mine.length - 1);
  assert.match(eco.history('economy:twice-struck-coin', latest)[0].how, /Second Dawn/);
  const before = bagOf(bob);
  await assert.rejects(bob.request('economy.make', { recipe: 'second-dawn' }), /only ever one/);
  assert.equal(bagOf(bob), before);
});

test('taking a toy apart gives back less than went in', async () => {
  toBench(ann);
  const wire = count(ann, 'copper-wire'), stack = stackOf(ann, 'sparkler');
  await assert.rejects(ann.request('economy.undo', { stack: stack.id, qty: 1 }), /Take 3 apart/);
  await assert.rejects(ann.request('economy.undo', { stack: stack.id, qty: 200 }), /that many/);
  await assert.rejects(bob.request('economy.undo', { stack: stack.id, qty: 3 }), /do not have/);
  assert.equal(count(ann, 'sparkler'), 9);
  assert.deepEqual((await ann.request('economy.undo', { stack: stack.id, qty: 6 })).back, [{ item: 'economy:copper-wire', qty: 2 }, { item: 'economy:marquee-bulb', qty: 1 }]);
  assert.deepEqual([count(ann, 'sparkler'), count(ann, 'copper-wire')], [3, wire + 2]);
  await assert.rejects(ann.request('economy.undo', { stack: stackOf(ann, 'copper-wire').id, qty: 1 }), /cannot be taken apart/);
});

// ── loose parts ───────────────────────────────────────────────────────────
/** The saved round of a world, as the module wrote it; null when there is none. */
const roundIn = id => JSON.parse(k.db.get("SELECT value FROM kv WHERE module = 'economy' AND scope = ? AND key = 'parts'", `world:${id}`)?.value ?? 'null');
const spotsOf = async (c, where) => { c.clear?.(); await c.enter(where); return (await c.next('economy.spots', null, 15000)).spots; };

test('Overglass hides ten parts; each person takes each of them once, from close by', async () => {
  const cat = await s.client({ name: 'Cat' }), spots = await spotsOf(cat, 'overglass');
  assert.equal(spots.length, 10);
  const items = new Set(LOOT.map(([id]) => `economy:${id}`)), v = roomOf(cat).voxels, home = roomOf(cat).world.spawn;
  for (const a of spots) {
    assert.ok(items.has(a.item));
    assert.ok(v.solid(a.x, a.y - 0.3, a.z), 'on the ground');
    assert.equal(v.raycast([a.x, a.y + 0.5, a.z], [0, 1, 0], 300), null, 'open sky');
    assert.ok(Math.hypot(a.x - home[0], a.z - home[2]) > 6);
  }
  const one = spots[0];
  place(cat, one.x + 6, one.y, one.z);
  await assert.rejects(cat.request('economy.pick', { spot: one.spot }), /close enough/);
  place(cat, one.x + 1, one.y, one.z);
  assert.equal((await cat.request('economy.pick', { spot: one.spot })).left, 9);
  assert.equal(k.inventory.count(cat.me.id, one.item), 1);
  assert.equal((await ann.next('economy.picked')).by, cat.me.id);
  await assert.rejects(cat.request('economy.pick', { spot: one.spot }), /already/);
  await assert.rejects(cat.request('economy.pick', { spot: 40 }), /nothing here/);
  place(bob, one.x, one.y, one.z + 1);
  const had = k.inventory.count(bob.me.id, one.item);
  await bob.request('economy.pick', { spot: one.spot });
  assert.equal(k.inventory.count(bob.me.id, one.item), had + 1);
  const away = await k.worlds.create({ name: 'Elsewhere', template: 'core:studio', ownerId: cat.me.id });
  await cat.enter(away.id);
  const rest = await spotsOf(cat, 'overglass');
  assert.equal(rest.length, 9);
  assert.equal(rest.some(x => x.spot === one.spot), false);
});

test('a world of a player hides one part, not from its owner, and none while it is private', async () => {
  world = await k.worlds.create({ name: 'Quiet Meadow', template: 'core:meadow', ownerId: ann.me.id, visibility: 'unlisted' });
  await ann.enter(world.id);
  const [spot, ...rest] = await spotsOf(bob, world.id);
  assert.equal(rest.length, 0);
  place(bob, spot.x, spot.y, spot.z); place(ann, spot.x, spot.y, spot.z);
  await assert.rejects(ann.request('economy.pick', { spot: spot.spot }), /nothing here/);
  assert.equal(ann.all?.('economy.spots')?.some(d => d.spots?.length === 1) ?? false, false);
  await bob.request('economy.pick', { spot: spot.spot });
  const secret = await k.worlds.create({ name: 'Secret', template: 'core:meadow', ownerId: ann.me.id });
  await ann.enter(secret.id);
  await sleep(1500);                             // longer than the walk over a meadow takes
  assert.equal(roundIn(secret.id), null);
  assert.equal(roundIn(world.id).list.length, 1);
});

test('somebody builds over a part: it lies on top', async () => {
  const dan = await s.client({ name: 'Dan' }), [spot] = await spotsOf(dan, world.id), room = roomOf(dan), n = room.voxels.get(spot.x, spot.y - 0.5, spot.z);
  room.edit([0, 1, 2].flatMap(up => [Math.floor(spot.x), Math.floor(spot.y + 0.01) + up, Math.floor(spot.z), n]));
  const eve = await s.client({ name: 'Eve' }), [higher] = await spotsOf(eve, world.id);
  assert.ok(higher.y >= spot.y + 2, `${higher.y}`);
  assert.equal((await dan.next('economy.spots')).spots[0].y, higher.y);
});

// ── toys ──────────────────────────────────────────────────────────────────
test('toys: places come from the server, a roof is refused and costs nothing, latecomers hear of a lantern', async () => {
  await ann.enter('overglass'); await bob.enter('overglass');
  const room = roomOf(ann), [x, y, z] = room.world.spawn;
  place(ann, x, y, z);
  put(ann, 'rocket', 2); put(ann, 'sky-lantern', 2); put(ann, 'pocket-horn');
  await ann.request('economy.use', { stack: stackOf(ann, 'rocket').id });
  const seen = await bob.next('economy.used', d => d.item === 'economy:rocket'), { at, to, rise, fuse, seed } = seen.data;
  assert.ok(to[1] - at[1] >= 10 && rise > 300 && fuse > 0 && Number.isInteger(seed) && seen.ms > fuse + rise);
  assert.ok(Math.hypot(at[0] - x, at[2] - z) < 3);
  await ann.request('economy.use', { stack: stackOf(ann, 'sky-lantern').id });
  const late = await s.client({ name: 'Late' });
  await late.enter('overglass');
  assert.ok((await late.next('economy.going')).list.some(u => u.item === 'economy:sky-lantern' && u.data.at));

  const stall = stallAt(room, 'bench');
  place(ann, stall.x, stall.y, stall.z + 0.2);
  const rockets = count(ann, 'rocket');
  await sleep(1300);
  await assert.rejects(ann.request('economy.use', { stack: stackOf(ann, 'rocket').id }), /roof/);
  assert.equal(count(ann, 'rocket'), rockets);
  await ann.request('economy.use', { stack: stackOf(ann, 'pocket-horn').id });
  assert.equal(count(ann, 'pocket-horn'), 1);
});

test('what was found stays found after a restart, and the parts lie where they lay', async () => {
  const before = roundIn(world.id), had = count(bob, 'sparkler');
  await s.stop();
  await begin();
  await ann.enter(world.id);
  assert.deepEqual(await spotsOf(bob, world.id), []);
  assert.deepEqual(roundIn(world.id).list.map(p => [p.spot, p.item, p.x, p.z]), before.list.map(p => [p.spot, p.item, p.x, p.z]));
  const [spot] = before.list;
  place(bob, spot.x, body(bob).y, spot.z);
  await assert.rejects(bob.request('economy.pick', { spot: spot.spot }), /already|close/);
  assert.equal(count(bob, 'sparkler'), had);
});
