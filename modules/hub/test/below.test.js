// Above and below: the way over the roofs, the coinway, loose change and the lever. The places of the coins are looked up on the server, as nobody else can. Owner: W12.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { SHAPE, cellNum, cellShape } from '../../../shared/cells.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { createClear } from '../client/below/clear.js';
import { COINS, MARK, coinsIn } from '../server/below/places.js';
import { railsOf, ridesOf } from '../shared/defs/below.js';
import { EVENT, MSG, PROP, STATE } from '../shared/ids.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const made = new Map();
/** A world of this module as its generator makes it. */
function worldOf(id) {
  if (!made.has(id)) { const def = reg.templates.get(id), w = new WorldBuilder({ reg, size: def.size, seed: 5, name: id, warn: text => assert.fail(text) }); def.generate(w); made.set(id, w); }
  return made.get(id);
}
const city = () => worldOf('hub:overglass'), below = () => worldOf('hub:underglass');
const G = 40, M = 192;

/** Everywhere somebody comes on foot: level, down, up a step or a ladder, never with a jump. Sheets count as walls. */
function reach(w, from, steps = 4e6) {
  const rungs = reg.blocks.get('core:rungs').num, seen = new Set(), key = (x, y, z) => (y * 512 + z) * 512 + x;
  const open = (x, y, z) => w.get(x, y, z) === 0, solid = (x, y, z) => w.get(x, y, z) !== 0;
  const stands = (x, y, z) => solid(x, y - 1, z) && open(x, y, z) && open(x, y + 1, z), isStep = (x, y, z) => { const s = cellShape(w.get(x, y, z)); return solid(x, y, z) && (s === SHAPE.STAIRS || s === SHAPE.SLAB || s === SHAPE.SLOPE); };
  const list = [from.map(Math.floor)];
  seen.add(key(...list[0]));
  const go = (x, y, z) => { const k = key(x, y, z); if (!seen.has(k)) { seen.add(k); list.push([x, y, z]); } };
  for (let i = 0; i < list.length && i < steps; i++) {
    const [x, y, z] = list[i];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, b = z + dz;
      if (stands(a, y, b)) go(a, y, b);
      else if (stands(a, y - 1, b) && open(a, y + 1, b)) go(a, y - 1, b);
      else if (stands(a, y + 1, b) && open(x, y + 2, z) && isStep(a, y, b)) go(a, y + 1, b);
      else if (cellNum(w.get(a, y, b)) === rungs) { let h = y; while (cellNum(w.get(a, h, b)) === rungs && open(x, h + 1, z)) h++; if (stands(a, h, b)) go(a, h, b); }
      if (cellNum(w.get(x, y - 1, z)) === rungs && open(a, y, b) && open(a, y + 1, b) && open(a, y - 1, b)) { let h = y; while (h > 1 && open(a, h - 1, b)) h--; if (stands(a, h, b)) go(a, h, b); }
    }
  }
  return { has: (x, y, z) => seen.has(key(Math.floor(x), y, Math.floor(z))) };
}
let walked = null;
const onFoot = () => (walked ??= reach(city(), [192, 40, 262]));

test('the brass of a chute gives way to the lens of whoever stands behind his own figure, and to nobody else', () => {
  class Vector4 { set(...v) { this.v = v; } }
  const app = { engine: { THREE: { Vector4 }, camera: { position: { x: 210, y: 42, z: 216 } } }, camera: { mode: 'third' }, player: { x: 210, y: 40, z: 212, avatar: { height: 1.7 } } };
  const gap = createClear(app), shader = 'varying vec3 vWorld;\nvoid main() {\n  gl_FragColor = vec4(1.0);\n}', brass = gap.teach({ fragmentShader: shader, uniforms: {} }), sees = () => { gap.look(); return brass.uniforms.uFigure.value.v[3]; };
  assert.match(brass.fragmentShader, /void main\(\) \{\s+float keep = hubClear\(\);\s+if \(keep [^\n]*discard;/);
  assert.equal(sees(), 1.7);
  app.camera.mode = 'first'; assert.equal(sees(), 0, 'in the first person there is no figure to see');
  app.camera.mode = 'third'; app.engine.camera.position.x = 260; assert.equal(sees(), 0, 'a lens far away does not look at it');
  assert.throws(() => gap.teach({ fragmentShader: 'void main() {}', uniforms: {} }), /shader/);
});

test('from the south avenue one walks up THE WAY UP, over at least five more roofs, and into a chute', () => {
  const w = city(), foot = onFoot(), coin = id => w.marks[MARK].find(m => m.data.id === id);
  const first = coin(37);
  assert.ok(first.y > G + 10 && foot.has(first.x, first.y, first.z), 'the first coin lies on the roof of THE WAY UP');
  for (const id of [12, 51, 8]) { const c = coin(id); assert.ok(foot.has(c.x, c.y, c.z), `coin ${id} at ${c.x}, ${c.y}, ${c.z}`); }
  // roofs are plains of reached ground high above the street: count those that are not connected on one level
  const plains = new Set();
  for (let z = 240; z < 350; z += 2) for (let x = 204; x < 290; x += 2) { const y = w.top(x, z); for (let h = Math.max(G + 11, y - 6); h <= y; h++) if (foot.has(x, h, z) && foot.has(x + 1, h, z) && foot.has(x, h, z + 1)) plains.add(`${h}:${Math.floor(z / 11)}:${Math.floor(x / 14)}`); }
  assert.ok(plains.size >= 6, `${plains.size} roofs`);
  const gate = w.marks.coinway.find(m => m.data.id === 'avenue');
  assert.ok(gate && foot.has(gate.x, gate.y, gate.z), 'the belt of the avenue chute can be reached');
});

test('the chutes begin and end where somebody can get on and off, and nothing stands in their way', () => {
  const w = city(), lines = w.marks.coinway;
  assert.ok(lines.length >= 2 && lines.length <= 3);
  for (const [world, list] of [[w, lines], [below(), below().marks.coinway]]) for (const { data: { id, points } } of list) {
    points.forEach(([x, y, z], i) => {
      if (!i) return;
      for (const dx of [-0.35, 0.35]) for (const dz of [-0.35, 0.35]) for (const dy of [0.05, 0.9, 1.7]) assert.equal(world.get(Math.floor(x + dx), Math.floor(y + dy), Math.floor(z + dz)), 0, `${id} is blocked at ${x}, ${y}, ${z}`);
      const [px, py, pz] = points[i - 1], step = Math.hypot(x - px, y - py, z - pz);
      assert.ok(step < 1.6 && y <= py + 0.05, `${id} runs smoothly downhill at ${x}, ${y}, ${z}`);
      const r = Math.hypot(x - M, z - M), a = Math.atan2(z - M, x - M) * 180 / Math.PI;
      if (world === w && r > 44 && r < 57) assert.ok(y >= G + 7 && a >= 30 && a <= 100, `${id} crosses the ring street at ${a.toFixed(0)} degrees, ${y}`);
    });
  }
  for (const { data } of lines) { const [main, ...mouths] = railsOf(data); assert.equal(mouths.length, 3); for (const m of mouths) assert.deepEqual(m.points[1], main.points[0], 'the mouths lead into the chute'); }
  const terrace = lines.find(m => m.data.id === 'terrace');
  assert.ok(terrace.x > 282 && terrace.x < 293 && terrace.z > 207 && terrace.z < 213);
  for (const { data } of lines) { const [x, y, z] = data.points.at(-1); assert.ok(Math.hypot(x - M, z - M) < 42 && y < G + 1.5, `${data.id} ends on the plaza`); }
});

test('twelve coins, each once, each on ground, and no word about them in anything a browser can load', () => {
  assert.equal(COINS.length, 12);
  const all = [city(), below()].flatMap(w => (w.marks[MARK] ?? []).map(m => ({ w, ...m })));
  assert.deepEqual(all.map(m => m.data.id).sort((a, b) => a - b), COINS.map(c => c.id).sort((a, b) => a - b));
  for (const { w, x, y, z, data } of all) assert.ok(w.get(Math.floor(x), y - 1, Math.floor(z)) !== 0 && w.get(Math.floor(x), y, Math.floor(z)) === 0, `coin ${data.id} lies on ground at ${x}, ${y}, ${z}`);
  const files = ['client', 'shared'].flatMap(dir => fs.readdirSync(path.join(import.meta.dirname, '..', dir), { recursive: true }).map(f => path.join(import.meta.dirname, '..', dir, f))).filter(f => /\.(js|css|json)$/.test(f));
  assert.ok(files.length > 10);
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    for (const { hint } of COINS) assert.ok(!text.includes(hint.slice(0, 30)), `${file} holds a hint`);
    assert.ok(!text.includes(MARK) || !/below/.test(file), `${file} names the mark`);
    for (const { x, z, data } of all) assert.ok(!(text.includes(`${x}, `) && text.includes(`, ${z}`) && text.includes(String(data.id)) && new RegExp(`${x}, [^\\n]{0,8}, ${z}`).test(text)), `${file} holds the place of coin ${data.id}`);
  }
});

test('wheels and pistons carry on both sides by the same numbers, and only those that say so', () => {
  const gear = { type: 'hub:gear', x: 10, y: 20, z: 30, yaw: 0.4, scale: 1.6, data: { teeth: 16, speed: 0.3, offset: 0.2, carry: true } }, rides = ridesOf(gear);
  assert.equal(rides.length, 4);
  assert.ok(Math.abs(rides[0].pose(5000).yaw - rides[0].pose(0).yaw - 1.5) < 1e-9, 'it turns with its speed');
  assert.equal(rides[0].pose(0).y + rides[0].h[1], 20.4);
  assert.equal(ridesOf({ ...gear, data: { ...gear.data, carry: false } }).length, 0);
  assert.equal(ridesOf({ ...gear, data: { ...gear.data, upright: true } }).length, 0);
  const lift = { type: 'hub:piston', x: 0, y: 0, z: 0, yaw: 0, scale: 1.5, data: { beat: 4, offset: 0, carry: true } }, [head] = ridesOf(lift), ys = Array.from({ length: 41 }, (_, i) => head.pose(i * 100).y);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 3.1, 'a stroke of three metres');
  assert.ok(below().props.filter(p => p.type === PROP.gear || p.type === PROP.piston).filter(p => p.data.carry).length >= 9);
});

// ── with a running server ───────────────────────────────────────────────────
const roomOf = (s, slug) => s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(slug).id)[0];
const failure = promise => promise.then(() => assert.fail('it was allowed'), err => err.message);
const put = (s, who, slug, { x, y, z }) => roomOf(s, slug).players.get(who.me.id).teleport(x, y, z);

test('a coin is paid once, also after a restart; from far away and by a guessed id it is refused in one and the same sentence', async t => {
  const data = path.resolve(import.meta.dirname, '../../../.tmp/w12-5/data-change');
  fs.rmSync(data, { recursive: true, force: true });
  t.after(() => fs.rmSync(data, { recursive: true, force: true }));
  let s = await server({ only: ['core', 'hub', 'economy'], data }), cookie;
  try {
    const ann = await s.client({ name: 'Ann' }), found = [];
    s.kernel.bus.on(EVENT.change, e => found.push(e));
    await ann.enter('overglass');
    const room = roomOf(s, 'overglass'), coins = coinsIn(room), first = coins.find(c => c.id === 37);
    assert.ok(!JSON.stringify(ann.world ?? {}).includes(MARK), 'the browser hears nothing of the mark');
    const far = await failure(ann.request(MSG.take, { id: 37 })), guess = await failure(ann.request(MSG.take, { id: 1 }));
    assert.equal(far, guess);
    assert.match(far, /Go closer/);
    put(s, ann, 'overglass', first);
    let news = await ann.next(MSG.change);
    if (!news.near.length) news = await ann.next(MSG.change);                      // the first one only says how many there are
    assert.deepEqual(news.near.map(c => c.id), [37]);
    assert.equal(news.got, 0);
    const before = s.kernel.wallet.balance(ann.me.id), a = await ann.request(MSG.take, { id: 37 });
    assert.deepEqual([a.got, a.of, a.coins], [1, 12, 15]);
    assert.ok(a.hint.length > 20);
    assert.equal(s.kernel.wallet.balance(ann.me.id), before + 15);
    assert.match(await failure(ann.request(MSG.take, { id: 37 })), /pocket already/);
    assert.deepEqual(found, [{ userId: ann.me.id, got: 1, of: 12 }]);
    cookie = ann.cookie;
  } finally { await s.stop(); }
  s = await server({ only: ['core', 'hub', 'economy'], data });
  try {
    const ann = await s.client({ name: 'Ann', cookie });
    await ann.enter('overglass');
    const coins = coinsIn(roomOf(s, 'overglass')), balance = s.kernel.wallet.balance(ann.me.id);
    put(s, ann, 'overglass', coins.find(c => c.id === 37));
    assert.match(await failure(ann.request(MSG.take, { id: 37 })), /pocket already/);
    assert.equal(s.kernel.wallet.balance(ann.me.id), balance);
  } finally { await s.stop(); }
});

test('all twelve: every coin gives a hint to the next, the last one a big prize and a line of news', async () => {
  const s = await server({ only: ['core', 'hub', 'economy'] });
  try {
    const ann = await s.client({ name: 'Ann' }), hints = new Set();
    await ann.enter('overglass');
    let answer = null;
    for (const { id } of COINS) {
      const slug = coinsIn(roomOf(s, 'overglass')).some(c => c.id === id) ? 'overglass' : 'underglass';
      if (roomOf(s, slug)?.players.get(ann.me.id) === undefined) await ann.enter(slug);
      put(s, ann, slug, coinsIn(roomOf(s, slug)).find(c => c.id === id));
      answer = await ann.request(MSG.take, { id });
      if (answer.got < 12) hints.add(answer.hint);
    }
    assert.equal(hints.size, 11);
    assert.deepEqual([answer.got, answer.coins, answer.hint], [12, 250, '']);
    assert.ok(roomOf(s, 'overglass').state.get(STATE.news).some(n => n.text === 'Ann found all the loose change'));
  } finally { await s.stop(); }
});

test('hatch and lever: two friends let the coins run, the city reads both names, then the lever rests', async () => {
  const s = await server({ only: ['core', 'hub'] });
  try {
    const [ann, bob, cleo] = await Promise.all(['Ann', 'Bob', 'Cleo'].map(name => s.client({ name }))), pulled = [];
    s.kernel.bus.on(EVENT.machine, e => pulled.push(e));
    await Promise.all([ann, bob, cleo].map(c => c.enter('overglass')));
    const hatch = roomOf(s, 'overglass').props.all(PROP.hatch)[0];
    assert.match(await failure(ann.request('prop.use', { id: hatch.id })), /too far/);
    put(s, ann, 'overglass', hatch);
    const { world } = await ann.request('prop.use', { id: hatch.id });
    assert.equal(world, s.kernel.worlds.bySlug('underglass').id);
    await ann.enter(world); await bob.enter(world);
    const lever = roomOf(s, 'underglass').props.all(PROP.lever)[0];
    assert.match(await failure(ann.request('prop.use', { id: lever.id })), /too far/);
    put(s, ann, 'underglass', { ...lever, x: lever.x + 1.2 }); put(s, bob, 'underglass', { ...lever, x: lever.x - 1.2 });
    const { until } = await ann.request('prop.use', { id: lever.id }), now = s.kernel.now(), ids = [ann.me.id, bob.me.id];
    assert.ok(until > now + 55000 && until <= now + 60000);
    assert.deepEqual(roomOf(s, 'overglass').state.get(STATE.rush), { by: 'Ann and Bob', ids, until });
    assert.deepEqual(roomOf(s, 'underglass').state.get(STATE.rush), { by: 'Ann and Bob', ids, until });
    assert.ok(roomOf(s, 'overglass').state.get(STATE.news).some(n => /^Ann and Bob let the coins run$/.test(n.text)));
    assert.equal(roomOf(s, 'overglass').state.get(STATE.sign).text, 'Ann and Bob');
    assert.match(await failure(bob.request('prop.use', { id: lever.id })), /still warm.*[23]:\d\d/);
    assert.deepEqual(pulled, [{ userId: ann.me.id, users: ids, until }]);
    await sleep(50);
  } finally { await s.stop(); }
});
