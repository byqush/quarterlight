// Rails and wires on the real server: who rides one is believed, who only says so is put back, also when it is taken away meanwhile. Owner: W03.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { RIDE } from '../shared/ids.js';

const RAIL = { type: 'motion:rail', x: 40, y: 12, z: 100, data: { dx: 0, dy: 0, dz: -40, bend: 0, sag: 0 } };
const WIRE = { type: 'motion:wire', x: 60, y: 12, z: 100, data: { dx: 0, dy: 0, dz: -40, bend: 0, sag: 0 } };

test('the server believes a rider with a line and nobody without one', async t => {
  const s = await server({ only: ['core', 'motion'] });
  t.after(() => s.stop());
  const world = await s.kernel.worlds.create({ name: 'Yard', template: 'core:studio', ownerId: null, visibility: 'public' });
  const ann = await s.client({ name: 'Ann' });
  await ann.enter(world.id);
  const [room] = s.kernel.rooms.byWorld(world.id), me = room.players.values().next().value;
  let refused = 0;
  const { teleport } = me;
  me.teleport = (x, y, z, yaw, why) => { if (why === 'refused') refused++; return teleport.call(me, x, y, z, yaw, why); };

  /** Reports a ride along z as a browser does, twenty times a second. Returns how often it was refused. */
  async function ride(mode, x, y, seconds = 1.5, v = 8) {
    me.teleport(x, y, 96, 0, 'test');
    await sleep(150);
    refused = 0;
    for (let i = 0; i * 0.05 < seconds; i++) {
      ann.move(x, y, 96 - i * 0.05 * v, { mode, vz: -v, flags: 0, warp: me.warp ?? ann.warp });
      await sleep(50);
    }
    return refused;
  }

  const rail = room.props.add(RAIL), wire = room.props.add(WIRE);
  const onRail = [40, rail.y + 0.8], onWire = [60, wire.y + 3 - RIDE.hang];
  assert.equal(await ride('grind', ...onRail), 0, 'on a rail');
  assert.equal(await ride('hook', ...onWire), 0, 'on a wire');
  assert.ok(await ride('grind', ...onWire) > 0, 'a wire is no rail');
  assert.ok(await ride('grind', 80, 8) > 0, 'no line anywhere');
  room.props.remove(rail.id);
  assert.ok(await ride('grind', ...onRail) > 0, 'the rail is gone');
});
