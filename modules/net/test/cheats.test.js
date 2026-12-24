// Every cheat we could think of, played for real: what the server does about it, and that a friend beside it notices nothing. Owner: W08.3.
//
//   node --test modules/net/test/cheats.test.js
//
// "Mal" sends what no browser would send. He is a visitor in the world of Ann, on flat ground at a height of 8 metres.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { server, sleep } from '../../../tools/testkit.mjs';
import { BODY, LIMITS } from '../../../shared/constants.js';
import { encodeEState, encodeEdits, encodePState } from '../../../shared/protocol.js';
import { makeCell } from '../../../shared/cells.js';
import { createGuard } from '../server/guard.js';
import { MoveCheck } from '../../../server/kernel/room-move.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
mkdirSync(join(ROOT, '.tmp'), { recursive: true });
const TMP = mkdtempSync(join(ROOT, '.tmp', 'cheats-'));
const GROUND = 8, MB = 1024 * 1024;

// A small platform of its own: a flat world, a wide one, things, a cart, and a module with a mistake in it.
const files = {
  'module.json': JSON.stringify({ id: 'kit', title: 'Kit' }),
  'shared/index.js': `
    export default reg => { reg.props.addAll([
      { id: 'kit:lamp', title: 'Lamp', category: 'Test', size: [1, 3, 1], data: { on: true }, schema: { on: 'bool' } },
      { id: 'kit:button', title: 'Button', category: 'Test', size: [1, 1, 1], use: 'Press', range: 3, data: { presses: 0 } },
      { id: 'kit:secret', title: 'Secret', category: 'Test', size: [1, 1, 1], hidden: true },
    ]); };`,
  'server/worlds.js': `
    const flat = w => { w.terrain(() => ${GROUND}, { top: w.block('core:grass'), under: w.block('core:dirt'), base: w.block('core:stone') }); w.spawn(64, ${GROUND}, 64, 1); };
    export default reg => { reg.templates.addAll([
      { id: 'kit:flat', title: 'Flat', blurb: 'Flat.', version: 1, size: [4, 3, 4], generate: flat },
      { id: 'kit:wide', title: 'Wide', blurb: 'Wide.', version: 1, size: [16, 2, 4], generate: flat },
      { id: 'kit:hub', title: 'Hub', blurb: 'Home.', version: 1, size: [4, 2, 4], system: { slug: 'overglass', name: 'Overglass' }, generate: flat },
    ]); };`,
  'server/index.js': `
    export default { setup(k) {
      k.props.handle('kit:button', { use(room, prop, player) { room.props.update(prop.id, { data: { presses: prop.data.presses + 1 } }); return { by: player.name }; } });
      k.ents.define('kit:cart', { maxSpeed: 20 });
      k.net.on('kit.broken', { rate: [2000, 1] }, () => { throw new TypeError('a mistake of this module'); });
      k.net.on('kit.fine', {}, () => ({ fine: true }));
    } };`,
};
for (const [name, text] of Object.entries(files)) {
  mkdirSync(dirname(join(TMP, 'modules', 'kit', name)), { recursive: true });
  writeFileSync(join(TMP, 'modules', 'kit', name), text);
}

let s, k, stone, reader, unexpected = 0;
const heard = [], strikes = [];          // what the bus says about refusals: { id, why }

before(async () => {
  s = await server({ modulesDir: join(TMP, 'modules') });
  k = s.kernel;
  stone = makeCell(k.reg.blocks.get('core:stone').num);
  k.bus.on('player:refused', ({ player, why }) => heard.push({ id: player.id, why }));
  k.bus.on('net:strike', ({ user, why }) => strikes.push({ id: user.id, why }));
  k.log.error = (...a) => { unexpected++; console.log('unexpected:', ...a); };
  reader = await slowReader();           // takes a while, so it runs beside the others
});
after(async () => { await s?.stop(); rmSync(TMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });

const until = async (fn, what, ms = 4000) => {
  for (const end = performance.now() + ms; ;) {
    const v = await fn();
    if (v) return v;
    if (performance.now() > end) assert.fail(`waited ${ms} ms for ${what}`);
    await sleep(20);
  }
};
const reasons = c => [...new Set(heard.filter(h => h.id === c.me.id).map(h => h.why))];
const refused = c => heard.filter(h => h.id === c.me.id).length;
const body = c => k.rooms.playerOf(c.me.id);
let number = 0;
/** A world of Ann's with Mal as a visitor. build(room) may put walls into it. */
async function arena(opts = {}, build = () => {}) {
  number++;
  const [ann, mal] = [await s.client({ name: `Ann ${number}` }), await s.client({ name: `Mal ${number}` })];
  const world = await k.worlds.create({ name: `Arena ${number}`, template: 'kit:flat', ownerId: ann.me.id, visibility: 'public', rules: { fly: false }, ...opts });
  await ann.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0];
  build(room);
  await mal.enter(world.id);
  return { world, room, ann, mal, end: () => Promise.all([ann.close(), mal.close()]) };
}
/** Fills a box with stone, borders included. */
function box(room, [x0, y0, z0], [x1, y1, z1], cell = stone) {
  const cells = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) cells.push(x, y, z, cell);
  room.edit(cells);
}
function put(c, x, y, z) { body(c).teleport(x, y, z, 0, 'travel'); return until(() => c.warp === body(c)._warp && c.you.x === x, 'the teleport'); }
/** Goes on at 20 reports a second from wherever the server has sent the body back to, as a cheat would. */
async function insist(c, ms, step, opts = {}) {
  for (let next = performance.now(), end = next + ms; next < end; next += 50) {
    const { x, y, z } = c.you, [dx, dy, dz] = step;
    c.move(x + dx, y + dy, z + dz, { vx: dx * 20, vy: dy * 20, vz: dz * 20, ...opts });
    await sleep(Math.max(0, next + 50 - performance.now()));
  }
  await c.request('clock', { c: 1 });
}
const once = async (c, x, y, z, opts) => { c.move(x, y, z, opts); await c.request('clock', { c: 1 }); };

/** Somebody who asks for a lot and never reads any of it. */
async function slowReader() {
  const c = await s.client({ name: 'Slow' }), line = k.net._userSockets(c.me.id)[0], began = performance.now(), highest = { bytes: 0 };
  c.ws._socket.pause();
  const text = 'x'.repeat(MB), more = setInterval(() => { if (line.readyState === 1 && line.bufferedAmount < 20 * MB) k.net.toUser(c.me.id, 'kit.noise', { text }); highest.bytes = Math.max(highest.bytes, line.bufferedAmount); }, 60);
  setTimeout(() => clearInterval(more), 3000).unref();       // then only silence, and the bytes wait
  return { c, line, began, highest, gone: new Promise(done => line.once('close', () => { clearInterval(more); done(performance.now() - began); })) };
}

// ═════════ THE BODY ═════════

test('speed: whoever runs too fast gets no farther than an honest runner', async () => {
  const { ann, mal, end } = await arena();
  await put(ann, 20, GROUND, 40);
  await put(mal, 20, GROUND, 64);
  await Promise.all([insist(mal, 2000, [1.6, 0, 0]), insist(ann, 2000, [BODY.sprint / 20, 0, 0])]);       // 32 m/s
  assert.ok(reasons(mal).some(r => r === 'speed' || r === 'jump'), 'he was refused');
  assert.ok(body(mal).x - 20 < BODY.sprint * 1.15 * 2.3 + 10, `${(body(mal).x - 20).toFixed(1)} m in two seconds`);
  assert.equal(refused(ann), 0, 'somebody who runs honestly beside him is not');
  assert.ok(body(ann).x - 20 > 15);
  await end();
});

test('one step across the map does not happen at all', async () => {
  const { ann, mal, end } = await arena();
  const { x, y, z } = body(mal);
  for (const [dx, dy, dz] of [[40, 0, 0], [0, 0, -40], [1e30, 0, 0], [0, 60, 0], [0, 1e6, 0], [-3e38, 0, 3e38]]) {
    await once(mal, x + dx, y + dy, z + dz);
    assert.deepEqual([body(mal).x, body(mal).y, body(mal).z], [x, y, z], `${dx}, ${dy}, ${dz}`);
    await until(() => mal.you.x === x, 'the way back');
  }
  assert.ok(refused(mal) >= 6);
  assert.ok(ann.snaps().every(snap => snap.players.every(p => p.netId !== mal.room.you.netId || Math.abs(p.x - x) < 1)), 'nobody ever saw him elsewhere');
  await end();
});

test('a counter that jumps ahead buys no distance', async () => {
  const { mal, end } = await arena();
  const { x, y, z } = body(mal);
  const from = performance.now();
  for (let i = 1; i <= 20; i++) { mal.seq += 1000; mal.move(mal.you.x + 6, y, z); await sleep(20); }
  await mal.request('clock', { c: 1 });
  const seconds = Math.max(0.4, (performance.now() - from) / 1000), far = body(mal).x - x;      // a busy computer takes longer, and more time allows more way
  assert.ok(far < 37 * seconds, `${far.toFixed(1)} m in ${seconds.toFixed(2)} s`);
  assert.ok(refused(mal) > 5);
  await end();
});

test('flying: neither by saying so, nor by walking upwards, nor by standing in the air', async () => {
  const { mal, end } = await arena();
  await insist(mal, 500, [0, 0.4, 0], { mode: 'fly' });
  assert.equal(body(mal).y, GROUND);
  assert.deepEqual(reasons(mal), ['fly']);
  let top = 0;
  const off = body(mal).room.onTick(() => { top = Math.max(top, body(mal)?.y ?? 0); });
  await insist(mal, 1500, [0, 0.35, 0], { mode: 'air', flags: 0 });
  assert.ok(top < GROUND + 6.5, `he came ${(top - GROUND).toFixed(1)} m high`);
  assert.ok(reasons(mal).includes('rise'));
  await insist(mal, 3200, [0.05, 0, 0], { mode: 'air', flags: 0 });
  off();
  assert.ok(reasons(mal).includes('hover'), reasons(mal).join());
  assert.ok(body(mal).y < GROUND + 1, 'he stands on the ground again');
  await end();
});

test('no roof is one step away, and nobody climbs a wall like a spider', async () => {
  const { mal, end } = await arena({}, room => box(room, [66, GROUND, 60], [70, 60, 68]));
  await put(mal, 65.6, GROUND, 64);
  await once(mal, 66.4, 61, 64);
  assert.equal(body(mal).y, GROUND, 'the roof is 53 metres above');
  let top = 0;
  const off = body(mal).room.onTick(() => { top = Math.max(top, body(mal)?.y ?? 0); });
  for (const mode of ['air', 'walk', 'climb', 'slide']) await insist(mal, 900, [0, 0.4, 0], { mode, flags: 0 });
  off();
  assert.ok(top < GROUND + 14, `he came ${(top - GROUND).toFixed(1)} m high`);
  assert.ok(reasons(mal).includes('rise'));
  await end();
});

test('walls: not in one step, not in many small ones, and not right after a respawn', async () => {
  const { room, mal, end } = await arena({}, r => box(r, [70, GROUND, 40], [71, GROUND + 8, 88]));
  await put(mal, 69.5, GROUND, 64);
  await once(mal, 72.6, GROUND, 64);                         // the ban on walls holds at once, also right after a teleport
  assert.ok(body(mal).x < 70, 'one step');
  await insist(mal, 1000, [0.15, 0, 0]);
  assert.ok(body(mal).x < 70, 'small steps');
  for (const mode of ['seat', 'slide', 'down', 'zero', 'hook']) { await insist(mal, 250, [0.7, 0, 0], { mode }); assert.ok(body(mal).x < 70, mode); }
  assert.ok(reasons(mal).includes('wall'));
  await mal.request('respawn');
  await until(() => mal.warp === body(mal)._warp, 'the respawn');
  assert.ok(body(mal).x < 70);
  // A seat on the other side of the wall is no way through it either.
  room.ents.spawn({ type: 'kit:cart', x: 73, y: GROUND, z: 64 });
  await put(mal, 69.5, GROUND, 64);
  await once(mal, 73, GROUND + 0.5, 64, { mode: 'seat' });
  assert.ok(body(mal).x < 70, 'a seat behind the wall');
  await end();
});

test('rock is no way to travel for somebody who was built in', async () => {
  const { room, mal, end } = await arena({}, () => {});
  await put(mal, 64, GROUND, 64);
  box(room, [50, GROUND, 58], [110, GROUND + 6, 70]);
  let far = 0;
  const off = room.onTick(() => { const p = body(mal); if (p && room.walled(p.x, p.y + 0.9, p.z)) far = Math.max(far, p.x); });
  await insist(mal, 4500, [0.4, 0, 0]);                      // 60 metres of rock, at walking speed
  off();
  assert.ok(reasons(mal).includes('wall'));
  assert.ok(far < 64 + 3.6 * BODY.sprint * 1.15 + 4, `he came ${(far - 64).toFixed(1)} m far`);
  assert.ok(body(mal).y >= GROUND + 7, 'and then he stands on top of it');
  await end();
});

test('a visitor who is walled in is let out once, is told, and is no suspect', async () => {
  const { room, mal: vera, end } = await arena();
  await put(vera, 40.5, GROUND, 40.5);
  vera.clear();
  box(room, [36, GROUND, 36], [45, GROUND + 4, 45]);
  // As her page does it: it jumps to the next free place, five metres up, and goes on from wherever the server puts her.
  await once(vera, 40.5, GROUND + 5, 40.5);
  await until(() => vera.warp === body(vera)._warp, 'the answer');
  assert.deepEqual([vera.you.x, vera.you.z], [40.5, 40.5]);
  assert.ok(Math.abs(vera.you.y - GROUND - 5) < 0.02, `at ${vera.you.y}`);
  assert.equal(vera.got('notice').length, 1);
  await insist(vera, 500, [0.2, 0, 0]);
  assert.equal(refused(vera), 1, 'she walks on');
  assert.ok(body(vera).x > 41.5);
  await end();
});

test('being let out is no ladder and no engine for somebody who leans into a wall and gets refused on purpose', async () => {
  const { room, mal, end } = await arena(), at = 33.05;       // the wall ends at 33, his middle is five centimetres in front of it
  box(room, [20, GROUND, 30], [100, GROUND + 14, 32]);
  /** One step along the wall and one that is nonsense, so that the server puts him somewhere. */
  const lean = async (ms, dx, dy) => {
    for (const until = performance.now() + ms; performance.now() < until;) {
      const p = body(mal);
      mal.move(p.x + dx, p.y + dy, at); await sleep(25);
      mal.move(p.x, p.y + 60, p.z); await sleep(25);
    }
  };
  await put(mal, 40.5, GROUND, 34.5); await once(mal, 40.5, GROUND, at);
  let high = 0;
  const off = room.onTick(() => { high = Math.max(high, body(mal)?.y ?? 0); });
  await lean(2500, 0, 1.3);
  off();
  assert.ok(high < GROUND + 13, `he came ${(high - GROUND).toFixed(1)} m up a wall of 15`);
  await put(mal, 24.5, GROUND, 34.5); await once(mal, 24.5, GROUND, at);
  await lean(3000, 1.4, 0);
  const far = body(mal).x - 24.5;
  assert.ok(far < BODY.sprint * 1.15 * 3.1 + 8, `${far.toFixed(1)} m in three seconds`);
  await end();
});

test('nobody arrives inside what was built over the spawn, however high', async () => {
  const { room, mal, end } = await arena();
  box(room, [50, GROUND, 50], [78, GROUND + 40, 78]);
  await mal.request('respawn');
  await until(() => mal.warp === body(mal)._warp && body(mal).y > GROUND + 40, 'the respawn on top');
  assert.ok(room.space.fits(body(mal).x, body(mal).y + 0.01, body(mal).z));
  await end();
});

test('the void leads to the spawn, and to nowhere else', async () => {
  const { mal, end } = await arena({ rules: { fly: false, voidY: -10 } });
  const { warp } = mal;
  await once(mal, 100, -500, 100);
  const back = await until(() => mal.got('you.warp').find(w => w.reason === 'void'), 'the way back');
  assert.ok(back.warp !== warp && Math.hypot(back.x - 64, back.z - 64) < 6);
  assert.ok(Math.hypot(body(mal).x - 64, body(mal).z - 64) < 6);
  await end();
});

test('a world cannot be turned into a trap where everybody falls for ever', async () => {
  const { world, ann, mal, end } = await arena();
  await assert.rejects(ann.request('world.settings', { id: world.id, patch: { rules: { voidY: 100 } } }), /void/i);
  await assert.rejects(mal.request('world.settings', { id: world.id, patch: { rules: { fly: true } } }), /./, 'and a visitor changes nothing');
  assert.equal(k.worlds.get(world.id).rules.fly, false);
  await end();
});

test('old warp numbers: whoever ignores a teleport stays where the server put them', async () => {
  const { mal, end } = await arena();
  const old = mal.warp, { x, z } = body(mal);
  await put(mal, 20, GROUND, 20);
  for (let i = 0; i < 10; i++) { mal.move(x + i * 0.3, GROUND, z, { warp: old }); await sleep(20); }
  for (const warp of [0, old - 1, old + 7, 0xffff]) if (warp !== body(mal)._warp) mal.move(x, GROUND, z, { warp: warp & 0xffff });
  await mal.request('clock', { c: 1 });
  assert.deepEqual([body(mal).x, body(mal).z], [20, 20]);
  await end();
});

test('positions that are no numbers move nobody, are strikes, and end the line', async () => {
  const { mal, ann, end } = await arena();
  const { x, y, z } = body(mal), before_ = strikes.length;
  for (const [i, v] of [NaN, Infinity, -Infinity].entries()) for (let axis = 0; axis < 3; axis++) mal.sendBinary(encodePState(100 + i * 3 + axis, mal.warp, { x, y, z, yaw: 0, pitch: 0, mode: 'walk', [['x', 'y', 'z'][axis]]: v }));
  await mal.request('clock', { c: 1 });
  assert.deepEqual([body(mal).x, body(mal).y, body(mal).z], [x, y, z]);
  assert.equal(strikes.length - before_, 9);
  await once(mal, x, y, z, { yaw: NaN, pitch: Infinity, vx: NaN, vy: 1e38, vz: -1e38 });
  const seen = ann.snaps().at(-1)?.players.find(p => p.netId === mal.room.you.netId);
  if (seen) for (const v of [seen.x, seen.yaw, seen.vx, seen.vy, seen.vz]) assert.ok(Number.isFinite(v), 'others only ever see numbers');
  for (let i = 0; i < 90 && mal.open; i++) mal.sendBinary(encodePState(1000 + i, mal.warp, { x: NaN, y, z, mode: 'walk' }));
  await until(() => !mal.open, 'the end of the line');
  assert.ok(ann.open);
  await end();
});

test('replayed frames: the same report a hundred times is one report', async () => {
  const { mal, end } = await arena();
  const { x, y, z } = body(mal), frames = [];
  for (let i = 1; i <= 10; i++) { const f = encodePState(++mal.seq, mal.warp, { x: x + i * 0.4, y, z, mode: 'walk' }); frames.push(f); mal.sendBinary(f); await sleep(50); }
  await mal.request('clock', { c: 1 });
  const there = body(mal).x;
  assert.ok(Math.abs(there - x - 4) < 0.01);
  for (let n = 0; n < 10; n++) for (const f of frames) mal.sendBinary(f);
  await mal.request('clock', { c: 1 });
  assert.equal(body(mal).x, there, 'old reports do not pull him back');
  assert.equal(refused(mal), 0);
  await end();
});

// ═════════ BLOCKS AND THINGS ═════════

test('blocks: rights, borders, reach and what a block is', async () => {
  const { world, room, ann, mal, end } = await arena({ template: 'kit:wide' });
  const no = async (c, cells, why) => { const r = await c.edit(cells); assert.equal(r.ok, false, `${why} was let through`); assert.match(r.reason, why); };
  await no(mal, [60, 20, 60, stone], /owner/i);
  assert.equal(room.voxels.get(60, 20, 60), 0);
  k.worlds.update(world.id, { rules: { build: 'everyone' } });
  await put(mal, 20, GROUND, 64);
  assert.ok((await mal.edit([24, 12, 64, stone])).ok);
  await no(mal, [500, 12, 64, stone], /too far/);
  await no(mal, [24, 13, 64, stone, 500, 12, 64, stone], /too far/);          // nothing half done
  assert.equal(room.voxels.get(24, 13, 64), 0);
  await no(mal, [600, 12, 64, stone], /ends here/);
  await no(mal, [65535, 65535, 65535, stone], /ends here/);
  await no(mal, [24, 13, 64, 1023], /does not know/);
  assert.ok((await ann.edit([500, 12, 64, stone])).ok, 'the owner builds everywhere');
  // Somebody who may not build is told how it really is, but not without end.
  k.worlds.update(world.id, { rules: { build: 'owner' } });
  const cells = new Uint16Array(32768 * 4);
  for (let i = 0; i < cells.length; i += 4) { cells[i] = i >> 2 & 31; cells[i + 1] = i >> 7 & 31; cells[i + 2] = i >> 12 & 31; cells[i + 3] = stone; }
  const start = mal.bytesIn;
  for (let i = 0; i < 24; i++) mal.sendBinary(encodeEdits(1000 + i, 0, cells));       // 6 MB
  await until(() => mal.got('edit.reject').filter(r => r.op >= 1000).length === 24, 'every answer', 8000);
  await mal.request('clock', { c: 1 });
  assert.ok(mal.bytesIn - start < 3.5 * MB, `${((mal.bytesIn - start) / MB).toFixed(1)} MB came back`);
  await end();
});

test('things of others: not placed, changed, used from afar or taken away', async () => {
  const { world, room, ann, mal, end } = await arena({ template: 'kit:wide' });
  const lamp = (await ann.request('prop.place', { type: 'kit:lamp', x: 66, y: GROUND, z: 64 })).prop, button = room.props.add({ type: 'kit:button', x: 90, y: GROUND, z: 64 });
  await assert.rejects(mal.request('prop.place', { type: 'kit:lamp', x: 65, y: GROUND, z: 64 }), /cannot build/);
  await assert.rejects(mal.request('prop.update', { id: lamp.id, patch: { data: { on: false } } }), /cannot build/);
  await assert.rejects(mal.request('prop.remove', { ids: [lamp.id] }), /cannot build/);
  await assert.rejects(mal.request('prop.use', { id: button.id }), /too far/);
  assert.equal(room.props.get(lamp.id).data.on, true);
  assert.equal(room.props.get(button.id).data.presses, 0);

  k.worlds.update(world.id, { rules: { build: 'everyone' } });
  await assert.rejects(mal.request('prop.place', { type: 'kit:secret', x: 65, y: GROUND, z: 64 }), /does not exist/);
  await assert.rejects(mal.request('prop.place', { type: 'kit:lamp', x: 9000, y: GROUND, z: 64 }), /ends here/);
  await put(mal, 20, GROUND, 64);
  const far = room.props.add({ type: 'kit:lamp', x: 480, y: GROUND, z: 64 });
  await assert.rejects(mal.request('prop.place', { type: 'kit:lamp', x: 490, y: GROUND, z: 64 }), /too far/);
  await assert.rejects(mal.request('prop.remove', { ids: [far.id] }), /too far/);
  await assert.rejects(mal.request('prop.update', { id: far.id, patch: { data: { on: false } } }), /too far/);
  assert.ok(room.props.get(far.id));

  // The counter of a button is the business of its module, not of a browser.
  await ann.request('prop.update', { id: button.id, patch: { data: { presses: 999 } } }).catch(() => {});
  assert.equal(room.props.get(button.id).data.presses, 0);

  // A thing in another world is no thing here.
  const other = await arena();
  const theirs = other.room.props.add({ type: 'kit:lamp', x: 66, y: GROUND, z: 64 });
  await assert.rejects(ann.request('prop.update', { id: theirs.id, patch: { yaw: 1 } }), /no longer there/);
  await assert.rejects(ann.request('prop.use', { id: theirs.id }), /no longer there/);
  await ann.request('prop.remove', { ids: [theirs.id] });
  assert.ok(other.room.props.get(theirs.id));
  await other.end();
  await end();
});

test('vehicles: only the driver moves them, only as fast as they are, and not out of the world', async () => {
  const { room, ann, mal, end } = await arena();
  const cart = room.ents.spawn({ type: 'kit:cart', x: 70, y: GROUND, z: 70, owner: ann.me.id }), own = room.ents.spawn({ type: 'kit:cart', x: 60, y: GROUND, z: 60, owner: mal.me.id });
  const report = (e, at) => ({ netId: e.netId, x: e.x, y: e.y, z: e.z, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, ...at });
  mal.drive(report(cart, { x: 71 }));
  await mal.request('clock', { c: 1 });
  assert.equal(cart.x, 70, 'the cart of somebody else');
  mal.drive(report(own, { x: 61 }));
  await mal.request('clock', { c: 1 });
  assert.equal(own.x, 61, 'the own cart drives');
  for (const at of [{ x: 110 }, { y: 5000 }, { x: -1e30 }, { x: NaN }, { vx: Infinity }, { z: -900 }]) {
    mal.drive(report(own, at));
    await mal.request('clock', { c: 1 });
    assert.deepEqual([own.x, own.y, own.z], [61, GROUND, 60], JSON.stringify(at));
  }
  mal.drive(report(own, { x: 61.5, vx: 9000 }));
  await mal.request('clock', { c: 1 });
  assert.ok(Math.abs(own.vx) <= 30 && own.x === 61.5, 'nor does it look faster than it is');
  own.setOwner(null);
  mal.sendBinary(encodeEState(report(own, { x: 62 })));
  await mal.request('clock', { c: 1 });
  assert.equal(own.x, 61.5, 'and not after he got off');
  await end();
});

// ═════════ DOORS ═════════

test('private worlds and private rounds stay private, whatever one asks for', async () => {
  const { world, ann, mal, end } = await arena();
  const secret = await k.worlds.create({ name: 'Secret Garden', template: 'kit:flat', ownerId: ann.me.id, visibility: 'private' });
  for (const ref of [secret.id, secret.slug]) await assert.rejects(mal.enter(ref), /private/);
  await assert.rejects(mal.enter(secret.id, { instance: 'main-2' }), /private/);
  const round = await k.rooms.open(world.id, { instance: 'duel-1', members: [ann.me.id] });
  await assert.rejects(mal.enter(world.id, { instance: 'duel-1' }), /private round/);
  for (const instance of ['duel-2', '__proto__', '../main', 'main-999999', 'constructor']) await mal.request('travel', { world: world.id, instance }).catch(() => {});
  assert.equal(round.players.size, 0);
  assert.ok(k.rooms.byWorld(world.id).every(r => r === round || /^main(-\d+)?$/.test(r.instance)), 'nobody opens rounds by asking for them');
  k.worlds.setRole?.(world.id, mal.me.id, 'banned');
  if (k.worlds.role(mal.me.id, world.id) === 'banned') await assert.rejects(mal.enter(world.id), /not welcome/);
  await end();
});

test('a wished place is one that could have been walked to', async () => {
  // A wall across the world with a gap at its end, a closed room, a tower and three steps that lead up.
  const { world, room, ann, mal, end } = await arena({}, r => {
    box(r, [100, GROUND, 0], [101, GROUND + 8, 100]);
    box(r, [40, GROUND, 40], [48, GROUND + 5, 48]); box(r, [41, GROUND, 41], [47, GROUND + 4, 47], 0);
    box(r, [20, GROUND, 60], [24, GROUND + 6, 64]);
    box(r, [60, GROUND, 20], [66, GROUND, 24]); box(r, [62, GROUND + 1, 20], [66, GROUND + 1, 24]); box(r, [64, GROUND + 2, 20], [66, GROUND + 2, 24]);
  });
  const wish = async (from, to) => {
    await put(mal, ...from);
    k.net._forgive(mal.me.id);
    await mal.request('travel', { world: world.id, at: to });
    await sleep(60);
    const { x, y, z } = body(mal);
    return Math.hypot(x - to[0], y - to[1], z - to[2]) < 1;
  };
  assert.equal(await wish([97, GROUND, 50], [104, GROUND, 50]), false, 'through a wall');
  assert.equal(await wish([97, GROUND, 98], [104, GROUND, 98]), true, 'around its end');
  assert.equal(await wish([38, GROUND, 44], [44, GROUND, 44]), false, 'into a closed room');
  assert.equal(await wish([44, GROUND, 44], [38, GROUND, 44]), false, 'and out of it');
  assert.equal(await wish([18, GROUND, 62], [22, GROUND + 7, 62]), false, 'onto a roof');
  assert.equal(await wish([22, GROUND + 7, 62], [18, GROUND, 62]), true, 'down from it');
  assert.equal(await wish([58, GROUND, 22], [65, GROUND + 3, 22]), true, 'up the steps');
  await put(ann, 110, GROUND, 20);
  assert.equal(await wish([20, GROUND, 20], [111, GROUND, 20]), false, 'to somebody at the other end of the same world');
  // A line that breaks is no way through a wall either, and one that breaks on the way around a corner costs nothing.
  const { reaches } = await import('../../../server/kernel/room-reach.js'), t0 = performance.now();
  for (let i = 0; i < 50; i++) assert.equal(reaches(room, [97, GROUND, 50], [104, GROUND, 50]), false);
  const each = (performance.now() - t0) / 50;
  assert.ok(each < 12, `a way that does not exist costs ${each.toFixed(1)} ms`);
  console.log(`a way that does not exist: ${each.toFixed(2)} ms`);
  await end();
});

test('two tabs of one person are one person', async () => {
  const { world, room, mal, end } = await arena();
  const { x, y, z } = body(mal), twin = await s.client({ name: mal.name, cookie: mal.cookie });
  await until(() => !mal.open, 'the end of the first tab');
  assert.match(mal.kicked, /another tab/);
  await twin.enter(world.id);
  assert.equal(room.list.filter(p => p.id === mal.me.id).length, 1, 'one body');
  mal.ws.send?.(encodePState(99999, mal.warp, { x: x + 1, y, z, mode: 'walk' }), () => {});
  // Limits belong to the person and not to the tab: a fresh line does not refill them.
  let slow = 0;
  await Promise.all(Array.from({ length: 70 }, () => twin.request('clock', { c: 1 }).catch(() => slow++)));
  assert.ok(slow > 0);
  await twin.reconnect();
  await assert.rejects(twin.request('clock', { c: 1 }), /slower/);
  k.net._forgive(mal.me.id);
  await twin.close();
  await end();
});

// ═════════ TOO MUCH OF EVERYTHING ═════════

/** Asks the clock while something happens, and gives the longest wait. */
async function patience(c, during) {
  let on = true, longest = 0;
  const job = (async () => { while (on) { const t = performance.now(); await c.request('clock', { c: 1 }); longest = Math.max(longest, performance.now() - t); await sleep(190); } })();
  try { await during(); } finally { on = false; await job; }
  return longest;
}

test('floods: thrown away, and whoever never stops is sent away; the friend beside notices nothing', async () => {
  const { ann, end } = await arena();
  const floods = {
    'positions': c => c.sendBinary(encodePState(++c.seq, c.warp, { x: 64, y: GROUND, z: 64, mode: 'walk' })),
    'text': c => c._write('{"t":"clock","d":{"c":1},"r":1}'),
    'pings': c => c.ws.ping('x'.repeat(100)),
    'nonsense': c => c.sendBinary(new Uint8Array([99, 1, 2, 3])),
  };
  for (const [what, one] of Object.entries(floods)) {
    const c = await s.client({ name: `Flood ${what}` });
    const longest = await patience(ann, async () => {
      for (let round = 0; round < 60 && c.open; round++) { for (let i = 0; i < 100 && c.open; i++) one(c); await sleep(5); }
      await until(() => !c.open, `the end of the flood of ${what}`);
    });
    assert.ok(longest < 1500, `${what}: the friend waited ${Math.round(longest)} ms`);
  }
  assert.equal(refused(ann), 0);
  assert.ok(ann.open);
  await end();
});

test('a storm of new lines is turned away at the door', async () => {
  const c = await s.client({ name: 'Storm' });
  let turned = 0;
  for (let i = 0; i < 26; i++) try { await c.reconnect(); } catch (err) { assert.match(err.message, /429/); turned++; }
  assert.ok(turned >= 4, `${turned} of 26 were turned away`);
  k.net._forgive(c.me.id);
  await c.reconnect();
  assert.ok((await c.request('clock', { c: 1 })).s, 'and later the door is open again');
  await c.close();
});

test('one person who has found a mistake cannot switch the module off for everybody', async () => {
  const { ann, mal, end } = await arena(), { error } = k.log;
  k.log.error = () => {};                                    // here it is meant to complain
  try {
    for (let i = 0; i < 400; i++) mal.request('kit.broken').catch(() => {});
    await until(() => mal._requests.size === 0, 'every answer');
    assert.equal(k.modules.list().find(m => m.id === 'kit').on, true, 'the module goes on');
    assert.deepEqual(await ann.request('kit.fine'), { fine: true });
    await assert.rejects(mal.request('kit.fine'), /did not work/, 'only he is not listened to for a minute');
  } finally { k.log.error = error; }
  await end();
});

test('somebody who never reads is let go before the server drowns in what waits for them', async () => {
  const after_ = await Promise.race([reader.gone, new Promise(done => setTimeout(done, 30000, null).unref())]);
  assert.ok(after_, 'the line was cut');
  assert.ok(reader.highest.bytes < 50 * MB, `${(reader.highest.bytes / MB).toFixed(0)} MB waited`);
  assert.ok(after_ > 6000, 'but not at once: a phone in a tunnel deserves a few seconds');
  assert.equal(reader.line.readyState, 3);
});

// ═════════ HONEST PEOPLE WITH A BAD LINE, AND THE LIST OF THE OTHERS ═════════

test('a line that stands still for two seconds and then delivers everything at once is no cheat', async () => {
  const { mal, end } = await arena();
  await put(mal, 20, GROUND, 64);
  const from = refused(mal), kept = [];
  await sleep(2000);
  for (let i = 1; i <= 40; i++) kept.push([20 + i * BODY.sprint / 20, GROUND, 64]);
  for (const at of kept) mal.move(...at);
  await mal.request('clock', { c: 1 });
  assert.equal(refused(mal), from);
  assert.ok(Math.abs(body(mal).x - kept.at(-1)[0]) < 0.01);
  await end();
});

test('the guard names those who go on and on, and nobody else', () => {
  const on = new Map(), people = new Map(), clock = { t: 1e9 };
  const bus = { on: (type, fn) => on.set(type, fn) }, say = (type, d) => on.get(type)(d);
  const guard = createGuard({ k: { bus, now: () => clock.t, users: { get: id => people.get(id) ?? null } } });
  for (const id of ['cheat', 'lag', 'back', 'flood', 'fly']) people.set(id, { id, name: id });
  const refuse = (id, why, n, gap) => { for (let i = 0; i < n; i++) { clock.t += gap; say('player:refused', { player: { id }, why }); } };

  refuse('lag', 'speed', 20, 20000);                         // now and then, all evening long
  refuse('lag', 'wall', 4, 100);                             // one bad moment
  say('room:back', { player: { id: 'back' } });
  refuse('back', 'jump', 12, 50);                            // the line has just come back
  for (let i = 0; i < 12; i++) say('player:refused', { player: { id: 'lag' }, why: 'rise', built: true });      // somebody keeps building on top of them
  assert.deepEqual(guard.recent(), []);

  refuse('cheat', 'speed', 40, 100);
  refuse('fly', 'fly', 3, 50);
  say('net:strike', { user: { id: 'flood' }, why: 'a flood of messages' });
  for (let i = 0; i < 9; i++) say('net:strike', { user: { id: 'cheat' }, why: 'unknown binary operation 99' });
  const list = guard.recent();
  assert.deepEqual(list.map(e => [e.id, e.what, e.count]), [['cheat', 'speed', 40], ['cheat', 'frames', 9], ['fly', 'fly', 3], ['flood', 'flood', 1]]);
  assert.deepEqual(Object.keys(list[0]).sort(), ['at', 'count', 'id', 'name', 'what']);
  assert.equal(list[0].name, 'cheat');

  // A crowd of others does not wash him away, and the list never grows without end.
  for (let i = 0; i < 3000; i++) { people.set(`g${i}`, { id: `g${i}`, name: 'Guest' }); refuse(`g${i}`, 'speed', 1, 1); }
  assert.equal(guard.recent().length, 4);
  for (let i = 0; i < 1000; i++) refuse(`g${i}`, 'speed', 8, 1);
  assert.ok(guard.recent().length <= 200);

  refuse('cheat', 'speed', 10, 10);
  assert.ok(guard.recent().some(e => e.id === 'cheat'));
  say('user:remove', { user: { id: 'cheat' } });
  assert.ok(!guard.recent().some(e => e.id === 'cheat'), 'a removed account is forgotten');
  clock.t += 700000;
  assert.deepEqual(guard.recent(), [], 'and so is everybody after ten minutes');
});

test('none of this was an unexpected error, and nothing was switched off', () => {
  assert.equal(unexpected, 0);
  assert.ok(k.modules.list().every(m => m.on));
  assert.equal(LIMITS.editBatch, 65536);
});

/** The check alone, in a room without ground. near: something is beside the body. step(up, mode) moves it once and says what was wrong. */
function climber(zones = []) {
  const world = { rules: { speed: 1, gravity: 20, jump: 1, glide: true, voidY: -50 } }, player = { x: 0, y: 0, z: 0 }, info = { climb: new Uint8Array(1024) };
  const room = {
    now: 0, near: false, world, ents: { list: [] }, colliders: { zones: new Map(zones.map((q, i) => [i, q])) }, voxels: { size: [64, 9000, 64], info, get: () => 0 },
    mayFly: () => false, walled: () => false, inLiquid: () => false, carrySpeed: () => 0, footing: () => ({ push: 0, bounce: false }),
    space: { fits: (x, y, z, wide) => !(room.near && wide > 1) },
    zoneAt: (x, y) => ({ gravity: null, y: zones.some(q => Math.abs(y - q.y) <= q.hy) ? 30 : 0 }),
  };
  const check = new MoveCheck(room, player);
  check.reset();
  return { room, step(up, mode) { room.now += 50; const why = check.check({ x: 0, y: player.y + up, z: 0, mode }, 1); if (!why) player.y += up; return why; }, get y() { return player.y; } };
}
test('a rise that a mode allows lasts until the next ground, also along a wall', () => {
  const c = climber();
  c.room.near = true;
  while (c.y < 30) assert.equal(c.step(0.5, 'hook'), null);
  assert.equal(c.step(0.4, 'air'), null, 'the rope is let go, and the swing goes on');
  const plain = climber();
  plain.room.near = true;
  let why = null;
  while (!why && plain.y < 60) why = plain.step(0.4, 'air');
  assert.equal(why, 'rise');
  assert.ok(plain.y < 15, `nobody climbs a wall without it: ${plain.y}`);
});
test('a wind carries to its own top, however high, and no farther', () => {
  const tall = climber([{ x: 0, y: 100, z: 0, hx: 5, hy: 110, hz: 5, push: [0, 40, 0] }]);
  let why = null;
  while (!why && tall.y < 400) why = tall.step(0.5, 'air');
  assert.ok(tall.y > 209 && tall.y < 240, `carried ${tall.y} m, ${why}`);
});
