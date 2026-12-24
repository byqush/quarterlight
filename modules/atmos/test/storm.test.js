// Lightning is a pure function of world and server time: that is what lets two screens show the same bolt without a message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextStrike, strikes } from '../shared/storm.js';

const T = 1798000000000, HOUR = 3600000;

test('the same question has the same answer', () => {
  assert.deepEqual(strikes('w1', T, T + HOUR), strikes('w1', T, T + HOUR));
  assert.notDeepEqual(strikes('w1', T, T + HOUR), strikes('w2', T, T + HOUR));
});

test('it does not matter how the time is cut', () => {
  const whole = strikes('w1', T, T + HOUR);
  for (const step of [16.7, 250, 1000, 12999.5, 13000, 47123]) {
    const parts = [];
    for (let i = 0; T + i * step < T + HOUR; i++) parts.push(...strikes('w1', T + i * step, Math.min(T + (i + 1) * step, T + HOUR)));
    assert.deepEqual(parts, whole, `cut into pieces of ${step} ms`);
  }
});

test('a strike at the edge belongs to exactly one side', () => {
  const [s] = strikes('w1', T, T + HOUR);
  assert.equal(strikes('w1', s.at, s.at + 1).length, 1);
  assert.equal(strikes('w1', s.at - 1, s.at).length, 0);
  assert.deepEqual(nextStrike('w1', s.at), s);
  assert.ok(nextStrike('w1', s.at + 1).at > s.at);
});

test('strikes are 6 to 20 seconds apart, in order, and within their ranges', () => {
  const list = strikes('w1', T, T + 24 * HOUR);
  let least = Infinity, most = 0;
  for (let i = 1; i < list.length; i++) { const gap = list[i].at - list[i - 1].at; least = Math.min(least, gap); most = Math.max(most, gap); }
  assert.ok(least >= 6000, `least ${least}`);
  assert.ok(most <= 20000, `most ${most}`);
  assert.ok(most - least > 10000, 'and they are not regular');
  for (const s of list) {
    assert.ok(s.angle >= 0 && s.angle < Math.PI * 2);
    assert.ok(s.distance >= 200 && s.distance <= 2600);
    assert.ok(s.power > 0 && s.power <= 1);
    assert.ok(Number.isInteger(s.seed));
  }
  assert.ok(list.some(s => s.distance < 500) && list.some(s => s.distance > 2000), 'near ones and far ones');
});

test('walking from strike to strike misses none', () => {
  const list = strikes('w1', T, T + HOUR), walked = [];
  for (let s = nextStrike('w1', T); s.at < T + HOUR; s = nextStrike('w1', s.at + 1)) walked.push(s);
  assert.deepEqual(walked, list);
});

test('an empty or broken span has no strikes', () => {
  assert.deepEqual(strikes('w1', T, T), []);
  assert.deepEqual(strikes('w1', T + HOUR, T), []);
  assert.deepEqual(strikes('w1', NaN, T), []);
  assert.deepEqual(strikes('w1', T, Infinity), []);
});
