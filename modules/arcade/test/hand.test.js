// HOP THE GAP, THE ONLY COIN, SIXTEEN SAUCERS: the rules hold, every round and every wave can be done, and players of flesh and blood last as long as they should.
//   HAND=full node --test modules/arcade/test/hand.test.js     all fourteen waves for each of the 200 seeds; without it every seed plays every fourth wave
//   HAND=print ...                                             also prints how long the simulated players last and what they reach
import test from 'node:test';
import assert from 'node:assert/strict';
import rings, { RINGS, apart, gapAt, lay, nextRing, think as thinkRings } from '../shared/games/rings.js';
import coin, { COIN, think as thinkCoin, wave, yardOf } from '../shared/games/coin.js';
import saucers, { CAFE, leanOf, think as thinkSaucers, worth } from '../shared/games/saucers.js';
import { HZ, KEY, copy } from '../shared/sim.js';
import { Tape } from '../shared/tape.js';
import { rulesOf } from './lab.mjs';

const FULL = process.env.HAND === 'full', PRINT = FULL || process.env.HAND === 'print', SEEDS = 200;
const chance = seed => { let r = seed; return () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648; };
const step = (game, s, keys = 0) => { s.ev.length = 0; game.step(s, keys); return s.ev.map(e => e[0]); };
const at = (list, p) => list.sort((a, b) => a - b)[Math.floor((list.length - 1) * p)];

/** Sixty runs of a simulated player: lengths in seconds and scores, sorted. */
function runs(name, play, many = 60) {
  const tapes = Array.from({ length: many }, (_, i) => play((i + 1) * 77)), secs = tapes.map(t => t.frame / HZ), scores = tapes.map(t => t.state.score);
  if (PRINT) console.log(`${name}: ${[0.1, 0.5, 0.9].map(p => at(secs, p).toFixed(0)).join(' / ')} s, ${[0.1, 0.5, 0.9, 1].map(p => at(scores, p)).join(' / ')} points`);
  return { secs, scores, middle: at(secs, 0.5) };
}
/** Beginners last 30 to 60 seconds, good players two to four minutes; Ida's line is there for a good one, but not every time. */
function rightLength(game, beginner, good) {
  assert.ok(beginner.middle >= 30 && beginner.middle <= 60, `${game.id}: a beginner lasts ${beginner.middle.toFixed(0)} s`);
  assert.ok(good.middle >= 95 && good.middle <= 240, `${game.id}: a good player lasts ${good.middle.toFixed(0)} s`);
  const share = good.scores.filter(n => n >= game.ida).length / good.scores.length;
  assert.ok(share >= 0.05 && share <= 0.45, `${game.id}: a good player reaches Ida in ${(share * 100).toFixed(0)} of 100 runs`);
  assert.equal(beginner.scores.filter(n => n >= game.ida).length, 0, `${game.id}: a beginner has beaten Ida`);
}
/** A player with slow eyes: sees the state of `delay` steps ago, decides again after a while, and now and then does something else. */
function slowPlayer(game, seed, { delay, wrong, pause, choose, other }) {
  const t = new Tape(game, seed, {}), seen = [], rnd = chance(seed * 13 + 1);
  let keys = 0, until = 0;
  while (!t.over) {
    seen.push(copy(t.state));
    if (seen.length > delay + 1) seen.shift();
    if (t.frame >= until) { const old = seen[0]; old.held = t.state.held; until = t.frame + 2 + Math.floor(rnd() * wrong * pause); keys = rnd() < wrong ? other(rnd) : choose(old, t.state, rnd); }
    const now = t.state.held ? keys & ~KEY.A : keys;
    if (now !== t.held[0]) t.push(0, t.frame, now);
    t.step();
  }
  return t;
}

test('the three games keep the rules of the house', () => {
  for (const g of [rings, coin, saucers]) {
    assert.deepEqual(rulesOf(g.id), []);
    for (const keys of [0, KEY.A, KEY.LEFT, KEY.RIGHT | KEY.A]) {                 // somebody who does nothing, or leans on a key: the run ends, and nothing breaks
      const t = new Tape(g, 5, {}); t.push(0, 0, keys); t.advance(1e9);
      assert.ok(t.over && Number.isInteger(t.state.score) && t.state.score >= 0);
      assert.ok(t.frame < 180 * HZ, `${g.id}: a run without a player takes ${(t.frame / HZ).toFixed(0)} s`);
      assert.deepEqual(copy(t.state), t.state);
    }
  }
});

// ---- HOP THE GAP

/** Plays a fresh round with a perfect plan: is there a way past all gaps that lights every bulb? Every step, ring, direction and moment of a hop is looked at. */
function solve(s) {
  const { rings: R } = s, A = RINGS.air + 1, a = [], w = [];
  for (let x = s.a, v = s.w, laps = 0; laps < 9;) { x += v; if (x >= 1) { x -= 1; laps++; if (laps >= RINGS.calmLaps) v = Math.min(s.top, v * 1.07); } a.push(x); w.push(v); }
  const T = a.length, N = R * 2 * A, id = (r, way, air) => (r * 2 + (way > 0 ? 1 : 0)) * A + air, ok = new Uint8Array(T * N);
  const hop = (r, way) => { const n = nextRing(s, r, way); return [n, n === 0 ? 1 : n === R - 1 ? -1 : way, A - 2]; };
  for (let t = T - 1; t >= 0; t--) for (let r = 0; r < R; r++) {
    const gap = gapAt(s, r, a[t], t + 1) !== null;
    for (const way of [-1, 1]) for (let air = 0; air < A; air++) {
      const last = t === T - 1;
      ok[t * N + id(r, way, air)] = air > 0 ? last || ok[(t + 1) * N + id(r, way, air - 1)] : gap ? 0 : last || ok[(t + 1) * N + id(r, way, 0)] || ok[(t + 1) * N + id(...hop(r, way))];
    }
  }
  const dark = s.bulbs.map(b => ({ ...b }));
  let t = 0, here = [0, 1, 0];
  if (!ok[id(...here)]) return 'the start is lost';
  while (dark.length) {
    let layer = new Map([[id(...here), here]]), found = false;
    for (let u = t; u < T && !found; u++) {
      const next = new Map();
      for (const q of layer.values()) {
        const [r, way, air] = q;
        if (!ok[u * N + id(...q)]) continue;
        if (air === 0) {
          for (let i = dark.length - 1; i >= 0; i--) if (dark[i].ring === r && Math.abs(apart(dark[i].at, a[u])) <= w[u] * 0.5 + 0.008) { dark.splice(i, 1); found = true; }
          if (found) { here = q; t = u; break; }
          const h = hop(r, way); next.set(id(...h), h);
        }
        const stay = [r, way, Math.max(0, air - 1)]; next.set(id(...stay), stay);
      }
      layer = next;
    }
    if (!found) return `${dark.length} bulbs cannot be reached`;
  }
  return null;
}

test('rings: every round of 200 runs can be done without a fall', () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const s = rings.start(seed * 31, {});
    for (let n = 0; n < 14; n++) { if (n) lay(s, n); assert.ok(s.bulbs.length >= 5, `seed ${seed}, round ${n + 1}: ${s.bulbs.length} bulbs`); assert.equal(solve(s), null, `seed ${seed}, round ${n + 1}`); }
  }
});

test('rings: a hop answers in the same step, is remembered, and can still save the spark at the edge', () => {
  const s = rings.start(3, {});
  while (s.wait > 0) step(rings, s);
  const ring = s.ring;
  assert.ok(step(rings, s, KEY.A).some(e => e === 'hop' || e === 'close'));
  assert.notEqual(s.ring, ring); assert.equal(s.air, RINGS.air);
  step(rings, s); step(rings, s); step(rings, s, KEY.A);                           // pressed in the air: comes at the landing
  let hops = 0;
  for (let i = 0; i < RINGS.air; i++) hops += step(rings, s).filter(e => e === 'hop' || e === 'close').length;
  assert.equal(hops, 1);

  const late = rings.start(3, {});
  while (!gapAt(late, late.ring, late.a, late.time)) step(rings, late);
  step(rings, late);
  assert.ok(step(rings, late, KEY.A).includes('close')); assert.equal(late.lamps, RINGS.lamps); assert.equal(late.last.points, 40);
  const lost = rings.start(3, {});
  for (let i = 0; i < 600 && lost.lamps === RINGS.lamps; i++) step(rings, lost);
  assert.equal(lost.lamps, RINGS.lamps - 1); assert.equal(lost.last.what, 'fall');
  assert.equal(gapAt(lost, lost.ring, lost.a, lost.time), null);                   // it comes back where there is a ring
});

function ringsPlayer(seed, miss, blind) {
  const t = new Tape(rings, seed, {}), rnd = chance(seed * 7 + 5);
  let aim = 5, dull = false, was = '';
  while (!t.over) {
    const s = t.state, now = `${s.ring} ${s.n} ${s.lamps} ${s.air}`;
    if (now !== was) { was = now; aim = 5 + (rnd() + rnd() + rnd() + rnd() - 2) * 1.72 * miss; dull = rnd() < blind; }
    const keys = !s.held && !dull && thinkRings(s, aim) ? KEY.A : 0;
    if (keys !== t.held[0]) t.push(0, t.frame, keys);
    t.step();
  }
  return t;
}
test('rings: beginners and good players', () => {
  rightLength(rings, runs('rings, beginner', seed => ringsPlayer(seed, 7, 0.08)), runs('rings, good', seed => ringsPlayer(seed, 2.7, 0.008)));
});

// ---- THE ONLY COIN

test('coin: every wave of 200 runs can be survived', () => {
  for (let seed = 1; seed <= SEEDS; seed++) for (let n = FULL ? 1 : 1 + seed % 4; n <= 14; n += FULL ? 1 : 4) {
    let done = false;
    for (let way = 0; way < 16 && !done; way++) {                                  // sixteen tempers of the same simulated player, three chances each
      const s = coin.start(seed * 131 + n, {});
      wave(s, n);
      for (let i = 0; i < 150 * HZ && !s.over && s.wave === n; i++) step(coin, s, thinkCoin(s, 0.1 + way * 0.07));
      done = !s.over && s.wave === n + 1;
    }
    assert.ok(done, `seed ${seed}, wave ${n}`);
  }
});

const meter = (kind, x, y, fx = 0, fy = 1) => ({ kind, x, y, fx, fy, in: 0, side: 1, heads: 1, stun: 5, along: 0, again: 0, ax: 0, ay: 0, mood: '', wait: 0, has: false });
const yard = (...meters) => { const s = coin.start(1, {}); s.rest = 0; s.queue = ['plain']; s.next = 9999; s.x = 160; s.y = 200; s.meters = meters; return s; };

test('coin: thrown and called in the same step, walls count, iron is hard in front and soft behind', () => {
  let s = yard(meter('plain', 160, 100));
  assert.ok(step(coin, s, KEY.UP | KEY.A).includes('throw')); assert.equal(s.coin.on, 'fly');
  for (let i = 0; i < 40 && s.meters.length; i++) step(coin, s);
  assert.equal(s.score, 50);
  assert.ok(step(coin, s, KEY.A).includes('call')); assert.equal(s.coin.on, 'back');
  for (let i = 0; i < 60 && s.coin.on !== 'hand'; i++) step(coin, s);
  assert.equal(s.coin.on, 'hand');

  s = yard(meter('plain', 160, 150)); s.y = 60; s.fy = -1;                         // thrown up at the wall, it comes down again and hits
  step(coin, s, KEY.A);
  for (let i = 0; i < 40 && s.meters.length; i++) step(coin, s);
  assert.equal(s.last.what, 'hit'); assert.equal(s.last.times, 2); assert.equal(s.score, 100);

  s = yard(meter('plate', 160, 100, 0, 1)); s.meters[0].stun = 15;
  step(coin, s, KEY.UP | KEY.A);
  const heard = [];
  for (let i = 0; i < 14; i++) heard.push(...step(coin, s));
  assert.ok(heard.includes('iron')); assert.equal(s.meters.length, 1);
  s.meters[0].x = 160; s.meters[0].y = 120; s.coin.on = 'lie'; s.coin.x = 160; s.coin.y = 70;       // it lies behind him now
  step(coin, s); step(coin, s, KEY.A);
  for (let i = 0; i < 30 && s.meters.length; i++) step(coin, s);
  assert.equal(s.last.what, 'hit'); assert.equal(s.last.points, 100);
});

test('coin: a thief takes it, calling drags him back, a touch costs one chance and not two', () => {
  const s = yard(meter('bag', 160, 100)); s.meters[0].stun = 0;
  s.coin.on = 'lie'; s.coin.x = 160; s.coin.y = 104;
  assert.ok([...step(coin, s), ...step(coin, s)].includes('taken'));
  for (let i = 0; i < 600 && s.coin.on === 'taken'; i++) step(coin, s, i % 12 < 2 ? KEY.A : 0);
  assert.equal(s.last.what, 'mine'); assert.equal(s.lamps, COIN.lamps);
  const h = yard(meter('plain', 160, 192), meter('plain', 168, 204)); for (const m of h.meters) m.stun = 0;
  step(coin, h); step(coin, h); step(coin, h);
  assert.equal(h.lamps, COIN.lamps - 1);
});

test('coin: nobody is ever caught inside a wall', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const t = new Tape(coin, seed * 911, {}), rnd = chance(seed);
    let keys = 0;
    t.state.lamps = 90;
    for (let i = 0; i < 6000; i++) {
      if (i % 25 === 0) { keys = Math.floor(rnd() * 32); t.push(0, t.frame, keys); }
      t.step();
      const s = t.state;
      for (const w of yardOf(s.wave)) for (const p of [s, ...s.meters]) if (!p.has) {
        const inside = w.length === 3 ? (p.x - w[0]) ** 2 + (p.y - w[1]) ** 2 < (w[2] - 1) ** 2 : p.x > w[0] + 1 && p.x < w[0] + w[2] - 1 && p.y > w[1] + 1 && p.y < w[1] + w[3] - 1;
        assert.ok(!inside, `seed ${seed}, step ${i}`);
      }
    }
  }
});

const coinPlayer = (seed, delay, wrong, sure) => slowPlayer(coin, seed, { delay, wrong, pause: 60, choose: old => thinkCoin(old, sure), other: rnd => Math.floor(rnd() * 16) | (rnd() < 0.3 ? KEY.A : 0) });
test('coin: beginners and good players', () => {
  rightLength(coin, runs('coin, beginner', seed => coinPlayer(seed, 22, 0.35, 0.1)), runs('coin, good', seed => coinPlayer(seed, 10, 0.1, 0.3)));
});

// ---- SIXTEEN SAUCERS

test('saucers: the value grows with the square, and sixteen can really be carried', () => {
  assert.equal(worth(1), 10); assert.equal(worth(8), 640); assert.equal(worth(4, 1), 250); assert.equal(worth(16), 4060);
  let feasts = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = saucers.start(seed * 17, {});
    for (let i = 0; i < 120 * HZ && !s.over && s.best < CAFE.most; i++) step(saucers, s, thinkSaucers(s, CAFE.most));
    if (s.best === CAFE.most) feasts++;
  }
  assert.ok(feasts >= 16, `${feasts} of 20 perfect waiters have carried sixteen within two minutes`);
});

test('saucers: weight over the edge falls, weight on the other side saves', () => {
  const pile = (...offs) => { const s = saucers.start(1, {}); s.next = 9999; s.pile = offs.map(off => ({ off, kind: 'plain' })); return s; };
  const falls = s => { for (let i = 0; i < 120; i++) step(saucers, s); return s.lamps < CAFE.lamps; };
  assert.ok(falls(pile(9, 9, 9, 9, 9)));
  assert.ok(!falls(pile(9, 9, -9, -9, 0)));
  assert.ok(!falls(pile(0, 0, 0, 0, 0)));
});

test('saucers: put down where a counter is, in the same step; far from it a word instead', () => {
  const s = saucers.start(1, {});
  s.pile = [0, 0, 0].map(off => ({ off, kind: 'plain' }));
  assert.ok(step(saucers, s, KEY.A).includes('where')); assert.equal(s.pile.length, 3);
  for (let i = 0; i < 200 && s.x > CAFE.left; i++) step(saucers, s, KEY.LEFT);
  s.broken = 3;
  assert.ok(step(saucers, s, KEY.A).includes('served')); assert.equal(s.pile.length, 0); assert.equal(s.broken, 0); assert.ok(s.score >= 90);
});

test('saucers: the cat goes round a waiter who stands still', () => {
  for (const walks of [false, true]) {
    const s = saucers.start(1, {});
    s.next = 9999; s.pile = Array.from({ length: 6 }, () => ({ off: 0, kind: 'plain' })); s.cat = { x: 80, dir: 1, v: 0.9, wait: 0, met: false };
    let met = false;
    for (let i = 0; i < 220; i++) met = step(saucers, s, walks ? KEY.LEFT : 0).includes('cat') || met;
    assert.equal(met, walks); assert.ok(Number.isFinite(leanOf(s, s.pile.length)));
  }
});

function waiter(seed, delay, wrong, low, more, soft) {
  let goal = low + 2, served = 0;
  return slowPlayer(saucers, seed, { delay, wrong, pause: 40, other: rnd => Math.floor(rnd() * 3), choose(old, s, rnd) { if (s.served !== served) { served = s.served; goal = low + rnd() * more; } return thinkSaucers(old, goal, soft); } });
}
test('saucers: beginners and good players', () => {
  rightLength(saucers, runs('saucers, beginner', seed => waiter(seed, 18, 0.3, 4, 6, 0)), runs('saucers, good', seed => waiter(seed, 8, 0.06, 8, 7, 1)));
});
