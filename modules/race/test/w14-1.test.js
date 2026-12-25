// Carts over the network: what the server believes and what not, two hands on one cart, getting out anywhere, and a line that breaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CART, MSG } from '../shared/ids.js';
import { DRIVE } from '../shared/defs/drive.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { axesOf } from '../shared/ribbon.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks();

const roomOf = (s, c) => s.kernel.rooms.all().find(r => r.players.has(c.me.id));
const report = (c, ent, p, speed = 0) => c.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: speed, vy: 0, vz: 0 });
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Sits down in the first free cart of the yard, standing beside it. */
async function seated(s, c, n = 0) {
  const room = roomOf(s, c), cart = room.ents.all(CART)[n], player = room.players.get(c.me.id);
  player.teleport(cart.x + 1.6, cart.y, cart.z, 0);
  await sleep(120);
  c.clear();
  await c.request(MSG.sit, { id: cart.id });
  await c.next(MSG.seat, d => d.id === cart.id);
  return { room, cart, player };
}
/** Reports a way along a ribbon at a speed, 20 times a second by the clock. Answers how far the server followed. */
async function along(c, cart, ribbon, from, speed, seconds, u = 0) {
  const start = performance.now(), begin = from;
  let s = from;
  while (performance.now() - start < seconds * 1000) {
    s = begin + speed * (performance.now() - start) / 1000;
    report(c, cart, ribbon.pose(s, u, 0.05), speed);
    await sleep(50);
  }
  await sleep(80);
  return { s, off: far(cart, ribbon.pose(s, u, 0.05)) };
}

test('honest driving at 37 m/s is believed; teleporting, twice the speed, hovering and leaving before GO are not', { timeout: 60000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { room, cart, player } = await seated(s, ann), { ribbon } = tracks.get('change'), carts = room.data.raceCarts;
    assert.equal(cart.owner, ann.me.id);

    carts.place(cart, ribbon.pose(20, 0, 0.05));
    await sleep(100);
    const honest = await along(ann, cart, ribbon, 20, DRIVE.boost, 4);
    assert.ok(honest.off < 4, `the server followed: ${honest.off} m behind`);

    let before = { x: cart.x, y: cart.y, z: cart.z };
    report(ann, cart, ribbon.pose(honest.s + 60, 0, 0.05), 30);
    await sleep(100);
    assert.ok(far(cart, before) < 0.01, 'no leap of 60 metres');

    carts.place(cart, ribbon.pose(20, 0, 0.05));
    await sleep(1300);
    const fast = await along(ann, cart, ribbon, 20, DRIVE.boost * 2, 3);
    assert.ok(fast.off > 40, `twice the speed: left behind by ${fast.off} m`);

    // Hovering: straight up and staying there.
    const p = ribbon.pose(20, 0, 0.05);
    carts.place(cart, p);
    await sleep(1300);
    for (let i = 0; i < 90; i++) { report(ann, cart, { ...p, x: p.x + (i % 2) * 0.1, y: p.y + Math.min(25, i * 0.6) }, 12); await sleep(50); }
    const last = { x: cart.x, y: cart.y, z: cart.z };
    report(ann, cart, { ...p, x: p.x + 1, y: p.y + 25 }, 12);
    await sleep(80);
    assert.ok(far(cart, last) < 0.01, 'nobody hangs in the air for ever');

    // Held on the grid.
    const grid = tracks.get('change').grid[0], hold = room.now + 1500;
    carts.place(cart, grid, hold);
    ann.clear();
    await sleep(60);
    report(ann, cart, { ...grid, x: grid.x + 0.3 }, 5);
    await sleep(80);
    assert.ok(far(cart, grid) < 0.01, 'a little early: it stays');
    report(ann, cart, { ...grid, x: grid.x + 3 }, 20);
    await sleep(80);
    assert.ok(far(cart, grid) < 0.01, 'too early: it stays');
    await sleep(Math.max(0, hold - room.now) + 80);
    report(ann, cart, { ...grid, x: grid.x + 0.4 }, 8);
    await sleep(80);
    assert.ok(far(cart, grid) > 0.3, 'after GO it goes');
  } finally { await s.stop(); }
});

test('a cart does not go through a wall', { timeout: 30000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { room, cart } = await seated(s, ann), { x, y, z } = cart, stone = s.kernel.reg.blocks.get('core:basalt').num, cells = [];
    for (let i = -4; i <= 4; i++) for (let h = 0; h < 4; h++) for (let d = 4; d < 6; d++) cells.push(Math.floor(x) + i, Math.floor(y) + h, Math.floor(z) - d, stone);
    room.edit(cells, { save: false });
    const q = [0, 0, 0, 1];
    for (let i = 1; i < 30; i++) { report(ann, cart, { x, y, z: z - i * 0.5, q }, 10); await sleep(50); }
    assert.ok(cart.z > z - 4.2, `stopped at ${z - cart.z} m`);
  } finally { await s.stop(); }
});

test('two people want one cart: one gets it, the other reads why; a cart left behind is free again', { timeout: 30000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const [ann, bob] = await Promise.all([s.client({ name: 'Ann' }), s.client({ name: 'Bob' })]);
    await ann.enter('chutes'); await bob.enter('chutes');
    const room = roomOf(s, ann), cart = room.ents.all(CART)[2];
    room.players.get(ann.me.id).teleport(cart.x + 1.6, cart.y, cart.z, 0);
    room.players.get(bob.me.id).teleport(cart.x - 1.6, cart.y, cart.z, 0);
    await sleep(100);
    const both = await Promise.allSettled([ann, bob].map(c => c.request(MSG.sit, { id: cart.id }))), won = both.findIndex(r => r.status === 'fulfilled');
    assert.equal(both.filter(r => r.status === 'fulfilled').length, 1);
    assert.match(String(both[1 - won].reason?.message), /quicker/);
    const [first, second] = won === 0 ? [ann, bob] : [bob, ann];
    assert.equal(cart.owner, first.me.id);
    // Gone in the middle of it.
    await first.close();
    await sleep(200);
    if (cart.owner) await sleep(400);
    assert.ok(cart.owner === null || room.players.has(first.me.id));
    if (cart.owner === null) { await second.request(MSG.sit, { id: cart.id }); assert.equal(cart.owner, second.me.id); }
    await assert.rejects(second.request(MSG.sit, { id: 'e-none' }), /gone/);
  } finally { await s.stop(); }
});

test('whoever has said yes to a place goes there without the cart; whatever else moves a driver leaves them in it', { timeout: 40000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { room, cart, player } = await seated(s, ann), to = [player.x + 25, player.y, player.z + 4, 1];
    player.teleport(...to, 'checkpoint');                                     // a fall for example: her page asks for the road, and the server knows her cart
    assert.equal(cart.owner, ann.me.id);
    await ann.request(MSG.back);
    await ann.next(MSG.seat, d => d.id === cart.id);
    ann.clear();
    await s.kernel.rooms.send(ann.me.id, room.world.id, { instance: room.instance, at: to });       // to a friend in the same room
    assert.equal((await ann.next(MSG.seat)).id, null, 'the page lets go of it, and does not take itself back');
    assert.equal(cart.owner, null);
    assert.ok(far(player, { x: to[0], y: to[1], z: to[2] }) < 0.1, 'she stands where she wanted to go, not beside the cart');
    await assert.rejects(ann.request(MSG.back), /not in a cart/);
  } finally { await s.stop(); }
});

test('getting out: on the feet and on the ground, on the level, on the head in a loop and high above the city', { timeout: 40000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { room, cart, player } = await seated(s, ann), carts = room.data.raceCarts, solid = () => !room.space.fits(player.x, player.y - 0.1, player.z, 0.6, 1) && room.space.fits(player.x, player.y + 0.01, player.z);
    await ann.request(MSG.leave);
    await ann.next(MSG.seat, d => d.id === null);
    assert.equal(cart.owner, null);
    assert.ok(solid() && far(player, cart) < 3.2, `beside the cart: ${far(player, cart)}`);
    const { ribbon } = tracks.get('mile');
    let head = 0, high = 0;
    for (let i = 0; i < ribbon.count; i++) { if (ribbon.uy[i] < ribbon.uy[head]) head = i; if (ribbon.py[i] > ribbon.py[high]) high = i; }
    for (const i of [head, high]) {
      await sleep(300);
      carts.give(room, player, ribbon.pose(i * ribbon.step, 0, 0.05));
      const mine = carts.of(player);
      assert.ok(mine);
      await sleep(100);
      ann.clear();
      await ann.request(MSG.leave);
      assert.ok(mine.gone, 'a cart that was given goes with its driver');
      assert.equal(carts.of(player), null);
      assert.ok(solid(), `on something solid at ${player.x}, ${player.y}, ${player.z}`);
    }
    // A cart of the yard, left on its head: it goes home and stands there upright.
    const yard = room.ents.all(CART)[0], home = { ...yard.data.home };
    player.teleport(yard.x + 1.6, yard.y, yard.z, 0);
    await sleep(120);
    await ann.request(MSG.sit, { id: yard.id });
    carts.place(yard, ribbon.pose(head * ribbon.step, 0, 0.05));
    await ann.request(MSG.leave);
    assert.ok(far(yard, home) < 0.01 && axesOf([yard.qx, yard.qy, yard.qz, yard.qw], {}).uy > 0.99);
  } finally { await s.stop(); }
});

test('R: back onto the road where one was last on it, not over a gap and not on the head; without a road onto the ground', { timeout: 30000 }, async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const { room, cart, player } = await seated(s, ann), carts = room.data.raceCarts, { ribbon } = tracks.get('change');
    carts.place(cart, ribbon.pose(40, 0, 0.05));
    await sleep(100);
    await along(ann, cart, ribbon, 40, 20, 0.6);
    const { x, y, z } = cart, q = [cart.qx, cart.qy, cart.qz, cart.qw];
    for (let i = 1; i < 12; i++) { report(ann, cart, { x, y: y + 2 + i * 0.3, z, q }, 5); await sleep(50); }
    ann.clear();
    await ann.request(MSG.back);
    const seat = await ann.next(MSG.seat, d => d.id === cart.id), spot = {};
    assert.ok(road.near(seat.at.x, seat.at.y, seat.at.z, spot) && Math.abs(spot.h) < 0.2 && spot.ribbon === ribbon, 'on the road');
    assert.ok(axesOf(seat.at.q, {}).uy > 0.5, 'on its wheels');
    assert.ok(far(seat.at, { x, y, z }) < 15);
  } finally { await s.stop(); }
});
