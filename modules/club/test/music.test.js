// The music: the same bars for everyone, the evening of the Float, loudness, intensity, one clock in two browsers, and the record of a world.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import kernelTracks from '../../../client/kernel/audio-tracks.js';
import { Score } from '../../../client/kernel/audio-deck.js';
import { PATCHES } from '../../../client/kernel/audio-instruments.js';
import { server } from '../../../tools/testkit.mjs';
import { play } from '../../../tools/play.mjs';
import { floatTrack } from '../client/records/float-track.js';
import { BAR_MS, BPM, FORM, HUSH_MS, PLAN } from '../shared/drop.js';
import { TRACKS } from '../shared/tracks.js';
import { lab } from './lab.mjs';

const ALL = [...kernelTracks, floatTrack], byId = id => ALL.find(t => t.id === id);
/** Bars in which a track is complete. */
const FULL = { 'music:dusk': 18, 'music:build': 14, 'music:memory': 12, 'music:wander': 24, 'music:arcade': 12, 'music:race': 26, 'music:arena': 18, 'club:float': 26 };
const written = (track, bar, heat) => { const s = new Score(track); s.open(bar, heat); track.bar(s); return s.events; };

test('eight sleeves, eight tracks', () => {
  assert.equal(TRACKS.length, 8);
  for (const t of TRACKS) { const def = byId(t.id); assert.ok(def, t.id); assert.equal(def.title, t.title); }
  assert.equal(floatTrack.bpm, BPM); assert.equal(floatTrack.form, FORM); assert.equal(FORM * 4 * 60000 / BPM, FORM * BAR_MS);
});

test('every bar can be played, and the intensity does not change what is written', () => {
  for (const track of ALL) {
    for (const [name, [from, to]] of Object.entries(track.layers)) { assert.ok(track.strips[name] || track.drums[name], `${track.id}: layer ${name}`); assert.ok(to > from); }
    for (const [name, s] of Object.entries(track.strips)) assert.ok(PATCHES[s.patch], `${track.id}: ${name}`);
    for (let bar = 0; bar < track.form * 12; bar++) {
      const events = written(track, bar, 0.5), where = `${track.id} bar ${bar}`;
      assert.ok(events.length, where);
      if (bar % 7 === 0) assert.deepEqual(written(track, bar, 0), written(track, bar, 1), where);
      for (const e of events) {
        assert.ok(Number.isFinite(e.step) && e.step >= 0 && e.step < (track.beats ?? 4) * 4, `${where}: ${e.name} at ${e.step}`);
        if (e.kind === 'note') assert.ok(track.strips[e.name] && e.a >= 24 && e.a <= 108 && e.b > 0 && e.c > 0 && e.c <= 1.1, `${where}: ${e.name} ${e.a} ${e.b} ${e.c}`);
        else if (e.kind === 'hit') assert.ok(track.drums[e.name] && e.a > 0 && e.a <= 1.2, `${where}: ${e.name}`);
        else if (e.kind === 'cut') assert.ok(track.strips[e.name].cut && e.a >= 200 && e.a < 9000, `${where}: ${e.name} ${e.a}`);
      }
    }
  }
});

test('the evening: the last beat before the Drop is empty, and no two of ten rounds are the same', () => {
  const rounds = new Set();
  for (let cycle = 0; cycle < 10; cycle++) {
    const last = written(floatTrack, cycle * FORM + PLAN.drop - 1, 0.5);
    assert.deepEqual(last.filter(e => e.kind === 'hush').map(e => [e.step, e.a]), [[12, 4]]);
    assert.equal(HUSH_MS, 4 * 60000 / BPM / 4);
    assert.ok(last.every(e => e.kind === 'hush' || e.step < 12.1), 'nothing begins in the silence');
    const notes = bar => written(floatTrack, cycle * FORM + bar, 0.5).filter(e => e.kind === 'note').map(e => `${e.name}${Math.round(e.step)}:${e.a}`).join(' ');
    rounds.add(notes(20) + notes(PLAN.drop) + notes(PLAN.drop + 9));
  }
  assert.equal(rounds.size, 10);
});

test('builders choose the record of a world, for good; nobody else does', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'ql-music-'));
  let s = await server({ only: ['core', 'club'], data });
  try {
    const ann = await s.client({ name: 'Ann', password: 'a long password' }), bob = await s.client({ name: 'Bob' });
    const w = await s.kernel.worlds.create({ name: 'High Tea', template: 'core:studio', ownerId: ann.me.id, visibility: 'public' });
    await ann.enter(w.id); await bob.enter(w.id);
    assert.deepEqual(await ann.request('club.record', { track: 'music:arena' }), { track: 'music:arena' });
    assert.equal((await bob.next('world.update', d => d.patch.env?.music === 'music:arena')).patch.env.music, 'music:arena');
    assert.match((await bob.next('notice', d => /Breaker Yard/.test(d.text))).text, /^Ann put on/);
    await assert.rejects(bob.request('club.record', { track: 'music:race' }), /Only those who build in High Tea/);
    await assert.rejects(ann.request('club.record', { track: 'music:nothing' }));
    await assert.rejects(ann.request('club.record', {}));
    assert.equal(s.kernel.worlds.get(w.id).env.music, 'music:arena');
    await bob.enter('overglass');
    await assert.rejects(bob.request('club.record', { track: 'music:race' }), /chooses its own music/);

    await s.stop();
    s = await server({ only: ['core', 'club'], data });
    const again = await s.client({ name: 'Ann', password: 'a long password' });
    await again.enter(w.id);
    assert.equal(again.room.world.env.music, 'music:arena');
    await again.request('club.record', { track: '' });
    assert.equal(s.kernel.worlds.get(w.id).env.music, '');
  } finally { await s.stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

/** Runs in the page: renders bars of a track, with the heat changing on the way, and looks at the bare samples. */
async function inspect([id, from, bars, heats]) {
  const kernel = '/client/kernel', [{ bake }, { Deck }] = await Promise.all([import(`${kernel}/audio-bake.js`), import(`${kernel}/audio-deck.js`)]);
  const rate = 48000, { reg } = window.app, t = reg.tracks.get(id), beats = t.beats ?? 4, beatMs = 60000 / t.bpm, barMs = beats * beatMs, seconds = bars * barMs / 1000;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), bank = new Map();
  for (const [name, d] of [...Object.entries(t.drums), ['crackle', {}]]) { const key = d.id ?? `drum:${name}`; bank.set(key, await bake(ctx, reg.sounds.get(key))); }
  const deck = new Deck(ctx, ctx.destination, { local: ms => ms / 1000, server: s => s * 1000 }, t, -from * barMs, { takes: k => bank.get(k), def: k => reg.sounds.get(k), failed: (_, err) => { throw err; } });
  const step = at => { deck.heat = heats[Math.min(heats.length - 1, Math.floor(at / seconds * heats.length))]; deck.tick(0.6); };
  deck.out.gain.value = 1;
  step(0);
  for (let s = 0.5; s < seconds - 0.1; s += 0.5) ctx.suspend(s).then(() => { step(s); ctx.resume(); });
  const d = (await ctx.startRendering()).getChannelData(0), size = Math.round(beatMs / 1000 * rate), levels = [];
  let bend = 0;
  for (let b = 0; b < bars * beats; b++) {
    let sum = 0;                              // 40 ms at each end belong to the gate and the tape
    for (let i = b * size + 1920; i < (b + 1) * size - 1920; i++) sum += d[i] * d[i];
    levels.push(10 * Math.log10(sum / size + 1e-14));
  }
  for (let i = 2; i < d.length; i++) bend = Math.max(bend, Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]));
  return { levels, bend };
}

test('measured: loudness, basses, intensity, silence and the Drop', { timeout: 600000 }, async t => {
  await lab({ only: ['club'] }, async l => {
    for (const { id } of TRACKS) {
      const from = FULL[id], [mid, calm, hot] = [await l.track(id, { from, bars: 4, heat: 0.5 }), await l.track(id, { from, bars: 4, heat: 0 }), await l.track(id, { from, bars: 4, heat: 1 })];
      t.diagnostic(`${id}: ${calm.loud} / ${mid.loud} / ${hot.loud} LUFS, peak ${mid.peak} dB, below 80 Hz ${mid.bands[0]} dB`);
      assert.ok(mid.loud >= -23 && mid.loud <= -16, `${id}: ${mid.loud} LUFS`);
      for (const r of [mid, calm, hot]) { assert.ok(r.peak < 1, `${id}: peak ${r.peak}`); assert.ok(r.bands[0] > -14, `${id}: ${r.bands[0]} dB below 80 Hz`); }
      assert.ok(hot.loud < -15.5, `${id}: full intensity ${hot.loud} LUFS`);
      assert.ok(hot.loud - calm.loud >= 3 || hot.bands.some((b, i) => i > 1 && b - calm.bands[i] > 6), `${id}: calm and full differ`);
    }
    const all = await l.track('club:float', { from: FORM, bars: FORM, each: 1 }), drop = all.parts[PLAN.drop];
    assert.ok(all.parts.every((p, i) => i === PLAN.drop || (p.mean < drop.mean && p.loud <= drop.loud)), 'the first bar of the Drop is the loudest of the evening');
    const around = await l.page.evaluate(inspect, ['club:float', PLAN.drop - 4, 6, [0.5]]);
    t.diagnostic(`beats before and after: ${around.levels.slice(12, 20).map(v => v.toFixed(0)).join(' ')} dB`);
    assert.ok(around.levels[16] - around.levels[15] > 30, 'the last beat is silent');
    for (const id of ['music:memory', 'music:build']) {        // without cymbals a click would stand out
      const still = Math.max(...[(await l.page.evaluate(inspect, [id, 8, 6, [0]])).bend, (await l.page.evaluate(inspect, [id, 8, 6, [1]])).bend]), moved = (await l.page.evaluate(inspect, [id, 8, 6, [0, 1, 0, 1]])).bend;
      t.diagnostic(`${id}: sharpest bend ${still.toFixed(4)} steady, ${moved.toFixed(4)} while the intensity jumps`);
      assert.ok(moved <= still * 1.1, `${id}: a click when the intensity changes`);
    }
  });
});

test('two browsers are in the same bar', { timeout: 240000 }, async () => {
  await play({ only: ['core', 'hub', 'club'], world: 'float', size: [640, 400], quality: 0, mute: false }, async ({ page, app, wait, second }) => {
    await page.keyboard.press('Shift');
    const bob = await second('Bob');
    await bob.page.keyboard.press('Shift');
    for (const p of [{ wait }, bob]) await p.wait(a => a.audio.ready && a.audio._stats().track === 'club:float', 20000);
    await wait(2500);
    const read = a => { const b = a.audio.music.beat(); return { at: performance.timeOrigin + performance.now(), beats: b.beat + b.phase, bar: b.bar }; };
    const offs = [];
    for (let i = 0; i < 7; i++) {
      const [x, y] = await Promise.all([app(read), bob.app(read)]);
      offs.push(Math.abs((x.beats - y.beats) * 500 - (x.at - y.at)));
      await wait(120);
    }
    offs.sort((a, b) => a - b);
    assert.ok(offs[3] < 30, `the beats are ${offs.map(v => v.toFixed(0)).join(', ')} ms apart`);
    await wait(300);
    const tape = await app(a => a.audio.music.now().heat);
    assert.ok(tape < 0.1, `nobody has danced yet, so the tape is calm, not ${tape}`);
    await app(a => a.use('music').track('music:race'));
    const { heat, ...now } = await app(a => ({ ...a.audio.music.now() }));
    assert.deepEqual(now, { id: 'music:race', world: 'club:float', own: true });
    assert.equal(heat, tape, 'the hall does not steer what somebody plays for themselves');
    assert.equal(await bob.app(a => a.audio.music.now().id), 'club:float');
    await app(a => a.use('music').track(''));
    assert.equal(await app(a => a.audio.music.now().own), false);
    await wait(300);
    assert.equal(await app(a => a.audio.music.now().heat), tape, 'after a song the hall takes over again');
    await app(a => a.travel.to('overglass'));
    await wait(a => a.store.get('world')?.slug === 'overglass', 30000);
    assert.equal(await app(a => a.audio.music.now().heat), 0.5, 'the next place does not inherit how calm the Float was');
  });
});
