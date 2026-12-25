// Voice in two real browsers: does it carry sound, only while the key is held, and quieter with the distance? The microphone is a made-up tone,
// and what is measured is the voice where it leaves its place in space, so the loudspeaker of this computer stays silent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { server, sleep } from '../../../tools/testkit.mjs';
import { NEAR } from '../shared/messages.js';
import { play } from '../../../tools/play.mjs';

/** In the page, before voice is switched on: a tone for a microphone, and an ear at every voice. reach: how far one is heard, which no other sound shares. */
function wire(app, reach) {
  const ears = window.__ears = [], { connect } = AudioNode.prototype;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (this instanceof PannerNode && this.maxDistance === reach) { const ear = this.context.createAnalyser(); ear.fftSize = 2048; connect.call(this, ear); ears.push(ear); }
    return connect.call(this, to, ...rest);
  };
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), tone = ctx.createOscillator(), level = ctx.createGain(), out = ctx.createMediaStreamDestination();
    await ctx.resume();
    tone.frequency.value = 440;
    level.gain.value = 0.5;
    connect.call(connect.call(tone, level), out);
    tone.start();
    return out.stream;
  };
}
/** In the page: the loudest moment within ms, as the square root of the mean square. */
async function listen(app, ms) {
  const wave = new Float32Array(2048);
  let peak = 0;
  for (const end = performance.now() + ms; performance.now() < end; await new Promise(done => setTimeout(done, 40))) {
    for (const ear of window.__ears) {
      ear.getFloatTimeDomainData(wave);
      peak = Math.max(peak, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length));
    }
  }
  return peak;
}

test('a voice arrives beside its speaker, fades with the distance, and is sent only while the key is held', { timeout: 840000 }, async t => {
  const s = await server({ only: ['core', 'social'] }), { kernel: k } = s;
  t.after(() => s.stop());
  // At most three browsers run on this computer. Standing in the queue is not hanging, and tools/test.mjs only knows the difference when it hears something.
  const queue = setInterval(() => console.error('still waiting for a free browser'), 30000);
  t.after(() => clearInterval(queue));
  const hall = await k.worlds.create({ name: 'The Hall', template: 'core:studio', ownerId: null, visibility: 'public' });
  await play({ server: s, world: hall.id, name: 'Ann', size: [960, 540], quality: 0, mute: false, tolerate: /\[(?!social)\w+\] / }, async ann => {
    clearInterval(queue);
    const bob = await ann.second('Bob');
    for (const p of [ann, bob]) {
      await p.page.context().grantPermissions(['microphone']);
      await p.app(app => { app.settings.set('sound.master', 0); });      // the ears sit before the volume
      await p.app(wire, NEAR.voice);
      await p.app(app => { app.settings.set('social.voice', true); });
    }
    for (const p of [ann, bob]) await p.wait(() => document.querySelector('.social-voice-lamp')?.textContent.includes('1 person in voice range'), 20000);

    const [a, b] = await Promise.all([ann, bob].map(p => p.app(app => app.store.get('me').id)));
    /** Bob stands d metres from Ann, she holds the key: what he hears. */
    async function heard(d) {
      const p = k.rooms.playerOf(a);
      await k.rooms.send(b, hall.id, { at: [p.x + d, p.y + 0.1, p.z, 0] });
      await bob.wait((app, [id, d]) => { const o = app.players.get(id); return Math.abs(Math.hypot(o.x - app.player.x, o.z - app.player.z) - d) < 1.5; }, 8000, [a, d]);
      await sleep(400);                                                       // a voice glides to its new place
      await ann.page.keyboard.down('t');
      await sleep(500);
      const level = await bob.app(listen, 900);
      await ann.page.keyboard.up('t');
      await sleep(900);                                                       // the end of the last word is still on its way
      return level;
    }
    const near = await heard(2), silent = await bob.app(listen, 600), away = await heard(16);
    assert.ok(near > 0.03, `beside each other the voice arrives: ${near}`);
    assert.ok(silent < near / 20, `nothing is sent while the key is up: ${silent}`);
    assert.ok(away > near / 20 && away < near * 0.7, `at 16 metres it is quieter: ${away} after ${near}`);
    await bob.app((app, id) => { app.settings.set('social.muted', [id]); }, a);              // "Mute for me", see client/mutes.js
    const muted = await heard(2);
    assert.ok(muted < near / 20, `somebody who is muted here is not heard: ${muted}`);
    await bob.app(app => { app.settings.set('social.muted', []); });
    const again = await heard(2);
    assert.ok(again > near / 2, `and is heard again afterwards: ${again}`);
  });
});
