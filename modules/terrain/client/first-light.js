// First Light in the browser: the sparks around the hands, the key that sets one down, the bulbs at the edge of the screen, the notes of
// the lamps and the great moment. What really happens is decided on the server; everything here follows the blocks and the state of the room.
import { FIRST_LIGHT, MSG, STATE, TEMPLATE } from '../shared/ids.js';
import { CLOCK, GLINT, HELD, HOLD, LAMPS, NUM, SIDES, SPARKS, STREETS } from '../shared/first-light.js';

const KEY = 'terrain.spark', CARRY = 'terrain:carried:';
const WARM = '#ffcf80', MOST = 96;       // sparks drawn at once: 32 people with full hands
const STEPS = [0, 2, 4, 7, 9];           // five notes that never quarrel, whichever lamps wake together
const GLOW = [[0, 0, 0], [6, 4, 2], [7, 5, 2], [8, 6, 3]];      // light around somebody with that many sparks
const NEAR = 3, SEEN = 45;               // how many other people light up the ground around them, and up to which distance

const pitch = n => 2 ** ((STEPS[n % 5] + 12 * Math.floor(n / 5)) / 12);
const list = names => (names.length < 3 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`);
const keyOf = (x, y, z) => `${x},${y},${z}`;

// ── sounds ────────────────────────────────────────────────────────────────
function sounds(audio) {
  /** One struck tone: partials as [ratio, loudness, seconds]. */
  const strike = (ctx, out, at, hz, parts, attack = 0.004, type = 'sine') => {
    for (const [ratio, loud, long] of parts) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = type; osc.frequency.value = hz * ratio;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loud, at + attack);
      gain.gain.exponentialRampToValueAtTime(0.0002, at + long);
      osc.connect(gain).connect(out);
      osc.start(at); osc.stop(at + long + 0.05);
    }
  };
  const glide = (ctx, out, at, from, to, loud, long, type = 'triangle') => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at); osc.frequency.exponentialRampToValueAtTime(to, at + long * 0.8);
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(loud, at + 0.02); gain.gain.exponentialRampToValueAtTime(0.0002, at + long);
    osc.connect(gain).connect(out); osc.start(at); osc.stop(at + long + 0.05);
  };
  const GLASS = [[1, 0.34, 1.6], [2.76, 0.1, 0.7], [5.4, 0.045, 0.3]], BELL = [[0.5, 0.2, 5], [1, 0.3, 4], [1.19, 0.16, 3], [1.5, 0.1, 2.4], [2, 0.14, 2], [2.74, 0.06, 1.2]];
  const define = (name, d, make) => audio.define(`terrain:${name}`, { bus: 'sfx', near: 6, far: 70, jitter: 0, ...d, make });
  define('spark-set', { volume: 0.55, seconds: 0.9, caption: 'A spark crackles' }, (ctx, out, at) => { glide(ctx, out, at, 420, 1250, 0.16, 0.32); strike(ctx, out, at + 0.16, 1175, [[1, 0.22, 0.7], [2.01, 0.07, 0.4]]); });
  define('spark-home', { volume: 0.4, seconds: 0.7 }, (ctx, out, at) => { glide(ctx, out, at, 1250, 520, 0.12, 0.3); strike(ctx, out, at + 0.2, 587, [[1, 0.18, 0.45]]); });
  define('spark-none', { volume: 0.35, seconds: 0.3 }, (ctx, out, at) => strike(ctx, out, at, 196, [[1, 0.25, 0.16], [1.5, 0.08, 0.1]]));
  define('lamp', { volume: 0.6, seconds: 1.8, near: 10, far: 90 }, (ctx, out, at) => { strike(ctx, out, at, 293.66, GLASS); strike(ctx, out, at, 146.83, [[1, 0.12, 1.1]], 0.05, 'triangle'); });
  define('lamp-off', { volume: 0.4, seconds: 0.8 }, (ctx, out, at) => glide(ctx, out, at, 330, 110, 0.16, 0.7));
  define('tick', { volume: 0.7, seconds: 1.3, near: 14, far: 200, caption: 'Something ticks in the dark' }, (ctx, out, at) => { for (const [t, hz] of [[0, 1760], [0.4, 1568], [0.8, 1760]]) strike(ctx, out, at + t, hz, [[1, 0.2, 0.22], [3.1, 0.06, 0.06]], 0.002); });
  define('street', { volume: 0.55, seconds: 3.4, bus: 'sfx', caption: 'A street wakes up' }, (ctx, out, at) => [0, 4, 7, 12, 16].forEach((n, i) => strike(ctx, out, at + i * 0.09, 293.66 * 2 ** (n / 12), [[1, 0.15, 2.8], [2, 0.05, 1.5]], 0.02)));
  define('bell', { volume: 0.85, seconds: 5.4, near: 30, far: 260, priority: 3, caption: 'The great clock strikes' }, (ctx, out, at) => strike(ctx, out, at, 146.83, BELL, 0.006));
}

// ── things made of iron ───────────────────────────────────────────────────
function models(app) {
  const IRON = '#262834', DEEP = '#181a24', BRASS = '#a57b3f', ENAMEL = '#1d3560';
  app.props.model('terrain:lamp-post', {
    build(kit, data) {
      const iron = kit.mat({ color: IRON, rough: 0.38, metal: 0.5 }), brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.8 }), dark = kit.mat({ color: DEEP, rough: 0.5, metal: 0.4 });
      const up = data?.up ?? 4, g = kit.group();                      // the block of light fills the metre from `up` to `up + 1`
      g.add(kit.lathe([[0, 0], [0.26, 0], [0.26, 0.1], [0.18, 0.17], [0.14, 0.62], [0.18, 0.68], [0.1, 0.8], [0.075, 1]], iron));
      g.add(kit.cyl(0.055, 0.075, up - 1.12, iron, [0, 1 + (up - 1.12) / 2, 0], 8));
      g.add(kit.cyl(0.1, 0.1, 0.07, brass, [0, up - 0.75, 0], 10));
      for (const s of [-1, 1]) g.add(kit.tube([[0, up - 0.7, 0], [0.22 * s, up - 0.62, 0], [0.36 * s, up - 0.38, 0], [0.3 * s, up - 0.08, 0]], 0.022, iron));
      g.add(kit.cyl(0.33, 0.12, 0.13, dark, [0, up - 0.06, 0], 8));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; g.add(kit.box(0.035, 1, 0.035, iron, [Math.cos(a) * 0.4, up + 0.5, Math.sin(a) * 0.4])); }
      g.add(kit.cyl(0.08, 0.47, 0.32, dark, [0, up + 1.14, 0], 8), kit.cyl(0.5, 0.5, 0.05, iron, [0, up + 0.985, 0], 8), kit.ball(0.07, brass, [0, up + 1.36, 0]));
      return kit.join(g);
    },
  });
  app.props.model('terrain:street-sign', {
    build(kit, data) {
      const iron = kit.mat({ color: IRON, rough: 0.4, metal: 0.5 }), rim = kit.mat({ color: '#e8dfcf', rough: 0.45 }), plate = kit.mat({ color: ENAMEL, rough: 0.25 }), g = kit.group();
      g.add(kit.lathe([[0, 0], [0.2, 0], [0.2, 0.07], [0.09, 0.16], [0.055, 0.4]], iron), kit.cyl(0.05, 0.05, 1.8, iron, [0, 1.28, 0], 8), kit.ball(0.07, iron, [0, 2.79, 0]));
      g.add(kit.box(2.5, 0.56, 0.05, rim, [0, 2.45, 0], { bevel: 0.02 }), kit.box(2.42, 0.48, 0.065, plate, [0, 2.45, 0], { bevel: 0.02 }));
      for (const back of [false, true]) {
        const text = kit.sign(data?.text || 'NO NAME', { color: '#f5ecdd', size: 0.3, glow: 0.04 }), [w] = text.userData.size, k = Math.min(1, 2.2 / w);
        text.scale.setScalar(k);
        text.position.set(0, 2.45, back ? -0.036 : 0.036);
        if (back) text.rotation.y = Math.PI;
        g.add(text);
      }
      return kit.join(g);
    },
  });
}

// ── the world itself ──────────────────────────────────────────────────────
export function createFirstLight(app) {
  const { h } = app.ui, { THREE } = app.engine;
  const calm = () => app.ui.root?.classList.contains('calm') ?? false;
  const shell = () => app.tryUse('shell');
  const signs = new Map();                           // marks of the shell: id -> how to take them away
  let here = false, sparks = 0, mine = [], own = { world: '', at: [] }, busy = false, offs = [], hud = null, held = null, view = null, scene = 0, asked = false, told = '';
  const lit = new Map();                             // whose steps carry light: user id -> cell

  sounds(app.audio);
  models(app);

  // ── where a spark would go ──────────────────────────────────────────────
  const free = (x, y, z) => {
    const { world } = app.voxels, e = app.player.eye();
    return world.inside(x, y, z) && world.get(x, y, z) === 0 && Math.hypot(x + 0.5 - e[0], y + 0.5 - e[1], z + 0.5 - e[2]) <= FIRST_LIGHT.reach
      && SIDES.some(([i, j, k]) => world.solid(x + i, y + j, z + k));
  };
  /** The free cell somebody points at; without one the ground ahead, and at last the ground at the own feet. */
  function aim() {
    const { world } = app.voxels, eye = app.player.eye(), look = app.player.look();
    if (!world) return null;
    const hit = app.physics.ray(eye, look, FIRST_LIGHT.reach, { props: false });
    if (hit?.kind === 'block') {
      const [x, y, z] = hit.block, [a, b, c] = hit.normal.map(Math.round);
      if (free(x + a, y + b, z + c)) return [x + a, y + b, z + c];
      if (free(x, y + 1, z)) return [x, y + 1, z];
    }
    const flat = Math.hypot(look[0], look[2]) || 1;
    for (const far of [hit ? Math.min(hit.t, 5) : 5, 3.5, 2.2, 1.2, 0]) {
      const x = Math.floor(eye[0] + look[0] / flat * far), z = Math.floor(eye[2] + look[2] / flat * far);
      for (let y = Math.floor(eye[1]); y > eye[1] - 6; y--) { if (world.solid(x, y, z)) break; if (world.solid(x, y - 1, z) && free(x, y, z)) return [x, y, z]; }
    }
    return null;
  }

  const hand = () => { const e = app.player.eye(), l = app.player.look(); return [e[0] + l[0] * 0.5 - l[2] * 0.3, e[1] - 0.4, e[2] + l[2] * 0.5 + l[0] * 0.3]; };
  const wrong = err => { app.audio.play('terrain:spark-none'); app.ui.toast(err.message, { kind: 'warn' }); };
  async function ask(type, data) {
    if (busy) return null;
    busy = true;
    try { return await app.net.request(type, data); } catch (err) { wrong(err); return null; } finally { busy = false; }
  }

  async function set() {
    if (app.store.get('state')?.[STATE.dawn]) { app.ui.toast('Everything is awake. Keep your sparks.'); return; }
    if (sparks < 1) { if (mine.length) await take(mine[0]); else wrong(new Error('Your sparks are on their way back.')); return; }
    const at = aim();
    if (!at) { wrong(new Error('No place for a spark here. Point at the ground or a wall.')); return; }
    const [x, y, z] = at, answer = await ask(MSG.set, { x, y, z });
    if (!answer) return;
    if (!calm()) app.fx.beam(hand(), [x + 0.5, y + 0.5, z + 0.5], { color: WARM, ms: 260, width: 0.05 });
    keep(x, y, z);
    have(answer.sparks);
    if (!answer.wakes) app.ui.toast(`No sleeping lamp within ${FIRST_LIGHT.catch} metres. The spark stays here until you take it back.`);
  }
  async function take({ x, y, z }) { const answer = await ask(MSG.take, { x, y, z }); if (answer) have(answer.sparks); }
  const mineAt = (x, y, z) => mine.findIndex(s => s.x === x && s.y === y && s.z === z);
  function keep(x, y, z) {
    if (mineAt(x, y, z) >= 0) return;
    mine.push({ x, y, z, off: app.interact.add({ id: `terrain:spark:${keyOf(x, y, z)}`, at: [x + 0.5, y + 0.6, z + 0.5], range: 2.6, label: 'Take the spark back', run: () => take({ x, y, z }) }) });
  }
  /** Which sparks are mine is known to the server, so they are still mine after the page was loaded anew. */
  function claim() {
    const { at } = own, is = s => { for (let i = 0; i < at.length; i += 3) if (at[i] === s.x && at[i + 1] === s.y && at[i + 2] === s.z) return true; return false; };
    for (const s of mine.filter(s => !is(s))) gone(s.x, s.y, s.z);
    for (let i = 0; i < at.length; i += 3) keep(at[i], at[i + 1], at[i + 2]);
  }
  function gone(x, y, z) {
    const i = mineAt(x, y, z);
    if (i >= 0) mine.splice(i, 1)[0].off();
  }

  app.input.action(KEY, { label: 'Set a spark', group: 'First Light', keys: ['KeyQ'], pad: 'RT', touch: { label: 'Spark', order: 2 }, when: () => here && app.store.get('mode') === 'play' }, { down: set });

  // ── the bulbs at the edge of the screen ─────────────────────────────────
  function mount(el) {
    const bulbs = [0, 1, 2].map(() => h('i.terrain-light-bulb')), key = h('kbd'), verb = h('span');
    const pips = STREETS.map((s, i) => h('i.terrain-light-pip', { title: s.name, 'data-street': i })), line = h('div.terrain-light-line'), row = h('div.terrain-light-streets', { role: 'img' }, pips);
    const button = h('button.terrain-light-hand', { onclick: e => { e.currentTarget.blur(); set(); }, tabindex: '-1' }, h('span.terrain-light-bulbs', { 'aria-hidden': 'true' }, bulbs), h('span.terrain-light-verb', null, key, verb));
    el.append(h('div.terrain-light', null, button, row, line));
    view = { bulbs, key, verb, pips, line, row, button, last: '' };
    draw();
    return () => { view = null; };
  }
  function draw() {
    if (!view) return;
    const state = app.store.get('state') ?? {}, names = state[STATE.streets] ?? [], lamps = state[LAMPS] ?? [], dawn = !!state[STATE.dawn];
    view.bulbs.forEach((b, i) => b.classList.toggle('is-lit', i < sparks));
    view.key.textContent = app.input.glyph(KEY) || 'Q';
    view.key.hidden = dawn || app.input.device === 'touch';                    // a finger has its own round button, or taps this card
    view.verb.textContent = dawn ? 'All awake' : sparks > 0 ? 'Set a spark' : 'Take one back';
    view.button.setAttribute('aria-label', `${view.verb.textContent}. ${sparks} of ${FIRST_LIGHT.sparks} sparks in your hand`);
    view.pips.forEach((p, i) => {
      const [n, all] = lamps[i] ?? [0, 1], awake = names.includes(STREETS[i].name);
      p.classList.toggle('is-lit', awake);
      p.classList.toggle('is-going', n > 0 && !awake);
      p.style.setProperty('--part', String(n / all));
    });
    view.row.setAttribute('aria-label', `${names.length} of ${STREETS.length} streets are awake`);
    const part = view.last === '' ? -1 : view.last, [n, all] = lamps[part] ?? [0, 0];
    view.line.textContent = dawn ? 'The city is awake' : part >= 0 && n < all ? `${STREETS[part].name}  ${n} of ${all}` : `${names.length} of ${STREETS.length} streets awake`;
  }
  function have(n) { if (n > sparks && here) app.audio.play('terrain:spark-home'); sparks = n; draw(); }

  // ── what to do next ─────────────────────────────────────────────────────
  /** The nearest name plate of a street that still sleeps. Plates stand in the open, so this gives nothing away. */
  function guide() {
    const state = app.store.get('state') ?? {}, names = state[STATE.streets] ?? [], line = shell()?.objective;
    if (!line) return;
    const lamps = state[LAMPS] ?? [], asleep = STREETS.some((_, s) => lamps[s]?.[0] === 0);      // first where nobody has been yet
    let best = null, least = Infinity;
    if (!state[STATE.dawn]) for (const p of app.props.all('terrain:street-sign')) {
      const s = STREETS.findIndex(q => q.name.toUpperCase() === p.data?.text);
      if (s < 0 || names.includes(STREETS[s].name) || (asleep && lamps[s]?.[0] > 0)) continue;
      const d = (p.x - app.player.x) ** 2 + (p.z - app.player.z) ** 2 + (p.y - app.player.y) ** 2;
      if (d < least) { least = d; best = { at: [p.x, p.y + 3.3, p.z], label: STREETS[s].name }; }
    }
    const begun = lamps.some(([n]) => n > 0);
    // Said only when it is news: the line on the screen makes itself noticed every time.
    const news = state[STATE.dawn] ? '' : `${begun} ${names.length} ${best?.label}`;
    if (news === told) return;
    told = news;
    if (!news) { line(null, { id: 'terrain' }); return; }
    line(begun ? 'Wake the streets' : 'Set a spark beside a sleeping lamp', { id: 'terrain', priority: 12, ...(begun && best ? best : {}), keys: begun ? [] : [KEY], step: [names.length + 1, STREETS.length] });
  }

  // ── light that walks along ──────────────────────────────────────────────
  function makeSparks() {
    held = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 2), app.engine.material({ color: WARM, glow: '#ffc266', glowPower: 2.4 }), MOST);
    held.count = 0; held.frustumCulled = false; held.castShadow = false;
    app.engine.scene.add(held);
  }
  const m = new THREE.Matrix4();
  let since = 0;
  function put(n, x, y, z, r) { if (n < MOST) held.setMatrixAt(n, m.makeScale(r, r * 1.25, r).setPosition(x, y, z)); return Math.min(MOST, n + 1); }
  function frame(dt, t) {
    if (!held) return;
    let n = 0;
    const slow = calm() ? 0.25 : 1, people = app.players.all();
    for (let j = 0; j < people.length; j++) {
      const p = people[j], count = p.me ? sparks : p.extra?.[HELD] ?? 0;
      if (count < 1 || p.distance > 90) continue;
      for (let i = 0; i < count; i++) {
        const a = t * 1.1 * slow + i * 2.094 + p.netId, r = 0.62 + Math.sin(t * 1.7 * slow + i) * 0.06;
        n = put(n, p.x + Math.cos(a) * r, p.y + 1.05 + Math.sin(t * 2 * slow + i * 2) * 0.16, p.z + Math.sin(a) * r, 0.05);
      }
    }
    const set = app.store.get('state')?.[SPARKS];
    if (set) for (let i = 0; i < set.length; i += 3) n = put(n, set[i] + 0.5, set[i + 1] + 0.42 + Math.sin(t * 2.4 * slow + i) * 0.07, set[i + 2] + 0.5, 0.1 + Math.sin(t * 5 * slow + i) * 0.008);
    held.count = n;
    held.instanceMatrix.needsUpdate = true;
    if ((since += dt) < 0.12) return;                // the light itself moves from block to block: eight looks a second are plenty
    since = 0;
    let others = 0;
    for (let j = 0; j < people.length; j++) {
      const p = people[j], count = Math.min(3, p.me ? sparks : p.extra?.[HELD] ?? 0), on = count > 0 && (p.me || (p.distance < SEEN && others++ < NEAR));
      if (!on) { if (lit.delete(p.id)) app.voxels.emitter(CARRY + p.id, null); continue; }
      app.voxels.emitter(CARRY + p.id, [p.x, p.y + 1.1, p.z], GLOW[count], { wave: false });
      lit.set(p.id, count);
    }
  }
  function dim(id) { if (lit.delete(id)) app.voxels.emitter(CARRY + id, null); }

  // ── what the blocks tell ────────────────────────────────────────────────
  function onEdit({ cells }) {
    if (!here) return;
    let off = false, faces = 0, face = null;
    for (let i = 0; i < cells.length; i += 4) {
      const n = cells[i + 3] & 1023, x = cells[i], y = cells[i + 1], z = cells[i + 2];
      if (n === 0) { gone(x, y, z); continue; }
      const at = [x + 0.5, y + 0.5, z + 0.5];
      if (n >= NUM.awake && n < NUM.spark) {
        const s = n - NUM.awake, [k, all] = app.store.get('state')?.[LAMPS]?.[s] ?? [0, 12];
        if (cells.length > 4 * 400 || app.store.get('state')?.[STATE.dawn]) continue;      // the square at the finale has its own sound
        app.audio.play('terrain:lamp', { at, rate: pitch(Math.min(11, Math.floor(k * Math.min(1, 11 / Math.max(1, all - 1))))) });
        app.fx.burst('glow-motes', at, { color: STREETS[s].color, count: 10 });
        if (view) view.last = s;
      } else if (n === NUM.spark) { app.audio.play('terrain:spark-set', { at }); app.fx.burst('sparks', at, { color: WARM, count: 8, scale: 0.5 }); }
      else if (n === NUM.asleep) off = true;
      else if (n === NUM.dialAwake) { faces++; face = at; }
    }
    if (off) app.audio.play('terrain:lamp-off');
    if (faces >= 8 && face) app.fx.burst('glow-motes', face, { color: '#ffe9c2', count: 24, scale: 2 });
  }

  // ── the great moment ────────────────────────────────────────────────────
  async function finale({ names }) {
    const round = ++scene, by = names?.length ? `Woken by ${list(names)}` : 'Every street is awake';
    const wait = ms => new Promise(done => setTimeout(done, ms)), still = () => here && scene === round;
    [1400, 3000, 4600].forEach((ms, i) => setTimeout(() => { if (still()) app.audio.play('terrain:bell', { rate: [1, 1.125, 1.5][i] }); }, ms));
    await wait(1300);
    if (!still()) return;
    const mark = app.store.get('world')?.marks?.clock?.[0];
    if (mark && !calm() && !app.ui.anyOpen() && app.store.get('mode') === 'play') {
      const x = mark.x, y = mark.y, z = mark.z - 9.4, { root } = app.ui;
      root.classList.add('cinema');
      try {
        await app.camera.path([
          { at: [x + 17, y + 5, z + 31], look: [x, y + 14, z], t: 0 }, { at: [x + 30, y + 20, z + 34], look: [x, y + 32, z], t: 3600 },
          { at: [x + 26, y + 44, z + 58], look: [x, y + 36, z], t: 6800 }, { at: [x - 8, y + 62, z + 92], look: [x, y + 18, z], t: 10500 },
        ]);
      } finally { root.classList.remove('cinema'); }
    } else await wait(4200);
    if (!still()) return;
    if (shell()?.big) shell().big('FIRST LIGHT', by, { tone: 'bulb', ms: 5000 }); else app.ui.banner('FIRST LIGHT', { sub: by, tone: 'bulb', ms: 5000 });
    app.audio.play('terrain:street');
    await wait(9000);
    if (still()) shell()?.hint?.('terrain.sleep', 'Walk around as long as you like. At the great clock you can let the city sleep, for whoever comes next.', { ms: 9000 });
  }

  async function sleep() {
    if (asked) return;
    asked = true;
    try { if (await app.ui.confirm('Let the whole city fall asleep?\nIt goes dark for everybody who is here, and can be woken again.', { yes: 'Let it sleep', no: 'Not yet' })) await ask(MSG.sleep, {}); } finally { asked = false; }
  }

  // ── coming and going ────────────────────────────────────────────────────
  function enter({ world }) {
    leave();
    if (world.template !== TEMPLATE.firstLight && world.slug !== FIRST_LIGHT.slug) return;
    here = true;
    sparks = app.players.all().find(p => p.me)?.extra?.[HELD] ?? FIRST_LIGHT.sparks;
    makeSparks();
    if (own.world === world.id) claim();
    hud.show(true);
    const mark = world.marks?.clock?.[0];
    if (mark) {
      const cx = mark.x, cz = mark.z - 9.4;
      for (const [i, [a, b]] of [[0, 9.6], [0, -9.6], [9.6, 0], [-9.6, 0]].entries()) {
        offs.push(app.interact.add({
          id: `terrain:clock:${i}`, at: [cx + a, mark.y + 1.4, cz + b], range: 4, label: 'Let the city sleep', run: sleep,
          enabled: () => { const at = app.store.get('state')?.[STATE.dawn]; return !!at && app.net.now() - at > CLOCK.wait; },
        }));
      }
    }
    offs.push(app.engine.onUpdate(frame));
    const timer = setInterval(guide, 1000);
    offs.push(() => clearInterval(timer));
    guide(); draw();
  }

  function leave() {
    if (!here) return;
    here = false; scene++; told = '';
    for (const id of [...signs.keys()]) mark(id, null);
    for (const off of offs.splice(0)) off();
    for (const s of mine.splice(0)) s.off();
    for (const id of [...lit.keys()]) dim(id);
    if (held) { app.engine.scene.remove(held); held.dispose(); held.geometry.dispose(); held = null; }
    if (view) view.last = '';
    hud.show(false);
  }

  /** A sign in the world; without a place it goes away. */
  function mark(id, at, label) {
    signs.get(id)?.();
    signs.delete(id);
    const off = at && shell()?.marker?.({ id: `terrain:${id}`, at, label });
    if (off) signs.set(id, off);
  }

  return {
    start() {
      hud = app.ui.hud({ id: 'terrain.light', slot: 'top-right', order: 10, mount });
      hud.show(false);
      app.voxels.onEdit(onEdit);
      app.bus.on('world:enter', enter);
      app.bus.on('world:leave', leave);
      app.bus.on('player:leave', ({ player }) => dim(player.id));
      app.bus.on('state', ({ key, value }) => {
        if (!here) return;
        if (key === LAMPS || key === STATE.streets || key === STATE.dawn) draw();
        if (key === STATE.dawn && !value) { scene++; if (view) view.last = ''; for (const id of [...signs.keys()]) mark(id, null); guide(); draw(); }
      });
      app.net.on(MSG.mine, d => {
        own = { world: app.store.get('world')?.id ?? '', at: d.own ?? [] };
        if (here) { claim(); have(d.sparks); } else sparks = d.sparks;
      });
      app.net.on(MSG.woke, d => {
        if (!here) return;
        mark(`gap:${d.street}`, null);
        if (view) view.last = '';
        app.audio.play('terrain:street');
        app.fx.burst('sparks', [d.x + 0.5, d.y + 1, d.z + 0.5], { color: STREETS[d.street].color, count: 26 });
        if (d.awake < STREETS.length) app.ui.banner(d.name, { sub: `Woken by ${d.by}. ${d.awake} of ${STREETS.length} streets.`, tone: 'bulb' });
        guide();
      });
      app.net.on(HOLD, d => {
        if (!here) return;
        mark(`gap:${d.street}`, [d.x + 0.5, d.y + 2, d.z + 0.5], `${STREETS[d.street].name} goes on`);
        shell()?.hint?.('terrain.gap', 'The light cannot jump that far. Carry another spark to the lamps beyond the gap.');
      });
      app.net.on(GLINT, d => {
        if (!here) return;
        const at = [d.x + 0.5, d.y + 0.5, d.z + 0.5];
        app.audio.play('terrain:tick', { at });
        app.fx.burst('sparks', at, { color: WARM, count: 20 });
        mark('glint', [at[0], at[1] + 1.4, at[2]], 'A sleeping lamp');
        setTimeout(() => mark('glint', null), 12000);
      });
      app.net.on(MSG.dawn, d => { if (here) finale(d).catch(err => app.log.error('the finale of First Light:', err)); });
    },
  };
}
