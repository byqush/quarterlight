// The first block: what counts as one, and that it counts once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';

const STONE = 3;

test('the first block is one that somebody lays: not a hole, not a stroke of earth, and only once', async () => {
  const s = await server({ only: ['core', 'accounts', 'build'] });
  try {
    const world = await s.kernel.worlds.create({ name: 'First', template: 'core:void', ownerId: null, visibility: 'public', rules: { build: 'everyone' } });
    const ann = await s.client({ name: 'Ann' }), told = [];
    await ann.enter(world.slug);
    s.kernel.bus.on('build:first', e => told.push(e.userId));
    const room = s.kernel.rooms.byWorld(world.id)[0], edit = cells => room.edit(cells, { by: ann.me.id });
    room.edit([60, 40, 60, STONE]);
    assert.deepEqual(told, [], 'a machine has no first block');
    edit([60, 40, 60, 0]);
    assert.deepEqual(told, [], 'taking something away');
    await ann.request('accounts.earth', { on: true });
    edit([61, 40, 60, STONE]);
    assert.deepEqual(told, [], 'earth that a tool has moved');
    await ann.request('accounts.earth', { on: false });
    edit([62, 40, 60, STONE]); edit([63, 40, 60, STONE]);
    assert.deepEqual(told, [ann.me.id]);
  } finally { await s.stop(); }
});
