// The pieces of road: every end meets every other, a pile of pieces becomes a track or a sentence that says what is missing, and the server puts them together. Owner: W14.5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CART, MSG, PROP } from '../shared/ids.js';
import { KIT_PROPS, PIECES, builtTracks, isPiece, localRibbon, network, openEnds, ribbonOf, settle, snapArch, snapPiece, troubleOf } from '../shared/defs/kit.js';
import { Road } from '../shared/ribbon.js';
import { crosses, isFinish, nextGate } from '../shared/track.js';
import { Registries } from '../../../shared/registry.js';
import blocks from '../../../shared/blocks.js';
import core from '../../core/shared/index.js';
import race from '../shared/index.js';
import { check } from '../../../shared/schema.js';
import { pilot } from './pilot.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { straight: S, bend: B, ramp: R, loop: L, jump: J, boost: O, start, gate, stand } = PROP, QUARTER = Math.PI / 2;
const TYPES = Object.keys(PIECES);
let count = 0;
const prop = (type, more = {}) => ({ id: `p${++count}`, type, scale: 1, x: 0, y: 8, z: 0, yaw: 0, data: {}, ...more });
const RING = [[S, 0], [S, 0], [B, 0], [S, 0], [B, 0], [S, 0], [S, 0], [B, 0], [S, 0], [B, 0]];
const GRAND = [[S, 0], [S, 0], [O, 0], [L, 0], [B, 0], [S, 0], [B, 0], [S, 0], [J, 0], [S, 0], [S, 0], [S, 0], [B, 0], [S, 0], [B, 0]];
const HILL = [[S, 0], [R, 0], [S, 0], [R, 1], [B, 0], [B, 0], [S, 0], [S, 0], [S, 0], [S, 0], [B, 0], [B, 0]];

/** Puts pieces one after the other onto the open end, as a builder does. at: the first. */
function chain(list, at = {}) {
  const props = [];
  for (const [type, flip] of list) {
    const p = prop(type, at);
    if (props.length) {
      const pieces = network(props), open = openEnds(pieces).filter(e => e.prop === props.at(-1)).at(-1), to = snapPiece(type, { x: open.x, y: open.y, z: open.z, yaw: 0 }, pieces, { flip, magnet: 3 });
      Object.assign(p, { x: to.x, y: to.y, z: to.z, yaw: to.yaw });
    }
    props.push(p);
  }
  return props;
}
/** An arch over a piece. yaw: which way people shall drive. */
const archOn = (props, piece, yaw = 0, data = { laps: 2 }) => prop(start, { ...snapArch({ x: piece.x, y: piece.y + 0.3, z: piece.z, yaw }, network(props)), data });
const gateOver = (props, piece, n) => prop(gate, { ...snapArch({ x: piece.x, y: piece.y + 0.3, z: piece.z, yaw: 0 }, network(props)), data: { n } });
const roadOf = props => new Road(props.map(ribbonOf).filter(Boolean));

/** One ribbon out of all pieces of a ring, for the pilot, which wants to look ahead. */
function guide(props, first) {
  const all = [], pieces = network(props), begin = pieces.find(p => p.prop === first);
  let e = begin, dir = 1;
  do {
    const r = e.ribbon;
    for (let i = 0; i < r.count - 1; i++) all.push([r, dir > 0 ? i : r.count - 1 - i]);
    const { mate } = e.ends[dir > 0 ? 1 : 0];
    e = mate.piece; dir = mate.end === 0 ? 1 : -1;
  } while (e !== begin);
  const pick = s => all[((Math.round(s) % all.length) + all.length) % all.length];
  return {
    closed: true, step: 1, count: all.length, length: all.length, px: all.map(([r, i]) => r.px[i]), py: all.map(([r, i]) => r.py[i]), pz: all.map(([r, i]) => r.pz[i]),
    point(s, u, h, o = {}) { const [r, i] = pick(s); o.x = r.px[i] + r.rx[i] * u; o.y = r.py[i] + r.ry[i] * u; o.z = r.pz[i] + r.rz[i] * u; return o; },
    at(s, o = {}) {
      const [r, i] = pick(s), [q, j] = pick(s + 1), dx = q.px[j] - r.px[i], dy = q.py[j] - r.py[i], dz = q.pz[j] - r.pz[i], d = Math.hypot(dx, dy, dz) || 1;
      Object.assign(o, { tx: dx / d, ty: dy / d, tz: dz / d, ux: r.ux[i], uy: r.uy[i], uz: r.uz[i] });
      o.rx = o.ty * o.uz - o.tz * o.uy; o.ry = o.tz * o.ux - o.tx * o.uz; o.rz = o.tx * o.uy - o.ty * o.ux;
      return o;
    },
  };
}

test('the shelf holds what it promises', () => {
  const reg = new Registries();
  blocks(reg); core(reg); race(reg);
  for (const type of [...TYPES, start, gate, stand]) {
    const def = reg.props.get(type);
    assert.ok(def && !def.hidden && def.category === 'Racing', type);
    assert.ok(check(def.schema, def.data).ok, `${type}: the defaults fit`);
  }
  for (const def of KIT_PROPS) {                                                         // the box one points at holds the whole piece
    if (!isPiece(def.id)) continue;
    const r = localRibbon(def.id), [w, h, d] = def.size;
    for (let i = 0; i < r.count; i++) assert.ok(Math.abs(r.px[i]) <= w / 2 + 0.1 && Math.abs(r.pz[i]) <= d / 2 + 0.1 && r.py[i] < h, `${def.id} at ${i}`);
    for (let i = 0; i < r.count; i++) for (const u of [-1, 0, 1]) {
      const p = r.point(i * r.step, u * r.half[i], 0, {});
      assert.ok(p.y > 0.1, `${def.id} at ${i}: no edge sinks into the ground`);
      if (i) assert.ok(r.ux[i] * r.ux[i - 1] + r.uy[i] * r.uy[i - 1] + r.uz[i] * r.uz[i - 1] > 0.97, `${def.id} at ${i}: it never rolls over at once`);
    }
  }
});

test('every piece fits every other end to end at all quarter turns: under 2 cm, no jump in direction', () => {
  const edge = (r, s, u) => r.point(s, u, 0, {});
  let worst = 0, bent = 0, n = 0;
  for (const a of TYPES) for (const b of TYPES) for (const turn of [0, 1, 2, 3]) {
    const first = prop(a, { x: 40.3, y: 9.5, z: 61.7, yaw: turn * QUARTER });
    for (const open of openEnds(network([first]))) for (const flip of [0, 1]) {
      const pieces = network([first]), here = openEnds(pieces).find(e => e.end === open.end), to = snapPiece(b, { x: here.x, y: here.y, z: here.z, yaw: 0 }, pieces, { flip, magnet: 3 });
      const second = prop(b, { x: to.x, y: to.y, z: to.z, yaw: to.yaw }), ra = ribbonOf(first), rb = ribbonOf(second), sa = open.end ? ra.length : 0, sb = flip ? rb.length : 0;
      const same = open.end !== flip, fa = ra.at(sa, {}), fb = rb.at(sb, {}), k = same ? 1 : -1;                      // both run the same way, or against each other
      for (const u of [-5, -2.5, 0, 2.5, 5]) { const p = edge(ra, sa, u), q = edge(rb, sb, u * k); worst = Math.max(worst, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); }
      bent = Math.max(bent, 1 - (fa.tx * fb.tx + fa.ty * fb.ty + fa.tz * fb.tz) * k, 1 - (fa.ux * fb.ux + fa.uy * fb.uy + fa.uz * fb.uz));
      assert.equal(openEnds(network([first, second])).length, 2, `${a} ${b}: joined`);
      n++;
    }
  }
  assert.equal(n, TYPES.length ** 2 * 4 * 2 * 2);
  assert.ok(worst < 0.02, `the worst joint is ${(worst * 100).toFixed(2)} cm`);
  assert.ok(bent < 1e-6, `the worst bend is ${bent}`);
});

test('the server and the ghost agree: settling twice changes nothing, and far away nothing pulls', () => {
  const props = chain([[S, 0], [B, 0]]), pieces = network(props);
  for (const type of TYPES) for (let i = 0; i < 12; i++) {
    const at = { x: Math.sin(i) * 14, y: 8, z: -20 + Math.cos(i * 2) * 14, yaw: i }, one = settle(type, at, pieces), two = settle(type, one, pieces);
    for (const key of ['x', 'y', 'z', 'yaw']) assert.ok(Math.abs(one[key] - two[key]) < 1e-9, `${type} ${key}`);
  }
  assert.equal(settle(S, { x: 60, y: 8, z: 60, yaw: 1 }, pieces).on, false);
  assert.match(troubleOf(S, { ...props[0], x: 1, z: 1 }, pieces, [128, 64, 128]), /world ends/);
  assert.match(troubleOf(S, { x: 60, y: 8, z: 60, yaw: 0 }, network([prop(S, { x: 62, z: 60, yaw: QUARTER })]), [128, 64, 128]), /Another road/);
  assert.equal(troubleOf(S, { x: 60, y: 12, z: 60, yaw: 0 }, network([prop(S, { x: 62, z: 60, yaw: QUARTER })]), [128, 64, 128]), '');
});

test('a closed road with an arch is a track, with and without checkpoints, in both directions', () => {
  for (const list of [RING, GRAND, HILL]) for (const yaw of [0, Math.PI]) {
    const props = chain(list), arch = archOn(props, props[0], yaw), { tracks, problems } = builtTracks([...props, arch]);
    assert.deepEqual(problems, []);
    const [t] = tracks;
    assert.equal(openEnds(network(props)).length, 0, 'the ring is closed');
    assert.equal(t.id, `w-${arch.id}`); assert.equal(t.laps, 2); assert.ok(t.closed && !t.house && t.medals === null && t.ribbon === null);
    assert.equal(t.grid.length, 8); assert.ok(t.gates.length >= 4, `${t.gates.length} gates`);
    const road = roadOf(props), g = t.gates[0], way = -Math.cos(yaw);
    assert.ok(g.tz * way > 0.99, 'people drive the way the arch looks');
    for (const p of t.grid) {
      const spot = {};
      assert.ok(road.near(p.x, p.y, p.z, spot) && Math.abs(spot.h - 0.05) < 0.1 && Math.abs(spot.u) < 3, 'everybody waits on the road');
      assert.ok((p.x - g.x) * g.tx + (p.z - g.z) * g.tz < 0 || list !== HILL, 'behind the line');
    }
  }
  const props = chain(RING), arch = archOn(props, props[0]), gates = [gateOver(props, props[3], 1), gateOver(props, props[5], 2), gateOver(props, props[8], 7)], { tracks, problems } = builtTracks([arch, ...gates, ...props]);
  assert.deepEqual(problems, []);
  assert.deepEqual(tracks[0].gates.map(g => g.prop), [arch.id, ...gates.map(g => g.id)]);
  for (let i = 1; i < 4; i++) assert.ok(tracks[0].gates[i].s > tracks[0].gates[i - 1].s);
});

test('checkpoints on open ground make a track too, whichever way round they were put up', () => {
  const arch = prop(start, { data: { laps: 3 } }), spots = [[0, -30], [30, -40], [40, 0]], gates = spots.map(([x, z], i) => prop(gate, { x, z, yaw: [0, Math.PI + QUARTER, 0][i], data: { n: i + 1 } }));
  const { tracks, problems } = builtTracks([arch, ...gates]);
  assert.deepEqual(problems, []);
  const [t] = tracks, run = { gate: 0, lap: 1, branch: '' }, way = [[0, 0], ...spots];
  let done = false, n = 0;
  t.gates.forEach((g, i) => { const [ax, az] = way[(i + 1) % 4], [bx, bz] = way[(i + 3) % 4]; assert.ok(i === 0 || (ax - bx) * g.tx + (az - bz) * g.tz > 0, `checkpoint ${i} looks along the way`); });
  for (let i = 1; i <= 12 && !done; i++) {
    const g = t.gates[i % 4], step = nextGate(t, run), by = k => ({ x: g.x + g.tx * k, y: 8.5, z: g.z + g.tz * k });
    if (crosses(step.gate, by(-2), by(2)) >= 0) { run.gate = step.index; run.lap = step.lap; n++; done = isFinish(t, step); }
  }
  assert.ok(done, `${n} gates`); assert.equal(n, 12);
  const open = builtTracks([{ ...arch, data: { laps: 3, end: 'last' } }, ...gates]).tracks[0];
  assert.equal(open.closed, false); assert.equal(open.laps, 1);
});

test('whatever is missing is said in one sentence, at the arch', () => {
  const said = props => builtTracks(props).problems, ring = chain(RING), over = i => archOn(ring, ring[i]);
  const one = (props, id, words) => { const list = said(props); assert.equal(list.length, 1); assert.equal(list[0].id, id); assert.match(list[0].text, words); assert.ok(list[0].text.length < 150); };
  const lonely = prop(start), a = over(0), b = over(1), c = over(0);
  one([lonely], lonely.id, /No checkpoints/);
  one([...ring.slice(0, 9), a], a.id, /does not come back/);
  one([...ring.slice(0, 9), a, gateOver(ring, ring[3], 1)], a.id, /end at the last checkpoint/);
  assert.equal(said([...ring.slice(0, 9), { ...a, data: { end: 'last' } }, gateOver(ring, ring[3], 1)]).length, 0, 'a road from here to there');
  one([...ring, c, b], b.id, /Another start arch/);
  assert.equal(builtTracks([...ring, c, b]).tracks.length, 1, 'the first one works on');
  one([...ring, a, gateOver(ring, ring[3], 2), gateOver(ring, ring[5], 2)], a.id, /number 2/);
  one([...ring, a, gateOver(ring, ring[3], 2), gateOver(ring, ring[5], 1)], a.id, /comes before/);
  one([lonely, prop(gate, { x: 20, data: { n: 4 } }), prop(gate, { x: 40, data: { n: 4 } })], lonely.id, /number 4/);
  assert.deepEqual(builtTracks(ring), { tracks: [], problems: [] });
});

test('a cart gets round: ring, hill, and booster, loop and jump', () => {
  for (const [name, list, most] of [['ring', RING, 90000], ['hill', HILL, 90000], ['grand', GRAND, 120000]]) {
    const props = chain(list), arch = archOn(props, props[0]), [track] = builtTracks([...props, arch]).tracks, r = pilot({ ...track, ribbon: guide(props, props[0]) }, roadOf(props), { skill: 0.5, limit: 150 });
    assert.ok(r.ms > 0 && r.ms < most, `${name}: ${r.ms} ms`);
    assert.equal(r.falls, 0, `${name}: nobody falls`);
  }
});

test('in a world: pieces click, numbers count on, the arch refuses and starts, the stand fills up, a change ends the race', async () => {
  const s = await server({ only: ['core', 'race'] });
  try {
    const world = await s.kernel.worlds.create({ name: 'Ring', template: 'core:studio', ownerId: null, visibility: 'public', rules: { build: 'everyone', fly: true } });
    const ann = await s.client({ name: 'Ann' }), bob = await s.client({ name: 'Bob' });
    await ann.enter(world.slug); await bob.enter(world.slug);
    const room = s.kernel.rooms.ofUser(ann.me.id), put = async (type, at, more = {}) => (await ann.request('prop.place', { type, x: at.x, y: at.y, z: at.z, yaw: at.yaw ?? 0, ...more })).prop;
    // The same way round as a builder: a little beside the open end each time, and the server puts it right.
    const plan = chain([[S, 0], [B, 0], [S, 0], [B, 0], [S, 0], [B, 0], [S, 0], [B, 0]], { x: 44, y: 8, z: 72 }), laid = [];
    for (const p of plan) laid.push(await put(p.type, laid.length ? { x: p.x + 0.7, y: p.y, z: p.z - 0.6, yaw: p.yaw + 0.1 } : p));
    assert.equal(openEnds(network(room.props.all())).length, 0, 'the ring closes');
    const sum = laid.map((p, i) => Math.hypot(p.x - laid[0].x - plan[i].x + plan[0].x, p.z - laid[0].z - plan[i].z + plan[0].z));
    assert.ok(Math.max(...sum) < 0.01, 'every piece sits where the first one says');
    await assert.rejects(put(S, { ...plan[1], x: plan[1].x + 6, yaw: 0.6 }), /Another road|world ends/);

    const arch = await put(start, { x: laid[0].x + 1, y: 8.3, z: laid[0].z, yaw: 0.2 }, { data: { laps: 1, name: 'Round the lamp' } });
    assert.ok(Math.abs(arch.x - laid[0].x) < 0.01 && arch.yaw === 0, 'the arch stands across the road');
    const g1 = await put(gate, { x: laid[2].x, y: 8.3, z: laid[2].z }), g2 = await put(gate, { x: laid[4].x, y: 8.3, z: laid[4].z });
    assert.deepEqual([g1.data.n, g2.data.n], [1, 2], 'numbers count on');
    const big = await put(gate, { x: laid[6].x, y: 8.3, z: laid[6].z }, { scale: 2 });
    assert.equal(big.scale, 1); assert.equal(big.data.n, 3);

    // Nudged it goes back, pulled away it stays away.
    await ann.request('prop.update', { id: laid[4].id, patch: { x: laid[4].x + 0.6 } });
    assert.ok(Math.abs(room.props.get(laid[4].id).x - laid[4].x) < 1e-6);

    // Two checkpoints with the same number: the arch says so. Then a race.
    const go = async (x, y, z) => { room.players.get(ann.me.id).teleport(x, y, z, 0); await sleep(80); ann.move(x, y, z); await sleep(80); };
    await go(arch.x, 8.6, arch.z + 3);
    await ann.request('prop.update', { id: g2.id, patch: { data: { n: 1 } } });
    await assert.rejects(ann.request('prop.use', { id: arch.id }), /number 1/);
    await ann.request('prop.update', { id: g2.id, patch: { data: { n: 2 } } });
    const { race: id } = await ann.request('prop.use', { id: arch.id });
    assert.ok(id, 'the arch starts a race');
    const seat = await ann.next(MSG.seat, d => d.id && d.hold), run = ann.got(MSG.run).at(-1);
    assert.equal(run.track, `w-${arch.id}`); assert.equal(run.gates, 4);
    assert.equal(room.ents.get(seat.id).owner, ann.me.id);

    // Bob takes a piece out of the road while she sits on the grid.
    ann.clear();
    await bob.request('prop.remove', { ids: [laid[5].id] });
    const over = await ann.next(MSG.run, d => d.race === null);
    assert.ok(over); assert.match((await ann.next('notice')).text, /changed the road/);
    assert.equal(room.ents.get(seat.id) ?? null, null, 'her cart is gone with the race');

    // The stand: one cart ready, always.
    const free = () => room.ents.all(CART).filter(c => !c.owner), at = { x: 100, y: 8, z: 100 }, box = await put(stand, at);
    assert.equal(free().length, 1);
    const [cart] = free();
    await go(100, 8.1, 102.5);
    await ann.request(MSG.sit, { id: cart.id });
    for (let i = 1; i <= 24; i++) { ann.drive({ netId: cart.netId, x: 100, y: cart.y, z: 100 + i * 0.5, qx: 0, qy: 1, qz: 0, qw: 0, vx: 0, vy: 0, vz: 8 }); ann.move(100, 8.1, 100 + i * 0.5); await sleep(50); }
    assert.ok(cart.z > 108, 'she drives off');
    await sleep(2300);
    assert.equal(free().length, 1, 'the next cart is ready');
    await ann.request('prop.remove', { ids: [box.id] });
    assert.equal(free().length, 0, 'the stand takes its cart along'); assert.ok(!cart.gone, 'whoever drives keeps theirs');
    await ann.request(MSG.leave); await sleep(50);
    assert.ok(cart.gone, 'until they get out');
  } finally { await s.stop(); }
});
