// The step of a cart in Node: straight, bend, loop, gap, wall, drift, spin, ground and boxes, and that the same input always gives the same drive.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VoxelWorld, buildBlockInfo } from '../../../shared/voxel.js';
import { Registries } from '../../../shared/registry.js';
import { makeCell } from '../../../shared/cells.js';
import { Colliders, Space } from '../../../shared/physics.js';
import blocks from '../../../shared/blocks.js';
import { DRIVE, FEEL } from '../shared/defs/drive.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { createCart, knockCart, meetCarts, placeCart, pushCart, stepCart } from '../shared/drive.js';
import { Ribbon, Road, axesOf, quatOf, quatYaw } from '../shared/ribbon.js';
import { backAt, crosses, isFinish, medalOf, nextGate, onTrack, startBefore } from '../shared/track.js';
import { headingOf } from '../client/show/hud.js';
import { pilot } from './pilot.js';

const DT = 1 / 60;
const GO = { gas: 1, steer: 0, drift: false };

/** Drives for some seconds. hand(c, t) gives the input; seen(c, t) looks at every step. */
function run(c, road, seconds, hand = GO, { space = null, seen } = {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++) { stepCart(c, typeof hand === 'function' ? hand(c, i * DT) : hand, road, space, DT); seen?.(c, i * DT); }
  return c;
}
/** Steers along the middle of a ribbon. */
function keep(ribbon, more = {}) {
  const ax = {}, p = {};
  return c => {
    if (c.ribbon !== ribbon) return { ...GO, ...more };
    ribbon.point(c.s + 6 + Math.abs(c.speed) * 0.4, 0, 0, p); axesOf(c.q, ax);
    const rx = ax.ty * ax.uz - ax.tz * ax.uy, ry = ax.tz * ax.ux - ax.tx * ax.uz, rz = ax.tx * ax.uy - ax.ty * ax.ux, dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z;
    return { ...GO, steer: Math.max(-1, Math.min(1, 3 * Math.atan2(dx * rx + dy * ry + dz * rz, dx * ax.tx + dy * ax.ty + dz * ax.tz))), ...more };
  };
}
const on = (ribbon, s = 3, u = 0) => placeCart(createCart(), ribbon.pose(s, u, 0.05));
const road = (points, more) => new Ribbon({ id: 'test', points, width: 12, ...more });
const straight = (length = 400, more) => road([{ x: 0, y: 20, z: 0 }, { x: length / 2, y: 20, z: 0 }, { x: length, y: 20, z: 0 }], more);
/** Straight on, a full turn upwards with this radius, and on. */
function looping(r) {
  const points = [{ x: 0, y: 20, z: 0 }, { x: 40, y: 20, z: 0 }, { x: 80, y: 20, z: 0, free: true }];
  for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; points.push({ x: 80 + Math.sin(a) * r + i * 0.4, y: 20 + (1 - Math.cos(a)) * r, z: i * 1.25, ...(i === 12 ? { free: false } : {}) }); }
  points.push({ x: 130, y: 20, z: 15 }, { x: 260, y: 20, z: 15 });
  return road(points, { width: 10 });
}

test('straight: quick off the line, the top is the top, a foot off the pedal and the brake do what they say', () => {
  const r = straight(), c = on(r), way = new Road([r]);
  run(c, way, 1);
  assert.ok(c.speed > 15 && c.speed < 24, `after a second ${c.speed}`);
  run(c, way, 3);
  assert.ok(Math.abs(c.speed - DRIVE.top) < 1, `top ${c.speed}`);
  assert.ok(Math.abs(c.u) < 0.05 && Math.abs(c.y - 20) < 0.02 && c.on === 'road');
  run(c, way, 1, { gas: 0, steer: 0, drift: false });
  assert.ok(c.speed < DRIVE.top - 5 && c.speed > 10, `rolling ${c.speed}`);
  run(c, way, 0.6, { gas: -1, steer: 0, drift: false });
  assert.ok(c.speed < 1, `braked ${c.speed}`);
  run(c, way, 2, { gas: -1, steer: 0, drift: false });
  assert.ok(c.speed < -5 && c.speed >= -FEEL.reverse - 0.1, `backwards ${c.speed}`);
  run(c, way, 4, { gas: 0, steer: 0, drift: false });
  assert.equal(c.speed, 0, 'and it comes to a real stop');
});

test('a push goes to the boost speed and not beyond, and fades', () => {
  const r = straight(900), c = on(r), way = new Road([r]);
  run(c, way, 3);
  pushCart(c, 1.5, 'start');
  assert.equal(c.gave, 'start');
  let top = 0;
  run(c, way, 1.4, GO, { seen: () => { top = Math.max(top, c.speed); } });
  assert.ok(top > DRIVE.boost - 1 && top < DRIVE.boost + 0.6, `top ${top}`);
  run(c, way, 3);
  assert.ok(c.speed < DRIVE.top + 0.8, `faded ${c.speed}`);
  const pads = straight(400, { pads: [{ s: 60, u: 0, w: 4, l: 6 }] }), d = on(pads);
  let gave = '';
  run(d, new Road([pads]), 5, GO, { seen: () => { gave ||= d.gave; } });
  assert.equal(gave, 'pad');
});

test('bend: at the top speed a flat bend and a banked one are driven without a wall', () => {
  for (const bank of [0, 0.45]) {
    const n = 24, r = 42, circle = road(Array.from({ length: n }, (_, i) => ({ x: Math.cos(i / n * Math.PI * 2) * r, y: 20, z: Math.sin(i / n * Math.PI * 2) * r, bank, curl: bank ? 0.6 : 0 })), { closed: true }), way = new Road([circle]), c = on(circle);
    let wide = 0, hits = 0;
    run(c, way, 20, keep(circle), { seen: () => { wide = Math.max(wide, Math.abs(c.u)); if (c.bump > 1) hits++; assert.equal(c.on, 'road'); } });
    assert.ok(wide < 3.5 && hits === 0, `bank ${bank}: ${wide} m aside, ${hits} hits`);
    assert.ok(c.speed > 24, `bank ${bank}: ${c.speed}`);
    const up = axesOf(c.q, {}).uy;
    assert.ok(Math.abs(up - Math.cos(bank)) < 0.12, `it leans with the road: ${up}`);
  }
});

test('loop: driven upside down with the pedal down, also from a standing start before it; without speed one comes off the ceiling and lands on the wheels', () => {
  const r = looping(11), way = new Road([r]), head = Math.min(...r.uy);
  assert.ok(head < -0.7, 'the road itself stands on its head');
  for (const from of [3, 60]) {
    const c = on(r, from);
    let least = 1, high = 0, air = 0;
    run(c, way, 10, keep(r), { seen: () => { least = Math.min(least, axesOf(c.q, {}).uy); high = Math.max(high, c.y); if (c.on === 'air') air++; } });
    assert.ok(least < head + 0.06, `as far upside down as the road: ${least} of ${head}`);
    assert.ok(high > 40 && air < 3, `over the top at ${high}, ${air} steps in the air`);
    assert.ok(c.s > r.length - 40 || c.x > 150, 'and out again');
  }
  // Placed on the ceiling at rest: falls down, turns around and stands on the road below.
  let top = 0;
  for (let i = 0; i < r.count; i++) if (r.py[i] > r.py[top]) top = i;
  const c = on(r, top * r.step);
  let landed = 0;
  run(c, way, 3, { gas: 0, steer: 0, drift: false }, { seen: () => { landed = Math.max(landed, c.landed); } });
  assert.ok(landed > 5, `landed with ${landed}`);
  assert.ok(axesOf(c.q, {}).uy > 0.9 || c.on === 'air', 'on its wheels');
});

test('gap: at speed one flies over it and lands hard enough to feel, too slowly one falls', () => {
  // As such a thing is built: a small ramp, and the far side lower.
  const r = road([[0, 20], [90, 20], [112, 20.6], [120, 21.6], [136, 20.4], [150, 20], [400, 20]].map(([x, y]) => ({ x, y, z: 0 })), { gaps: [[120, 134]] }), way = new Road([r]), c = on(r);
  let air = 0, landed = 0;
  run(c, way, 9, GO, { seen: () => { air = Math.max(air, c.air); landed = Math.max(landed, c.landed); } });
  assert.ok(air > 0.3 && landed > 3, `air ${air}, landed ${landed}`);
  assert.equal(c.on, 'road');
  assert.ok(Math.abs(c.spot.h) < 0.05 && c.s > 200);
  const slow = on(r, 90);
  run(slow, way, 12, (d => (d.speed < 8 ? GO : { gas: 0, steer: 0, drift: false })));
  assert.equal(slow.on, 'air');
  assert.ok(slow.y < 0);
});

test('wall: it holds at any angle, turns the nose along and costs speed; an open edge lets one fall', () => {
  const r = straight(600, {}), way = new Road([r]);
  for (const curl of [0, 1]) {
    const w = road([{ x: 0, y: 20, z: 0, curl }, { x: 300, y: 20, z: 0 }, { x: 600, y: 20, z: 0 }]), c = on(w), on2 = new Road([w]);
    run(c, on2, 2);
    let bump = 0, wide = 0, high = 0;
    run(c, on2, 4, { gas: 1, steer: 1, drift: false }, { seen: () => { bump = Math.max(bump, c.bump); wide = Math.max(wide, Math.abs(c.u)); high = Math.max(high, c.spot.h); assert.equal(c.on, 'road'); } });
    assert.ok(wide <= 6 - DRIVE.size.w / 2 + 0.01, `curl ${curl}: ${wide} m aside, never over the wall`);
    assert.ok(curl || bump > 3, `bump ${bump}`);
  }
  const c = on(r);
  run(c, way, 2);
  const before = c.speed;
  run(c, way, 1.2, { gas: 1, steer: 0.4, drift: false });
  assert.ok(c.speed < before && c.speed > before * 0.5, `scraping along: ${before} to ${c.speed}`);
  // The wall goes on taking, not only at the first touch, and says on which side.
  let least = 1;
  run(c, way, 3, { gas: 1, steer: 0.4, drift: false }, { seen: (_, t) => { if (t > 1) least = Math.min(least, c.rub); } });
  assert.ok(least > 0.5 && c.rubs === 1, `it grinds without a break: ${least}, side ${c.rubs}`);
  assert.ok(c.speed < DRIVE.top * 0.8, `leaning on it for seconds is slow: ${c.speed}`);
  run(c, way, 2.5, keep(r));
  assert.ok(c.rub === 0 && c.speed > DRIVE.top - 3, `free of it all is well again: ${c.rub}, ${c.speed}`);
  const open = road([{ x: 0, y: 20, z: 0, rim: false }, { x: 200, y: 20, z: 0 }]), d = on(open);
  run(d, new Road([open]), 4, { gas: 1, steer: 0.5, drift: false });
  assert.equal(d.on, 'air');
});

test('drift: held in a bend it swings out and saves up, let go it pushes; let go too early it does not', () => {
  const field = straight(900, {}), wide = road([{ x: 0, y: 20, z: 0 }, { x: 900, y: 20, z: 0 }], { width: 200 });
  assert.ok(field);
  const way = new Road([wide]), c = on(wide);
  run(c, way, 2.5);
  run(c, way, 0.35, { gas: 1, steer: 1, drift: true });
  assert.equal(c.drift, 1);
  const early = c.charge;
  run(c, way, 0.1, { gas: 1, steer: 1, drift: false });
  assert.ok(early < FEEL.drift.pays && !c.boost, 'a tap is no drift');
  let slip = 0, gave = '';
  run(c, way, 1.9, { gas: 1, steer: -0.6, drift: true }, { seen: () => { slip = Math.max(slip, c.slip); } });
  assert.equal(c.drift, -1);
  assert.ok(slip > 0.45, `the back hangs out: ${slip}`);
  assert.ok(c.charge > 0.95 && c.speed > 17, `charge ${c.charge}, speed ${c.speed}`);
  const before = c.speed;
  run(c, way, 0.5, GO, { seen: () => { gave ||= c.gave; } });
  assert.equal(gave, 'drift');
  assert.ok(c.boost > 0 && c.speed > before + 6, `${before} to ${c.speed}`);
  assert.equal(c.charge, 0);
  const slow = on(wide);
  run(slow, way, 0.2, { gas: 1, steer: 1, drift: true });
  assert.equal(slow.drift, 0, 'no drift at a walk');
});

test('spin: no wheel and no pedal until it is over', () => {
  const r = straight(600), way = new Road([r]), c = on(r);
  run(c, way, 2);
  const before = c.speed;
  knockCart(c, { push: [0, 0, 4], spin: 1 });
  run(c, way, 0.5, { gas: 1, steer: 1, drift: true });
  assert.ok(c.speed < before * 0.7 && c.steer < 0.01 && c.gas === 0 && c.drift === 0, `speed ${c.speed}`);
  assert.ok(c.u > 0.4, `knocked aside: ${c.u}`);
  run(c, way, 2);
  assert.equal(c.spun, 0);
  assert.ok(c.speed > 20, 'and off again');
});

test('carts touch softly, and whoever stays close behind is pulled along', () => {
  const r = straight(900), way = new Road([r]), a = on(r, 20), out = {};
  run(a, way, 3);
  const other = { x: a.x + 1.3, y: a.y, z: a.z + 0.3, vx: 20, vy: 0, vz: 0 }, before = a.speed, hard = meetCarts(a, [other], 1, DT, out);
  assert.ok(hard > 4, `hit with ${hard}`);
  run(a, way, 0.05);
  assert.ok(a.speed < before && a.speed > 18, `${before} to ${a.speed}`);
  const lead = on(r, 30), tail = on(r, 22);
  let gave = '';
  run(lead, way, 12, GO, { seen: () => { out.tow = false; meetCarts(tail, [lead], 1, DT, out); stepCart(tail, { ...GO, tow: out.tow }, way, null, DT); gave ||= tail.gave; } });
  assert.equal(gave, 'tow');
});

test('the same input gives the same drive, to the last bit', () => {
  const { tracks, road: house } = houseTracks(), drive = () => {
    const c = placeCart(createCart(), tracks.get('mile').grid[0]);
    run(c, house, 30, (_, t) => ({ gas: Math.sin(t) > -0.8 ? 1 : 0.2, steer: Math.sin(t * 1.7), drift: Math.sin(t * 0.9) > 0.4 }));
    return JSON.stringify({ ...c, spot: null, ribbon: c.ribbon?.id });
  };
  assert.equal(drive(), drive());
});

test('ground and blocks: level, a slab, a step too high, a slope, a hole, and out of a corner again', () => {
  const reg = new Registries();
  blocks(reg);
  const stone = reg.blocks.all().find(b => b.solid !== false && !b.liquid && !b.bounce && !b.push).num, w = new VoxelWorld([4, 2, 4], buildBlockInfo(reg)), space = new Space(w, new Colliders());
  for (let x = 4; x < 124; x++) for (let z = 4; z < 124; z++) w.set(x, 9, z, makeCell(stone));
  const at = (x, z, yaw = 0) => placeCart(createCart(), { x, y: 10.05, z, q: quatYaw(yaw) });
  const a = at(60, 110);
  run(a, null, 1.5, GO, { space });
  assert.ok(a.on === 'world' && Math.abs(a.y - 10) < 0.02 && a.speed > 20, `level: ${a.on} ${a.y} ${a.speed}`);
  for (let x = 40; x < 80; x++) { w.set(x, 10, 60, makeCell(stone)); w.set(x, 11, 60, makeCell(stone)); }
  let bump = 0;
  run(a, null, 2, GO, { space, seen: () => { bump = Math.max(bump, a.bump); assert.ok(a.z > 61.3, `through the wall at ${a.z}`); } });
  assert.ok(bump > 10, `wall ${bump}`);
  run(a, null, 1.2, { gas: -1, steer: 0, drift: false }, { space });
  assert.ok(a.z > 64, `and back out: ${a.z}`);
  const b = at(10, 8, Math.PI);                                                   // looks towards +Z, off the edge of the floor
  run(b, null, 7, GO, { space });
  assert.ok(b.on === 'air' && b.y < 0, 'over the edge');
  const c = at(6, 6, Math.PI / 4);
  run(c, null, 1, { gas: 0, steer: 0, drift: false }, { space });
  assert.ok(c.on === 'world' && c.speed === 0, 'stands still where nobody drives');
});

test('from the yard nobody gets through or under the wall of a road, however fast', () => {
  const { tracks, road } = houseTracks(), { ribbon: r } = tracks.get('change'), y = r.py[0], yard = { fits: (x, h) => h >= y - 0.05, drop: (box, most) => Math.min(most, box.y - y), cast: () => 1, voxels: null };
  let tried = 0;
  for (let k = 0; k < r.count; k += 9) for (const side of [-1, 1]) {
    if (Math.abs(r.py[k] - y) > 0.3 || r.uy[k] < 0.98) continue;
    const rx = -r.tz[k] * side, rz = r.tx[k] * side, away = 20 + (k % 7) * 0.11, x = r.px[k] + rx * away, z = r.pz[k] + rz * away;
    if (road.near(x, y, z, { ribbon: null, i: 0 })) continue;                       // another road is there
    const c = placeCart(createCart(), { x, y, z, q: quatYaw(Math.atan2(rx, rz)) });
    c.on = 'world'; c.vx = -rx * DRIVE.boost; c.vz = -rz * DRIVE.boost;
    run(c, road, 0.7, GO, { space: yard, seen: () => assert.ok(c.on !== 'road' || c.ribbon !== r, `at sample ${k}, side ${side}`) });
    tried++;
  }
  assert.ok(tried > 20, `${tried} places`);
});

// The medals are set from this very pilot, see test/places.test.js. Whoever changes how a cart drives sees it here first.
test('the pilot finishes both tracks without a fall and within gold, and whoever drives better is faster', () => {
  const { tracks, road: house } = houseTracks(), change = pilot(tracks.get('change'), house), mile = pilot(tracks.get('mile'), house);
  assert.ok(change.ms > 60000 && change.ms < tracks.get('change').medals.gold - 3000, `change ${change.ms}`);
  assert.ok(mile.ms > 46000 && mile.ms < tracks.get('mile').medals.gold - 2000, `mile ${mile.ms}`);
  assert.equal(change.falls, 0); assert.equal(mile.falls, 0);
  const calm = pilot(tracks.get('change'), house, { skill: 0.5 }), first = pilot(tracks.get('change'), house, { skill: 0 });
  assert.ok(change.ms < calm.ms && calm.ms < first.ms, `${change.ms}, ${calm.ms}, ${first.ms}`);
  assert.ok(change.top <= DRIVE.most);
  assert.deepEqual(pilot(tracks.get('change'), house), change);
});

// Whoever is put back holds the pedal and nothing else. In the middle of a loop that was a trap: upside down, off the ceiling, and back into it for ever.
test('put back at any gate of any track, and anywhere on a road, one gets on without a fall', () => {
  const { tracks, road: house } = houseTracks();
  for (const track of tracks.values()) {
    const runs = [...track.gates.keys()].map(gate => ({ gate, lap: 1, branch: '' }));
    for (const b of track.branches) for (const gate of b.gates.keys()) runs.push({ gate, lap: 1, branch: b.id, helped: true });
    for (const state of runs) {
      const next = nextGate(track, state), name = `${track.id} ${state.branch}${state.gate}`;
      if (!next) continue;
      const c = placeCart(createCart(), backAt(track, state));
      assert.ok(axesOf(c.q, {}).uy > 0.7, `${name}: on its wheels`);
      let through = false, air = 0;
      for (let i = 0; i < 12 * 60 && !through; i++) { const from = { x: c.x, y: c.y, z: c.z }; stepCart(c, GO, house, null, DT); air = Math.max(air, c.air); through = crosses(next.gate, from, c) >= 0; }
      assert.ok(through && air < 1.9, `${name}: ${through ? 'through the next gate' : 'never at the next gate'}, ${air.toFixed(1)} s in the air`);
    }
  }
  for (const ribbon of house.ribbons) for (let s = 0; s < ribbon.length - 40; s += 6) {
    const c = placeCart(createCart(), ribbon.pose(startBefore(ribbon, s - 5), 0, 0.05));
    let air = 0;
    for (let i = 0; i < 6 * 60 && !(c.on === 'road' && c.s > ribbon.length - 10); i++) { stepCart(c, GO, house, null, DT); air = Math.max(air, c.air); }      // behind the end of a road there is nothing
    assert.ok(air < 1.6, `${ribbon.id} at ${s} m: ${air.toFixed(1)} s in the air`);
  }
});

test('no wall holds a cart: from rest beside it, along it or with the nose in it, the pedal alone gets it away', () => {
  const { road: house } = houseTracks(), f = {};
  let tried = 0;
  for (const r of house.ribbons) for (let s = 6; s < r.length - 60; s += 27) for (const side of [-1, 1]) for (const turn of [0, 0.5, 1.1]) {
    r.at(s, f);
    if (f.uy < 0.7) continue;
    const p = r.pose(s, side * (f.half - 0.85), 0.05), a = Math.cos(turn), b = Math.sin(turn) * side, c = placeCart(createCart(), { ...p, q: quatOf(f.tx * a + f.rx * b, f.ty * a + f.ry * b, f.tz * a + f.rz * b, f.ux, f.uy, f.uz) });
    let far = 0, x = c.x, y = c.y, z = c.z;
    c.worn = 1;                                                    // it has leaned there for so long that the wall takes most
    run(c, house, 3, GO, { seen: () => { far += Math.hypot(c.x - x, c.y - y, c.z - z); x = c.x; y = c.y; z = c.z; } });
    tried++;
    assert.ok(far > 15, `${r.id} at ${s} m, side ${side}, turned ${turn}: ${far.toFixed(1)} m in three seconds`);
  }
  assert.ok(tried > 400, `${tried} places`);
});

test('a held key and nothing else wins no silver, whichever wall it leans on', () => {
  const { tracks, road: house } = houseTracks();
  for (const track of tracks.values()) for (const steer of [0, 1, -1]) for (const slot of [0, 7]) {
    const c = placeCart(createCart(), track.grid[slot]), state = { gate: 0, lap: 1, branch: '' }, limit = track.medals.silver / 1000 + 5;
    let started = 0, ms = 0;
    for (let i = 0; i < limit * 60 && !ms; i++) {
      const step = nextGate(track, state), from = { x: c.x, y: c.y, z: c.z };
      stepCart(c, { gas: 1, steer, drift: false }, house, null, DT);
      if (!started && crosses(track.gates[0], from, c) >= 0) started = i;
      if (c.air > 2) placeCart(c, backAt(track, state));
      if (crosses(step.gate, from, c) < 0) continue;
      state.gate = step.index; state.lap = step.lap;
      if (isFinish(track, step)) ms = (i - started) * DT * 1000;
    }
    assert.ok(!ms || !['gold', 'silver'].includes(medalOf(track, ms)), `${track.id}, wheel ${steer}, place ${slot}: ${Math.round(ms)} ms`);
  }
});

test('another road is off the road, and the service chute belongs only to whoever may use it', () => {
  const { tracks } = houseTracks(), mile = tracks.get('mile'), change = tracks.get('change'), chute = mile.branches[0];
  assert.equal(onTrack(mile, {}, mile.ribbon), true);
  assert.equal(onTrack(mile, {}, change.ribbon), false); assert.equal(onTrack(change, {}, mile.ribbon), false);
  assert.equal(onTrack(mile, {}, chute.ribbon), false); assert.equal(onTrack(mile, { [chute.need]: true }, chute.ribbon), true);
  // Rolling backwards on Small Change is the wrong way only for whoever races there.
  const run = { gate: 1, lap: 1, branch: '' }, r = change.ribbon, f = r.at(100, {}), c = { on: 'road', ribbon: r, s: 100, x: f.x, y: f.y, z: f.z, vx: -12 * f.tx, vy: -12 * f.ty, vz: -12 * f.tz };
  assert.equal(headingOf(change, run, c), -1); assert.equal(headingOf(mile, run, c), 0);
});
