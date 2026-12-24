// "Show me my door": the server puts whoever asks in front of the door of a world, wherever it stands in the city.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';

test('worlds: the way to the door of a world', async t => {
  const s = await server({ only: ['core', 'worlds'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' }), { kernel: k } = s;
  await ann.enter('overglass');
  const { card } = await ann.request('worlds.create', { name: 'Borrowed Afternoon', template: 'core:studio', seed: 7 });
  const room = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0], me = () => room.players.get(ann.me.id);
  await assert.rejects(ann.request('worlds.door', { world: card.id }), /no door in the ring right now\. The atlas/);

  // A sign that names the world is no door; the prop has to say that one steps through it.
  const [sx, sy, sz] = room.world.spawn;
  room.props.add({ type: 'core:portal', x: sx + 14, y: sy, z: sz + 3, yaw: Math.PI / 2, data: { world: card.slug } }, { save: false });
  const { at } = await ann.request('worlds.door', { world: card.id });
  assert.deepEqual(at.map(v => Math.round(v * 10)), [sx + 14, sy, sz + 3].map(v => Math.round(v * 10)));
  const far = Math.hypot(me().x - at[0], me().z - at[2]);
  assert.ok(far > 2 && far < 9, `${far} metres from the door`);
  assert.ok(Math.abs(me().yaw - Math.PI / 2) < 0.01, 'and looks at it');
});
