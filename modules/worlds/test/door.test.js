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
  // The newest world stands behind the door under the coin, and that is what 'my door' means. An older one has a door in the ring at best.
  const newer = (await ann.request('worlds.create', { name: 'Second Helping', template: 'core:studio', seed: 8 })).card, own = room.props.all('hub:own-door')[0];
  assert.ok(own, 'the city has a door under the coin');
  assert.deepEqual((await ann.request('worlds.door', { world: newer.id })).at, [own.x, own.y, own.z]);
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
