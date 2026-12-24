// The seams between the five parts: one clock, one plan of the evening, definitions both sides agree on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { check } from '../../../shared/schema.js';
import core from '../../core/shared/index.js';
import club from '../shared/index.js';
import { EPOCH, beatAt, grade, nearestBeat, timeOf } from '../shared/beat.js';
import { BAR_MS, CYCLE_MS, PLAN, evening, floatBars, zoneOf } from '../shared/drop.js';
import { MSG, SCHEMA } from '../shared/ids.js';
import { server } from '../../../tools/testkit.mjs';

test('the club counts beats from the same moment as the music of the kernel', () => {
  const source = readFileSync(new URL('../../../client/kernel/audio-music.js', import.meta.url), 'utf8');
  const [, year, month, day] = /EPOCH = Date\.UTC\((\d+), (\d+), (\d+)\)/.exec(source);
  assert.equal(EPOCH, Date.UTC(+year, +month, +day));
});

test('beats and grades', () => {
  const at = timeOf(1000, 120);
  assert.equal(beatAt(at, 120), 1000);
  assert.deepEqual(nearestBeat(at - 30, 120), { beat: 1000, off: -30 });
  assert.equal(grade(-45).id, 'perfect'); assert.equal(grade(100).id, 'close'); assert.equal(grade(300).worth, 0);
});

test('one evening: every part comes in its order, at every power', () => {
  for (const power of [0, 0.4, 0.7, 1]) {
    const start = EPOCH + 5 * CYCLE_MS, seen = [];
    for (let ms = 0; ms < CYCLE_MS; ms += 100) {
      const e = evening(start + ms, power);
      if (seen.at(-1) !== e.part) seen.push(e.part);
      assert.equal(e.cycle, 5); assert.ok(e.k >= 0 && e.k <= 1); assert.ok(e.toDrop > 0 && e.toDrop <= CYCLE_MS);
      assert.equal(zoneOf(e.part) !== null, e.part === 'float' || e.part === 'landing');
    }
    assert.deepEqual(seen.slice(0, 6), ['groove', 'thin', 'heart', 'hush', 'float', 'landing']);
    const e = evening(start, power);
    assert.equal(e.dropAt, start + PLAN.drop * BAR_MS); assert.equal(e.landAt - e.dropAt, floatBars(power) * BAR_MS);
  }
  assert.equal(floatBars(0), 8); assert.equal(floatBars(1), 14);
});

test('definitions and schemas hold', () => {
  const reg = new Registries();
  blocks(reg); core(reg); club(reg);
  for (const p of reg.props.where(d => d.id.startsWith('club:'))) assert.ok(check(p.schema ?? {}, p.data ?? {}).ok, `${p.id}: the defaults fit the schema`);
  for (const b of reg.blocks.where(d => d.id.startsWith('club:'))) assert.ok(b.num >= 950 && b.num <= 999, b.id);
  for (const name of Object.values(MSG)) assert.match(name, /^club\./);
  assert.ok(check(SCHEMA.hits, { id: 'a', run: 1, notes: [[1, -20]] }).ok); assert.ok(!check(SCHEMA.hits, { id: 'a', run: 1, notes: [[1]] }).ok);
});

test('the Float is there and lets people in', async () => {
  const s = await server({ only: ['core', 'club'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('float');
    const world = s.kernel.worlds.bySlug('float');
    for (const mark of ['club-floor', 'club-air', 'club-deck', 'club-lanes', 'club-exit']) assert.ok(world.marks[mark]?.length, mark);
  } finally { await s.stop(); }
});
