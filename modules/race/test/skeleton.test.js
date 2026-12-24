// The seams between the five parts: names, tracks both sides agree on, and a race from the sign through the first gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import { check } from '../../../shared/schema.js';
import blocks from '../../../shared/blocks.js';
import core from '../../core/shared/index.js';
import race from '../shared/index.js';
import { MSG, SCHEMA } from '../shared/ids.js';
import { MILE, houseTracks } from '../shared/defs/tracks.js';
import { crosses, isFinish, metres, nextGate } from '../shared/track.js';
import { server, sleep } from '../../../tools/testkit.mjs';

test('definitions, names and schemas hold', () => {
  const reg = new Registries();
  blocks(reg); core(reg); race(reg);
  for (const p of reg.props.where(d => d.id.startsWith('race:'))) assert.ok(check(p.schema ?? {}, p.data ?? {}).ok, `${p.id}: the defaults fit the schema`);
  for (const name of Object.values(MSG)) assert.match(name, /^race\./);
  assert.ok(check(SCHEMA.open, { track: 'mile' }).ok);
});

test('the Mile is a mile, and whoever follows a house track passes every gate once', () => {
  const { tracks, road } = houseTracks();
  assert.equal(Math.round(tracks.get('mile').length), MILE);
  for (const track of tracks.values()) {
    const run = { gate: 0, lap: 1, branch: '' }, first = track.gates[0].s, start = road.ribbons.includes(track.ribbon) ? track.grid[0] : null;
    assert.ok(start && track.grid.length === 8, track.id);
    let done = false, passed = 0, old = null, most = -Infinity;
    const spot = {};
    assert.ok(road.near(start.x, start.y, start.z, spot), 'the grid stands on the road');
    for (let s = spot.s; s < spot.s + track.length * track.laps + 40 && !done; s += 1.5) {
      const p = track.ribbon.point(s, 0, 0.05), step = nextGate(track, run);
      if (old && step && crosses(step.gate, old, p) >= 0) { run.gate = step.index; run.lap = step.lap; passed++; done = isFinish(track, step); }
      const m = metres(track, run, p);
      assert.ok(m >= most - 3 || done, `${track.id}: the way never shrinks`); most = Math.max(most, m);
      old = p;
    }
    assert.ok(done, `${track.id} ends`); assert.equal(passed, track.closed ? track.gates.length * track.laps : track.gates.length - 1); assert.equal(first, 0);
    for (const b of track.branches) for (const s of [0, b.ribbon.length]) {
      const e = b.ribbon.at(s, {}), q = {};
      assert.ok(road.near(e.x, e.y, e.z, q) && Math.abs(q.h) < 0.6, 'a branch begins and ends on the road');
    }
  }
});

test('from the sign to the third gate: seated, held, let go, timed', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const track = houseTracks().tracks.get('change'), { race: id } = await ann.request(MSG.open, { track: 'change' });
    assert.ok(id);
    const seat = await ann.next(MSG.seat, d => d.id && d.hold);
    const room = s.kernel.rooms.all().find(r => r.players.has(ann.me.id)), ent = room.ents.get(seat.id);
    assert.ok(seat.hold > 0 && Math.hypot(seat.at.x - track.grid[0].x, seat.at.z - track.grid[0].z) < 0.1);
    assert.equal(ent.owner, ann.me.id);
    const from = { x: ent.x, z: ent.z }, spot = {};
    houseTracks().road.near(seat.at.x, seat.at.y, seat.at.z, spot);
    const send = at => { const p = track.ribbon.pose(at, spot.u, 0.05); ann.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: 0, vy: 0, vz: 0 }); };
    send(spot.s + 1.5);
    await sleep(100);
    assert.ok(Math.hypot(ent.x - from.x, ent.z - from.z) < 0.01, 'nobody leaves the grid before GO');
    await sleep(Math.max(0, seat.hold - room.now) + 60);
    let at = spot.s, last = null;
    for (let i = 0; i < 90 && !(last?.gate >= 2); i++) { send(at += 1.5); await sleep(50); last = ann.got(MSG.run).at(-1); }
    assert.ok(last.gate >= 2, `gate ${last.gate}`); assert.ok(last.splits[1] > last.splits[0] && last.splits[0] > 0);
    ann.clear();
    await ann.request(MSG.back);
    const again = await ann.next(MSG.seat, d => d.id), gate = track.gates[last.gate];
    assert.ok(Math.hypot(again.at.x - gate.x, again.at.z - gate.z) < 5, 'back means the last gate');
    await ann.request(MSG.leave);
    assert.equal(room.ents.get(seat.id) ?? null, null, 'a cart of a race goes with its driver');
  } finally { await s.stop(); }
});
