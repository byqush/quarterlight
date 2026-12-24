// A sky may be as dark as it likes, but a land without a single lamp must still be there to be seen. The pictures to it: node modules/worlds/test/skies.mjs .tmp/x
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from '../../../client/kernel/engine-env.js';
import { MOODS } from '../shared/moods.js';

const lum = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** Light that falls on open ground under this sky: from above, and from the sun or the moon. */
function floorLight(env) {
  const sky = createEnv({ now: () => 0, still: true }), out = {};
  sky.world(env, true);
  sky.update(0, out);
  return { shade: lum(out.up), all: lum(out.up) + lum(out.sun) * out.light * out.sunDir[1] };
}
/** Midnight as it was when beginners took it for a broken world. */
const TOO_DARK = { time: 0.5, zenith: '#02030a', horizon: '#0f1330', ground: '#05060f', sun: '#8fa2e8', sunPower: 0.5, ambient: 0.35, stars: 1.7, clouds: 0, weather: 'clear' };
const SHADE = 0.1, ALL = 0.2;                        // measured on nine lands: from here on the middle of the ground is brighter than 10 of 100

test('worlds: every sky lets the ground be seen without a lamp', () => {
  const dark = floorLight(TOO_DARK);
  assert.ok(dark.shade < SHADE && dark.all < ALL, `the measure does not see a sky that was too dark: ${JSON.stringify(dark)}`);
  for (const m of MOODS) {
    const { shade, all } = floorLight(m.env);
    if (process.env.SHOW) console.log(m.id, shade.toFixed(3), all.toFixed(3));
    assert.ok(shade >= SHADE, `${m.title}: ${shade.toFixed(3)} in the shade`);
    assert.ok(all >= ALL, `${m.title}: ${all.toFixed(3)} on open ground`);
  }
  const midnight = floorLight(MOODS.find(m => m.id === 'midnight').env);
  for (const m of MOODS) if (!['midnight', 'rain', 'embers'].includes(m.id)) assert.ok(floorLight(m.env).all > midnight.all, `midnight is darker than ${m.title}`);
});
