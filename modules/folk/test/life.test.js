// What small life needs from the server: the grain box, the ways of the passers-by, and four things for builders that leave nothing behind. Owner: W19.4.
import { readFile } from 'node:fs/promises';
import test, { after, before } from 'node:test';
import * as THREE from 'three';
import assert from 'node:assert/strict';
import { check } from '../../../shared/schema.js';
import { CROWD, CUE, FLOCK, LOOKS, PROPS, REACH, STREET, SWARM, TRAM, VISITS, WAYS } from '../shared/defs/life.js';
import { HOUSE, PROP } from '../shared/ids.js';
import { SEAMS, WEAR, triangles } from '../client/terrace/bodies.js';
import { COATS, TROUSERS, chance, lookOf } from '../client/terrace/looks.js';
import { aside } from '../client/terrace/stage.js';
import { ENOUGH, LAST_OF_ALL, LINES as STRANGERS, pickLine } from '../client/terrace/words.js';
import { partyOf } from '../client/life/passers.js';
import { doorTo, doorsOf, pairs } from '../server/life.js';
import { GAP, crowd, isDue, nextJump } from '../server/terrace/cues.js';
import { placesOf } from '../server/terrace/places.js';
import { TUNES } from '../../club/shared/defs/make.js';
import { COINS } from '../../hub/server/below/places.js';
import { DECK as FLOOR, STOPS, inWorld as pointOf, liftAt, pose as tramAt } from '../../hub/shared/tram.js';
import { score } from '../../club/client/make/tunes.js';
import { EPOCH as BEAT } from '../../club/shared/beat.js';
import { DECK, EPOCH, TUNE_SECONDS, carAt, inWorld } from '../client/terrace/neighbours.js';
import { TIMES } from '../../motion/shared/defs/course.js';
import { createInteract } from '../../../client/kernel/interact.js';
import { BOLTS } from '../shared/raid.js';
import { LINES } from '../server/lines/index.js';
import { server, sleep } from '../../../tools/testkit.mjs';

let s, k, ann, bob, city;
const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const player = c => k.rooms.playerOf(c.me.id);
async function until(fn, what, ms = 25000) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) assert.fail(`waited in vain for ${what}`); await sleep(50); } }

before(async () => {
  s = await server({ only: ['core', 'hub', 'folk'] });
  k = s.kernel;
  ann = await s.client({ name: 'Ann' });
  bob = await s.client({ name: 'Bob' });
  await ann.enter('overglass');
  await bob.enter('overglass');
  city = k.rooms.byWorld(k.worlds.bySlug('overglass').id)[0];
});
after(() => s?.stop());

test('the settings of every prop fit their schema at both ends, and nonsense does not', () => {
  const ends = { [PROP.pigeons]: { count: FLOCK, reach: REACH }, [PROP.moths]: { count: SWARM }, [PROP.passers]: { count: CROWD, length: STREET }, [PROP.cat]: { reach: REACH } };
  for (const def of PROPS) {
    assert.ok(check(def.schema, def.data).ok, def.id);
    for (const [key, [least, most]] of Object.entries(ends[def.id] ?? {})) {
      for (const v of [least, most]) assert.ok(check(def.schema, { ...def.data, [key]: v }).ok, `${def.id} ${key} ${v}`);
      for (const v of [least - 1, most + 1, 'many', null, Infinity]) assert.equal(check(def.schema, { ...def.data, [key]: v }).ok, false, `${def.id} ${key} ${v}`);
    }
    for (const field of def.fields ?? []) assert.ok(field.key in def.data, `${def.id} ${field.key}`);
  }
});

test('grain box, pigeons and two cats stand in the city and belong to the house', () => {
  const of = type => city.props.all(type);
  assert.deepEqual([of(PROP.grain).length, of(PROP.pigeons).length, of(PROP.cat).length], [1, 1, 2]);
  for (const type of [PROP.grain, PROP.pigeons, PROP.cat]) for (const p of of(type)) assert.equal(p.by, HOUSE);
  const [box] = of(PROP.grain), [flock] = of(PROP.pigeons);
  assert.ok(Math.hypot(box.x - flock.x, box.z - flock.z) < 6, 'the birds live beside their box');
});

test('the crack Juno tells about lies before her feet, on slabs, and can be read by whoever stands there', () => {
  const [crack, ...more] = city.props.all(PROP.crack), juno = city.world.marks['folk-flower-seller'][0], yaw = juno.data.yaw;
  assert.ok(crack && !more.length && crack.by === HOUSE);
  const x = crack.x - juno.x, z = crack.z - juno.z, out = x * Math.sin(yaw) + z * Math.cos(yaw);
  assert.ok(out > 0.9 && out < 2 && Math.hypot(x, z) < 2, 'in front of her, within two metres');
  assert.equal(crack.yaw, yaw, 'its near end points to the visitor');
  const under = city.voxels.get(Math.floor(crack.x), Math.round(crack.y) - 1, Math.floor(crack.z)), here = city.voxels.get(Math.floor(crack.x), Math.round(crack.y), Math.floor(crack.z));
  assert.ok(under && !here, 'on the ground, and nothing stands on it');
  assert.ok(LINES.juno.greet[1].includes('NOT YET'), 'her sentence and the strip say the same');
});

test('a handful is seen by everybody, thrown often it is told seldom and never refused', async () => {
  const [box] = city.props.all(PROP.grain), go = c => player(c).teleport(box.x + Math.sin(box.yaw) * 1.5, box.y, box.z + Math.cos(box.yaw) * 1.5);
  go(ann);
  await sleep(50);
  const seen = bob.next('prop.update', m => m.id === box.id), used = [], off = k.bus.on('prop:use', e => used.push(e.prop.type));
  await ann.request('prop.use', { id: box.id });
  await seen;
  const first = city.props.get(box.id).data.thrown;
  assert.ok(Math.abs(first - k.now()) < 2000);
  for (let i = 0; i < 5; i++) await ann.request('prop.use', { id: box.id });
  assert.equal(city.props.get(box.id).data.thrown, first, 'one message is enough for a second and a half');
  assert.equal(used.length, 6, 'every handful counts');
  off?.();
  await assert.rejects(bob.request('prop.use', { id: box.id }), 'not from the other end of the city');
});

test('passers-by walk from door to door, on ways that lie on the ground', async () => {
  const { doors, ways } = await until(() => { const w = city.state.get(WAYS); return w?.ways.length >= 5 && w; }, 'ways', 60000);
  assert.ok(doors.length >= 10);
  for (const [i, a] of doors.entries()) for (const b of doors.slice(i + 1)) assert.ok(flat(a, b) >= 9);
  for (const { p } of ways) {
    for (const end of [p[0], p.at(-1)]) assert.ok(doors.some(d => flat(d, end) < 1.7), 'a way begins and ends at a door');
    assert.ok(flat(p[0], p.at(-1)) >= 22);
    for (const [x, y, z] of p) assert.ok([x, y, z].every(Number.isFinite));
  }
  assert.ok(JSON.stringify({ doors, ways }).length < 8000, 'small enough to be told to everybody who arrives');
});

test('doors that are neighbours or worlds apart are no pair', () => {
  const doors = [[0, 0, 0, 0], [10, 0, 0, 0], [40, 0, 0, 0], [400, 0, 0, 0]], found = pairs(doors);
  assert.ok(found.length > 0);
  for (const [a, b] of found) assert.ok(flat(a, b) >= 24 && flat(a, b) <= 74);
  assert.deepEqual(pairs([[0, 0, 0, 0]]), []);
  assert.deepEqual(doorsOf({ voxels: { size: [64, 64, 64] }, props: { all: () => [] } }), [], 'a city without doors has no passers-by');
});

test('all of it can be placed, changed and taken away in a world of one\'s own, and nothing stays behind', async () => {
  const world = await k.worlds.create({ name: 'Yard', template: 'core:void', ownerId: ann.me.id, visibility: 'private' });
  await ann.enter(world.id);
  const room = k.rooms.byWorld(world.id)[0], me = player(ann), was = room.props.all().length;
  const change = { [PROP.pigeons]: { count: 20, reach: 9 }, [PROP.cat]: { coat: 'cream', cushion: '#ff7a3d' }, [PROP.moths]: { count: 12, color: '#ff7a3d' }, [PROP.passers]: { count: 8, length: 40 } };
  for (const [type, data] of Object.entries(change)) {
    const { prop } = await ann.request('prop.place', { type, x: me.x + 2, y: me.y, z: me.z + 2 }), id = prop?.id ?? room.props.all(type)[0].id;
    await ann.request('prop.update', { id, patch: { data } });
    for (const [key, v] of Object.entries(data)) assert.equal(room.props.get(id).data[key], v, `${type} ${key}`);
    await assert.rejects(ann.request('prop.update', { id, patch: { data: { ...data, count: 9999, coat: 'plaid' } } }), type);
    await ann.request('prop.remove', { ids: [id] });
    assert.equal(room.props.get(id), null, type);
  }
  assert.equal(room.props.all().length, was);
  assert.deepEqual(Object.keys(room.state.all()).filter(key => key.startsWith('folk.')), []);
});

// ── people without a name ─────────────────────────────────────────────────
const numbers = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

test('people without a name: several outlines, never grey, a hat or a bag for about one in three, the same on every screen', () => {
  const many = Array.from({ length: 900 }, (_, i) => lookOf(`way${i % 30}.${i}`, () => 0)), share = bits => many.filter(l => l.wear & bits).length / many.length;
  for (const hex of [...COATS, ...TROUSERS]) { const c = numbers(hex); assert.ok(Math.max(...c) - Math.min(...c) > 25, `${hex} is a grey, and grey belongs to the Collectors`); }
  const outlines = new Map(many.map(l => [l.outline, 0]));
  for (const l of many) outlines.set(l.outline, outlines.get(l.outline) + 1);
  assert.ok(outlines.size >= 3 && [...outlines.values()].every(n => n / many.length > 0.12), 'every outline is seen often enough');
  assert.ok(Math.abs(share(WEAR.hat | WEAR.cap) - 1 / 3) < 0.07, `on the head: ${share(WEAR.hat | WEAR.cap)}`);
  assert.ok(Math.abs(share(WEAR.satchel | WEAR.pack | WEAR.basket) - 1 / 3) < 0.07, 'in the hand');
  for (let i = 0; i < 200; i++) assert.notEqual(lookOf(`pair${i}.0`, () => 0).coat, lookOf(`pair${i}.1`, () => 0, null, `pair${i}.0`).coat, 'two who walk together wear two colours');
  const kinds = new Set(Array.from({ length: 300 }, (_, i) => partyOf(chance, 'way1.0', i).kind));
  for (const kind of ['pair', 'hurry', 'cart', 'umbrella', 'one']) assert.ok(kinds.has(kind), kind);
});

test('whoever walks steps aside for somebody in the way, and for nobody else', () => {
  assert.equal(aside(0, 5, 0, 1), 0, 'still far');
  assert.equal(aside(2, 1, 0, 1), 0, 'beside the way');
  for (const beside of [-0.6, -0.1, 0, 0.1, 0.6]) {
    const rx = -beside, away = Math.abs(beside - aside(rx, 0.5, 0, 1));                      // to the right of somebody who walks to +Z lies -X
    assert.ok(away >= 0.9, `${beside}: ${away} metres are left`);
  }
  let last = 0;
  for (let d = 2.6; d > 0.6; d -= 0.05) { const now = Math.abs(aside(0, d, 0, 1)); assert.ok(now >= last && now - last < 0.15, 'no jump to the side'); last = now; }
});

test('what strangers say: short, dry, no key, no shouting, and every place that is named exists', () => {
  assert.ok(STRANGERS.length >= 28 && STRANGERS.length <= 60, `${STRANGERS.length} lines`);
  assert.equal(new Set(STRANGERS.map(l => l.text)).size, STRANGERS.length);
  for (const { text, mark, name } of [...STRANGERS, { text: ENOUGH }]) {
    assert.ok(text.length <= 118, text);
    assert.ok(!/[!*_]|\[\[|https?:/.test(text) && !/\b(press|click|tap|key|button|WASD|E|F)\b/.test(text), text);
    assert.ok(!/\b(quarter|riddle|hunt|code|secret|password)\b/i.test(text), `nothing of the Hunt: ${text}`);
    if (!mark) continue;
    const [id, n = 0] = mark.split('#');
    assert.ok(name, text);
    assert.ok(city.world.marks[id]?.[Number(n)], `${mark} is a mark of the city`);
  }
});

test('the facts in their lines are still what the platform says', () => {
  const says = part => { const l = STRANGERS.find(s => s.text.includes(part)); assert.ok(l, part); return l; };
  says('the Drop in fifty-two');
  assert.ok(TIMES.drop[0] < 52000 && TIMES.drop[1] > 52000, 'good, and not unheard of');
  says('knows five'); assert.equal(TUNES.length, 5);
  says('Four bolts'); assert.equal(BOLTS, 4);
  says('past Breakers Road'); assert.equal(STOPS[1].name, 'BREAKERS ROAD');
  for (const [from, up] of [[22, false], [150, true]]) assert.equal(liftAt(from) > 5, up);
  assert.ok([300, 330, 0, 60, 100].every(deg => liftAt(deg) === 0), 'and before it the tram stays in the street');
  says('Twelve coins'); assert.equal(COINS.length, 12); assert.match(COINS[0].hint, /roof/);
  says('first small machine away'); says('Third light from the left');
  says('Not always'); assert.ok(city.props.all('hub:door').some(d => !d.data.open), 'there are doors to knock at');
  says('telescope beside us');
  const m = city.world.marks.lookout[0];
  assert.ok(city.props.all('core:telescope').some(t => Math.hypot(t.x - m.x, t.z - m.z) < 7), 'and there is one');
});

test('whoever takes the tram stands in it, and whoever claps does it when the tune ends', () => {
  assert.deepEqual(TRAM.map(s => s.deg), STOPS.map(s => s.deg)); assert.equal(DECK, FLOOR); assert.equal(EPOCH, BEAT);
  for (let i = 0; i < 400; i++) {
    const ms = EPOCH + 3.1e10 + i * 737, car = i % 3, ours = inWorld(carAt(car, ms), 0.3, DECK, -0.4), theirs = pointOf(tramAt(car, ms), 0.3, FLOOR, -0.4);
    assert.ok(Math.hypot(ours.x - theirs.x, ours.y - theirs.y, ours.z - theirs.z) < 1e-4, `car ${car}, ${i}`);
  }
  assert.equal(TUNE_SECONDS.length, TUNES.length);
  TUNE_SECONDS.forEach((s, n) => { const { steps, stepMs } = score(n); assert.ok(Math.abs(s - steps * stepMs / 1000) < 1e-6, TUNES[n].title); });
});

test('nobody hears a line twice before all others have been heard, and whoever does something speaks of that first', () => {
  const heard = new Map(), general = STRANGERS.filter(l => !l.part), hear = part => { const l = pickLine(part, heard, 0.7); heard.set(l.text, heard.size + 1); return l; };
  assert.equal(hear('queue').part, 'queue');
  const first = new Set(general.map(() => hear('queue').text));
  assert.equal(first.size, general.length);
  assert.ok(hear('queue'), 'and then it begins again');
});

test('the drawing of the people still finds its places in the material of the platform', async () => {
  const text = await readFile(new URL('../../../client/kernel/engine-material.js', import.meta.url), 'utf8');
  for (const seam of [...SEAMS.vertex, ...SEAMS.fragment]) assert.ok(text.includes(seam), seam);
});

test('a jump from the terrace: at once for whoever arrives, never two in a row, and not for somebody who is not there', async () => {
  const m = city.world.marks.lookout[0], look = c => c.request(LOOKS, {});
  await ann.enter('overglass');
  city.state.del(CUE);
  player(ann).teleport(m.x, m.y, m.z);
  player(bob).teleport(m.x - 60, 40, m.z);
  await sleep(50);
  await look(bob);
  assert.equal(city.state.get(CUE) ?? null, null, 'from the street nobody can ask for one');
  await look(ann);
  const cue = city.state.get(CUE);
  assert.equal(cue.n, 0);
  assert.ok(cue.at > k.now() - 200 && cue.at < k.now() + 1500);
  await sleep(600);
  await look(ann);
  const next = city.state.get(CUE);
  assert.ok(next.n === 1 && next.from === cue.at && next.at === cue.at + GAP, 'the next one has to come up the stairs first');
  await look(ann);
  assert.equal(city.state.get(CUE).n, 1, 'one word for one jump');
  assert.deepEqual(nextJump({ n: 7, at: 1000, from: 0 }, 900000), { n: 8, at: 900400, from: 1000 });
  assert.ok(isDue({ at: 1000 }, 1, 0, 90000) && !isDue({ at: 1000 }, 0, 0, 90000), 'whoever stays sees one now and then');
  assert.ok(isDue(null, 1, 1000, 160000) && !isDue(null, 1, 1000, 100000), 'after a restart nobody says again that they have arrived, and still one jumps');
});

test('where many real people are, the others make room, and they do not come and go with every step', () => {
  let c = [0, 0];
  assert.equal(crowd(c, 3, 10), c, 'nothing to tell');
  c = crowd(c, 4, 20); assert.deepEqual(c, [20, 0]);
  assert.equal(crowd(c, 3, 30), c, 'one who leaves is not yet a free terrace');
  c = crowd(c, 9, 40); assert.deepEqual(c, [20, 40]);
  c = crowd(c, 2, 50); assert.deepEqual(c, [-50, -50]);
});

test('there is a way from a door to everybody who stays somewhere, across the street behind the tram, and it is remembered', async () => {
  const visits = await until(() => city.state.get(VISITS), 'visits', 60000), doors = city.state.get(WAYS).doors, places = placesOf(city.world, markOf, TRAM);
  assert.ok(places.length >= 6);
  for (const { name, points } of places) {
    const p = visits[name];
    assert.ok(p?.length >= 2, name);
    assert.ok(doors.some(d => flat(d, p[0]) < 1.7), `${name} begins at a door`);
    assert.ok(flat(p.at(-1), points.at(-1)) < 1.2, `${name} is reached`);
  }
  assert.ok(JSON.stringify(visits).length < 6000);
  const far = [[0, 0, 0, 0], [30, 0, 0, 0], [300, 0, 0, 0]];
  assert.equal(doorTo(far, [2, 0, 0]), far[1], 'not the door beside the place');
  assert.equal(doorTo([far[2]], [2, 0, 0]), null);
});
const markOf = (world, name) => { const m = world.marks?.[name]?.[0]; return m ? { x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0 } : null; };

test('a stranger is cheap to draw', () => {
  const [near, far, things] = triangles(THREE);
  assert.ok(near < 1200 && far < 400 && things < 500, `${near}, ${far}, ${things}`);
  assert.ok(far < near / 2, 'who is far away costs much less');
});

test('a stranger never takes the key from anything else, not even when one looks straight at them', () => {
  /** Who has the key when the eye looks along -z at a stranger two metres ahead, and `other` is there as well. */
  const has = other => {
    let frame = null;
    const app = { player: { yaw: 0, pitch: 0, _aim: null, eye: () => [0, 1.6, 0], look: () => [0, -0.15, -0.99] }, voxels: {}, physics: { ray: () => null }, store: { get: () => 'play' },
      input: { action() {}, glyph: () => 'E', held: () => false }, engine: { camera: { position: { x: 0, y: 1.6, z: 0 } }, onUpdate: fn => { frame = fn; } },
      ui: { h: () => ({ style: {}, append() {} }), anyOpen: () => false, hud: d => d.mount({ append() {} }) }, _report: (owner, err) => { throw err; } };
    const interact = createInteract(app);
    interact.add({ id: 'folk:stranger', label: 'Say hello', range: 2.9, priority: LAST_OF_ALL, at: [0, 1.3, -2], run() {} });
    if (other) interact.add({ label: 'the other', range: 3, run() {}, ...other });
    frame();
    return interact.current()?.id ?? null;
  };
  assert.equal(has(null), 'folk:stranger', 'alone they have it');
  const beside = [1.6, 1.2, -1.2];
  for (const [id, priority] of [['door', undefined], ['knock', -1], ['folk.pet', -2], ['ui.player', -10]]) assert.equal(has({ id, priority, at: beside }), id, id);
});
