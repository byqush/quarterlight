// A road worth learning: bends with names, what a good line is worth in them, where a run lost most, and the way on Small Change that nobody tells about.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import { createFlaps } from '../client/mile/flaps.js';
import { MSG, boardOf } from '../shared/ids.js';
import { layoutOf, lostText } from '../shared/defs/control.js';
import { PACE } from '../shared/defs/pace.js';
import { FEN, OBSTACLES, TRACK_HELP, houseTracks } from '../shared/defs/tracks.js';
import { createCart, placeCart, stepCart } from '../shared/drive.js';
import { bendAt, lostIn, phrasesOf, sumsOf } from '../shared/places.js';
import { axesOf } from '../shared/ribbon.js';
import { medalOf, metres, nextGate, onTrack } from '../shared/track.js';
import { held, pilot } from './pilot.js';
import { keysOn } from './keys.js';
import { server, sleep } from '../../../tools/testkit.mjs';

const { tracks, road } = houseTracks(), mile = tracks.get('mile'), change = tracks.get('change'), [hidden] = change.branches;
const driven = new Map();
/** The same drive is only driven once. */
const drive = (track, opts) => { const key = track.id + JSON.stringify(opts); if (!driven.has(key)) driven.set(key, pilot(track, road, opts)); return driven.get(key); };

test('four bends and more have names, painted where nothing else lies, and short enough for whoever drives', () => {
  for (const track of tracks.values()) {
    const painted = track.places.filter(p => p.paint !== null), r = track.ribbon;
    assert.ok(painted.length >= 5, `${track.id}: ${painted.length}`);
    assert.equal(new Set(track.places.map(p => p.name)).size, track.places.length, 'no name twice');
    for (const p of painted) {
      assert.ok(p.name.replace(/^the /, '').length <= 9, `${p.name} is read in a second`);
      for (const pad of r.pads) assert.ok(Math.abs(pad.s - p.paint) >= (pad.l + p.long) / 2, `${p.name} lies in the pad at ${pad.s.toFixed(0)}`);
      if (track === mile) for (const o of OBSTACLES) assert.ok(Math.abs(o.s - 17 - p.paint) >= (5 + p.long) / 2, `${p.name} lies in the stripes before ${o.id}`);
      for (let s = -p.long / 2; s <= p.long / 2; s++) assert.ok(!r.isGap(r.wrap(p.paint + s)), `${p.name} hangs over the gap`);
    }
  }
});

// Whoever changes a bend, a pad or the cart sees it here first.
test('from a clean first evening to a master it is eight to twelve seconds, and in four places and more the good line wins', () => {
  for (const [track, least] of [[mile, 0.35], [change, 0.35]]) {
    const good = drive(track, { skill: 0.5 }), master = drive(track, { skill: 1 }), steers = drive(track, { skill: 1, drift: false }), gap = good.ms - master.ms;
    assert.equal(good.falls + master.falls + steers.falls, 0);
    assert.ok(gap > 8000 && gap < 12500, `${track.id}: ${gap} ms`);
    const a = sumsOf(track, good).by, b = sumsOf(track, master).by, pays = track.places.filter(p => { const where = `${p.at} ${p.name}`; return (a.get(where) - b.get(where)) / track.laps >= least * 1000; });
    assert.ok(pays.length >= 4, `${track.id}: only ${pays.map(p => p.name).join(', ')}`);
    assert.ok(steers.ms - master.ms > 2500, `${track.id}: the drifts together are worth ${steers.ms - master.ms} ms`);
    assert.notEqual(medalOf(track, steers.ms), 'gold', `${track.id}: gold wants a drift, ${steers.ms}`);
    assert.equal(medalOf(track, drive(track, { skill: 0.8 }).ms), 'gold'); assert.equal(medalOf(track, good.ms), 'silver'); assert.equal(medalOf(track, drive(track, { skill: 0 }).ms), 'bronze');
  }
});

test('a held key wins no medal, from the first place and from the last', () => {
  for (const track of tracks.values()) for (const slot of [0, 3, 7]) { const ms = held(track, road, { slot }); assert.ok(!ms || ms > track.medals.bronze + 1000, `${track.id}, place ${slot}: ${ms}`); }
});

test('what a medal takes in every bend is still what the pilots need there', t => {
  for (const track of tracks.values()) for (const [medal, skill] of [['gold', 0.8], ['silver', 0.5], ['bronze', 0]]) {
    const run = drive(track, { skill }), { by } = sumsOf(track, run), now = phrasesOf(track).map(where => Math.round(by.get(where) * track.medals[medal] / run.ms)), kept = PACE[track.id][medal];
    if (now.some((ms, i) => !(Math.abs(ms - kept[i]) < 60))) t.diagnostic(`${track.id}.${medal}: [${now.join(', ')}]`);
    now.forEach((ms, i) => assert.ok(Math.abs(ms - kept[i]) < 60, `${track.id} ${medal} ${phrasesOf(track)[i]}: ${ms}, defs/pace.js says ${kept[i]}`));
  }
});

test('the card names the bend in which somebody was slow, on every bend of both tracks, against their best and against a medal', () => {
  for (const track of tracks.values()) {
    const best = drive(track, { skill: 1 });
    for (const [i, p] of track.places.entries()) {
      const start = track.closed ? 0 : 40, from = start + p.s + 4, to = Math.min(from + 50, start + (track.places[i + 1]?.s ?? track.length) - 4), slow = pilot(track, road, { skill: 1, slow: { from, to } }), lost = lostIn(track, slow, best);
      assert.equal(lost.where, `${p.at} ${p.name}`, `${track.id}: slow from ${from.toFixed(0)} to ${to.toFixed(0)}`);
      assert.ok(Math.abs(lost.ms - (slow.ms - best.ms)) < Math.max(400, lost.ms * 0.35), `${p.name}: ${lost.ms} of ${slow.ms - best.ms} ms`);
    }
    const [, p] = track.places, slow = pilot(track, road, { skill: 0.5, slow: { from: p.s + 45, to: p.s + 95 } }), medal = medalOf(track, slow.ms), lost = lostIn(track, { ...slow, medal }, null);
    assert.equal(lost.where, `${p.at} ${p.name}`); assert.equal(lost.than, { '': 'bronze', bronze: 'silver', silver: 'gold' }[medal]);
    assert.equal(lostIn(track, best, best).where, '', 'nobody has lost anything against themselves');
    assert.equal(lostIn(track, { ...best, medal: 'gold' }, null), null, 'over gold there is nothing');
  }
  assert.equal(lostText({ where: 'in the Spoon', ms: 1400, than: '' }), 'Most lost in the Spoon: 1.4 s.');
  assert.equal(lostText({ where: 'in the Spoon', ms: 1400, than: 'silver' }), 'Most lost in the Spoon: 1.4 s behind silver.');
  assert.equal(lostText(null), '');
});

test('while one drives, every bend is told by its name as it begins and as it ends', () => {
  for (const [track, branch] of [[mile, ''], [mile, 'short'], [change, ''], [change, 'over']]) {
    const begun = [], ended = [];
    let was = { lap: 1, branch: '', gate: 0 };
    for (const key of drive(track, { skill: 1, branch }).keys.slice(0, -1)) {
      const [, lap, way, gate] = /^(\d+)(.*):(\d+)$/.exec(key), now = { lap: Number(lap), branch: way, gate: Number(gate) }, { bend, begins } = bendAt(track, was, now);
      if (begins) { ended.push(bend); begun.push(begins); }
      was = now;
    }
    const names = track.places.map(p => p.name.replace(/^the /, '')), all = Array.from({ length: track.laps }, () => names).flat();
    if (branch === 'short') { assert.ok(ended.includes('chute')); assert.ok(!begun.includes('Ladle')); continue; }
    assert.deepEqual(begun, all, `${track.id} ${branch}`); assert.deepEqual(ended, ['start', ...all.slice(0, -1)]);
  }
  assert.equal(bendAt({ gates: [], branches: [] }, {}, {}), null, 'a road without names');
});

test('the long way and the chute are compared as a whole, and whoever stopped for her has lost nothing', () => {
  const long = drive(mile, { skill: 1 }), short = drive(mile, { skill: 1, branch: 'short' });
  assert.equal(lostIn(mile, long, short).where, 'on the long way round');
  const helped = { ...long, helped: true }, waits = long.splits.map((ms, i) => ms + (Number(long.keys[i].split(':')[1]) > mile.branches[0].from ? 5000 : mile.gates[Number(long.keys[i].split(':')[1])].s + 40 > FEN.s - 80 ? 1500 : 0));
  assert.equal(lostIn(mile, { ...helped, splits: waits }, long).where, '', 'one and a half for the brakes and five beside the road');
  assert.equal(lostIn(mile, { ...short, helped: true }, long).where, '');
  assert.equal(lostIn({ id: 'w-1', places: undefined }, long, short), null, 'a road without names');
});

// ── Short Change ────────────────────────────────────────────────────────────
const YARD = { fits: (x, y) => y >= 12, drop: (box, most) => Math.min(most, box.y - 12), cast: () => 1, voxels: null };       // the bare ground below Small Change

test('the way nobody tells about saves a second or two, and stands in no help and on no card', () => {
  const plain = drive(change, { skill: 1 }), over = drive(change, { skill: 1, branch: 'over' }), saved = plain.ms - over.ms;
  assert.equal(over.falls, 0); assert.equal(over.keys.filter(k => k.includes('over')).length, 3, 'on every lap');
  assert.ok(saved > 1000 && saved < 3000, `${saved} ms`);
  assert.doesNotMatch(TRACK_HELP.map(h => h.body).join() + phrasesOf(change).join(), /short change|over the zip|secret|hidden/i);
  assert.equal(hidden.need, ''); assert.equal(onTrack(change, {}, hidden.ribbon), true); assert.equal(onTrack(mile, {}, hidden.ribbon), false);
  assert.ok(Math.max(...hidden.ribbon.py) - change.ribbon.py[0] > 6, 'it is high enough to be seen');
});

test('whoever wants the road never ends up on it, however late their hands are, and whoever wants the way gets there', () => {
  let laps = 0, up = 0, want = 0, over = 0;
  for (const late of [2, 4, 6]) for (const near of [5, 8, 11]) for (const drifts of [true, false]) {
    const opts = { late, near, drifts }, road_ = keysOn(change, road, opts, YARD), way = keysOn(change, road, { ...opts, way: hidden }, YARD);
    laps += change.laps; up += road_.up; want += way.up; over += way.over;
  }
  assert.equal(up, 0, `${up} of ${laps} laps were carried up without asking for it`);
  assert.ok(want > laps * 0.6, `${want} of ${laps} laps found the mouth`); assert.ok(over > want * 0.6 && over < want, `${over} of ${want} jumps held: a risk, and no lottery`);
});

test('it jumps: with the push of its pad one lands on it, and whoever misses is on the road again within two seconds', () => {
  const { ribbon } = hidden, [[, land]] = ribbon.gaps;
  let falls = 0;
  for (const u of [0, 2.2]) for (const steer of [0, 0.4, -0.4, 1, -1]) for (const v of [12, 20, 27]) {
    // u: 2.2 m beside the middle one passes the pad. Whoever steers does it from the pad on.
    const c = placeCart(createCart(), ribbon.pose(u ? 46 : 8, u, 0.05)), ax = axesOf(c.q, {});
    c.vx = ax.tx * v; c.vy = ax.ty * v; c.vz = ax.tz * v;
    let high = false, lost = 0, ground = 0, ends = '';
    for (let i = 0; i < 60 * 8 && !ends; i++) {
      stepCart(c, { gas: 1, steer: c.ribbon === ribbon && c.s > 58 ? steer : 0, drift: false }, road, YARD, 1 / 60);
      if (c.on === 'road' && c.ribbon === ribbon) { high = true; lost = 0; } else if (high) lost += 1 / 60;
      if (c.on === 'road' && c.ribbon === ribbon && c.s > land) ends = 'over it';
      if (c.on === 'road' && c.ribbon === change.ribbon) ends = 'on the road';
      if (c.on === 'world' && (ground += 1 / 60) > 0.6) ends = 'put back';               // LOST.jump in client/drive.js
    }
    assert.ok(ends, `u ${u}, wheel ${steer}, ${v} m/s: ${c.on}`);
    if (ends !== 'over it') falls++;
    if (!u && !steer) assert.equal(ends, 'over it', `${v} m/s and the pad`);
    assert.ok(lost < 2, `u ${u}, wheel ${steer}, ${v} m/s: ${ends} after ${lost.toFixed(2)} s`);
  }
  assert.ok(falls >= 8, `the risk is real: ${falls} of 30`);
});

test('loose boards stand at its foot, fold under a cart and stand up again', () => {
  const carts = [], app = { engine: { THREE, material: () => new THREE.MeshBasicMaterial() }, ents: { all: () => carts }, audio: { play() {} } }, foot = change.gates[hidden.from].s, m = new THREE.Matrix4(), up = new THREE.Vector3();
  const flaps = createFlaps({ app }, { ribbon: change.ribbon, side: -1, open: s => { const p = change.ribbon.point(s, -change.ribbon.at(s, {}).half + 0.2, 0.2, {}), spot = {}; return road.search(p.x, p.y, p.z, spot, change.ribbon) && spot.ribbon === hidden.ribbon; }, from: foot, to: foot + 40 });
  const stands = i => { flaps.object.getMatrixAt(i, m); return up.set(0, 1, 0).transformDirection(m).y; }, all = () => Array.from({ length: flaps.count }, (_, i) => stands(i));
  assert.ok(flaps.count >= 8 && all().every(y => y > 0.95), `${flaps.count} boards, upright`);
  flaps.object.getMatrixAt(4, m);
  carts.push({ x: m.elements[12], y: m.elements[13], z: m.elements[14] });
  for (let i = 0; i < 20; i++) flaps.update(1 / 60);
  assert.ok(stands(4) < 0.3 && stands(flaps.count - 1) > 0.95, 'only where somebody drives');
  carts.length = 0;
  for (let i = 0; i < 300; i++) flaps.update(1 / 60);
  assert.ok(all().every(y => y > 0.95));
});

test('whoever falls from it onto the road below has missed no gate, and stands in the right place in the order', () => {
  assert.equal(hidden.to, hidden.from + 1, 'the road below has no gate of its own there');
  const { gates } = change, before = metres(change, { gate: hidden.from, lap: 1, branch: '' }, gates[hidden.from]), on = { gate: 0, lap: 1, branch: 'over' }, at = metres(change, on, hidden.gates[0]), after = metres(change, { gate: hidden.to, lap: 1, branch: '' }, gates[hidden.to]);
  assert.ok(before < at && at < after, `${before} ${at} ${after}`);
  assert.equal(nextGate(change, { gate: hidden.from, lap: 1, branch: '' }).index, hidden.to); assert.equal(nextGate(change, on).index, hidden.to);
});

test('the server: the fork counts, is said once in a lifetime, and the ghost has the same way', async () => {
  const s = await server({ only: ['core', 'race'] }), { laps } = change;
  change.laps = 1;
  try {
    const ann = await s.client({ name: 'Ann' });
    await ann.enter('chutes');
    const room = s.kernel.rooms.ofUser(ann.me.id);
    const race = async () => {
      ann.clear();
      await ann.request(MSG.open, { track: 'change' });
      const seat = await ann.next(MSG.seat, d => d.id && d.hold), ent = room.ents.get(seat.id);
      await sleep(Math.max(0, seat.hold - s.kernel.now()) + 30);
      let ribbon = change.ribbon, at = ribbon.length - 5, last = s.kernel.now(), round = 0, v = 3;
      while (!ann.got(MSG.done).length && round < change.ribbon.length + 60) {
        const now = s.kernel.now(), dt = Math.min(120, now - last) / 1000, go = (v = Math.min(34, v + 24 * dt)) * dt;
        last = now; at += go; round += go;
        // Its mouth lies at the left edge, MOUTH metres behind the gate before the fork, and the roads meet six before the gate after it.
        const past = ribbon.wrap(at) - gateS(hidden.from), towards = ribbon === change.ribbon && round > 60 && round < 300 && past > 0;
        if (towards && past > MOUTH) { at = past - MOUTH; ribbon = hidden.ribbon; }
        else if (ribbon === hidden.ribbon && at > ribbon.length) { at += gateS(hidden.to) - 6 - ribbon.length; ribbon = change.ribbon; }
        const p = ribbon.pose(ribbon.closed ? ribbon.wrap(at) : at, towards && ribbon === change.ribbon ? -7.5 * past / MOUTH : 0, 0.05);
        ann.drive({ netId: ent.netId, x: p.x, y: p.y, z: p.z, qx: p.q[0], qy: p.q[1], qz: p.q[2], qw: p.q[3], vx: v, vy: 0, vz: 0 });
        await sleep(45);
      }
      return ann.next(MSG.done);
    };
    const MOUTH = 18, gateS = i => change.gates[i].s, d = await race();
    assert.ok(ann.got(MSG.run).some(r => r.branch === 'over'), 'the server saw the fork');
    assert.equal(ann.got(MSG.found).length, 1, 'one line');
    assert.ok(ann.got(MSG.found)[0].text.split(' ').length <= 12);
    assert.equal(d.splits.length, change.gates.length + 1);
    const e = await race(), run = ann.got(MSG.run).find(r => r.branch === 'over');
    assert.equal(ann.got(MSG.found).length, 0, 'and never again');
    assert.deepEqual(run.against, d.splits.slice(0, run.splits.length), 'her best passed the same gates');
    assert.equal(ann.got(MSG.ghost).length, 1); assert.equal(e.before, d.ms); assert.ok(e.lost);
  } finally { change.laps = laps; await s.stop(); }
});

test('times of the old road leave the table and stay in the book, and medals stay won', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-places-')), board = boardOf('mile');
  let s = await server({ only: ['core', 'race'], data });
  try {
    const { me: { id }, cookie } = await s.client({ name: 'Ann' }), { db } = s.kernel;
    db.run("INSERT INTO scores (board, user_id, score, meta, at, seq) VALUES (?, ?, 45000, 'null', 1, 1)", board, id);
    db.run("INSERT INTO kv VALUES ('race', ?, 'medal:mile:silver', '1')", `user:${id}`);
    assert.equal(JSON.parse(db.get("SELECT value FROM kv WHERE module = 'race' AND scope = 'global' AND key = 'layout:mile'").value), layoutOf(mile), 'the road of today is written down');
    db.run("DELETE FROM kv WHERE module = 'race' AND key = 'layout:mile'");             // a book from before the bends had names
    await s.stop();
    for (const times of [1, 2]) {
      s = await server({ only: ['core', 'race'], data });
      const ann = await s.client({ name: 'Ann', cookie }), { top, mine, won, old } = await ann.request(MSG.board, { track: 'mile' });
      assert.deepEqual([top.length, mine, won, old], [0, null, ['silver'], 45000], `start ${times}: gone, and the page can say where to`);
      const rows = s.kernel.db.all('SELECT board, score FROM scores WHERE user_id = ?', id);
      assert.equal(rows.length, 1); assert.equal(rows[0].score, 45000); assert.ok(rows[0].board.startsWith(`${board}:until-`), rows[0].board);
      await s.stop();
    }
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});
