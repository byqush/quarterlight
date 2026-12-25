// A line that stands still for some seconds and then delivers everything that was queued: that happens in every home, and it costs nobody an honest run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MSG } from '../shared/ids.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { impossible, silence } from '../server/control/limits.js';
import { pilot } from './pilot.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks(), EVERY = 50, SETTLE = 300;
const fromGo = r => ({ ...r, splits: r.splits.map(ms => ms + r.first - r.splits[0]) });

/** What the server writes down of a run when nothing arrives from a to a + d and then everything at once. A page reports every 50 ms; the times are taken as in control/races.js. */
function noted({ splits: times }, a, d) {
  const line = {}, splits = [], late = [];
  let pause = 0, heard = 0, gate = 0;
  for (let sent = EVERY; gate < times.length; sent += EVERY) {
    const since = heard, before = gate;
    heard = sent > a && sent <= a + d ? a + d : sent;
    pause = Math.max(pause, silence(line, since, heard));
    for (; gate < times.length && times[gate] <= sent; gate++) {
      const begin = Math.max(since, heard - SETTLE);
      splits.push(Math.round(begin + (heard - begin) * Math.max(0, (times[gate] - sent + EVERY) / EVERY))); late.push(pause);
    }
    if (gate > before) pause = 0;
  }
  return { splits, late };
}

test('wherever the line stands still for up to four seconds, the run counts', () => {
  for (const track of tracks.values()) for (const [branch, skill] of [['', 1], ['', 0.6], ...track.branches.map(b => [b.id, 1])]) {
    const run = fromGo(pilot(track, road, { branch, skill })), end = run.splits.at(-1);
    assert.ok(run.ms, `${track.id} ${branch}`);
    for (const d of [1000, 2500, 4000]) for (let a = 0; a < end - d; a += 200) assert.equal(impossible(track, { ...run, ...noted(run, a, d) }), '', `${track.id} ${branch}, skill ${skill}: ${d} ms at ${a}`);
  }
});

test('what is forged is still refused: a silence is given back once, and not to every gate for ever', () => {
  const mile = tracks.get('mile'), run = fromGo(pilot(mile, road, { skill: 1 })), fast = { ...run, splits: run.splits.map(ms => Math.round(ms * 0.6)) };
  assert.notEqual(impossible(mile, { ...fast, ...noted(fast, 20000 * 0.6, 3000) }), '');
});

test('the server: three seconds without a line in the middle of an honest lap, and the time is written down', async () => {
  const s = await server({ only: ['core', 'race'] }), change = tracks.get('change'), { laps } = change;
  change.laps = 1;
  try {
    const poses = [], from = 11200, stall = 3200;                 // a queue with four gates in it
    let n = 0, i = 0;
    const run = pilot(change, road, { skill: 1, look: (c, _run, t) => { if (n++ % 3 === 0) poses.push({ t: t * 1000, x: c.x, y: c.y, z: c.z, qx: c.q[0], qy: c.q[1], qz: c.q[2], qw: c.q[3], vx: c.vx, vy: c.vy, vz: c.vz }); } });
    assert.ok(run.ms);
    for (let k = 1, p = poses.at(-1); k <= 4; k++) poses.push({ ...p, t: p.t + k * 50, x: p.x + p.vx * k * 0.05, z: p.z + p.vz * k * 0.05 });         // the pilot stops at the line, a cart rolls on
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    await ann.request(MSG.alone, { on: true });
    await ann.request(MSG.open, { track: 'change' });
    const seat = await ann.next(MSG.seat, d => d.id && d.hold), ent = s.kernel.rooms.ofUser(ann.me.id).ents.get(seat.id), over = () => ann.got(MSG.done)[0] ?? ann.got(MSG.run).find(d => !d.race && d.why);
    while (i < poses.length && !over()) {
      const now = s.kernel.now() - ent.data.hold;
      if (now <= from || now >= from + stall) for (; i < poses.length && poses[i].t <= now; i++) if (poses[i].t > 0) ann.drive({ netId: ent.netId, ...poses[i] });
      await sleep(10);
    }
    const done = await ann.next(MSG.done, null, 3000).catch(() => ann.got(MSG.done)[0]);
    assert.ok(done?.ms, `no result: ${ann.got(MSG.run).find(d => d.why)?.why}`);
    assert.ok(Math.abs(done.ms - (run.ms + run.first - run.splits[0])) < 1500 || Math.abs(done.ms - run.ms) < 1500, `${done.ms} ms, driven in ${run.ms}`);
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM scores').n, 1);
  } finally { change.laps = laps; await s.stop(); }
});
