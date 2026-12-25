// The regulars of The Float: every dance beside the metronome, the whole evening without a jolt, hands that really meet, and what the server lets through.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALONG, REGULARS, RING, TOUCH, crowdOf, handsIn, handsOf, newPlace, placeOf, ringPlace } from '../shared/crowd.js';
import { BEAT_MS, BAR_MS, CYCLE_MS, PLAN, evening, floatBars } from '../shared/drop.js';
import { EPOCH } from '../shared/beat.js';
import { ALONG_KEY, ALONG_WAY, MSG } from '../shared/ids.js';
import { GLOBE } from '../shared/defs/float.js';
import { createMoves } from '../client/float/moves.js';
import { POSE_KIT } from '../../../client/kernel/avatars-emotes.js';
import { B, BONES, DY, POSE, carry, makeRig, skeleton, solve, toQuats } from '../../../client/kernel/avatars-rig.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const START = EPOCH + 100 * CYCLE_MS, DROP = START + PLAN.drop * BAR_MS;
const moves = createMoves(POSE_KIT), rig = makeRig(skeleton()), pose = new Float32Array(POSE), quats = new Float32Array(BONES * 4), at = [0, 0, 0];
const body = (scale = 1) => ({ scale, mate: scale, shoulder: rig.pivots[B.armR * 3], hip: rig.pivots[B.legR * 3] });
const still = (i, more) => ({ ...newPlace(), i, side: 0, role: '', apart: 0.92, calm: false, hands: [0, 0, 0, 0, 0, 0], hat: null, grab: 0, hop: -1, full: 0, look: 0, nod: 0, swap: false, blend: 1, ...more });
const show = (me, s = body()) => { moves.pose(pose, me, s); toQuats(pose, quats); solve(rig, quats, pose[60], pose[61], pose[62], 0, s.scale); return pose; };
/** The lowest point of both soles, metres. */
const soles = () => { let low = 9; for (const f of [B.footR, B.footL]) for (const z of [-0.14, 0.06]) low = Math.min(low, carry(rig, f, rig.pivots[f * 3], 0, z, at)[1]); return low; };
const DANCES = [...ALONG].filter(id => id !== 'laugh' && id !== 'wave');

test('every dance puts its weight on the beat, on every one of them', () => {
  assert.ok(new Set(REGULARS.flatMap(r => r.own)).size >= 8, 'and there are enough different ones');
  for (const act of DANCES) {
    for (let b = 1; b < 17; b++) {
      // The body is lowest within a twentieth of a second around the beat. Slower waves of a dance (down for four beats) are taken out first.
      const h = d => show(still(0, { act, beat: b + d }))[DY], tilt = (h(0.5) - h(-0.5));
      let best = 0, low = Infinity;
      for (let d = -0.45; d <= 0.45; d += 0.01) { const v = h(d) - tilt * d; if (v < low) { low = v; best = d; } }
      assert.ok(Math.abs(best) * BEAT_MS <= 60, `${act}, beat ${b}: the weight comes ${Math.round(best * BEAT_MS)} ms beside it`);
    }
  }
});

test('hands meet on two and four, and an answering jump leaves the floor on its beat', () => {
  const gap = beat => { show(still(0, { act: 'clap', beat })); const a = carry(rig, B.handR, rig.pivots[B.handR * 3], 0.7, 0, [0, 0, 0]), b = carry(rig, B.handL, rig.pivots[B.handL * 3], 0.7, 0, [0, 0, 0]); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  for (const b of [1, 3, 5, 7]) { assert.ok(gap(b) < 0.16, `apart by ${gap(b)}`); assert.ok(gap(b + 1) > 0.4); assert.ok(gap(b) < gap(b - 0.15) && gap(b) < gap(b + 0.15), `${b}: ${[-0.15, 0, 0.15].map(d => gap(b + d).toFixed(3))}`); }
  const high = d => { show(still(0, { act: 'step', beat: 41 + d, hop: 41 })); return soles(); };
  assert.ok(high(-0.06) < 0.03 && high(0.12) > 0.06 && high(0.43) > 0.3 && high(0.95) < 0.05, [-0.06, 0.12, 0.43, 0.95].map(high).join(' '));
});

test('nobody sinks into the floor, and whoever stands really stands', () => {
  for (const act of [...ALONG, 'hush', 'walk', 'sway']) for (let b = 0; b < 32; b += 0.05) {
    show(still(0, { act, beat: b, k: b / 32 }));
    const low = soles();
    assert.ok(low > -0.045, `${act} at ${b.toFixed(2)}: ${low.toFixed(3)}`);
    if (!['jump', 'bounce'].includes(act)) assert.ok(low < 0.05, `${act} at ${b.toFixed(2)} hovers: ${low.toFixed(3)}`);
  }
});

test('a whole evening of everybody has no jolt, whatever the Drop gives', () => {
  for (const power of [0, 1]) for (let i = 0; i < REGULARS.length; i++) {
    const me = still(i, { role: REGULARS[i].role ?? '', side: REGULARS[i].side ?? 0, swap: !!REGULARS[i].swap }), last = new Float32Array(BONES * 4);
    let x, y, z, worst = 0, where = '';
    for (let ms = 0; ms <= CYCLE_MS + 500; ms += 1000 / 60) {
      placeOf(i, START + ms, power, power, 12, false, me);
      me.held = 0;                                         // where the hands go is another test
      show(me);
      assert.ok(pose.every(Number.isFinite), `${i} ${me.act}`);
      if (ms) {
        const went = Math.hypot(me.x - x, me.y - y, me.z - z) * 60;
        assert.ok(went < 4.5, `${REGULARS[i].name ?? i} goes ${went.toFixed(1)} m/s in "${me.act}" at beat ${me.beat.toFixed(2)}`);
        for (let b = 0; b <= B.footL; b++) { const o = b * 4, dot = Math.abs(quats[o] * last[o] + quats[o + 1] * last[o + 1] + quats[o + 2] * last[o + 2] + quats[o + 3] * last[o + 3]), turn = 2 * Math.acos(Math.min(1, dot)); if (turn > worst) { worst = turn; where = `bone ${b}, "${me.act}", beat ${me.beat.toFixed(2)}`; } }
      }
      last.set(quats); ({ x, y, z } = me);
    }
    assert.ok(worst < 0.6, `${REGULARS[i].name ?? i}: ${worst.toFixed(2)} radians within one picture, ${where}`);
  }
});

test('in the air they stay inside the hanging ring, come down softly, and stand when the weight is back', () => {
  for (const power of [0, 0.5, 1]) for (let i = 0; i < REGULARS.length; i++) {
    const land = DROP + floatBars(power) * BAR_MS, p = newPlace();
    let before = 99, highest = 0;
    for (let ms = DROP; ms < land + 4000; ms += 50) {
      placeOf(i, ms, power, power, 12, false, p);
      const r = Math.hypot(p.x - GLOBE.x, p.z - GLOBE.z), up = p.y - GLOBE.floor;
      highest = Math.max(highest, up);
      assert.ok(up >= -0.001 && up + 2.1 < GLOBE.ring.y - GLOBE.floor + 0.6 && (r < 10 || up < 7 || i === 2), `${i}: ${up.toFixed(1)} m up, ${r.toFixed(1)} from the middle`);
      if (ms > land + TOUCH * 1000 - 600) { assert.ok(before - up < 0.12, 'not faster than two metres and a half a second at the end'); }
      before = up;
    }
    assert.ok(highest > 3, `${i} only gets ${highest}`);
    placeOf(i, land + TOUCH * 1000, power, power, 12, false, p);
    assert.ok(p.y - GLOBE.floor < 0.01 && Math.abs(p.lean % (Math.PI * 2)) < 0.05 && Math.abs(p.roll) < 0.05);
  }
});

test('whoever comes in the middle of it sees the same, and the order of who stays never changes', () => {
  const at = DROP + 9000, used = newPlace(), few = ['x', 'y', 'z', 'yaw', 'lean', 'roll', 'act', 'beat', 'held', 'turn'];
  for (let i = 0; i < REGULARS.length; i++) {
    for (let ms = START; ms <= at; ms += 5000) placeOf(i, ms, 0.6, 0.6, 12, false, used);
    placeOf(i, at, 0.6, 0.6, 12, false, used);
    const fresh = placeOf(i, at, 0.6, 0.6, 12, false, newPlace());
    for (const key of few) assert.equal(used[key], fresh[key], `${i} ${key}`);
  }
  let last = 99;
  for (let people = 1; people <= 40; people++) { const n = crowdOf(people); assert.ok(n <= last); last = n; }
  assert.equal(crowdOf(1), 12); assert.equal(crowdOf(40), 0);
});

test('in the ring every hand finds the next one, whatever their size', () => {
  for (const count of [4, 12]) {
    const palms = [], n = handsIn(count), h = handsOf(n), ms = DROP + 9000;
    assert.ok(n >= 3);
    for (let i = 0; i < count; i++) {
      const nth = ringPlace(i);
      if (nth < 0) continue;
      const scale = REGULARS[i].recipe.height, me = still(i), { yaw, lean } = placeOf(i, ms, 0.5, 0.5, count, false, me), c = 0.95 * scale;
      assert.equal(me.held, 1);
      // out of the room into the body and back, as client/float/crowd.js does it with three.js: first the yaw, then the lean around the middle
      const inward = ([x, y, z]) => { const dx = x - me.x, dy = y - me.y - c, dz = z - me.z, X = Math.cos(yaw) * dx - Math.sin(yaw) * dz, Z = Math.sin(yaw) * dx + Math.cos(yaw) * dz; return [X / scale, (Math.cos(lean) * dy + Math.sin(lean) * Z + c) / scale, (-Math.sin(lean) * dy + Math.cos(lean) * Z) / scale]; };
      const outward = ([x, y, z]) => { const dy = y - c, Y = Math.cos(lean) * dy - Math.sin(lean) * z, Z = Math.sin(lean) * dy + Math.cos(lean) * z; return [me.x + Math.cos(yaw) * x + Math.sin(yaw) * Z, me.y + c + Y, me.z - Math.sin(yaw) * x + Math.cos(yaw) * Z]; };
      [0.5, -0.5].forEach((half, k) => { const a = (nth + half) / n * Math.PI * 2 + me.turn; me.hands.splice(k * 3, 3, ...inward([GLOBE.x + Math.sin(a) * h.hands, GLOBE.floor + RING.high * me.up + 0.95 + h.up, GLOBE.z + RING.south + Math.cos(a) * h.hands])); });
      show(me, body(scale));
      palms.push([1, -1].map(side => outward(carry(rig, side > 0 ? B.handR : B.handL, side * rig.pivots[B.armR * 3], 0.715, 0, [0, 0, 0]))));
    }
    for (let i = 0; i < n; i++) { const a = palms[i][0], b = palms[(i + 1) % n][1], gap = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); assert.ok(gap < 0.14, `${n} hands, ${i}: ${gap.toFixed(2)} m between two palms`); }
  }
});

// ── with a real server ────────────────────────────────────────────────────
test('dancing along: only beside somebody who dances, told to the others, over when one goes away or gravity does', async () => {
  const s = await server({ only: ['core', 'club'] }), real = s.kernel.now;
  let shift = 0;
  const jumpTo = ms => { shift += ms - s.kernel.now(); };
  try {
    s.kernel.now = () => real.call(s.kernel) + shift;
    const now = s.kernel.now(), start = EPOCH + (Math.floor((now - EPOCH) / CYCLE_MS) + 1) * CYCLE_MS;
    jumpTo(start + 4000);
    const ann = await s.client({ name: 'Ann' });
    await assert.rejects((async () => { await ann.enter('overglass'); return ann.request(MSG.along, { who: 0 }); })(), /The Float/);
    await ann.enter('float');
    const room = [...s.kernel.rooms.all()].find(r => r.world.slug === 'float'), [a] = [...room.players.values()], lux = placeOf(0, s.kernel.now(), 0, 0, 12, false, newPlace());
    const danceS = who => ann.request(MSG.along, { who });
    await assert.rejects(danceS(0), /Go up to somebody/);
    await assert.rejects(danceS(12));
    a.x = lux.x + 1.2; a.y = lux.y; a.z = lux.z; a.yaw = 1.234;
    await danceS(0);
    assert.equal(a._extra[ALONG_KEY], 0, 'the others see it');
    assert.equal(a._extra[ALONG_WAY], 1.23, 'and to which side the regular comes');
    await danceS(-1);
    assert.equal(a._extra[ALONG_KEY] ?? null, null);
    assert.equal(a._extra[ALONG_WAY] ?? null, null);
    await danceS(0);
    a.x += 9;
    await sleep(700);
    assert.equal(a._extra[ALONG_KEY] ?? null, null, 'whoever walks away is not dancing any more, even if the browser never says so');
    a.x -= 9;
    await danceS(0);
    jumpTo(start + PLAN.drop * BAR_MS + 200);
    await sleep(700);
    assert.equal(a._extra[ALONG_KEY] ?? null, null, 'gravity ends every dance');
    await assert.rejects(danceS(0), /Go up to somebody/);
    assert.equal(evening(s.kernel.now()).part, 'float');
  } finally { await s.stop(); }
});
