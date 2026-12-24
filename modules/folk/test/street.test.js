// The street: ways that hold, people who live by the clock, and nothing that runs for nobody. Owner: W19.1.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import blocks from '../../../shared/blocks.js';
import { Registries } from '../../../shared/registry.js';
import { Colliders } from '../../../shared/physics.js';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { createCommon } from '../server/common.js';
import { create } from '../server/street.js';
import { GREETINGS, ROUND, SCENES, pairOf, plan } from '../server/street/day.js';
import { LINES } from '../server/lines/index.js';
import { BUDGET, Ground } from '../server/street/ways.js';
import { MSG, STATE } from '../shared/ids.js';
import { PEOPLE, personOf } from '../shared/people.js';
import { lasts, poseAt } from '../shared/walk.js';
import { SEAMS } from '../client/figures/far.js';
import { createPlates } from '../client/figures/plates.js';
import { readFileSync } from 'node:fs';
import { calm, server, sleep, timed } from '../../../tools/testkit.mjs';

const TICK = 50;

/** A street whose clock we turn by hand: the real parts of the server on a room that is only as much of a room as they need. */
function stage(real) {
  const handlers = new Map(), ticks = new Set(), timers = new Set(), said = [], state = new Map();
  let now = 1.8e12, sets = 0;
  const k = {
    now: () => now, reg: real.reg, log: { error: (...a) => { throw a[1] ?? new Error(a[0]); }, warn() {}, info() {} },
    bus: { on: (evt, fn) => { if (!handlers.has(evt)) handlers.set(evt, []); handlers.get(evt).push(fn); }, emit: (evt, p) => { for (const fn of handlers.get(evt) ?? []) fn(p); } },
    rooms: { all: () => [room], byWorld: () => [room] }, worlds: { bySlug: () => real.world }, net: { on() {} }, modules: { list: () => [] }, tryUse: () => null,
  };
  const room = {
    world: real.world, voxels: real.voxels, colliders: real.colliders, players: new Map(), closed: false,
    get now() { return now; },
    state: { get: key => state.get(key), set: (key, v) => { sets++; state.set(key, v); }, del: key => state.delete(key), all: () => Object.fromEntries(state) },
    send: (type, d) => { if (type === MSG.bubble) said.push({ ...d, now }); },
    onTick: fn => { ticks.add(fn); return () => ticks.delete(fn); },
    every: (ms, fn) => { const t = { ms, fn, next: now + ms }; timers.add(t); return () => timers.delete(t); },
  };
  const folk = createCommon(k);
  folk.street = create(folk);
  k.bus.emit('room:open', { room });
  return {
    k, room, folk, street: folk.street, said, ticks, timers, state,
    get now() { return now; }, get sets() { return sets; },
    join(player) { const p = { id: 'ann', name: 'Ann', x: 0, y: 0, z: 0, ...player }; room.players.set(p.id, p); k.bus.emit('room:join', { room, player: p }); return p; },
    /** Lets time pass. Promises get their turn after every tick. */
    async run(ms, each) {
      for (const end = now + ms; now < end;) {
        now += TICK;
        for (const fn of [...ticks]) fn(TICK / 1000, now);
        for (const t of [...timers]) if (now >= t.next) { t.next += t.ms; t.fn(); }
        if (ticks.size || now % 500 === 0) await new Promise(setImmediate);
        each?.(now);
      }
    },
  };
}

// ── a small yard: no city needed ──────────────────────────────────────────
const reg = new Registries();
blocks(reg);
const info = buildBlockInfo(reg), num = id => (reg.blocks.get(id) ?? reg.blocks.get(`core:${id}`)).num;
function yard(build) {
  const voxels = new VoxelWorld([2, 1, 2], info), colliders = new Colliders();
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) voxels.set(x, 3, z, num('stone'));
  const box = (x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) voxels.set(x, y, z, id ? num(id) : 0); };
  build({ voxels, colliders, box });
  return stage({ voxels, colliders, reg, world: { system: true, slug: 'yard', marks: {} } });
}
async function ask(s, from, to) {
  let answer;
  s.street.route(s.room, from, to).then(a => { answer = a; });
  await s.run(60000 * (answer === undefined ? 1 : 0), () => {});
  return answer;
}

/** Every point of a way, ten to a metre: somebody fits there and has ground under the feet. */
function walkable(ground, points, what) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.1));
    for (let k = 0; k <= n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n, z = a[2] + (b[2] - a[2]) * k / n, where = `${what} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`;
      const body = ground.near(x, z, 0.3, y), foot = ground.near(x, z, 0.14, y);
      assert.ok(body === body, `nobody fits: ${where}`);
      assert.ok(Math.abs(foot - y) < 0.56, `no ground under the feet (${foot}): ${where}`);
    }
  }
}

test('a way goes round walls, up steps, over a low thing and through a door', async () => {
  const s = yard(({ box, colliders }) => {
    box(20, 4, 0, 20, 8, 63, 'brick-red');
    box(20, 4, 40, 20, 5, 40);                                               // a door of one by two
    box(40, 4, 0, 63, 4, 63, 'stone'); box(44, 5, 0, 63, 5, 63, 'stone');    // two steps up
    colliders.set('bench', [{ c: [30, 4.25, 40.5], h: [0.3, 0.25, 1.5] }]);
  });
  const way = await ask(s, [5, 4, 5], [60, 6, 40]);
  assert.ok(way);
  assert.deepEqual([way[0], way.at(-1)], [[5, 4, 5], [60, 6, 40]]);
  walkable(s.street.ways.ground(s.room), way, 'yard');
  for (let i = 1; i < way.length; i++) for (let k = 0; k <= 50; k++) {
    const x = way[i - 1][0] + (way[i][0] - way[i - 1][0]) * k / 50, z = way[i - 1][2] + (way[i][2] - way[i - 1][2]) * k / 50;
    assert.ok(Math.abs(x - 30) > 0.5 || Math.abs(z - 40.5) > 1.7, 'nobody walks through the bench or over it');
  }
  const back = await ask(s, [60, 6, 40], [5, 4, 5]);
  assert.deepEqual(back, way.toReversed(), 'the way back is known already');
});

test('an impossible way gives null: a cell, a wall too high, water, nowhere', async () => {
  const s = yard(({ box, voxels }) => {
    box(30, 4, 30, 36, 7, 36, 'brick-red'); box(31, 4, 31, 35, 7, 35);           // a room without a door
    box(50, 4, 50, 54, 5, 54, 'brick-red');                                      // a block two high
    const water = reg.blocks.all().find(b => b.liquid).num;
    for (let z = 0; z < 64; z++) for (let x = 10; x < 13; x++) voxels.set(x, 3, z, water);
  });
  assert.equal(await ask(s, [20, 4, 20], [33, 4, 33]), null);
  assert.equal(await ask(s, [33, 4, 33], [20, 4, 20]), null, 'nor out of it');
  assert.equal(await ask(s, [20, 4, 20], [52.5, 6, 52.5]), null);
  assert.equal(await ask(s, [20, 4, 20], [5, 4, 20]), null, 'nobody swims');
  assert.equal(await ask(s, [20, 4, 20], [900, 4, 20]), null);
  assert.equal(await ask(s, [20, 4, 20], [NaN, 4, 20]), null);
  assert.ok(await ask(s, [20, 4, 20], [25, 4, 45]));
});

test('something that is put into a known way is walked round', async () => {
  const s = yard(() => {}), first = await ask(s, [5, 4, 5], [40, 4, 5]);
  assert.equal(first.length, 2);
  s.room.colliders.set('cart', [{ c: [20, 5, 5], h: [1, 1, 1] }]);
  const second = await ask(s, [5, 4, 5], [40, 4, 5]);
  assert.ok(second.length > 2);
  walkable(s.street.ways.ground(s.room), second, 'round the cart');
});

// ── words and plans ───────────────────────────────────────────────────────
test('Old Pell knows his birds: number six is a he, in the street and in a talk', () => {
  const said = JSON.stringify([LINES.pell, GREETINGS.pell]).match(/number six[^"]*/gi);
  assert.ok(said.length >= 3, 'he speaks about him in both places');
  for (const text of said) assert.doesNotMatch(text, /\b(she|her)\b/i, text);
});

test('every pair of friends has its scenes, everybody a greeting, and all of it fits into a bubble', () => {
  for (const p of PEOPLE) {
    assert.equal(GREETINGS[p.id]?.length, 3, p.id);
    assert.ok(GREETINGS[p.id][2].includes('{name}'), p.id);
    for (const text of GREETINGS[p.id]) assert.ok(text.length <= 90, text);
    for (const pal of p.pals) assert.ok(SCENES[pairOf(p.id, pal)], `${p.id} and ${pal}`);
  }
  for (const [pair, scenes] of Object.entries(SCENES)) for (const [first, ...lines] of scenes) {
    assert.ok(pair.split('+').every(personOf) && pair.split('+').includes(first), pair);
    for (const text of lines) assert.ok(text.length > 5 && text.length <= 90, text);
  }
});

test('the plan of a round is the same for everybody, and nobody is in two places', () => {
  for (let n = 0; n < 200; n++) {
    const trips = plan(n), who = trips.flatMap(t => (t.with ? [t.who, t.with] : [t.who]));
    assert.deepEqual(plan(n), trips);
    assert.equal(new Set(who).size, who.length); assert.equal(who.length, 14);
    for (const t of trips) assert.ok(t.at >= 0 && t.at < ROUND && t.to.length >= 2);
  }
});

// ── the real city ─────────────────────────────────────────────────────────
let s, room;
before(async () => {
  s = await server({ only: ['core', 'hub', 'folk'] });
  room = await s.kernel.rooms.open(s.kernel.worlds.bySlug('overglass').id);
});
after(() => s?.stop());
const city = () => stage({ voxels: room.voxels, colliders: room.colliders, world: room.world, reg: s.kernel.reg });
const legs = c => PEOPLE.map(p => [p.id, c.state.get(STATE.person(p.id))]).filter(([, leg]) => leg);

test('two rounds of the city: every way is good, nobody is stuck, everybody is mostly at home, and friends meet', async () => {
  const c = city(), ground = c.street.ways.ground(c.room), glass = c.folk.mark(c.room.world, 'glass'), seen = new Set(), home = new Map(), out = {}, stood = new Map();
  c.join({ x: glass.x, y: glass.y, z: glass.z });
  let ways = 0, samples = 0, out10 = 0;
  await c.run(ROUND * 2, now => {
    if (now % 500) return;
    samples++;
    let away = 0;
    for (const [id, leg] of legs(c)) {
      const p = c.street.day.person(c.room, id), at = poseAt(leg, now, out);
      if (!seen.has(leg) && leg.p.length > 1) { seen.add(leg); ways++; walkable(ground, leg.p, id); assert.ok(lasts(leg) < 130000, `${id} walks for ever`); }
      const atHome = Math.hypot(at.x - p.home.x, at.z - p.home.z) < 0.5;
      home.set(id, (home.get(id) ?? 0) + (atHome ? 1 : 0));
      if (!atHome) away++;
      const key = atHome || at.speed > 0 ? null : leg.p.at(-1).join();
      const since = stood.get(id);
      if (!key) stood.delete(id); else if (since?.key !== key) stood.set(id, { key, now }); else assert.ok(now - since.now < 150000, `${id} is stuck at ${key}`);
      if (at.speed === 0) assert.ok(!c.street.day.inTheWay(c.room, at.x, at.z), `${id} stands on the rails`);
    }
    if (now % 10000 === 0) out10 += away;
  });
  assert.ok(ways > 20, `${ways} ways were walked`);
  for (const [id, n] of home) assert.ok(n / samples >= 0.6, `${id} was at home ${(n / samples * 100).toFixed(0)} % of the time`);
  assert.ok([...home.values()].filter(n => n < samples).length >= 12, 'nearly everybody went out');
  const scenes = c.said.filter((b, i) => c.said[i + 1] && Object.values(SCENES).flat().some(([, one, two]) => one === b.text && two === c.said[i + 1].text));
  assert.ok(scenes.length >= 4, `${scenes.length} scenes were played`);
  if (process.env.TELL) console.log({ ways, trips: [...seen].filter(l => l.p.length > 1).map(l => Math.round(lasts(l) / 1000)).join(' '), scenes: scenes.length, home: Object.fromEntries([...home].map(([id, n]) => [id, Math.round(n / samples * 100)])), awayAtOnce: (out10 / (ROUND * 2 / 10000)).toFixed(1), sets: c.sets });
});

test('nothing runs for nobody', async () => {
  const c = city(), before = c.sets;
  await c.run(20000);
  assert.equal(c.ticks.size + c.timers.size, 0); assert.equal(c.sets, before);
  c.join();
  await c.run(2000);
  assert.equal(c.timers.size, 1);
  assert.ok(c.sets > before, 'and as soon as somebody comes, people are on their way');
  c.room.players.clear();
  await c.run(20000);
  assert.equal(c.ticks.size + c.timers.size, 0);
});

/** Lets the city run until somebody walks where they may stop, and answers who. */
async function walker(c) {
  let id = null;
  for (let i = 0; i < 400 && !id; i++) {
    await c.run(500);
    id = legs(c).find(([who, leg]) => { const at = poseAt(leg, c.now, {}); return at.speed > 0 && lasts(leg) - (c.now - leg.t0) > 25000 && !c.street.day.inTheWay(c.room, at.x, at.z) && who; })?.[0] ?? null;
  }
  assert.ok(id, 'somebody walks');
  return id;
}

test('whoever is spoken to stops, looks at the player, and goes on after a goodbye or twelve seconds', async () => {
  const c = city(), out = {}, ann = c.join({ id: 'ann' }), bob = c.join({ id: 'bob', name: 'Bob' }), id = await walker(c), goal = c.state.get(STATE.person(id)).p.at(-1);
  const pose = () => c.street.where(c.room, id, out), place = () => { const at = pose(); return [at.x, at.y, at.z]; };
  const at = place(), looks = who => { const p = pose(); return Math.abs(Math.atan2(Math.sin(p.yaw - Math.atan2(p.x - who.x, p.z - who.z)), Math.cos(p.yaw - Math.atan2(p.x - who.x, p.z - who.z)))) < 0.31; };
  Object.assign(ann, { x: at[0] + 1.5, y: at[1], z: at[2] }); Object.assign(bob, { x: at[0], y: at[1], z: at[2] - 1.5 });
  c.street.hold(c.room, id, ann);
  assert.equal(pose().speed, 0); assert.ok(looks(ann));
  await c.run(8000);
  assert.deepEqual(place(), at);
  c.street.hold(c.room, id, bob);
  assert.ok(looks(bob));
  c.street.release(c.room, id, 'bob');
  assert.equal(pose().speed, 0, 'Ann still speaks'); assert.ok(looks(ann));
  await c.run(5000);
  assert.ok(pose().speed > 0, 'twelve seconds after her last word');
  assert.deepEqual(c.state.get(STATE.person(id)).p.at(-1), goal, 'to where they wanted to go');
  c.street.hold(c.room, id, ann); c.street.hold(c.room, id, ann);
  await c.run(9000); c.street.hold(c.room, id, ann); await c.run(9000);
  assert.equal(pose().speed, 0, 'asked again in time');
  c.street.release(c.room, id, 'ann');
  assert.ok(pose().speed > 0);
  c.street.release(c.room, id, 'ann'); c.street.release(c.room, 'nobody', 'ann'); c.street.hold(c.room, 'nobody', ann);
});

test('a passer-by is greeted once, by name when they are known', async () => {
  const c = city(), p = c.street.day, juno = () => p.person(c.room, 'juno');
  c.folk.talk = { friendship: user => (user === 'ann' ? 20 : 0) };
  const { home } = juno(), ann = c.join({ id: 'ann', x: home.x + 2, y: home.y, z: home.z });
  for (let i = 0; i < 1200 && !c.said.some(b => b.id === 'juno' && b.act === 'wave'); i++) await c.run(500);
  const hello = c.said.filter(b => b.id === 'juno' && b.act === 'wave');
  assert.equal(hello.length, 1); assert.ok(hello[0].text.includes('Ann'));
  await c.run(60000);
  assert.equal(c.said.filter(b => b.id === 'juno' && b.act === 'wave').length, 1, 'not again at once');
  assert.ok(ann);
});

test('people of other squads stand, are held, and go', async () => {
  const c = city(), off = c.street.add({ id: 'guest', name: 'A Guest', trade: 'Nothing', world: 'overglass', at: [192, 40, 160, 0] }), ann = c.join({ x: 194, y: 40, z: 160 });
  const { yaw } = c.street.where(c.room, 'guest');
  assert.equal(c.state.get(STATE.person('guest')).who.name, 'A Guest');
  c.street.hold(c.room, 'guest', ann);
  assert.notEqual(c.street.where(c.room, 'guest').yaw, yaw);
  c.street.release(c.room, 'guest', 'ann');
  assert.equal(c.street.where(c.room, 'guest').yaw, yaw);
  off();
  assert.equal(c.street.where(c.room, 'guest'), null);
  assert.throws(() => c.street.add({ id: 'odile', name: 'x', world: 'overglass' }));
});

test('two players see the same walk, also the one who comes in the middle of it', async () => {
  const ann = await s.client({ name: 'Ann' }), first = await ann.enter('overglass');
  const walking = () => PEOPLE.map(p => p.id).find(id => { const leg = room.state.get(STATE.person(id)); return leg.p.length > 1 && s.kernel.now() - leg.t0 > 1500 && lasts(leg) - (s.kernel.now() - leg.t0) > 5000; });
  let id;
  for (let i = 0; i < 100 && !(id = walking()); i++) await sleep(200);
  assert.ok(id, 'somebody is on the way soon after the first visitor has come');
  const bob = await s.client({ name: 'Bob' }), later = await bob.enter('overglass'), key = STATE.person(id), leg = later.state?.[key] ?? room.state.get(key);
  assert.deepEqual(JSON.parse(JSON.stringify(room.state.get(key))), leg);
  const a = poseAt(leg, s.kernel.now(), {}), b = poseAt(structuredClone(leg), s.kernel.now(), {});
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.3);
  assert.ok(first);
});

timed('ways take at most a millisecond of a tick, and the street next to nothing', async () => {
  const c = city(), marks = PEOPLE.map(p => c.folk.mark(c.room.world, `folk-${p.mark}`)).filter(Boolean);
  let tick = [];
  const all = Promise.all(marks.flatMap((m, i) => [c.street.route(c.room, m, marks[(i + 5) % marks.length])]));
  while (c.ticks.size) { c.now; for (const fn of [...c.ticks]) { const t = performance.now(); fn(0.05, c.now); tick.push(performance.now() - t); } await new Promise(setImmediate); }
  assert.ok((await all).every(Boolean));
  tick = tick.sort((a, b) => a - b);
  const most = tick[Math.floor(tick.length * 0.95)];
  assert.ok(most < 1, `95 of 100 ticks took less than ${most.toFixed(2)} ms, of ${tick.length}, the longest ${tick.at(-1).toFixed(2)}`);
  assert.ok(tick[Math.floor(tick.length * 0.99)] < 5, `99 of 100 took less than ${tick[Math.floor(tick.length * 0.99)].toFixed(2)} ms`);      // the very longest is the computer, not the street
  assert.ok(BUDGET < 1);
  c.join({ x: 192, y: 40, z: 192 });
  await c.run(5000);
  const ms = await calm(() => { const t = performance.now(); for (let i = 0; i < 200; i++) c.street.day.step(c.room); return (performance.now() - t) / 200 / 10; }, { samples: 7 });
  assert.ok(ms < 0.05, `${ms.toFixed(4)} ms per tick`);
  if (process.env.TELL) console.log({ ticks: tick.length, p50: tick[tick.length >> 1], p95: most, max: tick.at(-1), street: ms });
});

test('ground knows a slab, a deck and a table', () => {
  const voxels = new VoxelWorld([1, 1, 1], info), colliders = new Colliders();
  for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) voxels.set(x, 3, z, num('stone'));
  colliders.set('deck', [{ c: [8, 4.5, 8], h: [2, 0.5, 2] }]);
  colliders.set('table', [{ c: [20, 4.4, 20], h: [0.5, 0.4, 0.5] }]);
  const g = new Ground(voxels, colliders);
  assert.equal(g.near(8, 8, 0.35, 4), 5);
  assert.ok(Number.isNaN(g.near(20, 20, 0.35, 4)));
  assert.equal(g.near(15, 15, 0.35, 4), 4);
});

test('the material of the kernel still has the places where the far figures put their steps and colours', () => {
  const text = readFileSync(new URL('../../../client/kernel/engine-material.js', import.meta.url), 'utf8');
  for (const seam of SEAMS) assert.equal(text.split(seam).length, 2, `"${seam}" stands there exactly once`);
});

// On the phone six people stand within 180 pixels: there is room for the nearest who speaks and nobody else, and the rest must go out instead of floating off.
for (const [screen, width, apart, least, bubbles] of [['a phone', 390, 36, 1, 1], ['a wide window', 1400, 130, 5, 2]]) test(`plates and bubbles on ${screen} never overlap, keep clear of the names of players, and go out behind a wall`, t => {
  // As much of a page as the plates touch. Every element is as large as its class says.
  const node = tag => { const on = new Set(), kids = []; return { tag, kids, dataset: {}, style: { setProperty() {} }, classList: { toggle: (c, v) => v ? on.add(c) : on.delete(c), contains: c => on.has(c) }, append: (...k) => kids.push(...k), prepend: (...k) => kids.push(...k), remove() {}, querySelector: () => null, get firstChild() { return kids[0]; } }; };
  const before = { ResizeObserver: globalThis.ResizeObserver, addEventListener: globalThis.addEventListener, innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight };
  t.after(() => { for (const [key, value] of Object.entries(before)) if (value === undefined) delete globalThis[key]; else globalThis[key] = value; });
  let measured;
  Object.assign(globalThis, { ResizeObserver: class { constructor(fn) { measured = fn; } observe(el) { measured([{ target: el, borderBoxSize: [{ inlineSize: el.tag.includes('said') ? 220 : 120, blockSize: el.tag.includes('said') ? 60 : 44 }] }]); } unobserve() {} }, addEventListener() {}, innerWidth: width, innerHeight: 844 });
  let wall = false;
  const player = { x: 4.4, y: 0, z: 0, me: false, distance: 5, name: 'Bob', avatar: { height: 1.83 } };
  const folk = {
    app: { ui: { h: (tag, props, ...kids) => { const n = node(tag); n.append(...kids.filter(k => k && typeof k === 'object')); return n; }, root: node('ui') }, physics: { ray: () => wall ? {} : null }, store: { get: () => 'play' } },
    project: (x, y, z, out) => Object.assign(out, { x: x * apart + 20, y: 600 - y * 60, d: 5 + z, front: true }),
  };
  const plates = createPlates(folk), eye = { x: 4, y: 1.6, z: -5 };
  const people = Array.from({ length: 6 }, (_, i) => { const sign = plates.make({ name: `N${i}`, trade: 'x' }); return { id: `n${i}`, sign, said: i < 3 ? 'Hello.' : '', loud: false, close: false, avatar: null, look: { tall: 1 }, d: 5 + i * 0.4, pose: { x: 2 + i, y: 0, z: i * 0.4 } }; });
  for (let i = 0; i < 80; i++) { if (i % 10 === 0) plates.choose(people, [player]); plates.layout(0.05, eye); }
  const shown = people.filter(f => f.sign.on), boxes = shown.map(f => {
    const w = 60, h = 44, said = f.sign.said, x = f.sign.x, y = f.sign.y;
    return { l: Math.min(x - w, said ? x + f.sign.side - 110 : x), r: Math.max(x + w, said ? x + f.sign.side + 110 : x), t: y - h - (said ? 69 : 0), b: y };
  });
  assert.ok(shown.length >= least, `${shown.length} plates are shown`);
  assert.equal(shown.filter(f => f.sign.said).length, bubbles, 'three speak, two are read at most');
  for (const f of shown) assert.ok(f.sign.spot.y - f.sign.y <= (f.sign.said ? 124 : 64) + 1, 'a plate stays near its head');
  boxes.push({ l: 4.4 * apart, r: 4.4 * apart + 40, t: 600 - 2.11 * 60 - 30, b: 600 - 2.11 * 60 });
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => assert.ok(a.r <= b.l + 1 || b.r <= a.l + 1 || a.b <= b.t + 1 || b.b <= a.t + 1, `${i} and ${i + 1 + j} overlap: ${JSON.stringify([a, b])}`)));
  for (const b of boxes) assert.ok(b.l >= -80 && b.r <= width + 80);
  wall = true;
  for (let i = 0; i < 40; i++) plates.layout(0.05, eye);
  assert.equal(people.filter(f => f.sign.on).length, 0, 'nobody is read through a wall');
});
