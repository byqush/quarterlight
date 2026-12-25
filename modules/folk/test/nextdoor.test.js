// The people without a name: that nobody orange stands beside somebody orange, and that those next door stand on free ground, step aside for real players and go home when it fills up.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { COATS, ORANGE, PLACES, chance, lookOf } from '../client/terrace/looks.js';
import { createPose } from '../client/terrace/moves.js';
import { breakers, chutes, createNextDoor, hall, machineOf, staying } from '../client/terrace/nextdoor.js';
import { createTown } from '../client/terrace/town.js';
import { LINES, pickLine } from '../client/terrace/words.js';
import { server } from '../../../tools/testkit.mjs';

let s;
const rooms = {}, MAKE = { tuppenny: hall, chutes, breakers };
const markOf = room => name => { const [id, n = 0] = name.split('#'); const m = room.world.marks[id]?.[Number(n)]; return m ? { x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0 } : null; };
const made = slug => MAKE[slug](markOf(rooms[slug]), type => rooms[slug].props.all(type));

before(async () => {
  s = await server({ only: ['core', 'hub', 'arcade', 'race', 'arena', 'folk'] });
  for (const slug of Object.keys(MAKE)) { const c = await s.client({ name: `At ${slug}` }); await c.enter(slug); rooms[slug] = s.kernel.rooms.byWorld(s.kernel.worlds.bySlug(slug).id)[0]; }
});
after(() => s?.stop());

test('orange is one coat in twelve, and of places beside each other only one can have it', () => {
  const same = hex => hex, coat = (i, place) => lookOf(`o${i}.${place}`, same, null, null, place).coat;
  let orange = 0;
  for (let i = 0; i < 1200; i++) {
    if (lookOf(`o${i}`, same).coat === ORANGE) orange++;
    for (let place = 1; place < PLACES; place++) assert.notEqual(coat(i, place), ORANGE);
    assert.equal(new Set(Array.from({ length: PLACES }, (_, place) => coat(i, place))).size, PLACES, 'places beside each other never wear the same');
  }
  assert.ok(orange / 1200 < 1 / 6, `${orange} of 1200`);
  assert.equal(COATS.filter(c => c === ORANGE).length, 1);
});

test('everybody next door stands on free ground, and so does every step of the way home', () => {
  for (const slug of Object.keys(MAKE)) {
    const house = made(slug), { space } = rooms[slug];
    assert.ok(house, slug);
    const fits = (x, y, z, what, width = 0.4) => assert.ok(space.fits(x, y + 0.62, z, width, 1), `${slug}: ${what} at ${[x, y, z].map(v => v.toFixed(1))}`);
    for (const m of house.crew) {
      const places = m.machines ? m.machines.flatMap(c => (m.role === 'over' ? [c.over, c.left, c.right] : m.role === 'next' ? [c.next] : [c.stand, c.aside, m.waited ? c.behind : c.other])) : [m.spot];
      for (const p of places) {
        if (m.role !== 'sit') fits(p.x, p.y, p.z, `${m.id} ${p.key}`);
        assert.ok(space.drop({ x: p.x, y: p.y + 0.1, z: p.z, width: 0.4, height: 1.6 }, 1) < 0.3, `${m.id} ${p.key} has ground under it`);
        const way = house.way({ ...p, id: m.id }, house.home(m)), from = m.role === 'sit' ? 1.2 : 0;
        for (let i = 1; i < way.length; i++) {
          const a = way[i - 1], b = way[i], long = Math.hypot(b[0] - a[0], b[2] - a[2]);
          for (let d = i === 1 ? from : 0; d < long; d += 0.5) { const k = d / long, at = a.map((v, j) => v + (b[j] - v) * k); fits(at[0], at[1] + (Math.abs(a[1] - b[1]) > 1 ? 0.7 : 0), at[2], `the way of ${m.id} from ${p.key}`, 0.3); }
        }
      }
    }
  }
});

test('the more players, the fewer of them: with five in the hall two are left, with nine nobody', () => {
  const { crew } = made('tuppenny'), n = players => staying(crew, players).length;
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 9].map(n), [6, 5, 4, 3, 2, 2, 1, 0]);
  for (const slug of ['chutes', 'breakers']) { const c = made(slug).crew; assert.ok(staying(c, 1).length >= 2 && staying(c, 9).length === 0, slug); }
  for (let t = 0; t < 2000; t += 5) {
    const at = crew.filter(m => m.role === 'play').map(m => machineOf(m, t).id);
    assert.equal(new Set(at).size, at.length, 'nobody shares a machine');
  }
});

/** The hall as a browser has it, without a picture: everything that is shown lands in seen. */
function browser({ calm = false, slug = 'tuppenny' } = {}) {
  const room = rooms[slug], players = [{ x: 48, y: 8, z: 59.5 }], state = {}, seen = new Map(), carts = [], foes = [], pose = createPose();
  const stage = { pose, look: (id, only, beside, place) => ({ ...lookOf(id, () => 0, only, beside, place) }), sees: () => true, bodies: { thing() {} }, show(id, look, x, y, z) { seen.set(id, { x, y, z, coat: look.coat, arms: pose.outR, head: pose.head }); } };
  const app = { store: { get: key => (key === 'world' ? { system: true, slug } : state) }, travel: { busy: false }, players: { all: () => players }, props: { all: type => room.props.all(type) }, ents: { all: type => (type === 'race:cart' ? carts : type === 'arena:foe' ? foes : []) } };
  const door = createNextDoor({ folk: { mark: markOf(room), calm: () => calm }, app, stage, walkers: players, chance });
  let ms = 1.7e12;
  return { door, players, state, seen, carts, foes, run(seconds, each) { for (let i = 0; i < seconds * 20; i++) { ms += 50; seen.clear(); door.show(ms, 0.05, 2); each?.(); } } };
}

test('whoever walks up to a machine has it at once, and gets it back only after a while', () => {
  const b = browser();
  b.run(1);
  const one = b.door.crew().find(m => m.id === 'hall.0'), me = b.players[0];
  assert.match(one.key, /^stand/);
  me.x = one.x + 1.2; me.z = one.z;                                                         // from the aisle
  b.run(0.1);
  assert.match(b.door.crew().find(m => m.id === 'hall.0').key, /^aside/, 'they leave in the same moment');
  me.x = one.x; b.run(1.2);
  const now = b.door.crew().find(m => m.id === 'hall.0');
  assert.ok(Math.hypot(now.x - one.x, now.z - one.z) > 0.8, 'and stand beside it');
  me.x = 48; me.z = 59.5; b.run(1);
  assert.match(b.door.crew().find(m => m.id === 'hall.0').key, /^aside/, 'not the moment somebody turns round');
  b.run(6);
  assert.match(b.door.crew().find(m => m.id === 'hall.0').key, /^stand/);
});

test('whoever steps aside does not step into the way of the one they make room for', () => {
  for (const [id, sides] of [['hall.0', [-1, 1]], ['hall.2', [-1, 1]]]) for (const side of sides) {
    const b = browser();
    b.run(1);
    const one = { ...b.door.crew().find(m => m.id === id) }, me = b.players[0], yaw = one.x < 48 ? 1 : -1, c = Math.cos(yaw), s = Math.sin(yaw);
    assert.match(one.key, /^stand/);
    const from = [one.x + side * 1.4 * c + 1.9 * s, one.z - side * 1.4 * s + 1.9 * c];                       // from the aisle, a little from one side
    for (let k = 0; k <= 1; k += 0.05) { me.x = from[0] + (one.x - from[0]) * k; me.z = from[1] + (one.z - from[1]) * k; b.run(0.1); }
    b.run(1.5);
    for (const m of b.door.crew()) {
      const x = m.x - one.x, z = m.z - one.z, ahead = x * s + z * c, beside = x * c - z * s;                 // seen from the machine: how far behind the player, and to which side
      assert.ok(Math.hypot(x, z) > 0.72, `${m.id} stands on the player`);
      assert.ok(!(ahead > -0.1 && ahead < 2.4 && Math.abs(beside - side * 0.7 * Math.max(0, ahead)) < 0.4), `${id}, side ${side}: ${m.id} stands in the way`);
    }
  }
});

test('they walk out when the hall fills up and come back when it empties, never from one picture to the next', () => {
  const b = browser();
  b.run(1);
  assert.equal(b.door.crew().length, 6);
  const last = new Map(), jump = () => { for (const [id, p] of b.seen) { const q = last.get(id); if (q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.35 && p.coat === q.coat, `${id} jumped`); last.set(id, p); } };
  for (let i = 0; i < 4; i++) b.players.push({ x: 48, y: 8, z: 58 - i });
  b.run(30, jump);
  assert.ok(b.door.crew().length <= 2, `${b.door.crew().length} are left beside five players`);
  b.players.length = 1;
  b.run(40, jump);
  assert.equal(b.door.crew().length, 6);
});

test('at the barrier arms go up when a cart comes by, and whoever wants less movement sees nobody jump', () => {
  for (const calm of [false, true]) {
    const b = browser({ slug: 'chutes', calm });
    let up = 0, high = 0;
    b.run(1);
    b.carts.push({ x: 160, y: 12, z: 356, vx: 25, vy: 0, vz: 0 });
    b.run(8, () => { b.carts[0].x += 1.25; for (const p of b.seen.values()) { up = Math.max(up, p.arms); high = Math.max(high, p.y - 12); } });
    assert.ok(up > 2, `arms ${up}`);
    if (calm) assert.equal(high, 0); else assert.ok(high > 0.05);
  }
  const wall = browser({ slug: 'chutes' }), cart = { x: 251, y: 12, z: 382, vx: 0, vy: 0, vz: -20 };
  wall.run(1); wall.carts.push(cart); wall.run(0.4); cart.z = 374; cart.vz = 0; wall.run(0.8);
  assert.ok([...wall.seen.values()].some(p => p.arms > 2), 'and they stay up when the cart stands still because the barrier was in the way');
  const b = browser({ calm: true });
  let high = 0;
  b.run(90, () => { for (const [id, p] of b.seen) if (id !== 'hall.1') high = Math.max(high, p.y - 8); });
  assert.ok(high < 0.01, `${high} m off the floor`);
});

test('at the Pit they cheer when a machine falls, not when everybody down there has been carried out', () => {
  for (const [mode, cheers] of [['walk', true], ['down', false]]) {
    const b = browser({ slug: 'breakers' });
    let up = 0;
    Object.assign(b.players[0], { x: 80, y: 23, z: 80, mode });
    b.foes.push({ x: 75, y: 23, z: 90 }, { x: 85, y: 23, z: 90 });
    b.run(1); b.foes.pop();
    b.run(3, () => { for (const p of b.seen.values()) up = Math.max(up, p.arms); });
    assert.equal(up > 2, cheers, `${mode}: arms ${up}`);
  }
});

test('no head and no arm is somewhere else from one picture to the next', () => {
  const b = browser({ slug: 'chutes' }), last = new Map();
  let head = 0, arms = 0;
  b.carts.push({ x: 200, y: 12, z: 356, vx: 25, vy: 0, vz: 0 });
  b.run(1);
  const far = { x: 330, y: 12, z: 340, vx: 90, vy: 0, vz: 0 };                                // from here on this one is worth more, on the other side
  b.run(3, () => { if (b.carts.length < 2) b.carts.push(far); for (const [id, p] of b.seen) { const q = last.get(id); if (q) { head = Math.max(head, Math.abs(p.head - q.head)); arms = Math.max(arms, Math.abs(p.arms - q.arms)); } last.set(id, p); } });
  assert.ok(head > 0.05 && head < 0.7, `${head} radians in a twentieth of a second`);
  assert.ok(arms < 1, `arms ${arms}`);
});

test('whoever sits over the board keeps their coat when the server has found the ways', () => {
  const seen = new Map(), look = { tall: 1, wide: 1 }, cast = (part, n) => ({ id: `${part}.${n}`, look, own: 0.5 });
  const stage = { pose: createPose(), eye: { x: 0, y: 0, z: 0 }, cast, look: () => look, distance: () => 5, sees: () => true, bodies: { thing() {} }, show(id) { seen.set(id, true); return null; } };
  const scene = { folk: { mark: name => (name === 'glass' ? { x: 0, y: 0, z: 0, yaw: 0 } : null) }, app: { props: { all: () => [] } }, stage, chance, visits: null }, town = createTown(scene);
  const board = () => { seen.clear(); town.show((5600000 + 150) * 300 * 1000 + 40000, 0); return [...seen.keys()].filter(id => id.startsWith('board')).sort(); }, before = board();
  assert.equal(before.length, 2);
  const p = [[60, 0, 6], [40, 0, 6]];
  scene.visits = { game: { p, l: [0, 20], len: 20 } };
  assert.deepEqual(board(), before);
  scene.visits = {};
  assert.deepEqual(board(), ['board.0.0', 'board.1.0'], 'and where no way was found nobody ever comes to relieve them');
});

test('next door they speak of where they are, and never of a street that is not there', () => {
  for (const slug of Object.keys(MAKE)) for (const { part } of made(slug).crew) {
    const heard = new Map();
    for (let i = 0; i < 6; i++) { const l = pickLine(part, heard, 0.7); assert.equal(l.part, part); heard.set(l.text, i + 1); }
  }
  for (const l of LINES) if (l.house) assert.ok(!l.mark, l.text);
});
