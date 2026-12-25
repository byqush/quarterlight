import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { MARKS } from './marks.js';
import { server } from '../../../tools/testkit.mjs';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const def = reg.templates.get('hub:overglass');

function city() {
  const warnings = [], w = new WorldBuilder({ reg, size: def.size, seed: 5, name: 'Overglass', warn: text => warnings.push(text) }), t0 = performance.now();
  def.generate(w);
  return { w, warnings, ms: performance.now() - t0 };
}
const { w, warnings, ms } = city();

test('the city is built in time, without a warning, and every time the same', () => {
  assert.ok(ms < 3000, `${ms} ms`);
  assert.deepEqual(warnings, []);
  assert.ok(w.props.length < 1000);
  const again = city().w;
  assert.ok(Buffer.from(w.cells.buffer).equals(Buffer.from(again.cells.buffer)));
  assert.deepEqual(again.props, w.props);
});

test('hub blocks keep to their numbers', () => {
  for (const b of reg.blocks.all()) if (b.id.startsWith('hub:')) assert.ok(b.num >= 800 && b.num <= 849, b.id);
});

test('no mark has moved: other squads build on these places', () => {
  const r = v => Math.round(v * 100) / 100, now = Object.entries(w.marks).flatMap(([name, list]) => list.map(m => JSON.stringify([name, r(m.x), r(m.y), r(m.z), r(m.data?.yaw ?? 0)])));
  for (const mark of MARKS) assert.ok(now.includes(JSON.stringify(mark)), `${mark} is gone or somewhere else`);
});

test('every mark the other squads build on is there, with free space above the ground', () => {
  const counts = { board: 1, 'coin-plaque': 1, 'arcade-door': 1, 'arcade-front': 3, 'club-door': 1, 'arena-door': 1, 'race-door': 1, 'race-display': 1, 'repair-door': 1, 'repair-front': 1, 'market-stall': 6, portal: 12,
    'own-door': 1, 'stairs-door': 1, 'light-door': 1, 'create-door': 1, mirror: 1, notice: 3, busker: 1, lookout: 1, 'amalgam-office': 1, 'tram-stop': 4, arcade: 1, club: 1, arena: 1, race: 1, 'repair-shop': 1, market: 1 };
  for (const [name, n] of Object.entries(counts)) assert.equal(w.marks[name]?.length, n, name);
  assert.equal(Object.keys(w.marks).filter(m => m.startsWith('folk-')).length, 14);
  for (const [name, list] of Object.entries(w.marks)) {
    if (['board', 'glass', 'lookout'].includes(name)) continue;
    for (const m of list) {
      const x = Math.floor(m.x), y = Math.floor(m.y + 0.01), z = Math.floor(m.z);
      for (const h of [0, 1].slice(m.y % 1 ? 1 : 0)) assert.equal(w.get(x, y + h, z), 0, `${name} at ${m.x}, ${m.y}, ${m.z} is inside a block`);
      assert.notEqual(w.get(x, y - (m.y % 1 ? 0 : 1), z), 0, `${name} at ${m.x}, ${m.y}, ${m.z} hangs in the air`);
    }
  }
});

test('the service tunnel is open from the pit to the alley behind the terrace', () => {
  for (let x = 216; x <= 318; x++) {
    const y = x < 305 ? 28 : Math.min(40, 29 + (x - 305));
    assert.ok([0, 1].every(h => w.get(x, y + h, 209) === 0), `something is in the way at ${x}, ${y}`);
  }
});

test('whoever turns round on the arrival pad sees that somebody lives there, and every way stays open', () => {
  const T = 56, pad = w.marks.lookout[0], behind = type => w.props.filter(p => p.type === type && p.y >= T && p.y < T + 3 && p.x > pad.x + 8 && Math.abs(p.z - pad.z) < 12);
  for (const [type, n] of [['core:bench', 2], ['core:tree-cherry', 2], ['core:lamp-low', 4], ['hub:goods', 3], ['hub:door', 1]]) assert.ok(behind(type).length >= n, `${behind(type).length} ${type} behind the pad`);
  assert.equal(behind('hub:door')[0].data.card, true, 'the stall is shut for tonight and says so');
  // two abreast from the pad to the arch, to the door of the stall, to MAKE A WORLD and to the mirror
  const open = (x, z) => { for (const y of [T, T + 1]) assert.equal(w.get(Math.floor(x), y, Math.floor(z)), 0, `a block in the way at ${x.toFixed(1)}, ${z.toFixed(1)}`); };
  const walk = (...points) => points.slice(1).forEach(([bx, bz], i) => { const [ax, az] = points[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2); for (let k = 0; k <= n; k++) for (const o of [-0.7, 0.7]) open(ax + (bx - ax) * k / n, az + (bz - az) * k / n + o); });
  const make = w.marks['create-door'][0], mirror = w.marks.mirror[0];
  walk([pad.x, pad.z], [308, pad.z], [312.5, 195.2]);
  walk([pad.x, pad.z], [296, make.z + 2], [make.x, make.z]);
  walk([pad.x, pad.z], [296, mirror.z - 3], [mirror.x, mirror.z]);
});

let s;
before(async () => { s = await server({ only: ['core', 'hub'] }); });
after(() => s?.stop());
const doorsOf = room => room.props.all('core:portal').filter(p => !p.by).map(p => p.data.world);

test('twelve doors: house worlds first, then the worlds of players, and a world keeps its door', async () => {
  const ann = await s.client({ name: 'Ann' });
  await ann.enter('overglass');
  const room = [...s.kernel.rooms.byWorld(s.kernel.worlds.bySlug('overglass').id)][0], first = doorsOf(room);
  assert.equal(first.length, 12);
  assert.equal(first.filter(r => r.startsWith('show:')).length, 8);
  assert.ok(!first.includes('show:hub:overglass'));

  const mine = await s.kernel.worlds.create({ name: 'Mine', template: 'core:void', ownerId: ann.me.id, visibility: 'public' });
  await s.kernel.worlds.create({ name: 'Hidden', template: 'core:void', ownerId: ann.me.id, visibility: 'private' });
  await new Promise(r => setTimeout(r, 2000));
  const second = doorsOf(room), at = second.indexOf(mine.id);
  assert.ok(at >= 0, 'a public world gets a door');
  assert.equal(second.filter(r => r && !r.startsWith('show:')).length, 1, 'a private one does not');
  first.forEach((ref, i) => { if (ref) assert.equal(second[i], ref, 'the other doors stay'); });

  const door = room.props.all('core:portal')[at];
  room.players.get(ann.me.id).teleport(door.x + Math.sin(door.yaw), door.y, door.z + Math.cos(door.yaw));
  assert.deepEqual(await ann.request('prop.use', { id: door.id }), { world: mine.id });

  await s.kernel.worlds.remove(mine.id);
  await new Promise(r => setTimeout(r, 2000));
  assert.ok(!doorsOf(room).includes(mine.id), 'a removed world leaves its door');
});
