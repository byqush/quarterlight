// Built in by somebody else: who is told, and who may climb out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { hollowAt } from '../shared/hollow.js';
import { MSG } from '../shared/ids.js';

const RED = 3;
/** A solid block of 5 x 5 x 5 around a body whose feet are in the cell x, y, z, with the two cells of the body left free. */
const around = (x, y, z, cell = RED) => { const out = []; for (let b = -1; b < 4; b++) for (let c = -2; c < 3; c++) for (let a = -2; a < 3; a++) if (a || c || b < 0 || b > 1) out.push(x + a, y + b, z + c, cell); return out; };

test('a room is closed when no way leads farther than three blocks from the feet', () => {
  const walls = new Set(), key = (x, y, z) => `${x},${y},${z}`, open = (x, y, z) => !walls.has(key(x, y, z));
  assert.equal(hollowAt([10, 10, 10], open), null);
  const cells = around(10, 10, 10);
  for (let i = 0; i < cells.length; i += 4) walls.add(key(...cells.slice(i, i + 3)));
  const room = hollowAt([10, 10, 10], open);
  assert.equal(room.top, 11);
  assert.ok(room.has(10, 11, 10) && !room.has(11, 10, 10) && room.beside(11, 10, 10) && !room.beside(12, 10, 10));
  for (const x of [11, 12]) walls.delete(key(x, 10, 10));
  assert.equal(hollowAt([10, 10, 10], open), null, 'a tunnel to the open');
  assert.notEqual(hollowAt([10, 0, 10], (x, y, z) => x === 10 && z === 10 && y < 2), null, 'below the lowest block is no way out');
});

test('whoever is built in by somebody else is told by whom and climbs out on top, and nobody else does', async () => {
  const s = await server({ only: ['core', 'build'] });
  try {
    const world = await s.kernel.worlds.create({ name: 'Shut', template: 'core:void', ownerId: null, visibility: 'public', rules: { build: 'editors', fly: false } });
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    s.kernel.worlds.setRole(world.id, ann.me.id, 'editor');
    for (const c of [ann, bob]) await c.enter(world.slug);
    const room = s.kernel.rooms.byWorld(world.id)[0], him = room.players.get(bob.me.id), [x, y, z] = [60, 40, 60], stand = () => him.teleport(x + 0.5, y + 0.01, z + 0.5);
    const told = async () => { const m = await bob.next(MSG.SHUT, null, 400).catch(() => null); return m?.by ?? null; };
    room.edit([x, y - 1, z, RED]); stand(); await sleep(60); bob.clear();
    assert.deepEqual(await bob.request(MSG.OUT), { out: false }, 'nobody has built around him');
    // A machine does it: that is part of a game.
    room.edit(around(x, y, z)); assert.equal(await told(), null);
    assert.deepEqual(await bob.request(MSG.OUT), { out: false });
    room.edit([...around(x, y, z, 0), x, y - 1, z, RED]);
    // Ann does it.
    assert.ok((await ann.edit(around(x, y, z))).ok);
    assert.equal(await told(), 'Ann');
    assert.ok((await ann.edit([x, y + 6, z, RED])).ok); assert.equal(await told(), null, 'once is enough');
    assert.deepEqual(await bob.request(MSG.OUT), { out: true });
    assert.ok(Math.abs(him.y - (y + 4)) < 0.1 && Math.abs(him.x - x - 0.5) < 0.01, `on top, at ${him.y}`);
    assert.deepEqual(await bob.request(MSG.OUT), { out: false }, 'once');
    // Opened again before he asks: he walks out himself.
    room.edit([...around(x, y, z, 0), x, y + 6, z, 0, x, y - 1, z, RED]); stand(); await sleep(60); bob.clear();
    assert.ok((await ann.edit(around(x, y, z))).ok); assert.equal(await told(), 'Ann');
    assert.ok((await ann.edit([x + 1, y, z, 0, x + 2, y, z, 0])).ok); await sleep(50);
    assert.deepEqual(await bob.request(MSG.OUT), { out: false });
  } finally { await s.stop(); }
});
