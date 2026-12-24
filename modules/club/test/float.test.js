// The Drop: what counts as a dance step, when the weight goes, who is told, and that the lamps keep their promise. Owner: W17.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evening, CYCLE_MS, PLAN, BAR_MS, floatBars } from '../shared/drop.js';
import { EPOCH, nearestBeat, timeOf } from '../shared/beat.js';
import { MSG, STATE } from '../shared/ids.js';
import { Charge, WINDOW } from '../server/float/charge.js';
import { partAt, serverZone } from '../server/float.js';
import { Soft, newShow, show, words } from '../client/float/program.js';
import { GLOBE, ringBoxes } from '../shared/defs/float.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const START = EPOCH + 100 * CYCLE_MS, DROP = START + PLAN.drop * BAR_MS;
const beatOf = ms => nearestBeat(ms, 120).beat;
/** Everybody jumps on every `every`-th beat from the start of the evening until the hush. */
function dance(people, { every = 2, off = 20 } = {}) {
  const c = new Charge();
  for (let b = 0; b < PLAN.drop * 4 - 1; b += every) {
    const now = START + b * 500 + off;
    for (let i = 0; i < people; i++) c.jump({ id: `p${i}`, beat: beatOf(now), off, now, onFloor: true, part: evening(now).part });
  }
  return c.power();
}

test('one person who jumps on the beat fills the ring within one evening', () => {
  assert.equal(dance(1), 1);
  assert.equal(dance(1, { every: 4 }), 1, 'also with one jump a bar');
  assert.equal(dance(12), 1, 'a full floor too');
  assert.ok(dance(1, { every: 16 }) < 0.5, 'a jump now and then is not enough');
  assert.equal(new Charge().power(), 0);
  assert.equal(floatBars(0), 8);
});

test('more people have less to do each, but it stays work', () => {
  const need = n => { const c = new Charge(); let jumps = 0; for (let b = 0; c.power() < 1 && b < 400; b++) for (let i = 0; i < n; i++) { c.jump({ id: i, beat: b, off: 0, now: timeOf(b, 120), onFloor: true, part: 'groove' }); jumps++; } return jumps / n; };
  assert.ok(need(1) > 25 && need(1) < 45, `alone ${need(1)}`);
  assert.ok(need(10) < need(1) && need(10) > need(1) / 3, `ten people ${need(10)} each`);
});

test('what cannot be true does not count', () => {
  const c = new Charge(), now = START + 20000, beat = beatOf(now), good = { id: 'a', beat, off: 0, now, onFloor: true, part: 'groove' };
  assert.match(c.jump({ ...good, onFloor: false }), /floor/);
  assert.match(c.jump({ ...good, beat: beat + 4 }), /in time/);
  assert.match(c.jump({ ...good, beat: beat - 4 }), /in time/);
  assert.match(c.jump({ ...good, off: 200 }), /off the beat/);
  for (const part of ['hush', 'float', 'landing']) assert.match(c.jump({ ...good, part }), /rests/);
  assert.equal(c.value, 0);
  assert.ok(c.jump(good) > 0);
  assert.match(c.jump(good), /counted/);
  assert.match(c.jump({ ...good, beat: beat - 1 }), /counted/, 'nor one from before it');
  assert.ok(c.jump({ ...good, id: 'b' }) > 0, 'somebody else has beats of their own');
  assert.ok(WINDOW <= 1500);
});

test('on the server the weight goes earlier and comes back later than in any browser', () => {
  for (const power of [0, 0.5, 1]) {
    const of = () => power, land = DROP + floatBars(power) * BAR_MS;
    assert.equal(serverZone(DROP - 450, of), null);
    for (let t = DROP - 390; t < land + 990; t += 50) assert.equal(serverZone(t, of)?.mode, 'zero', `power ${power}, ${t - DROP} ms`);
    assert.equal(serverZone(land + 1500, of).gravity, 3);
    assert.equal(serverZone(land + 4000 + 1100, of), null);
  }
  assert.equal(partAt(DROP - 100, () => 0), 'hush');
});

// ── the lamps ─────────────────────────────────────────────────────────────
/** Everything a lamp does through one evening at 60 pictures a second, as rows of numbers per key. */
function watch({ flashes, calm = false, power = 1 }) {
  const out = newShow(), soft = new Soft(), rows = {}, e = {};
  for (let ms = 0; ms < CYCLE_MS; ms += 1000 / 60) {
    const now = START + ms;
    show(evening(now, power, e), { charge: power * Math.min(1, ms / 90000), power, flashes, calm, now }, out);
    if (!flashes) soft.pass(out, 1 / 60);
    for (const [key, v] of Object.entries(out)) (rows[key] ??= []).push(v);
  }
  return rows;
}
/** The most turns from brighter to darker or back that lie within one second, small ripples left out. */
function turnsPerSecond(row, ripple = 0.05) {
  const at = [];
  let dir = 0, mark = row[0], most = 0;
  row.forEach((v, i) => {
    if (dir >= 0 ? v < mark - ripple : v > mark + ripple) { at.push(i); dir = dir >= 0 ? -1 : 1; mark = v; }
    else if (dir >= 0 ? v > mark : v < mark) mark = v;
  });
  for (let i = 0; i < at.length; i++) { let n = 1; while (i + n < at.length && at[i + n] - at[i] < 60) n++; most = Math.max(most, n); }
  return most;
}
const LIGHTS = ['pulse', 'groove', 'wave', 'heart', 'wash', 'beams', 'tubes', 'bulbs', 'stars', 'open'];

test('with flashes off no light changes faster than twice a second, and nothing jumps', () => {
  const rows = watch({ flashes: false, calm: true });
  for (const key of LIGHTS) {
    assert.ok(turnsPerSecond(rows[key]) <= 2, `${key}: ${turnsPerSecond(rows[key])} turns in a second`);
    let step = 0;
    for (let i = 1; i < rows[key].length; i++) step = Math.max(step, Math.abs(rows[key][i] - rows[key][i - 1]));
    assert.ok(step < 0.04, `${key} jumps by ${step}`);
  }
  for (let i = 1; i < rows.step.length; i++) if (rows.step[i] !== rows.step[i - 1]) assert.ok(rows.pulse[i] < 0.01, 'the pattern on the floor changes only in the dark');
  assert.ok(rows.chase.every(v => v === 0) && rows.shock.every(v => v === -1), 'no running bulbs, no wave');
});

test('with flashes on the beat is an event, and the hush is dark', () => {
  const rows = watch({ flashes: true });
  assert.ok(turnsPerSecond(rows.pulse) >= 3);
  const hush = Math.round((PLAN.drop * BAR_MS - 250) / (1000 / 60));
  for (const key of ['pulse', 'groove', 'wave', 'heart', 'beams']) assert.equal(rows[key][hush], 0, key);
  assert.ok(rows.bulbs[hush] > 0.9, 'only the bulbs burn');
  assert.equal(Math.max(...rows.open), 1); assert.equal(rows.open.at(-1), 0);
  assert.equal(Math.max(...watch({ flashes: true, power: 0.9 }).open), 0, 'the floor opens only for a full ring');
});

test('the ring talks in whole sentences', () => {
  const say = (ms, o) => words(evening(START + ms, o.charge), { bulbs: 96, people: 0, ...o });
  assert.equal(say(1000, { charge: 0 }), 'JUMP ON THE BEAT');
  assert.equal(say(1000, { charge: 0.5 }), '48 OF 96 BULBS. JUMP ON THE BEAT');
  assert.equal(say(1000, { charge: 1 }), 'ALL 96 BULBS. WAIT FOR IT.');
  assert.equal(say(PLAN.drop * BAR_MS - 100, { charge: 1 }), '');
  assert.equal(say(PLAN.drop * BAR_MS + 100, { charge: 1 }), 'LET GO');
  assert.equal(say(CYCLE_MS - 1000, { charge: 0, people: 3 }), 'THAT WAS 3 OF YOU. AGAIN?');
  assert.equal(say(CYCLE_MS - 1000, { charge: 0, people: 1 }), 'THAT WAS YOU. AGAIN?');
});

// ── with a real server ────────────────────────────────────────────────────
test('one Drop: refusals, power, one event with the right count, none in an empty room', async () => {
  const s = await server({ only: ['core', 'club'] }), real = s.kernel.now;
  let shift = 0;
  const jumpTo = ms => { shift += ms - s.kernel.now(); };
  try {
    s.kernel.now = () => real.call(s.kernel) + shift;
    const now = s.kernel.now(), start = EPOCH + (Math.floor((now - EPOCH) / CYCLE_MS) + 1) * CYCLE_MS, drop = start + PLAN.drop * BAR_MS;
    jumpTo(start + 4000);
    const drops = [];
    s.kernel.bus.on('club:drop', d => drops.push(d));
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    await ann.enter('float'); await bob.enter('float');
    const room = [...s.kernel.rooms.all()].find(r => r.world.slug === 'float'), [a, b] = [...room.players.values()];
    const jump = (client, more = {}) => { const at = nearestBeat(s.kernel.now(), 120); return client.request(MSG.beat, { beat: at.beat, off: 10, ...more }); };

    await assert.rejects(jump(ann), /lit floor/, 'from the corridor');
    a.x = GLOBE.x; a.z = GLOBE.z; a.y = GLOBE.floor;
    const first = await jump(ann);
    assert.ok(first.gain > 0.02 && first.gain < 0.05);
    await assert.rejects(ann.request(MSG.beat, { beat: beatOf(s.kernel.now()) + 40, off: 0 }), /in time/);
    await assert.rejects(ann.request(MSG.beat, { beat: beatOf(s.kernel.now()) - 1, off: 0 }), /counted/);

    jumpTo(drop - 700);
    await sleep(500);
    const said = room.state.get(STATE.drop);
    assert.equal(said?.people, 2); assert.ok(said.power > 0 && said.power < 0.1);
    assert.equal(room.colliders.zoneAt(b.x, b.y + 0.9, b.z, {}).mode ?? null, 'zero', 'the weight is gone on the server before the Drop');
    await sleep(600);
    assert.deepEqual(drops.map(d => [d.room.world.slug, d.count]), [['float', 2]]);
    await sleep(300);
    assert.equal(drops.length, 1, 'once');
    assert.equal(room.state.get(STATE.charge), 0, 'the ring is empty again');
    await assert.rejects(jump(ann), /rests/);

    await ann.enter('overglass').catch(() => {}); await ann.close?.(); await bob.close?.();
    await sleep(200);
    jumpTo(drop + CYCLE_MS - 300);
    await sleep(700);
    assert.equal(drops.length, 1, 'nobody there, nothing happens');
  } finally { await s.stop(); }
});

test('the ring in the air is solid all the way round and stays inside the glass', () => {
  const boxes = ringBoxes();
  for (const { c, h } of boxes) {
    assert.ok(Math.abs(Math.hypot(c[0] - GLOBE.x, c[2] - GLOBE.z) - GLOBE.ring.r) < 0.01);
    assert.ok(h[0] * 2 * boxes.length > Math.PI * 2 * GLOBE.ring.r);
  }
});
