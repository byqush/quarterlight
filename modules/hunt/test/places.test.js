// The two places the Hunt ends in: the hall of the Repair Shop, where nothing may stand in a way or look like a part of the riddle, and the world that comes out of
// the last cabinet, which belongs to whoever answered, down to the last thing in it. Owner: L13.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Space } from '../../../shared/physics.js';
import { server } from '../../../tools/testkit.mjs';
import { sunAt } from '../../../client/kernel/engine-env.js';
import { FLOOR, ROOMS, X0 } from '../shared/defs/memory.js';
import { PROP, SLUG } from '../shared/ids.js';
import { GREAT, THING } from '../shared/defs/traces.js';
import { THINGS } from '../server/memory/answers.js';
import { LAST } from '../server/traces/book.js';
import { ahead } from '../server/finale/world.js';

const TEMPLATE = 'hunt:answer';

/** Every place of a grid that somebody 0.9 wide reaches from the arrival without jumping. */
function reached(room, [sx, y, sz], step = 0.25, wide = 0.9) {
  const space = new Space(room.voxels, room.colliders), seen = new Set(['0 0']), todo = [[0, 0]];
  for (let n = 0; n < todo.length && n < 60000; n++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const i = todo[n][0] + a, k = todo[n][1] + b, key = `${i} ${k}`;
    if (seen.has(key) || Math.abs(i * step) > 14 || Math.abs(k * step) > 16) continue;
    if (space.fits(sx + i * step, y + 0.05, sz + k * step, wide)) { seen.add(key); todo.push([i, k]); }
  }
  return (x, z, near = 0.6) => todo.some(([i, k]) => Math.hypot(sx + i * step - x, sz + k * step - z) < near);
}

test('in the hall one walks from the door to every memory, the shutter, the small door and the seat, with room on both sides', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter(SLUG.shop);
    const { room } = s.kernel.rooms.playerOf(s.kernel.users.byName('Ann').id), can = reached(room, room.world.spawn);
    const ways = { pier: [X0 + 53.6, 64.5], launderette: [X0 + 56.5, 62.6], hall: [X0 + 71.5, 62.6], van: [X0 + 74.4, 64.5], shutter: [X0 + 64, 63.2], 'small door': [X0 + 58, 79], 'way out': [X0 + 69.4, 77.6], 'both ends of the bench, west': [X0 + 60, 69.6], 'and east': [X0 + 68, 69.6], window: [X0 + 64, 78.8] };
    for (const [name, [x, z]] of Object.entries(ways)) assert.ok(can(x, z), `${name} cannot be reached`);
    for (const r of ROOMS) assert.ok(ways[r.id], `${r.id} is one of the four`);
  } finally { await s.stop(); }
});

test('the hall holds nothing that looks like a part of the riddle, and nothing new asks for the hand without a purpose', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const room = await s.kernel.rooms.open(s.kernel.worlds.bySlug(SLUG.shop).id), hall = room.props.all().filter(p => p.x > X0 + 52.5 && p.x < X0 + 75.5 && p.z > 61.5 && p.z < 81);
    assert.ok(hall.length > 40);
    const riddle = new Set(['hunt:clock', 'hunt:cups', 'hunt:seat', 'hunt:lamp', 'hunt:left-quarter', ...Object.values(THINGS).map(t => t.type)]);
    for (const p of hall) {
      assert.ok(!riddle.has(p.type), `${p.type} belongs to the riddle`);
      assert.ok(!p.data?.coin, 'no coin on a cabinet here');
    }
    const { props } = s.kernel.reg, used = [...new Set(hall.filter(p => props.get(p.type).use).map(p => p.type))].sort();
    assert.deepEqual(used, ['core:portal', 'hunt:shutter', 'hunt:small-door', 'hunt:window-seat'].filter(t => props.get(t).use));
    for (const { data } of hall.filter(p => p.type === PROP.label)) assert.ok(data.text.split(' ').length <= 8, data.text);
  } finally { await s.stop(); }
});

test('the sun stands in the open pane of her coin, seen from the arrival and from the bench', async () => {
  const s = await server({ only: ['core', 'hunt', 'worlds'] });
  try {
    const world = await s.kernel.worlds.create({ name: 'A lighthouse', template: TEMPLATE, ownerId: (await owner(s)).id }), room = await s.kernel.rooms.open(world.id), dir = [0, 0, 0];
    sunAt(world.env.time, dir);
    const [sx, sy, sz, yaw] = world.spawn, flat = Math.hypot(dir[0], dir[2]);
    assert.ok((-Math.sin(yaw) * dir[0] - Math.cos(yaw) * dir[2]) / flat > 0.9995, 'one arrives looking at the sun');
    const [coin] = room.props.all(THING.coin), [bench] = room.props.all('core:bench'), R = GREAT.r, pane = [0.225 * R, GREAT.lift + R - 0.2 * R];
    // the eye follows behind the body: 4.2 metres and a head higher
    for (const [who, x, y, z] of [['arrival', sx + dir[0] / flat * -4.2, sy + 2.3, sz + dir[2] / flat * -4.2], ['bench', bench.x + dir[0] / flat * -3, bench.y + 1.8, bench.z + dir[2] / flat * -3]]) {
      const far = ((coin.x - x) * dir[0] + (coin.z - z) * dir[2]) / flat, across = (x + dir[0] / flat * far - coin.x) * Math.cos(coin.yaw) - (z + dir[2] / flat * far - coin.z) * Math.sin(coin.yaw), up = y + dir[1] / flat * far - coin.y;
      assert.ok(Math.abs(across - pane[0]) < 0.18 * R, `${who}: ${across.toFixed(2)} across`);
      assert.ok(Math.abs(up - pane[1]) < 0.19 * R + 0.3, `${who}: ${up.toFixed(2)} up`);
    }
    const [slot] = room.props.all('worlds:slot');
    assert.ok(slot, 'the marquee of the world finds a place by itself');
    for (const t of [THING.coin, THING.names, THING.asked, THING.stone]) { const [p] = room.props.all(t), a = Math.atan2(p.x - sx, p.z - sz) - Math.atan2(slot.x - sx, slot.z - sz); assert.ok(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.15, `it does not hide ${t}`); }
    // and there is sky between it and the coin, for an eye 4.2 metres behind the arrival
    const ex = sx + Math.sin(yaw) * 4.2, ez = sz + Math.cos(yaw) * 4.2, right = (x, z) => ((x - ex) * Math.cos(yaw) - (z - ez) * Math.sin(yaw)) / (-(x - ex) * Math.sin(yaw) - (z - ez) * Math.cos(yaw));
    const post = [-2.15, 2.15].map(u => right(slot.x + Math.cos(slot.yaw) * u, slot.z - Math.sin(slot.yaw) * u)), rim = right(coin.x + Math.cos(yaw) * R, coin.z - Math.sin(yaw) * R);
    assert.ok(Math.min(...post) > rim + 0.05, `the marquee begins at ${Math.min(...post).toFixed(2)}, the coin ends at ${rim.toFixed(2)}`);
    const [ax, az] = ahead(0);
    assert.deepEqual([ax, az], [sx, sz]);
  } finally { await s.stop(); }
});

async function owner(s, name = 'Ann') { const c = await s.client({ name }); return { c, id: s.kernel.users.byName(name).id }; }

test('her last tape waits for whoever has answered, and says so to everybody else', async () => {
  const s = await server({ only: ['core', 'hunt'] });
  try {
    const k = s.kernel, ann = await owner(s), bob = await owner(s, 'Bob'), world = await k.worlds.create({ name: 'A lighthouse', template: TEMPLATE, ownerId: ann.id, visibility: 'public' });
    k.db.run('INSERT INTO hunt_finale (user_id, place, world_id, at) VALUES (?, 1, ?, 1)', ann.id, world.id);
    for (const { c, id } of [ann, bob]) { await c.enter(world.slug); const p = k.rooms.playerOf(id), [t] = p.room.props.all(THING.tape); p.teleport(t.x + 0.9, t.y, t.z); }
    const { id } = k.rooms.playerOf(ann.id).room.props.all(THING.tape)[0];
    assert.equal((await ann.c.request('prop.use', { id })).text, LAST.text);
    await assert.rejects(bob.c.request('prop.use', { id }), err => /answered her question/.test(err.message) && !err.message.includes('label ready'));
  } finally { await s.stop(); }
});

test('the world belongs to whoever answered: a stranger takes nothing, the owner everything, and tomorrow it is as they left it', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'hunt-places-'));
  let s = await server({ only: ['core', 'hunt', 'build'], data });
  try {
    const k = s.kernel, ann = await owner(s), bob = await owner(s, 'Bob'), world = await k.worlds.create({ name: 'A lighthouse', template: TEMPLATE, ownerId: ann.id, visibility: 'public' }), [x, y, z] = world.spawn.map(Math.floor);
    await ann.c.enter(world.slug); await bob.c.enter(world.slug);
    const { room } = k.rooms.playerOf(ann.id), all = () => room.props.all().map(p => p.id), n = all().length, brick = k.reg.blocks.get('core:brick-red').num;
    assert.ok(n >= 10);
    await assert.rejects(bob.c.request('prop.remove', { ids: all() }));
    assert.equal(all().length, n);
    // the owner goes from thing to thing, as a hand does
    for (const id of all()) { const p = room.props.get(id); k.rooms.playerOf(ann.id).teleport(p.x + 1, p.y, p.z + 1); await ann.c.request('prop.remove', { ids: [id] }); }
    assert.equal(all().length, 0, 'nothing in it is nailed down');
    k.rooms.playerOf(ann.id).teleport(...world.spawn);
    await ann.c.edit([x, y - 1, z - 2, 0, x + 2, y, z - 2, brick]);
    assert.deepEqual([room.voxels.get(x, y - 1, z - 2), room.voxels.get(x + 2, y, z - 2)], [0, brick]);
    await s.stop();
    s = await server({ only: ['core', 'hunt', 'build'], data });
    const again = await s.kernel.rooms.open(world.id);
    assert.equal(again.props.all().length, 0);
    assert.deepEqual([again.voxels.get(x, y - 1, z - 2), again.voxels.get(x + 2, y, z - 2)], [0, brick]);
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});
