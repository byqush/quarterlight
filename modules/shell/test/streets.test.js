// The mark that leads through the streets, in the real city: a body walks blindly towards it and has to arrive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../../../tools/testkit.mjs';
import { createStreets } from '../client/hud/streets.js';

const OFFICE = { x: 228.5, y: 40.05, z: 121.5 };       // behind the desk of Amalgamated Amusements: every straight way out of here ends at a wall
const LANDING = { x: 262, y: 40.05, z: 192 };          // where people come down from the terrace
const BODY = 0.3, PACE = 0.1, MOST = 6000;

test('the mark leads along the street to the door, and out of a house first', async t => {
  const s = await server({ modules: ['core', 'hub', 'shell'] });
  t.after(() => s.stop());
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const room = s.kernel.rooms.ofUser(ann.me.id), blocks = room.voxels, door = name => { const { x, y, z } = room.world.marks[name][0]; return { x, y: y + 3, z }; };
  let clock = 0, slug = 'overglass';
  t.mock.method(performance, 'now', () => clock);
  const player = { ...LANDING }, app = { voxels: { world: blocks }, player, store: { get: () => ({ slug }) } }, m = {};
  const free = (x, z) => [[BODY, BODY], [-BODY, BODY], [BODY, -BODY], [-BODY, -BODY]].every(([a, b]) => !blocks.solid(Math.floor(x + a), Math.floor(player.y + 1.3), Math.floor(z + b)));
  /** One picture: where the mark hangs now, and whether that is a corner. */
  const frame = (streets, one, goal) => { clock += 16; Object.assign(m, goal, { more: 0 }); streets.work(); return streets.lead(one, m); };
  /** Frames until a body that knows nothing but the mark stands before the goal. */
  function follow(goal) {
    const streets = createStreets(app), one = streets.follow();
    for (let n = 0; n < MOST; n++) {
      if (Math.hypot(goal.x - player.x, goal.z - player.z) < 8) return n;
      frame(streets, one, goal);
      if (n < 90) continue;                                                // it looks around first
      const dx = m.x - player.x, dz = m.z - player.z, d = Math.hypot(dx, dz) || 1, x = player.x + dx / d * PACE, z = player.z + dz / d * PACE;
      if (free(x, player.z)) player.x = x;
      if (free(player.x, z)) player.z = z;
    }
    return Infinity;
  }
  for (const [from, start] of Object.entries({ office: OFFICE, landing: LANDING })) for (const name of ['race-door', 'arcade-door']) {
    Object.assign(player, start);
    assert.ok(follow(door(name)) < MOST, `from the ${from} to ${name}, stuck at ${Math.round(player.x)}, ${Math.round(player.z)}`);
  }

  const goal = door('race-door'), streets = createStreets(app), one = streets.follow();
  Object.assign(player, OFFICE);
  let led = false;
  for (let n = 0; n < 200; n++) led = frame(streets, one, goal);
  assert.ok(led && m.more > 20, 'the goal is behind walls: the mark stands somewhere on the way');
  assert.ok(Math.hypot(m.x - player.x, m.z - player.z) < 25, 'and near, at the way out');
  Object.assign(player, { y: 56 });
  for (let n = 0; n < 40; n++) led = frame(streets, one, goal);
  assert.equal(led, false, 'from the terrace one sees across the houses');
  Object.assign(player, OFFICE);

  // Somebody walks behind the houses, and the computer is a slow one: twelve pictures a second. The search must not begin anew at each of their steps.
  const walker = createStreets(app), way = walker.follow();
  Object.assign(player, LANDING);
  let first = 0;
  for (let n = 1; n < 120 && !first; n++) {
    clock += 83;
    Object.assign(m, { x: 150 + n * 0.108, y: 43, z: 100 + n * 0.043, more: 0 });
    walker.work();
    if (walker.lead(way, m)) first = n * 83;
  }
  assert.ok(first && first < 5000, `led after ${first} ms`);

  // Nobody can walk to a roof: the search is given up, and rests before it tries again.
  const vain = createStreets(app), roof = vain.follow();
  let busy = 0;
  for (let n = 0; n < 1500; n++) { frame(vain, roof, { x: 230, y: 62, z: 121 }); if (vain.busy) busy++; }
  assert.ok(busy > 0 && busy < 1000, `${busy} of 1500 pictures spent on a way that is not there`);
  Object.assign(player, OFFICE);
  slug = 'somewhere';
  assert.equal(frame(streets, one, goal), false, 'only the city has streets');
});
