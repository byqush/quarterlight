// What the windows and marquees promise: five shops with a room worth entering and somebody in it, two foyers whose door fills the view, one lit thing at the end of each avenue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import { WorldBuilder } from '../../../server/kernel/builder.js';
import { normalizeRecipe } from '../../../client/kernel/avatars-recipe.js';
import coreShared from '../../core/shared/index.js';
import hubShared from '../shared/index.js';
import worlds from '../server/worlds.js';
import { create } from '../server/rooms.js';
import { KEEPERS } from '../server/keepers.js';
import { HEAD, ROOMS } from '../server/city/rooms.js';
import { FOYER_CABINETS } from '../server/city/halls.js';
import { SHOPS } from '../server/city/shops.js';
import { SHOP_LINES } from '../shared/knock.js';
import { WAYS } from '../shared/defs/post.js';
import { FITTINGS, TABLE } from '../client/life/fittings.js';
import { GOODS } from '../client/life/goods.js';
import { POSTERS } from '../client/doors/mural.js';
import { BPM, beatLight, beatNumber } from '../client/life/rooms.js';

const reg = new Registries();
blocks(reg); coreShared(reg); hubShared(reg); worlds(reg);
const G = 40, def = reg.templates.get('hub:overglass'), LIVE = [...'overglass'].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);       // the city people see, as server/kernel/worlds.js makes it
const city = seed => { const w = new WorldBuilder({ reg, size: def.size, seed, name: 'Overglass' }); def.generate(w); return w; };
const w = city(LIVE), all = type => w.props.filter(p => p.type === type), num = id => reg.blocks.get(id).num;
const solid = (x, y, z) => w.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== 0;
/** Metres from a prop to a point: along its front, and behind it. */
const from = (p, q) => ({ u: (q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw), v: -(q.x - p.x) * Math.sin(p.yaw) - (q.z - p.z) * Math.cos(p.yaw) });

test('whoever finds an open door finds a room worth it: twelve things to look at, or walls full of books and eight', () => {
  const books = new Set(['core:books', 'core:books-old'].map(num));
  for (const seed of [LIVE, 5]) {
    const c = seed === LIVE ? w : city(seed), open = c.props.filter(p => p.type === 'hub:door' && p.data.open), found = [];
    for (const d of open) {
      const name = c.props.filter(p => p.type === 'hub:sign' && ROOMS[p.data.text] && Math.hypot(p.x - d.x, p.z - d.z) < 8).sort((a, b) => Math.hypot(a.x - d.x, a.z - d.z) - Math.hypot(b.x - d.x, b.z - d.z))[0]?.data.text;
      const inside = c.props.filter(p => { const { u, v } = from(d, p); return v > 1.5 && v < 11.2 && Math.abs(u) < 10.5 && p.y < G + 5 && /^(hub:goods|core:(chair|table))$/.test(p.type); });
      assert.ok(name, `an open door at ${d.x}, ${d.z} without a room of rooms.js`);
      let shelves = 0;
      for (let u = -10; u <= 10; u++) for (let v = 2; v < 12; v++) if (books.has(c.get(Math.floor(d.x + Math.cos(d.yaw) * u - Math.sin(d.yaw) * v), G + 1, Math.floor(d.z - Math.sin(d.yaw) * u - Math.cos(d.yaw) * v)) & 1023)) shelves++;
      assert.ok(inside.length >= (shelves > 15 && name === 'BOOKS' ? 8 : 12), `${name}: ${inside.length} things in the room, ${shelves} m of shelves`);
      found.push(name);
    }
    assert.deepEqual(found.sort(), Object.keys(ROOMS).sort());
  }
});

test('every other shop is shut and says so on a card, and a knock names the five that are open', () => {
  const doors = all('hub:door').filter(d => !d.data.open), shops = all('hub:sign').filter(s => s.y < G + 7);
  assert.ok(doors.filter(d => d.data.card).length >= 11);
  let named = 0;
  for (const s of shops.filter(x => SHOPS.some(([name]) => name === x.data.text) && !ROOMS[x.data.text])) {
    const d = doors.filter(x => Math.abs(x.yaw - s.yaw) < 0.01).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)).find(x => { const { u, v } = from(s, x); return Math.abs(u) < 6 && Math.abs(v) < 1; });
    assert.ok(d?.data.card, `${s.data.text} is shut and does not say so`);
    named++;
  }
  assert.ok(named >= 9, `${named} shops`);
  const line = SHOP_LINES.find(l => l.startsWith('Shut. Open tonight')).toUpperCase();
  for (const name of Object.keys(ROOMS)) assert.ok(line.includes(name), `${name} is open and no knock says so`);
});

test('every thing in a window, a room or a foyer has a shape, and every wall has a poster', () => {
  for (const p of all('hub:goods')) assert.ok(FITTINGS[p.data.kind] ?? GOODS[p.data.kind], `nobody can draw ${p.data.kind}`);
  assert.deepEqual([...POSTERS].sort(), Object.keys(ROOMS).sort());
  const murals = all('hub:mural');
  assert.ok(murals.length >= 5, `${murals.length} painted walls`);
  for (const m of murals) for (const u of [-4, 0, 4]) for (const y of [0.5, 4.5, 8.5]) {
    const x = m.x + Math.cos(m.yaw) * u, z = m.z - Math.sin(m.yaw) * u, s = Math.sin(m.yaw) * 0.5, c = Math.cos(m.yaw) * 0.5;
    assert.ok(solid(x - s, m.y + y, z - c), `the board at ${m.x}, ${m.z} hangs over an edge`);
    assert.ok(!solid(x + s, m.y + y, z + c), `something stands before the board at ${m.x}, ${m.z}`);
  }
});

test('the walls of a room are painted up to the ceiling, and in the cafe one can help oneself', () => {
  const names = new Map(reg.blocks.all().map(b => [b.num, b.id]));
  for (const d of all('hub:door').filter(p => p.data.open)) {
    const cos = Math.cos(d.yaw), sin = Math.sin(d.yaw), at = (u, y, v) => names.get(w.get(Math.floor(d.x + cos * u - sin * v), G + y, Math.floor(d.z - sin * u - cos * v)) & 1023);
    for (const way of [-1, 1]) for (const v of [3.5, 6.5, 9.5]) for (let y = 0; y < HEAD; y++) {
      let u = way * 0.5;                                     // from the middle of the way in to the first thing that is no air: a wall, a shelf or a counter
      while (!at(u, y, v) && Math.abs(u) < 14) u += way;
      assert.ok(!/brick|plaster|concrete|limestone|plywood/.test(at(u, y, v)), `${at(u, y, v)} in the room at ${d.x}, ${d.z}, ${y} m up`);
    }
  }
  const door = all('hub:door').find(p => p.data.open && all('hub:sign').some(s => s.data.text === 'HELP YOURSELF' && Math.hypot(s.x - p.x, s.z - p.z) < 12));
  assert.ok(all('core:vending').some(p => { const { u, v } = from(door, p); return Math.abs(u) < 10 && v > 2 && v < 11; }), 'a sign without anything to take');
});

test('four shopkeepers stand behind their tills, look into the shop and look like themselves', () => {
  assert.deepEqual(KEEPERS.map(k => k.name), ['Hester Lamb', 'Suki Brandt', 'Mo Calloway', 'Abel Nye']);
  for (const k of KEEPERS) {
    const [m, more] = w.marks[k.mark];
    assert.equal(more, undefined);
    for (const y of [1.1, 2.1]) assert.ok(!solid(m.x, G + y, m.z), `${k.name} stands in a block`);
    assert.ok(solid(m.x, G + 0.2, m.z), 'on a step, or the counter hides them');
    const till = all('hub:goods').find(p => p.data.kind === 'till' && Math.hypot(p.x - m.x, p.z - m.z) < 4.5);
    assert.ok(till, `${k.name} has no till`);
    assert.ok(k.lines.length >= 4 && k.lines.length <= 6);
    for (const line of k.lines) assert.ok(line.replace('{name}', 'W'.repeat(20)).length <= 160, line);
    // without a kind the avatars draw somebody else from the name
    const worn = normalizeRecipe(k.recipe);
    assert.equal(k.recipe.kind, 'human');
    for (const part of ['hair', 'top', 'bottom', 'shoes', 'outer', 'hat', 'glasses']) if (k.recipe[part]) assert.equal(worn[part].style, k.recipe[part].style, `${k.name}: ${part}`);
    for (const part of Object.keys(k.recipe.face)) assert.equal(worn.face[part], k.recipe.face[part], `${k.name}: ${part}`);
  }
});

test('the rooms are filled when the city opens, once, and nothing breaks without folk or arcade', () => {
  const made = (folk, known) => {
    const props = new Map(), people = [], errors = [], heard = {}, room = { world: { marks: w.marks }, props: { get: id => props.get(id), add: p => props.set(p.id, p) } };
    const part = create({ inCity: () => true, cityRooms: () => [room], k: { tryUse: () => folk && { person: p => people.push(p) }, bus: { on: (name, fn) => { heard[name] = fn; } }, log: { error: t => errors.push(t) }, reg: { props: { has: () => known } } } });
    part.start(); heard['room:open']({ room });
    return { props: [...props.values()], people, errors };
  };
  const full = made(true, true), bare = made(false, false);
  assert.equal(full.people.length, 4); assert.ok(full.people.every(p => p.world === 'overglass'));
  assert.equal(full.props.length, FOYER_CABINETS); assert.equal(new Set(full.props.map(p => p.data.game)).size, FOYER_CABINETS, 'no game twice in the foyer');
  for (const p of full.props) assert.ok(!solid(p.x, G + 1, p.z) && Number.isFinite(p.yaw));
  assert.equal(bare.people.length + bare.props.length + full.errors.length + bare.errors.length, 0);
});

test('behind the marquees of The Tuppenny and The Float the door at the end fills the view', () => {
  for (const [door, street, high] of [['arcade-door', 132, 7.1], ['club-door', 132, 6.1]]) {
    const [m] = w.marks[door], way = street - m.x;
    assert.ok(way > 8 && way < 14, `${door}: ${way} m from the pavement`);
    assert.ok(solid(m.x + 3, G + high, m.z), `${door}: the ceiling is too high`);
    assert.ok(solid(m.x + 3, G + 1, m.z - 9) && solid(m.x + 3, G + 1, m.z + 9), `${door}: the walls are too far away`);
    for (let x = m.x; x < street + 2; x += 0.5) for (const y of [0.5, 1.5, 2.5]) assert.ok(!solid(x, G + y, m.z), `${door}: something stands in the way`);
  }
  assert.ok(WAYS.some(way => way.mark === 'club-door'));
});

test('each avenue without a view of its own ends at one lit thing with something to do', () => {
  const lamps = new Set(['core:bulbs-chase', 'core:bulbs', 'core:neon-ember'].map(num));
  for (const [z0, z1, what, most] of [[2, 12, 'core:telescope', 3], [364, 383, 'hub:screen', 2]]) {
    let lit = 0;
    for (let x = 184; x < 200; x++) for (let y = G; y < G + 18; y++) for (let z = z0; z <= z1; z++) if (lamps.has(w.get(x, y, z) & 1023)) lit++;
    assert.ok(lit >= 30, `${lit} lit blocks between z ${z0} and ${z1}`);
    const things = all(what).filter(p => p.z >= z0 && p.z <= z1 && Math.abs(p.x - 192) < 9);
    assert.ok(things.length >= 1 && things.length < most, `${things.length} ${what}`);
    assert.ok(all('core:bench').some(p => p.z >= z0 - 6 && p.z <= z1 && Math.abs(p.x - 192) < 9), 'nowhere to sit');
  }
});

test('what hangs within a house is not drawn from the terrace', () => {
  const roofed = p => { for (let y = Math.ceil(p.y + 1.5); y < G + 9; y++) if (solid(p.x + Math.sin(p.yaw) * 0.6, y, p.z + Math.cos(p.yaw) * 0.6)) return [3, 6].every(d => solid(p.x + Math.sin(p.yaw) * d, y, p.z + Math.cos(p.yaw) * d)); return false; };
  const within = all('hub:sign').filter(p => p.y > G && roofed(p));                // the one down in the great shaft is seen through the Glass
  assert.ok(within.length >= 6, `${within.length} signs under a ceiling`);
  for (const s of within) assert.ok(s.data.inside, `"${s.data.text}" costs its triangles from everywhere`);
  for (const s of all('hub:sign').filter(p => ROOMS[p.data.text])) assert.ok(!s.data.inside, `${s.data.text} over the door is seen from afar`);
});

test('the beat behind the door of The Float is the same for everybody, and its light never goes out', () => {
  assert.equal(beatNumber(60000), BPM);
  for (let ms = 0; ms < 5000; ms += 37) for (const i of [0, 1, 2]) { const l = beatLight(ms, i); assert.ok(l > 0.4 && l <= 1.71); assert.equal(l, beatLight(ms, i)); }
  assert.ok(beatLight(1, 0) > beatLight(500, 0));
  assert.ok(TABLE.scale * 94 < 1.45, 'the city on the table fits on the table');
});
