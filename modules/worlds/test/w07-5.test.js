// The six worlds of the house: quick to build, open to everybody, with a way home; flowers that stay; a library in which one floats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Registries } from '../../../shared/registry.js';
import { FLAGS } from '../../../shared/constants.js';
import blocks from '../../../shared/blocks.js';
import coreShared from '../../core/shared/index.js';
import worldsShared from '../shared/index.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import { server } from '../../../tools/testkit.mjs';
import { STAGE } from '../shared/stage.js';
import { LIBRARY, LINES, hourAt, libraryZones, linesFeet, linesGrow, CLOCK } from '../shared/props-stage.js';
import { STAGE_TEMPLATES } from '../server/stage/index.js';

const reg = new Registries();
blocks(reg); coreShared(reg); worldsShared(reg);

function make(def, seed) {
  const warnings = [], w = new WorldBuilder({ reg, size: def.size, seed, name: 'Test', warn: text => warnings.push(text) }), t0 = performance.now();
  def.generate(w);
  return { w, warnings, ms: performance.now() - t0 };
}
const print = w => createHash('sha1').update(new Uint8Array(w.cells.buffer, w.cells.byteOffset, w.cells.byteLength)).update(JSON.stringify(w.props)).digest('hex');
const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(check, text, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await check()) return;
  assert.fail(text);
}

test('there is one template for each of the six', () => {
  assert.deepEqual(STAGE_TEMPLATES.map(t => t.id).sort(), STAGE.map(x => x.id).sort());
  for (const t of STAGE_TEMPLATES) assert.ok(t.size[0] <= 4 && t.size[2] <= 4 && t.rules.build === 'none', t.id);
});

for (const def of STAGE_TEMPLATES) {
  test(`${def.id} is quick, whole, and lets you in and out`, () => {
    make(def, 1);                                                                    // the first run also pays for the compiler
    const { w, warnings, ms } = make(def, 2), [x, y, z] = w.spawnPoint(), cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    assert.deepEqual(warnings, []);
    assert.ok(ms < 300, `${ms} ms`);
    for (const h of [0, 1]) assert.equal(w.get(cx, cy + h, cz), 0, 'something is in the way at the spawn');
    assert.notEqual(w.get(cx, cy - 1, cz), 0, 'no ground below the spawn');
    for (const p of w.props) assert.ok(p.x >= 0 && p.z >= 0 && p.x <= w.size[0] && p.z <= w.size[2] && p.y >= 0 && p.y <= w.size[1], `${p.type} is outside`);
    const door = w.props.find(p => p.type === 'core:portal' && p.data.world === 'overglass'), book = w.props.find(p => p.type === 'worlds:guest-book');
    assert.ok(door && book, 'a way home and a guest book');
    assert.ok(Math.hypot(door.x - book.x, door.z - book.z) < 8, 'the book lies near the door');
    assert.equal(print(w), print(make(def, 2).w), 'the same world every time');
  });
}

test('the square tells the hour by the side one stands on', () => {
  const at = hour => hourAt(CLOCK.x + Math.sin(hour / 6 * Math.PI) * 9, CLOCK.z - Math.cos(hour / 6 * Math.PI) * 9);
  for (const hour of [1, 3, 6, 9, 11.5]) assert.ok(Math.abs(at(hour) - hour) < 1e-6, `${at(hour)} is not ${hour}`);
});

test('every house of the clock has lamps behind its windows: when they burn is a matter of the hour, not of the place on the dial', () => {
  const { w } = make(STAGE_TEMPLATES.find(t => t.id === 'worlds:round-the-clock'), 1), warm = reg.blocks.get('core:window-warm').num, dark = reg.blocks.get('core:window-dark').num;
  const sides = new Map();
  for (let y = 0; y < w.size[1]; y++) for (let z = 0; z < w.size[2]; z++) for (let x = 0; x < w.size[0]; x++) {
    const n = w.get(x, y, z) & 1023, hour = Math.floor(hourAt(x + 0.5, z + 0.5)) % 12;
    if (n === warm || n === dark) sides.set(hour, [(sides.get(hour)?.[0] ?? 0) + (n === warm), (sides.get(hour)?.[1] ?? 0) + 1]);
  }
  const rows = [...sides].filter(([, [, panes]]) => panes > 20);
  assert.ok(rows.length >= 5, 'the town goes round half of the square');
  for (const [hour, [lit, panes]] of rows) assert.ok(lit > panes * 0.5 && lit < panes, `${lit} of ${panes} windows at ${hour} o'clock`);
});

test('every floor of the library weighs less, up to a jump that crosses the dome', () => {
  const zones = libraryZones(), pull = zones.map(z => z[2].gravity);
  for (let i = 1; i < pull.length; i++) assert.ok(pull[i] < pull[i - 1]);
  const top = LIBRARY.floors.at(-1), JUMP = 8.4, WALK = 5.2;
  assert.ok(2 * JUMP / top.g * WALK > 2 * top.hole + 2, 'the last jump is too short');
  for (let i = 2; i < LIBRARY.floors.length - 1; i++) assert.ok(JUMP ** 2 / 2 / LIBRARY.floors[i].g > LIBRARY.floors[i + 1].y - LIBRARY.floors[i].y + 0.5, `floor ${i} cannot be left upwards`);
});

test('the six worlds are open, and what grows in Desire Lines stays', async t => {
  const data = mkdtempSync(join(tmpdir(), 'ql-stage-'));
  let s = await server({ only: ['core', 'worlds'], data });
  t.after(async () => { await s.stop(); rmSync(data, { recursive: true, force: true }); });
  const roomOf = slug => s.kernel.rooms.all().find(r => r.world.slug === slug);
  const block = (c, x, z) => { const feet = linesFeet(x, z), full = Math.floor(feet); return c.cell(x, feet > full ? full : full - 1, z) & 1023; };
  const snow = () => s.kernel.reg.blocks.get(`core:${LINES.ground[0]}`).num;
  let ann = await s.client({ name: 'Ann', keepChunks: true }), bob = await s.client({ name: 'Bob', keepChunks: true });

  await t.test('all six exist after a start and anybody may go in', async () => {
    for (const { slug } of STAGE) {
      await bob.enter(slug);
      const room = roomOf(slug);
      assert.equal(room.world.visibility, 'public', slug);
      const kinds = room.props.all().map(p => p.type);
      assert.ok(kinds.includes('core:portal') && kinds.includes('worlds:guest-book'), slug);
    }
  });

  await t.test('the server of the library knows about the thin air', async () => {
    await bob.enter('light-library');
    const { colliders } = roomOf('light-library');
    for (const [id, , { gravity }] of libraryZones()) assert.equal(colliders.zones.get(id)?.gravity, gravity, id);
  });

  const path = [];
  await t.test('somebody has walked there before: a line leads from the gate past the place where one arrives', async () => {
    await ann.enter('desire-lines');
    await bob.enter('desire-lines');
    const [x, , z] = s.kernel.worlds.list().find(w => w.slug === 'desire-lines').spawn, [last] = LINES.walked.slice(-1);
    for (const [cx, cz] of LINES.walked) await until(() => block(bob, cx, cz) !== snow(), `nothing grows at ${cx} ${cz}`);
    assert.ok(Math.hypot(last[0] + 0.5 - x, last[1] + 0.5 - z) < 6, 'and it ends within the first steps');
    assert.equal((await bob.request('worlds.stage', { act: 'lines' })).grown, 0, 'only what people walk now is counted');
  });

  await t.test('flowers come up where Ann walks, for Bob too', async () => {
    const me = roomOf('desire-lines').players.get(ann.id) ?? [...roomOf('desire-lines').players.values()].find(p => p.name === 'Ann');
    const x = 48.5;
    let z = 78.5;
    me.teleport(x, linesFeet(48, 78), z, 0);
    await sleep(300);
    for (let i = 0; i < 40; i++) {
      z -= 0.22;
      const cz = Math.floor(z);
      ann.move(x, linesFeet(48, cz), z, { yaw: 0, flags: FLAGS.GROUND });
      if (path.at(-1) !== cz && cz < 77 && linesGrow(48, cz)) path.push(cz);
      await sleep(50);
    }
    assert.ok(path.length > 4);
    const seen = path.slice(0, -1);
    await until(() => seen.every(cz => block(bob, 48, cz) !== snow()), 'Bob sees no flowers on the path of Ann');
    for (const cz of seen) assert.equal(block(ann, 48, cz), block(bob, 48, cz));
    assert.equal(block(bob, 60, seen[0]), snow(), 'nobody has been there');
    assert.ok((await bob.request('worlds.stage', { act: 'lines' })).grown >= seen.length);
    await assert.rejects(bob.request('worlds.stage', { act: 'constructor' }));
  });

  await t.test('they are still there after a restart', async () => {
    const before = path.slice(0, -1).map(cz => block(bob, 48, cz)), { grown } = await bob.request('worlds.stage', { act: 'lines' });
    await s.stop();
    s = await server({ only: ['core', 'worlds'], data });
    const eve = await s.client({ name: 'Eve', keepChunks: true });
    await eve.enter('desire-lines');
    await until(() => path.slice(0, -1).every((cz, i) => block(eve, 48, cz) === before[i]), 'the path is gone');
    assert.equal((await eve.request('worlds.stage', { act: 'lines' })).grown, grown);
  });
});
