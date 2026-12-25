// The loudness table: every sound of every module is rendered once and has to fit in with the others. The rules are in lab.mjs (RULES).
// It fails for your sound? The line says what to change. node modules/club/test/lab.mjs --sound <id> --out .tmp/x.jpg shows it to you.
// A sound that is meant to break a rule goes into EXCEPT, with the limits that hold for it instead and the reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, kindOf, lab } from './lab.mjs';

const EXCEPT = {
  'economy:dawn': { seconds: [10, 18], why: 'a whole sunrise, slowly rising, once per use of a rare artifact' },
  'worlds:stage-projector': { seconds: [1.5, 12], why: 'a film projector on the stage of the create door: its two seconds are the film running through it' },
  'folk:great-light': { seconds: [12, 16], why: 'the chord that opens while every lamp of the city catches: once in an evening, and as long as the light needs to the farthest tower' },
  'atmos:swell': { seconds: [8, 12], why: 'the sky over every world sings while somebody finds a quarter: rare, and as long as the show' },
};

const row = more => ({ id: 'race:horn', module: 'race', bus: 'sfx', loop: false, moment: false, volume: 0.5, loud: -25, peak: -3, seconds: 0.5, ...more });

test('the rules know every kind of sound and say what is wrong', () => {
  assert.deepEqual(judge(row()), []);
  assert.equal(kindOf(row({ bus: 'ui' })), 'interface'); assert.equal(kindOf(row({ moment: true })), 'moment'); assert.equal(kindOf(row({ loop: true })), 'running');
  assert.equal(kindOf(row({ bus: 'ambience', loop: true })), 'bed'); assert.equal(kindOf(row({ bus: 'ambience' })), 'detail'); assert.equal(kindOf(row({ bus: 'music' })), 'drum');
  assert.match(judge(row({ loud: -180, peak: -180 }))[0], /is silent/);
  assert.match(judge(row({ loud: NaN }))[0], /is silent/);
  assert.match(judge(row({ loud: -41 }))[0], /race:horn \(module race.*-41 LUFS, at least -35.*Raise its volume to 1/);
  assert.match(judge(row({ seconds: 30 }))[0], /lasts 30 s, at most 7 s/);
  assert.match(judge(row({ peak: -0.9, volume: 1.2 }))[0], /peak is 0\.7 dB, at most 0/);
  assert.deepEqual(judge(row({ loud: -40, seconds: 0.05 })), [], 'a tick of a twentieth of a second reads lower than it sounds');
  assert.deepEqual(judge(row({ seconds: 30 }), { seconds: [10, 40] }), []);
});

test('every sound of every module fits in with the others', { timeout: 600000 }, async () => {
  await lab({}, async l => {
    const ids = await l.ids(), rows = await l.sounds(ids, false, true), modules = new Set(rows.map(r => r.module));
    assert.ok(rows.length > 250 && modules.size >= 9, `${rows.length} sounds of ${modules.size} modules`);
    const wrong = rows.flatMap(r => judge(r, EXCEPT[r.id]));
    assert.equal(wrong.length, 0, `\n  ${wrong.join('\n  ')}\n`);
    for (const id of Object.keys(EXCEPT)) {
      const r = rows.find(x => x.id === id);
      assert.ok(r, `${id} is excepted, but it does not exist any more`);
      assert.ok(judge(r).length, `${id} does not need its exception any more`);
    }

    // The table has teeth: one and the same sound, first as it should be and then with volume 5.
    await l.app(app => {
      const { make, seconds } = app.reg.sounds.get('step:stone');
      app.audio.define('club:test-right', { bus: 'sfx', volume: 0.5, seconds, make });
      app.audio.define('club:test-loud', { bus: 'sfx', volume: 5, seconds, make });
      app.audio.define('club:test-mute', { bus: 'sfx', volume: 0, seconds, make });
    });
    const [right, loud, mute] = await l.sounds(['club:test-right', 'club:test-loud', 'club:test-mute'], false, true);
    assert.deepEqual(judge(right), []);
    const said = judge(loud);
    console.log(`a sound with volume 5: ${said[0]}`);
    assert.match(said[0], /^club:test-loud \(module \w+, an effect, volume 5\): -?[\d.]+ LUFS, at most -19\.5 is allowed\. Lower its volume to \d+(\.\d+)?$/);
    assert.match(said[1], /its peak is 13 dB|its peak is \d+(\.\d+)? dB, at most 0/);
    assert.match(judge(mute)[0], /is silent/);
  });
});
