// The panel Rewind: the tape of one world, a look at it from above, and the button that runs it back. And for everybody who stands in such
// a world: the line at the top while the blocks run. Owner: W20.2.
import { MSG, TAPE_MAP } from '../shared/ids.js';
import { helpButton, local, many, when } from './lib.js';

const NOW = 'now';
const WAIT_MS = 90;                      // the slider rests this long before a picture is fetched
const LONG_MS = 180000;                  // a very large world may take a while
const ASK_MS = 700;                      // so often a page that missed the answer asks whether the tape still runs
const ROOM = 1.5, NEAREST = 40, MOST = 0.75;         // the map around what was built: half as much again, never fewer columns than this, and never for less than a quarter of the land
const KINDS = { start: 'How it all began', built: 'While people were building', before: 'Kept before the tape ran back', now: 'As it stands now' };

const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const few = list => names(list.length > 4 ? [...list.slice(0, 3), `${list.length - 3} others`] : list);
/** What a moment is good for: who began to build right after it says more than anything else. */
export function meaning(m) {
  const kind = KINDS[m.kind] ?? '';
  if (!m.guests?.length) return kind;
  return m.kind === 'before' ? `${kind}, and before ${few(m.guests)} began to build` : `Before ${few(m.guests)} began to build`;
}
const big = s => s[0].toUpperCase() + s.slice(1);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/** The smallest rectangle around everything that differs between two maps, in parts of the whole: { x, z, w, d }, or null. */
export function whereDifferent(map, other, nx, nz) {
  let x0 = nx, x1 = -1, z0 = nz, z1 = -1;
  for (let i = 0; i < map.length; i += 2) if (map[i] !== other[i] || (map[i] && map[i + 1] !== other[i + 1])) {
    const x = i / 2 % nx, z = i / 2 / nx | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  return x1 < 0 ? null : { x: x0 / nx, z: z0 / nz, w: (x1 - x0 + 1) / nx, d: (z1 - z0 + 1) / nz };
}

/** The part of the land that is shown, in columns: { x, z, w, d }. areas: rectangles as above, or null. It lies around all of them with some room, in the shape of the whole land; when that is nearly everything, it is everything. */
export function viewOf(areas, nx, nz) {
  const known = areas.filter(Boolean), min = key => Math.min(...known.map(a => a[key])), end = (from, size) => Math.max(...known.map(a => a[from] + a[size]));
  if (!known.length) return { x: 0, z: 0, w: nx, d: nz };
  const x0 = min('x'), z0 = min('z'), x1 = end('x', 'w'), z1 = end('z', 'd'), part = Math.max((x1 - x0) * ROOM, (z1 - z0) * ROOM, NEAREST / Math.max(nx, nz));
  if (part > MOST) return { x: 0, z: 0, w: nx, d: nz };
  const w = Math.round(nx * part), d = Math.round(nz * part), into = (middle, size, all) => Math.max(0, Math.min(all - size, Math.round(middle * all - size / 2)));
  return { x: into((x0 + x1) / 2, w, nx), z: into((z0 + z1) / 2, d, nz), w, d };
}

/** Returns { rewind(worldId) }. ops: see index.js. */
export function createRewind(ops) {
  const { app } = ops, { ui, net, store } = app, { h, icon } = ui;
  sounds(app.audio);
  announce(ops);

  // ── the world from above ────────────────────────────────────────────────
  let colours = null;
  /** Colour of a block seen from high up, by its number: r, g, b and whether it shines. */
  function palette() {
    if (colours) return colours;
    colours = new Float32Array(1024 * 4).fill(140);
    app.reg.blocks.each(b => {
      const a = rgb(b.color ?? '#8d8799'), c = rgb(b.color2 ?? b.color ?? '#8d8799'), mix = b.pattern === 'grass' ? 0 : 0.22;
      for (let i = 0; i < 3; i++) colours[b.num * 4 + i] = a[i] + (c[i] - a[i]) * mix;
      colours[b.num * 4 + 3] = b.glow > 0 ? 1 : 0;
    });
    return colours;
  }
  /** Draws columns [block, height, ...], as many as lie in the view. With `other` the places that look the same in both step back. Returns how many do not, in the whole land. */
  function paint(canvas, map, nx, nz, view, other, only) {
    if (canvas.width !== view.w || canvas.height !== view.d) { canvas.width = view.w; canvas.height = view.d; }
    const pen = canvas.getContext('2d'), image = pen.createImageData(nx, nz), out = image.data, table = palette();
    let low = Infinity, high = 0, different = 0;
    for (let i = 0; i < map.length; i += 2) if (map[i]) { if (map[i + 1] < low) low = map[i + 1]; if (map[i + 1] > high) high = map[i + 1]; }
    const span = Math.max(8, high - low);
    for (let z = 0, i = 0, p = 0; z < nz; z++) for (let x = 0; x < nx; x++, i += 2, p += 4) {
      const num = map[i], y = map[i + 1], changed = !!other && (other[i] !== num || (num && other[i + 1] !== y));
      if (changed) different++;
      if (!num) { if (changed && only) { out[p] = 255; out[p + 1] = 122; out[p + 2] = 61; out[p + 3] = 150; } continue; }
      // Light falls in from the upper left, so edges stand out; what lies higher is a little brighter.
      const left = x && map[i - 2] ? map[i - 1] : y, above = z && map[i - nx * 2] ? map[i - nx * 2 + 1] : y;
      const edge = Math.max(-0.3, Math.min(0.26, (y - left + y - above) * 0.07)), shine = table[num * 4 + 3];
      let light = 0.8 + 0.34 * (y - low) / span + edge + ((x + z) & 1 ? 0.012 : -0.012);
      if (shine) light = Math.max(light, 1.08);
      if (only && !changed) light *= 0.3;
      for (let k = 0; k < 3; k++) out[p + k] = table[num * 4 + k] * light + (shine ? 14 : 0);
      out[p + 3] = 255;
    }
    pen.clearRect(0, 0, view.w, view.d);
    pen.putImageData(image, -view.x, -view.z);
    return different;
  }

  // ── the panel ───────────────────────────────────────────────────────────
  const here = () => store.get('world');
  const mayHere = () => { const w = here(); return !!w && !w.system && (store.get('role') === 'owner' || ops.isAdmin()); };

  function mount(el, data) {
    const id = data?.world ?? here()?.id;
    let gone = false, tape = null, at = 0, list = [], timer = 0, only = false, whole = false, built = null;       // built: where the world is not as it began
    const maps = new Map();              // moment id -> Uint16Array

    const canvas = h('canvas.ops-tape-map', { role: 'img' }), me = h('i.ops-tape-me', { hidden: true, title: 'You are here' }), spot = h('i.ops-tape-spot', { hidden: true }), veil = h('div.ops-tape-veil', { hidden: true }), frame = h('div.ops-tape-frame', null, canvas, me, spot, veil);
    const day = h('span.ops-tape-day'), clock = h('b.ops-tape-clock.num'), kind = h('p.ops-tape-kind'), facts = h('div.ops-tape-facts'), who = h('p.ops-tape-who'), differs = h('p.ops-tape-differs', { role: 'status' });
    const compare = h('button.small', { 'aria-pressed': 'false', onclick: () => { only = !only; compare.setAttribute('aria-pressed', String(only)); draw(); } }, icon('scan-search', 17), 'Only what is different');
    const far = h('button.small', { 'aria-pressed': 'false', hidden: true, onclick: () => { whole = !whole; far.setAttribute('aria-pressed', String(whole)); draw(); } }, icon('maximize', 17), 'The whole land');
    const slider = h('input.ops-tape-slider', { type: 'range', min: 0, step: 1, 'aria-label': 'Moment on the tape', oninput: () => go(Number(slider.value)) }), ticks = h('div.ops-tape-ticks', { 'aria-hidden': 'true' });
    const step = (by, name, label) => h('button.square', { 'aria-label': label, title: label, onclick: () => go(at + by) }, icon(name, 19)), prev = step(-1, 'step-back', 'One moment earlier'), next = step(1, 'step-forward', 'One moment later');
    const run = h('button.primary.big', { onclick: play }, icon('rewind', 20), 'Run it back to here'), hint = h('p.ops-tape-hint');
    el.classList.add('ops-tape');
    helpButton(app, el, () => 'ops:rewind');

    const say = (sign, text, more) => el.replaceChildren(h('div.empty', null, icon(sign), h('p', null, text), more));

    async function load(want = null) {
      try { tape = await net.request(MSG.tape, { world: id }); } catch (err) { if (!gone) say('triangle-alert', err.message, h('button', { onclick: () => load() }, 'Try again')); return; }
      if (gone) return;
      if (!tape.moments.length) { say('cassette-tape', 'Nothing is on the tape yet. It starts by itself with the first block somebody places in this world.', null); return; }
      list = [...tape.moments].reverse();
      list.push({ id: NOW, kind: NOW, at: net.now(), by: tape.since.by, guests: [], cells: tape.since.cells, things: 0 });
      maps.clear();
      built = null;
      const last = list.length - 1;
      slider.max = last;
      ticks.replaceChildren(...list.map((m, i) => h('i', { class: `is-${m.kind}${m.guests?.length ? ' is-guest' : ''}`, style: { left: `${i / last * 100}%` } })));
      if (!el.contains(frame)) {
        const [nx, , nz] = tape.world.size;
        frame.style.setProperty('--shape', `${nx} / ${nz}`);
        frame.style.setProperty('--ratio', String(nx / nz));
        el.replaceChildren(
          h('div.ops-tape-view', null, h('div.ops-tape-stage', null, frame), h('div.ops-tape-side', null, h('div', null, day, clock), kind, facts, who, h('div.ops-tape-change', null, differs, compare, far))),
          h('div.ops-tape-deck', null, prev, h('div.ops-tape-track', null, slider, ticks, h('div.ops-tape-ends', { 'aria-hidden': 'true' }, h('span', null, 'the beginning'), h('span', null, 'now'))), next),
          h('div.foot.ops-tape-foot', null, hint, run));
      }
      const i = want ? list.findIndex(m => m.id === want) : -1;
      go(i < 0 ? last : i, true);
      slider.focus({ preventScroll: true });
    }

    function go(i, at_once = false) {
      at = Math.max(0, Math.min(list.length - 1, i));
      const m = list[at], now = m.kind === NOW, time = when(local(app, m.at)), cut = time.lastIndexOf(', ');
      slider.value = at;
      slider.style.setProperty('--fill', `${at / Math.max(1, list.length - 1) * 100}%`);
      slider.setAttribute('aria-valuetext', now ? 'Now' : `${time}. ${meaning(m)}`);
      prev.disabled = at === 0; next.disabled = at === list.length - 1;
      day.textContent = now ? 'Right' : big(time.slice(0, cut));
      clock.textContent = now ? 'now' : time.slice(cut + 2);
      kind.textContent = now ? (tape.recording ? 'The tape is running: somebody is building.' : KINDS.now) : meaning(m);
      const stat = (n, one, more) => h('div.stat', null, h('b', null, n.toLocaleString('en-US')), h('span', null, n === 1 ? one : more));
      facts.replaceChildren(...(now || m.kind === 'start' || !(m.cells || m.things) ? [] : [stat(m.cells, 'block changed', 'blocks changed'), stat(m.things, 'thing changed', 'things changed')]));
      who.textContent = now ? `${many(list.length - 1, 'moment')} on the tape. It goes back to ${when(local(app, list[0].at))}.` : m.by.length ? `Built by ${names(m.by)}` : m.left && (m.cells || m.things) ? 'Whoever built this has no account here any more' : '';
      run.disabled = now;
      hint.textContent = now ? `Slide back to see the world as it was.${list.some(x => x.guests.length) ? ' Red marks: right before somebody new began to build.' : ''}` : 'Everybody inside watches the blocks run back.';
      clearTimeout(timer);
      if (maps.has(m.id)) draw(); else { veil.hidden = false; timer = setTimeout(fetchMap, at_once ? 0 : WAIT_MS); }
    }

    async function mapOf(moment) {
      if (!maps.has(moment)) {
        const res = await fetch(`${TAPE_MAP}/${encodeURIComponent(id)}/${encodeURIComponent(moment)}`, { credentials: 'same-origin', cache: 'no-store' });
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'The picture of this moment did not arrive.');
        maps.set(moment, new Uint16Array(await res.arrayBuffer()));
      }
      return maps.get(moment);
    }
    async function fetchMap() {
      const { id: want } = list[at], [{ id: first }] = list;
      // The beginning only says where to look. Without it the map shows the whole land.
      try { await Promise.all([...new Set([NOW, want, first])].map(x => (x === first && x !== want ? mapOf(x).catch(() => null) : mapOf(x)))); } catch (err) {
        if (!gone && list[at]?.id === want) { veil.hidden = false; veil.replaceChildren(h('span', null, err.message)); }
        return;
      }
      if (!gone && list[at]?.id === want) draw();
    }
    function draw() {
      const m = list[at], map = maps.get(m.id), today = maps.get(NOW), [nx, , nz] = tape.world.size;
      if (!map || !today) return;
      const now = m.kind === NOW, begun = maps.get(list[0].id), changed = now ? null : whereDifferent(map, today, nx, nz);
      if (begun) built ??= whereDifferent(begun, today, nx, nz);
      const near = viewOf(only && changed ? [changed] : [built, changed], nx, nz), view = whole ? viewOf([], nx, nz) : near;
      far.hidden = near.w === nx;
      const n = paint(canvas, map, nx, nz, view, now ? null : today, only && !now), across = x => `${(x - view.x) / view.w * 100}%`, down = z => `${(z - view.z) / view.d * 100}%`;
      veil.hidden = true;
      veil.replaceChildren();
      canvas.setAttribute('aria-label', `${tape.world.name} from above, ${now ? 'now' : when(local(app, m.at))}`);
      differs.textContent = now ? '' : n ? `${many(n, 'spot looks', 'spots look')} different from above.` : 'From above it looks the same as now. Something under a roof may still be different.';
      compare.hidden = now || !n;
      const where = only ? changed : null;       // in the whole land one block is less than a dot on the glass of a phone
      spot.hidden = !where;
      if (where) Object.assign(spot.style, { left: across(where.x * nx), top: down(where.z * nz), width: `${where.w * nx / view.w * 100}%`, height: `${where.d * nz / view.d * 100}%` });
      const { x, z, yaw } = app.player, inside = here()?.id === tape.world.id && x >= view.x && x <= view.x + view.w && z >= view.z && z <= view.z + view.d;
      me.hidden = !inside;
      if (inside) { me.style.left = across(x); me.style.top = down(z); me.style.setProperty('--turn', `${-yaw}rad`); }
    }

    async function play() {
      const m = list[at], time = when(local(app, m.at)), later = list.slice(at + 1), cells = later.reduce((n, x) => n + x.cells, 0), by = [...new Set(later.flatMap(x => x.by))], { name } = tape.world;
      const there = m.kind === 'start' ? 'the beginning' : m.guests.length ? `${time}, before ${few(m.guests)} began to build` : time;
      const lost = cells ? `About ${many(cells, 'block change')}${by.length ? ` by ${names(by)}` : ''} will be undone, and things stand where they stood.` : 'Blocks and things go back to where they stood.';
      if (!await ui.confirm(`Run ${name} back to ${there}?\n${lost}\nHow it is now goes on the tape first, so you can run it forward again.`, { yes: 'Run it back', no: 'Not now' }) || gone) return;
      const inside = here()?.id === id, known = tape;
      app.audio.play('tape:click');
      if (inside) ui.closeAll(); else { run.disabled = true; hint.textContent = 'The tape is running.'; }
      try {
        const done = await net.request(MSG.rewind, { world: id, moment: m.id }, { timeout: LONG_MS }).catch(err => { if (!err.offline) throw err; return askAgain(m, known); });
        const moved = [done.cells && many(done.cells, 'block'), done.things && many(done.things, 'thing')].filter(Boolean);
        const said = `${name} stands as it did ${m.kind === 'start' ? 'in the beginning' : time}. `;
        if (done.unsaved) ui.toast(`${said}But the server cannot save it yet and keeps trying. Leave it running until it can.`, { kind: 'warn', icon: 'triangle-alert', ms: 12000 });
        else ui.toast(`${said}${moved.length ? `${moved.join(' and ')} ran back.` : 'Nothing had to move.'}`, { kind: 'good', icon: 'rewind', ms: 7000 });
      } catch (err) { ui.toast(err.message, { kind: 'bad', icon: 'triangle-alert' }); }
      if (!gone && !inside) load(m.id);
    }

    /** The connection broke before the answer came. The tape runs on without us, so we ask how it went as soon as we are back. */
    async function askAgain(m, known) {
      ui.toast('The connection broke, but the tape runs on without you. You will hear how it went.', { kind: 'warn', icon: 'cassette-tape', ms: 7000 });
      let now = null;
      while (!now) {
        await new Promise(done => { const off = app.bus.on('net:back', () => { off(); done(); }); });
        try {
          while ((now = await net.request(MSG.tape, { world: id })).run?.state === 'running') await new Promise(done => setTimeout(done, ASK_MS));
        } catch (err) { if (!err.offline) throw err; now = null; }
      }
      const { run } = now, [newest] = now.moments;
      if (run && run.moment === m.id && run.at !== known.run?.at) { if (run.state === 'done') return run; throw new Error(run.why || 'The tape stopped halfway. Run it back once more.'); }
      // The server knows of no run: it was started anew meanwhile, or never heard the question.
      throw new Error(newest?.kind === 'before' && !known.moments.some(x => x.id === newest.id) ? 'The server stopped while the tape ran, perhaps halfway. Run it back once more.' : 'The tape did not run. Try again.');
    }

    say('cassette-tape', 'Winding the tape.', null);
    if (id) load(); else say('cassette-tape', 'Go into a world of your own first.', null);
    return () => { gone = true; clearTimeout(timer); maps.clear(); };
  }

  const panel = ui.panel({ id: 'ops.rewind', title: 'Rewind', icon: 'cassette-tape', size: 'lg', menu: { label: 'Rewind this world', order: 40, group: 'create' }, when: mayHere, mount });
  return { /** Opens the tape of a world: whoever manages it may look, also from elsewhere. */ rewind(worldId) { panel.open({ world: worldId ?? here()?.id }); } };
}

// ── while the tape runs ───────────────────────────────────────────────────
function announce({ app }) {
  const { ui, net } = app, { h } = ui;
  let part = null, timer = 0, loop = null;

  function end(stopped) {
    if (!part) return;
    clearInterval(timer);
    part.remove();
    loop?.stop(120);
    part = loop = null;
    if (stopped) app.audio.play('ops:tape-stop');
  }
  net.on(MSG.rewinding, d => {
    if (!d.on) { end(true); return; }
    end(false);
    const from = performance.now(), ms = Math.max(400, d.ms), bar = h('i');
    part = ui.hud({ id: 'ops.rewinding', slot: 'top', order: -80, mount(el) {
      el.append(h('div.ops-rewinding', { role: 'status' }, h('span.ops-rewinding-reels', { 'aria-hidden': 'true' }, h('i'), h('i')),
        h('div', null, h('b', null, `${d.by} runs the tape back`), h('small', null, `To how it was ${when(local(app, d.at))}. Building waits for a moment.`), h('div.meter', null, bar))));
    } });
    timer = setInterval(() => {
      const gone = performance.now() - from;
      bar.style.width = `${Math.min(97, gone / ms * 100)}%`;
      if (gone > ms * 4 + 30000) end(false);                 // the server went away without a word
    }, 100);
    loop = app.audio.loop('ops:tape-run', { volume: 1 });
  });
  app.bus.on('world:leave', () => end(false));
  app.bus.on('net:lost', () => end(false));
}

/** Tape that runs backwards past the head: a chattering whistle over the flutter of the reels. */
function sounds(audio) {
  function noise(ctx, out, at, { f, q = 1, gain, a = 0.004, d, t = 0 }) {
    const n = Math.ceil(ctx.sampleRate * (a + d + 0.02)), buffer = ctx.createBuffer(1, n, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buffer; band.type = 'bandpass'; band.frequency.value = f; band.Q.value = q;
    g.gain.setValueAtTime(0.0001, at + t); g.gain.linearRampToValueAtTime(gain, at + t + a); g.gain.exponentialRampToValueAtTime(0.0005, at + t + a + d);
    src.connect(band).connect(g).connect(out); src.start(at + t); src.stop(at + t + a + d + 0.02);
  }
  function tone(ctx, out, at, { f, to = f, gain, a = 0.004, d, t = 0, type = 'triangle' }) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at + t); o.frequency.exponentialRampToValueAtTime(to, at + t + a + d);
    g.gain.setValueAtTime(0.0001, at + t); g.gain.linearRampToValueAtTime(gain, at + t + a); g.gain.exponentialRampToValueAtTime(0.0005, at + t + a + d);
    o.connect(g).connect(out); o.start(at + t); o.stop(at + t + a + d + 0.02);
  }
  audio.define('ops:tape-run', { bus: 'sfx', volume: 0.32, seconds: 2, loop: true, make(ctx, out, at) {
    for (let i = 0; i < 32; i++) {
      const t = i / 16;
      noise(ctx, out, at, { f: 1500 + (i % 4) * 260, q: 3, gain: 0.3, a: 0.002, d: 0.045, t });
      if (i % 3 !== 2) tone(ctx, out, at, { f: 700 + (i * 7 % 11) * 130, to: 1100 + (i * 5 % 9) * 190, gain: 0.07, a: 0.01, d: 0.045, t });
    }
    return null;
  } });
  audio.define('ops:tape-stop', { bus: 'sfx', volume: 0.5, seconds: 0.7, make(ctx, out, at) {
    tone(ctx, out, at, { f: 1300, to: 120, gain: 0.22, a: 0.005, d: 0.26 });
    noise(ctx, out, at, { f: 900, q: 0.8, gain: 0.8, a: 0.001, d: 0.05, t: 0.27 });
    tone(ctx, out, at, { f: 150, to: 70, gain: 0.5, a: 0.001, d: 0.1, t: 0.27, type: 'sine' });
    return null;
  } });
}
