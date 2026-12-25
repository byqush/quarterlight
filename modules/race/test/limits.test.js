// What the server refuses at the finish, and above all what it never refuses: every honest run there is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MSG } from '../shared/ids.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { FASTEST, START, impossible, stretches } from '../server/control/limits.js';
import { splitKey } from '../shared/places.js';
import { dice } from './crew.js';
import { pilot } from './pilot.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks(), ways = track => ['', ...track.branches.map(b => b.id)];
/** The pilot counts from the line, the server from GO. */
const fromGo = r => ({ ...r, line: r.splits, splits: r.splits.map(ms => ms + r.first - r.splits[0]) });
/** The best there are: the skilled ones, with and without a drift, a drift in every bend, always in somebody's wake, on every way. */
const masters = new Map([...tracks.values()].map(track => {
  const runs = [];
  for (const branch of ways(track)) for (const skill of [0.8, 0.85, 0.9, 0.95, 1]) for (const drift of [true, false]) for (const tow of [false, true]) for (const wild of drift ? [false, true] : [false]) runs.push(pilot(track, road, { branch, skill, drift, tow, wild }));
  return [track, runs.filter(r => r.ms).map(fromGo)];
}));

/** A run nobody drove: the same speed from GO to the finish. */
function even(track, speed) {
  const { gates, laps, length, closed } = track, keys = [], splits = [];
  for (let lap = 1; lap <= laps; lap++) gates.forEach((gate, i) => { if (!i && lap === 1) return; keys.push(splitKey({ lap, branch: '', gate: i })); splits.push(((lap - 1) * length + gate.s - gates[0].s + 5) / speed * 1000); });
  if (closed) { keys.push(splitKey({ lap: laps + 1, branch: '', gate: 0 })); splits.push((laps * length + 5) / speed * 1000); }
  return { keys, splits };
}

test('the least a cart needs from gate to gate is still what the best pilots need', t => {
  for (const [track, runs] of masters) {
    const least = new Map();
    for (const r of runs) for (const [name, ms] of stretches({ keys: r.keys, splits: r.line })) least.set(name, Math.min(least.get(name) ?? Infinity, ms));
    const start = Math.min(...runs.map(r => r.first));
    if (Math.abs(start - START[track.id]) > 30) t.diagnostic(`${track.id}, START: ${start}`);
    assert.ok(Math.abs(start - START[track.id]) <= 30, `${track.id}: ${start} ms to the first gate`);
    for (const branch of ways(track)) {
      const b = track.branches.find(x => x.id === branch), n = track.gates.length, names = b ? [`:${b.from}`, ...b.gates.map((_, i) => `${b.id}:${i}`), `:${b.to}`] : Array.from({ length: track.closed ? n + 1 : n }, (_, i) => `:${i % n}`);
      const now = names.slice(1).map((name, i) => Math.round(least.get(`${names[i]}>${name}`))), kept = FASTEST[track.id][branch], right = kept.length === now.length && now.every((ms, i) => Math.abs(ms - kept[i]) <= Math.max(30, ms * 0.03));
      if (!right) t.diagnostic(`${track.id}.${branch || "''"}: [${now.join(', ')}]`);
      assert.ok(right, `${track.id} ${branch}: server/control/limits.js is about another road or another cart`);
    }
  }
});

test('no honest run is ever refused: masters, beginners, every way, every manner, and a line that stutters', () => {
  for (const [track, runs] of masters) {
    assert.ok(runs.length >= 40, `${track.id}: ${runs.length}`);
    const all = [...runs, ...ways(track).flatMap(branch => [0, 0.3, 0.6].map(skill => fromGo(pilot(track, road, { branch, skill }))))], rnd = dice(17);
    for (const r of all) {
      assert.equal(impossible(track, r), '');
      // Reports that stood in a queue: a gate is noted late by up to as long as the pause was, and the next one is not.
      const late = r.splits.map(() => (rnd() < 0.2 ? 50 + rnd() * 1500 : 50)), told = r.splits.map((ms, i) => Math.round(ms + (late[i] > 50 ? late[i] * rnd() : 0)));
      for (let i = 1; i < told.length; i++) told[i] = Math.max(told[i], told[i - 1]);
      assert.equal(impossible(track, { ...r, splits: told, late }), '', 'a bad line is no lie');
    }
    // Not even with luck nobody has: every pad, every wake and every drift at once, from GO to the finish.
    for (const branch of ways(track)) { const r = fromGo(pilot(track, road, { branch, pushed: true })); assert.ok(r.ms, `${track.id} ${branch}`); assert.equal(impossible(track, r), ''); }
  }
});

test('a cart that keeps one speed through every bend, or says that it stands, was no cart', () => {
  const mile = tracks.get('mile'), change = tracks.get('change');
  for (const v of [34, 36, 40, 60]) assert.notEqual(impossible(mile, even(mile, v)), '', `the Mile at ${v}`);
  const creeps = even(mile, 40);
  assert.match(impossible(mile, { ...creeps, splits: creeps.splits.map(ms => ms + 1500) }), /where the quickest needs/, 'also with an honest start: no cart takes the loop at 40');
  for (const v of [34, 36, 44, 60]) assert.notEqual(impossible(change, even(change, v)), '', `Small Change at ${v}`);
  for (const track of tracks.values()) {
    const [r] = masters.get(track);
    assert.notEqual(impossible(track, { ...r, way: 1600, told: 0 }), ''); assert.equal(impossible(track, { ...r, way: 1600, told: 1500 }), '');
    assert.notEqual(impossible(track, { ...r, way: 1600, told: NaN }), '', 'a speed that is no number is no speed');
  }
  assert.equal(impossible({ id: 'built', gates: [], branches: [] }, { keys: [], splits: [], way: 900, told: 0 }), '', 'the road of a builder pays nothing');
});

test('the server: a forged run is not written down, not paid, takes nobody\'s place, and its driver reads why', async () => {
  const s = await server({ only: ['core', 'race'] }), change = tracks.get('change'), { laps } = change;
  change.laps = 1;
  try {
    const ann = await s.client({ name: 'Ann' }), heard = [];
    await ann.enter('chutes');
    s.kernel.bus.on('race:finish', e => heard.push(e));
    const { race } = await ann.request(MSG.open, { track: 'change' }), seat = await ann.next(MSG.seat, d => d.id && d.hold), room = s.kernel.rooms.ofUser(ann.me.id), ent = room.ents.get(seat.id), { ribbon } = change;
    await sleep(Math.max(0, seat.hold - s.kernel.now()) + 30);
    ann.clear();
    let at = ribbon.length - 5, last = s.kernel.now(), over = null, state = null;
    for (let gone = 0; gone < ribbon.length + 80 && !over; await sleep(45)) {
      const now = s.kernel.now(), go = 34 * Math.min(120, now - last) / 1000, p = ribbon.pose(ribbon.wrap(at += go), 0, 0.05);
      last = now; gone += go;
      ann.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: 0, vy: 0, vz: 0 });      // a cart that says it stands
      over = ann.got(MSG.run).find(d => !d.race) ?? null;
      state = room.state.get(`race.r.${race}`) ?? state;
    }
    assert.equal(over?.why, 'odd'); assert.equal(ann.got(MSG.done).length, 0); assert.deepEqual(heard, []);
    assert.equal(s.kernel.db.get('SELECT count(*) AS n FROM scores').n, 0);
    assert.equal(room.state.get(`race.r.${race}`)?.racers.find(r => r.id === ann.me.id)?.out, 'odd');
  } finally { change.laps = laps; await s.stop(); }
});
