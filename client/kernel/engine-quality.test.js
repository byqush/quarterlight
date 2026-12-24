// The governor against made-up computers: every one of them has to end at a picture that suits it.
//   node tools/test.mjs client/kernel/engine-quality.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, RUNGS, START_RUNG, createGovernor } from './engine-quality.js';

/**
 * need: ms the graphics chip takes on rung 5. cpu: ms in JavaScript. beat: the screen shows a picture only at multiples of it. known: the browser tells the time of
 * the chip. odd: [n, ms], every n-th picture takes that long. later: [seconds, changes] in the order of time.
 */
function play({ need = 0, cpu = 4, beat = 0, known = false, odd = null, start = START_RUNG, seconds = 120, later = [] }) {
  const g = createGovernor(start), pc = { need, cpu, beat }, changes = [...later];
  let first = null, lowest = g.rung;
  for (let t = 0, i = 1; t < seconds * 1000; i++) {
    if (changes.length && t > changes[0][0] * 1000) Object.assign(pc, changes.shift()[1]);
    const chip = pc.need * RUNGS[g.rung].cost, busy = Math.max(chip, pc.cpu);
    const ms = odd && i % odd[0] === 0 ? odd[1] : pc.beat ? Math.max(1, Math.ceil(busy / pc.beat - 1e-6)) * pc.beat : busy;
    t += ms;
    if (g.feed(ms, known ? chip : null, pc.cpu)) { first ??= t / 1000; lowest = Math.min(lowest, g.rung); }
  }
  return { rung: g.rung, first, lowest };
}
const SIXTY = 16.7, THIRTY = 33.3;

test('however long a picture takes, a computer that is too slow is turned down', () => {
  for (const known of [false, true]) {
    for (const need of [200, 300, 900]) {
      const { rung, first } = play({ need, known });
      assert.equal(rung, 0, `${need} ms`);
      assert.ok(first < need * 15 / 1000, `${need} ms: turned down after ${first} s`);
    }
    assert.equal(play({ need: 150, odd: [8, 260], known }).rung, 0, 'one long picture in eight');
    assert.equal(play({ need: 3000, known }).rung, 0, 'three seconds for a picture');
  }
});

test('a pause now and then says nothing about the computer', () => {
  for (const pause of [300, 1500, 5000]) assert.ok(play({ need: 8, beat: SIXTY, odd: [60, pause] }).rung >= START_RUNG, `${pause} ms`);
});

test('on a screen of 30 pictures nobody loses the good picture for nothing', () => {
  for (const known of [false, true]) for (const beat of [THIRTY, 25]) {
    assert.ok(play({ need: 5, beat, known }).rung >= START_RUNG, `${beat} ms, time of the chip ${known ? 'known' : 'unknown'}`);
  }
  assert.ok(play({ need: 5, beat: THIRTY, start: 2 }).rung >= START_RUNG, 'and gets it back');
  assert.ok(play({ need: 12, beat: SIXTY, later: [[60, { beat: THIRTY }]] }).rung >= START_RUNG, 'the plug is pulled');
});

test('on such a screen the picture still follows what the computer can do', () => {
  assert.ok(play({ need: 8, beat: THIRTY, later: [[60, { need: 90 }]] }).rung <= 1, 'a heavy place');
  assert.ok(play({ need: 8, beat: THIRTY, later: [[60, { need: 90 }], [120, { need: 8 }]], seconds: 1500 }).rung >= START_RUNG, 'and out of it again');
  assert.equal(play({ need: 25, beat: THIRTY, later: [[60, { beat: SIXTY }]], seconds: 900 }).rung, play({ need: 25, beat: SIXTY }).rung, 'the plug is put in');
});

test('what is remembered for the next visit is never the picture of an attempt', () => {
  const visit = (start, seconds) => { const g = createGovernor(start); for (let t = 0; t < seconds * 1000; t += THIRTY) g.feed(THIRTY, null, 4); return g; };
  for (let seconds = 1; seconds < 12; seconds += 0.5) assert.ok(visit(START_RUNG, seconds).keep >= START_RUNG, `left after ${seconds} s`);
});

test('whoever comes back with the lowest picture on a screen of 30 gets out of it, and a slow computer is asked only once', () => {
  for (const known of [false, true]) assert.ok(play({ need: 5, beat: THIRTY, known, start: 0 }).rung >= START_RUNG);
  for (const [need, beat] of [[100, SIXTY], [100, THIRTY], [300, 0]]) {
    const g = createGovernor(0);
    let up = 0;
    for (let t = 0; t < 1200000;) { const busy = need * RUNGS[g.rung].cost, ms = beat ? Math.ceil(busy / beat) * beat : busy; t += ms; if (g.feed(ms, null, 4) && g.rung > 0) up++; }
    assert.equal(g.rung, 0, `${need} ms`);
    assert.ok(up <= 1, `${need} ms: ${up} times`);
  }
});

test('on a screen of 60 pictures the chip decides, whether its time is known or not', () => {
  for (const known of [false, true]) for (const [need, rung] of [[8, 6], [14, 5], [20, 4], [25, 2], [32, 2], [60, 0], [100, 0]]) assert.equal(play({ need, beat: SIXTY, known }).rung, rung, `${need} ms`);
});

test('a processor that is too slow does not cost the picture, and one that is helped by drawing less keeps the help', () => {
  for (const known of [false, true]) {
    assert.equal(play({ need: 5, cpu: 25, beat: SIXTY, known }).rung, START_RUNG);
    // Two pictures of three come in time. Drawing less makes it all of them, although the middle one was in time before.
    const g = createGovernor();
    let n = 0;
    for (let t = 0; t < 20000; t += SIXTY) g.feed(LEVELS[g.level].view > 200 && n++ % 3 === 0 ? 33.4 : SIXTY, known ? 5 : null, 9);
    assert.ok(g.rung < START_RUNG);
  }
});
