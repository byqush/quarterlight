// The queue of spectacles and the choreography. The queue runs against a kernel made of a clock one can turn; everything else is pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpectacle } from '../server/spectacle.js';
import { KINDS, LEAD_MS, TELL, TEXT } from '../shared/messages.js';
import { BATTERY } from '../shared/props.js';
import { BURSTS, COUNT, COURSE, FLASH_MS, FUSE_MS, LIFE, SHAPES, batteryShots, cues, dips, lasts, mood, skyShots, stars } from '../shared/shows.js';
import { DEFAULT_ENV } from '../../../shared/constants.js';
import { createParticles } from '../../../client/kernel/fx-particles.js';

/** Just enough kernel: a clock, timers that run when it is turned, a bus, and a list of what was sent. */
function stage() {
  let time = 1e6, count = 0;
  const timers = [], sent = [], listeners = new Map(), handlers = {};
  const k = {
    now: () => time, uid: p => `${p}-${++count}`, after: (ms, fn) => { timers.push({ at: time + ms, fn }); },
    fail(message) { throw new Error(message); }, tryUse: () => null,
    net: { toAll: (type, d) => sent.push({ type, d, time }) },
    bus: { on(e, fn) { listeners.set(e, fn); }, once() {} },
    props: { handle: (type, h) => { handlers[type] = h; } }, reg: { kind: () => ({ add() {} }) },
  };
  const api = createSpectacle(k);
  return {
    ...api, sent, handlers,
    go(ms) {
      const end = time + ms;
      for (;;) {
        const next = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        timers.splice(timers.indexOf(next), 1);
        time = next.at;
        next.fn();
      }
      time = end;
    },
    join(room = { data: {} }, event = 'room:join') { const got = []; listeners.get(event)({ room, player: { send: (type, d) => got.push({ type, d }) } }); return got; },
    get time() { return time; },
    kinds: () => sent.map(s => s.d.kind),
  };
}

test('one at a time, announced ahead, and never two that overlap', () => {
  const s = stage();
  assert.equal(s.spectacle('quarter', { name: 'Ann' }), true);
  assert.equal(s.spectacle('quarter', { name: 'Bob' }), true);
  assert.deepEqual(s.kinds(), ['quarter']);
  assert.equal(s.sent[0].d.at, s.sent[0].time + LEAD_MS);
  s.go(120000);
  assert.deepEqual(s.sent.map(x => x.d.name), ['Ann', 'Bob']);
  assert.ok(s.sent[1].d.at >= s.sent[0].d.at + s.sent[0].d.ms);
  assert.equal(s.now(), null);
});

test('what waits is ordered by rank, and by arrival among equals; what runs is never cut off', () => {
  const s = stage();
  s.spectacle('fireworks');
  s.spectacle('quarter', { name: 'first' });
  s.spectacle('grey');
  s.spectacle('finale');
  s.spectacle('quarter', { name: 'second' });
  assert.equal(s.now().kind, 'fireworks');
  s.go(400000);
  assert.deepEqual(s.sent.map(x => x.d.name || x.d.kind), ['fireworks', 'finale', 'first', 'second', 'grey']);
});

test('the same kind does not come again before its pause is over', () => {
  for (const kind of ['grey', 'fireworks', 'ignite']) {
    const s = stage(), { ms, gap } = KINDS[kind];
    assert.equal(s.spectacle(kind), true);
    assert.equal(s.spectacle(kind), false, `${kind} while it runs`);
    s.go(LEAD_MS + ms + gap - 50);
    assert.equal(s.spectacle(kind), false, `${kind} just before the pause ends`);
    s.go(100);
    assert.equal(s.spectacle(kind), true, `${kind} after it`);
  }
  const s = stage();
  s.spectacle('finale');
  assert.equal(s.spectacle('grey'), true);
  assert.equal(s.spectacle('grey'), false, 'one that waits counts as well');
});

test('what belongs to a moment is dropped when the sky is taken for long, and the queue has an end', () => {
  const s = stage();
  s.spectacle('finale');
  assert.equal(s.spectacle('ignite'), false);
  let taken = 0;
  for (let i = 0; i < 100; i++) if (s.spectacle('quarter')) taken++;
  assert.equal(taken, 24);
});

test('name, line and colour are made to fit, whatever a caller sends', () => {
  const cases = [
    [{ name: `  Ann\n\u0007  of\tthe   Glass ${'x'.repeat(100)}`, text: 'y'.repeat(200), color: 'red' }, d => { assert.match(d.name, /^Ann of the Glass x+…$/); assert.equal([...d.name].length, TEXT.name); assert.equal(d.text.length, TEXT.text); assert.equal(d.color, KINDS.quarter.color); }],
    [{ name: '😀'.repeat(60) }, d => assert.equal(d.name, `${'😀'.repeat(TEXT.name - 1)}…`)],
    [{ name: { evil: true }, text: ['a'], color: 7 }, d => assert.deepEqual([d.name, d.text, d.color], ['', '', KINDS.quarter.color])],
    [{ name: 42, color: '#AABBCC' }, d => assert.deepEqual([d.name, d.color], ['42', '#aabbcc'])],
    [{ color: '#fff' }, d => assert.equal(d.color, KINDS.quarter.color)],
    [null, d => assert.equal(d.name, '')],
    [undefined, d => assert.equal(d.text, '')],
  ];
  for (const [opts, look] of cases) { const s = stage(); assert.equal(s.spectacle('quarter', opts), true); look(s.sent[0].d); }
});

test('a kind that does not exist is a mistake in the code and says so', () => {
  const s = stage();
  for (const kind of ['sparkles', 'toString', '__proto__', undefined, null, {}]) assert.throws(() => s.spectacle(kind), /There is no spectacle called .* quarter, finale/);
  assert.equal(s.sent.length, 0);
});

test('whoever arrives late, or comes back after a broken line, gets the running one', () => {
  const s = stage();
  assert.deepEqual(s.join(), []);
  s.spectacle('quarter', { name: 'Ann' });
  s.go(13000);
  for (const event of ['room:join', 'room:back']) { const [got] = s.join(undefined, event); assert.equal(got.type, TELL.show); assert.deepEqual(got.d, s.sent[0].d); }
  s.go(20000);
  assert.deepEqual(s.join(), []);
});

// ── batteries ─────────────────────────────────────────────────────────────
function street(roof = null) {
  const told = [];
  return { told, data: {}, voxels: { raycast: () => roof }, send: (type, d) => told.push({ type, d }) };
}
const battery = (id = 'p1') => ({ id, x: 10, y: 2, z: 10, data: { color: '#38d6c4', shape: 'mix', count: 7 } });

test('a battery burns once, rests, and says why it does not burn', () => {
  const s = stage(), room = street(), prop = battery(), { use } = s.handlers[BATTERY];
  use(room, prop);
  assert.equal(room.told.length, 1);
  const { at, seed } = room.told[0].d, end = lasts(batteryShots(seed, 'mix', '#38d6c4', 7));
  assert.throws(() => use(room, prop), /burning already/);
  s.go(at - s.time + end + 100);
  assert.throws(() => use(room, prop), /still hot. Give it \d more seconds/);
  s.go(5000);
  use(room, prop);
  assert.equal(room.told.length, 2);
});

test('not under a roof, and not all at once', () => {
  const s = stage(), { use } = s.handlers[BATTERY];
  const inside = street({ t: 3 });
  assert.throws(() => use(inside, battery()), /open sky/);
  assert.equal(inside.told.length, 0);
  const room = street();
  for (let i = 0; i < 6; i++) use(room, battery(`p${i}`));
  assert.throws(() => use(room, battery('p9')), /full of rockets/);
  const got = s.join(room);
  assert.deepEqual(got.map(g => g.type), Array(6).fill(TELL.rockets));
  assert.deepEqual(got[0].d, room.told[0].d);
});

// ── choreography ──────────────────────────────────────────────────────────
test('the same seed gives the same rockets, down to every star', () => {
  for (const kind of Object.keys(KINDS)) assert.deepEqual(skyShots(kind, 99, '#38d6c4'), skyShots(kind, 99, '#38d6c4'));
  assert.notDeepEqual(skyShots('fireworks', 1, '#38d6c4'), skyShots('fireworks', 2, '#38d6c4'));
  const all = shot => { const out = []; stars(shot, 1, (...v) => out.push(v)); return out; };
  for (const shot of batteryShots(5, 'mix', '#ff4f7b', 12)) assert.deepEqual(all(shot), all(shot));
});

test('every spectacle is over when its time is over, for every seed', () => {
  for (const kind of Object.keys(KINDS)) {
    const course = COURSE[kind], long = KINDS[kind].ms / 1000;
    if (course.sky) assert.ok(course.sky[1] + course.turn <= long, `${kind}: the sky is back`);
    if (course.aurora) assert.ok(course.aurora[3] <= long, `${kind}: the aurora is gone`);
    if (course.words) assert.ok(course.words[0] + course.words[1] <= long, `${kind}: the sign is down`);
    const last = cues(kind, long, {});
    assert.deepEqual([last.sky, last.aurora, last.grey, last.dim], [false, 0, 0, 1], kind);
    for (let seed = 1; seed < 200; seed++) {
      const shots = skyShots(kind, seed, '#ffd27a');
      assert.ok(lasts(shots) <= KINDS[kind].ms, `${kind} with seed ${seed} ends at ${lasts(shots)}`);
      assert.ok(shots.every(s => BURSTS.includes(s.kind) && s.at >= 0 && s.rise > 0 && s.to.every(Number.isFinite)));
    }
  }
});

test('nothing flashes more than three times a second', () => {
  const calm = shots => { const lit = shots.filter(s => s.flash).map(s => s.at + s.rise).sort((a, b) => a - b); for (let i = 1; i < lit.length; i++) assert.ok(lit[i] - lit[i - 1] >= FLASH_MS); return lit.length; };
  for (let seed = 1; seed < 60; seed++) { assert.ok(calm(skyShots('finale', seed, '#ffd27a')) > 10); calm(skyShots('fireworks', seed, '#ffd27a')); for (const shape of SHAPES) calm(batteryShots(seed, shape, '#ffd27a', 12)); }
  const list = dips();
  for (let i = 0; i + 3 < list.length; i++) assert.ok(list[i + 3] - list[i] > 1);
  for (let t = 0; t < 20; t += 0.02) assert.equal(cues('grey', t, {}, true).dim, 1, 'no flicker for whoever asked for less motion');
});

test('a sky full of rockets fits into the pool, and a star stays inside its burst', () => {
  for (let seed = 1; seed < 40; seed++) for (const kind of ['finale', 'fireworks']) {
    const shots = skyShots(kind, seed, '#ffd27a').map(s => { let n = 1; stars(s, 1, () => n++); return { from: s.at, to: s.at + s.rise + LIFE[s.kind] * 1000, n }; });
    for (const s of shots) { const alive = shots.reduce((sum, o) => sum + (o.from <= s.to && o.to >= s.from ? o.n : 0), 0); assert.ok(alive < 8192, `${alive} stars`); }
  }
  for (const kind of BURSTS) stars({ kind, seed: 6, r: 10, face: 1 }, 1, (vx, vy, vz, drag, fall, life) => {
    assert.ok(Math.hypot(vx, vy, vz) / drag < 12.5, kind);
    assert.ok(life > 0 && life <= LIFE[kind] && fall >= 0);
  });
});

test('a battery keeps to its limits whatever is asked of it', () => {
  for (const count of [-4, 3, 7.4, 12, 900]) for (const shape of SHAPES) {
    const shots = batteryShots(3, shape, '#ffd27a', count, 0.7);
    assert.ok(shots.length >= COUNT[0] && shots.length <= COUNT[1]);
    assert.ok(shots[0].at >= FUSE_MS, 'nobody is surprised');
    for (const s of shots) assert.ok(s.to[1] >= 26 && s.to[1] <= 38 && Math.hypot(s.to[0], s.to[2]) < 14);
  }
});

test('the light over a world: dusk by day, the own hour by night, nothing for a small light', () => {
  assert.equal(mood('ignite', '#ffd27a', DEFAULT_ENV, 12), null);
  assert.equal(mood('quarter', '#ff4f7b', { ...DEFAULT_ENV, weather: 'rain', clouds: 0.9 }, 12).time, 19.35);
  assert.equal(mood('quarter', '#ff4f7b', DEFAULT_ENV, 23.5).time, 23.5);
  for (const kind of ['quarter', 'finale', 'grey', 'fireworks']) for (const [key, value] of Object.entries(mood(kind, '#ff4f7b', DEFAULT_ENV, 12))) {
    assert.ok(key in DEFAULT_ENV, `${kind}: ${key}`);
    assert.equal(typeof value, typeof DEFAULT_ENV[key]);
    if (typeof value === 'string' && key !== 'weather') assert.match(value, /^#[0-9a-f]{6}$/);
  }
});

// ── the particles of app.fx ───────────────────────────────────────────────
test('the buffer of particles stays short, forgets nothing that lives, and sends exactly what is new', () => {
  const uniform = { value: null }, p = createParticles({ scene: { add() {} }, uniforms: { uFogDensity: uniform, uWind: uniform, uSunDir: uniform }, noise: null });
  const { mesh } = p, { array } = mesh.geometry.attributes.pStart.data, buffer = mesh.geometry.attributes.pStart.data, card = new Float32Array(array.length);
  const add = (t, life, mark) => p.add(t, mark, 0, 0, 0, 0, 0, life, 1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0);
  const living = [];
  let t = 5, mark = 1, longest = 0;
  add(t, 60, mark); living.push([mark++, t + 60]);           // one that burns on and on must not make the list grow for ever
  for (let frame = 0; frame < 3000; frame++) {
    t += 1 / 60;
    for (let i = 0; i < 12; i++) { const life = 0.2 + (mark % 7) * 0.15; add(t, life, mark); living.push([mark++, t + life]); }
    p.update(t);
    for (const r of buffer.updateRanges) card.set(array.subarray(r.start, r.start + r.count), r.start);
    buffer.clearUpdateRanges();
    longest = Math.max(longest, mesh.geometry.instanceCount);
    if (frame % 100) continue;
    const there = new Set();
    for (let i = 0; i < mesh.geometry.instanceCount; i++) there.add(card[i * 20]);
    for (const [m, end] of living) if (end > t) assert.ok(there.has(m), `particle ${m} is missing in frame ${frame}`);
  }
  assert.ok(longest <= 256 * 6, `${longest} places for at most 800 particles`);
  p.update(t + 100);
  assert.equal(mesh.visible, false);
  assert.equal(p.used, 0);
  for (let i = 0; i < 40000; i++) add(t + 101, 5, i);         // far too many at once: the oldest give way, nothing breaks
  p.update(t + 101);
  assert.equal(mesh.geometry.instanceCount, 16384);
});
