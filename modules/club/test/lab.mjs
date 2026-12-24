// The ear of those who cannot listen: renders sounds and music offline in the hidden browser, measures them and draws them.
//
//   node modules/club/test/lab.mjs --only club --track club:float --from 40 --bars 16 [--heat 1] --out .tmp/W17.2/float.jpg
//   node modules/club/test/lab.mjs --sound core:x,ui:click --out .tmp/W17.1/some.jpg          node modules/club/test/lab.mjs --all
//
// loud: the loudest tenth of a second in LUFS as it arrives at the ear with the volumes a new player has (bus and master, before the limiter). mean: the whole.
// peak: before the volumes, 0 dB = full scale. Bands: share of the energy in dB below 80 Hz, to 300, to 2000, to 8000, above. width: 0 = mono, 1 = the sides are as loud as the middle.
// From a test:  await lab({ only }, async ({ sounds, track, app, page }) => { const rows = await sounds(['ui:click']); const t = await track('music:dusk', { from: 0, bars: 32 }); });
import fs from 'node:fs';
import path from 'node:path';
import { main, isMain, ROOT } from '../../../tools/lib-args.mjs';
import { play } from '../../../tools/play.mjs';

/** Runs in the page. Kept in one function because it travels as text. */
async function install() {
  const kernel = '/client/kernel', [{ bake, measure }, { Deck }] = await Promise.all([import(`${kernel}/audio-bake.js`), import(`${kernel}/audio-deck.js`)]);
  const RATE = 48000, app = window.app, db = v => (v > 1e-9 ? Math.round(200 * Math.log10(v)) / 10 : -180), EDGES = [80, 300, 2000, 8000];
  const desk = new OfflineAudioContext(2, 1, RATE);
  const bus = name => { const v = app.settings.get('sound.' + (['music', 'ambience', 'ui'].includes(name) ? name : 'sfx')), m = app.settings.get('sound.master'); return v * v * m * m; };

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, half = len >> 1;
      for (let k = 0; k < half; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } }
    }
  }
  /** Power spectra along the time, at most `columns` of them. */
  function spectra(ch, rate, columns) {
    const N = 4096, n = ch[0].length, hop = Math.max(N / 4, Math.floor(n / columns)), out = [];
    for (let at = 0; at < Math.max(1, n - N / 2) && out.length < columns; at += hop) {
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) { let v = 0; for (const d of ch) v += d[at + i] ?? 0; re[i] = v / ch.length * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); }
      fft(re, im);
      out.push(Float64Array.from({ length: N / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2));
    }
    return { list: out, hz: rate / N };
  }
  function weigh(ch, rate, volume, spec) {
    const m = measure(ch, rate), sums = [0, 0, 0, 0, 0];
    for (const s of spec.list) for (let i = 1; i < s.length; i++) { const f = i * spec.hz; let b = 0; while (b < 4 && f >= EDGES[b]) b++; sums[b] += s[i]; }
    const total = sums.reduce((a, b) => a + b, 0) || 1;
    let mid = 0, side = 0;
    if (ch.length > 1) for (let i = 0; i < ch[0].length; i++) { const a = ch[0][i], b = ch[1][i]; mid += (a + b) ** 2; side += (a - b) ** 2; }
    return { loud: db(m.loud * volume), mean: db(m.mean * volume), peak: db(m.peak), seconds: Math.round(ch[0].length / rate * 100) / 100, bands: sums.map(v => db(Math.sqrt(v / total))), width: Math.round(Math.sqrt(side / (mid || 1)) * 100) / 100 };
  }
  const channels = b => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

  /** Every picture is one strip: time to the right, 40 Hz to 16 kHz upwards, brightness = 70 dB, with the level drawn underneath. */
  const strips = [];
  function draw(title, ch, rate, spec) {
    const W = 1100, H = 170, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H + 50;
    g.fillStyle = '#05060d'; g.fillRect(0, 0, W, H + 50);
    let top = 1e-12;
    for (const s of spec.list) for (const v of s) if (v > top) top = v;
    const w = W / spec.list.length;
    spec.list.forEach((s, x) => {
      for (let y = 0; y < H; y += 2) {
        const f = 40 * 400 ** (y / H), to = 40 * 400 ** ((y + 2) / H), a = Math.floor(f / spec.hz), b = Math.max(a + 1, Math.ceil(to / spec.hz));
        let v = 0;
        for (let i = a; i < b && i < s.length; i++) if (s[i] > v) v = s[i];
        const k = Math.max(0, 1 + Math.log10(v / top + 1e-12) / 7);
        g.fillStyle = 'hsl(' + (265 - 225 * k) + ',85%,' + (4 + 62 * k * k) + '%)';
        if (k > 0) g.fillRect(x * w, H - y - 2, w + 0.6, 2);
      }
    });
    g.fillStyle = '#38d6c4';
    const n = ch[0].length, step = n / W;
    for (let x = 0; x < W; x++) { let p = 0; for (let i = Math.floor(x * step); i < (x + 1) * step; i += 4) p = Math.max(p, Math.abs(ch[0][i] ?? 0)); g.fillRect(x, H + 50 - p * 30, 1, p * 30); }
    g.fillStyle = '#f5ecdd'; g.font = '13px sans-serif'; g.fillText(title + '   ' + (n / rate).toFixed(2) + ' s', 6, H + 14);
    for (const f of [100, 1000, 10000]) g.fillText(f + ' Hz', 6, H - H * Math.log(f / 40) / Math.log(400) + 4);
    strips.push(c);
  }

  window.LAB = {
    ids: () => app.reg.sounds.all().map(d => d.id),
    /** quick: without the bands and the width, five times as fast. */
    async sound(id, picture, quick) {
      const d = app.reg.sounds.get(id);
      if (!d) throw new Error('There is no sound ' + id);
      let takes;
      if (d.seconds) takes = await bake(desk, d);
      else { const off = new OfflineAudioContext(2, RATE * 2.5, RATE); d.make(off, off.destination, 0, { rnd: Math.random, rate: 1, volume: 1 }); takes = [await off.startRendering()]; }
      const rows = takes.map(b => { const ch = channels(b), spec = quick ? { list: [], hz: 1 } : spectra(ch, b.sampleRate, picture ? 500 : 60); if (picture) draw(id, ch, b.sampleRate, spec); return weigh(ch, b.sampleRate, (d.volume ?? 1) * bus(d.bus ?? 'sfx'), spec); });
      return { id, module: d.module, bus: d.bus ?? 'sfx', loop: !!d.loop, live: !d.seconds, takes: rows.length, volume: d.volume ?? 1, moment: !!d.duck || (d.priority ?? 0) >= 3, ...rows.reduce((a, b) => (b.loud > a.loud ? b : a)) };
    },
    /** Bars from .. from + bars of a track. each: one row per so many bars as well. heat: intensity 0..1 when the deck knows it. */
    async track(id, { from = 0, bars = 8, each = 0, heat, picture } = {}) {
      const t = app.reg.tracks.get(id);
      if (!t) throw new Error('There is no track ' + id);
      const barMs = (t.beats ?? 4) * 60000 / t.bpm, ctx = new OfflineAudioContext(2, Math.ceil(bars * barMs / 1000 * RATE), RATE), bank = new Map(), failed = [];
      for (const [name, d] of [...Object.entries(t.drums ?? {}), ['crackle', {}]]) { const key = d.id ?? 'drum:' + name; bank.set(key, await bake(desk, app.reg.sounds.get(key))); }
      const clock = { local: ms => ms / 1000, server: s => s * 1000, offset: 0 };
      const deck = new Deck(ctx, ctx.destination, clock, t, -from * barMs, { takes: k => bank.get(k) ?? null, def: k => app.reg.sounds.get(k), failed: (_, err) => failed.push(String(err)) });
      if (heat !== undefined) deck.heat = heat;
      deck.out.gain.value = 1;
      deck.tick(1);
      for (let s = 0.5; s < bars * barMs / 1000 - 0.1; s += 0.5) ctx.suspend(s).then(() => { deck.tick(1); ctx.resume(); });
      const buffer = await ctx.startRendering(), ch = channels(buffer), volume = bus('music'), spec = spectra(ch, RATE, picture ? 1100 : 300);
      if (failed.length) throw new Error(failed[0]);
      if (picture) draw(id + '  bars ' + from + ' to ' + (from + bars), ch, RATE, spec);
      const parts = [];
      if (each) for (let b = 0; b < bars; b += each) { const cut = ch.map(d => d.subarray(Math.floor(b * barMs / 1000 * RATE), Math.floor((b + each) * barMs / 1000 * RATE))); parts.push({ bar: from + b, ...weigh(cut, RATE, volume, spectra(cut, RATE, 80)) }); }
      return { id, from, bars, ...weigh(ch, RATE, volume, spec), parts };
    },
    page() {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = strips[0]?.width ?? 1; c.height = strips.reduce((h, s) => h + s.height + 6, 0) || 1;
      let y = 0;
      for (const s of strips.splice(0)) { g.drawImage(s, 0, y); y += s.height + 6; }
      return c.toDataURL('image/jpeg', 0.85);
    },
  };
}

/** opts as for tools/play.mjs. */
export function lab(opts, fn) {
  return play({ world: 'overglass', size: [640, 400], quality: 0, still: true, ...opts }, async h => {
    const run = async (body, arg) => h.page.evaluate(body, arg);
    await run(install);
    return fn({
      ...h, ids: () => run(() => window.LAB.ids()),
      sounds: async (ids, picture = false, quick = false) => {
        const rows = [], many = quick ? 25 : 1;                 // one trip into the page for many of them
        for (let i = 0; i < ids.length; i += many) rows.push(...await run(async ([list, p, q]) => { const out = []; for (const id of list) out.push(await window.LAB.sound(id, p, q)); return out; }, [ids.slice(i, i + many), picture, quick]));
        return rows;
      },
      track: (id, o = {}) => run(([i, p]) => window.LAB.track(i, p), [id, o]),
      /** Saves everything drawn since the last call as one .jpg. */
      async picture(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from((await run(() => window.LAB.page())).split(',')[1], 'base64')); return file; },
    });
  });
}

/**
 * What is right for whom, in the units of the table: loudest tenth of a second [quietest, loudest] in LUFS at the volumes of a new player, seconds [shortest, longest].
 * A sound shorter than that tenth of a second reads lower than the ear finds it, so `tick` may go further down.
 */
export const RULES = {
  interface: { loud: [-37, -26], seconds: [0.02, 2.5], tick: 7, about: 'a sound of the interface' },
  effect: { loud: [-35, -19.5], seconds: [0.02, 7], tick: 7, about: 'an effect' },
  moment: { loud: [-32, -15], seconds: [0.05, 8], tick: 0, about: 'a big moment (it has a duck or priority 3)' },
  running: { loud: [-38, -25], seconds: [1.5, 12], tick: 0, about: 'a loop' },
  bed: { loud: [-40, -30], seconds: [6, 20], tick: 0, about: 'a bed of the surroundings' },
  detail: { loud: [-42, -30], seconds: [0.05, 7], tick: 0, about: 'a detail of the surroundings' },
  drum: { loud: [-30, -20], seconds: [0.02, 10], tick: 0, about: 'a drum or a noise of the sequencer' },
};
export function kindOf(r) {
  if (r.bus === 'music') return 'drum';
  if (r.bus === 'ambience') return r.loop ? 'bed' : 'detail';
  if (r.loop) return 'running';
  return r.bus === 'ui' ? 'interface' : r.moment ? 'moment' : 'effect';
}
/** What is wrong with a row of the table, one readable line each. except: { limit: [...] } for a sound with a good reason, see loudness.test.js. */
export function judge(r, except = null) {
  const kind = kindOf(r), rule = RULES[kind], out = [], of = `${r.id} (module ${r.module}, ${rule.about}, volume ${r.volume})`;
  const [low, high] = except?.loud ?? [rule.loud[0] - (r.seconds <= 0.1 ? rule.tick : 0), rule.loud[1]], [short, long] = except?.seconds ?? rule.seconds;
  if (!(r.loud > -70)) return [`${of}: is silent`];
  if (r.loud > high) out.push(`${of}: ${r.loud} LUFS, at most ${high} is allowed. Lower its volume to ${Math.floor(r.volume * 10 ** ((high - r.loud) / 20) * 100) / 100}`);
  if (r.loud < low) out.push(`${of}: ${r.loud} LUFS, at least ${low} is needed. Raise its volume to ${Math.ceil(r.volume * 10 ** ((low - r.loud) / 20) * 100) / 100}`);
  const peak = Math.round((r.peak + 20 * Math.log10(r.volume)) * 10) / 10;
  if (peak > 0) out.push(`${of}: its peak is ${peak} dB, at most 0 is allowed. Lower its volume`);
  if (r.seconds < short) out.push(`${of}: lasts ${r.seconds} s, at least ${short} s are needed`);
  if (r.seconds > long) out.push(`${of}: lasts ${r.seconds} s, at most ${long} s are allowed`);
  return out;
}

const cell = (v, n) => String(v).padStart(n);
export const line = r => `${String(r.id ?? `  bar ${r.bar}`).padEnd(26)}${cell(r.loud, 7)}${cell(r.mean, 7)}${cell(r.peak, 7)}${cell(r.seconds, 7)} s  ${r.bands.map(b => cell(b, 6)).join('')}${cell(r.width, 6)}  ${r.bus ?? ''}${r.loop ? ' loop' : ''}${r.live ? ' live' : ''}`;
export const HEAD = `${''.padEnd(26)}${cell('loud', 7)}${cell('mean', 7)}${cell('peak', 7)}${cell('length', 9)}  ${['<80', '<300', '<2k', '<8k', '>8k'].map(t => cell(t, 6)).join('')}${cell('width', 6)}`;

const SPEC = {
  only: ['list', null, 'modules to load (default: all)'], sound: ['list', [], 'ids of sounds'], all: ['flag', false, 'every sound of the loaded modules, loudest first'],
  track: ['list', [], 'ids of tracks'], from: ['number', 0, 'first bar'], bars: ['number', 16, 'how many bars'], heat: ['number', null, 'intensity 0..1'], out: ['text', null, 'draws them into this .jpg'],
};
if (isMain(import.meta.url)) await main('node modules/club/test/lab.mjs --track club:float --from 40 --bars 16 --out .tmp/x.jpg', SPEC, o => lab({ only: o.only }, async l => {
  const picture = !!o.out && !o.all;
  console.log(HEAD);
  const rows = await l.sounds(o.all ? await l.ids() : o.sound, picture);
  if (o.all) rows.sort((a, b) => b.loud - a.loud);
  for (const r of rows) console.log(line(r));
  for (const r of rows) for (const text of judge(r)) console.log(`!! ${text}`);
  for (const id of o.track) {
    const t = await l.track(id, { from: o.from, bars: o.bars, each: Math.max(1, Math.round(o.bars / 8)), heat: o.heat ?? undefined, picture });
    console.log(line(t));
    for (const p of t.parts) console.log(line(p));
  }
  if (picture) console.log(await l.picture(path.resolve(ROOT, o.out)));
}));
