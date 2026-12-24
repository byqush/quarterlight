// The suitcase band: a machine in an open suitcase that plays for whoever stands around it. Bellows, pipes, bells, a drum, cymbals and a horn, driven
// by a spring. Everything that moves is moved by the very tooth of the score that sounds in that moment (tunes.js), read from the server clock.
import { PROP } from '../../shared/ids.js';
import { TUNES } from '../../shared/defs/make.js';
import { EPOCH } from '../../shared/beat.js';
import { lightOf, moves, pointOf } from '../lib.js';
import { Runner } from './player.js';
import { score } from './tunes.js';

const REACH = 32;                                    // metres to which it carries
const LOWER = 13;                                    // metres from which the music of the city steps back for it
const TOLD = 16;                                     // metres within which the title is read out
const SEEN = 45;                                     // further away nothing moves
const PIPES = 7, BELLS = 8;

const LEATHER = '#8a3f2c', DARK = '#3a1a16', BRASS = '#c9964a', LINING = '#1d5d5c', IVORY = '#efe5d3', INK = '#1b1f36', EMBER = '#ff7a3d', ROSE = '#c93a5c';
const BAR_COLORS = ['#ff7a3d', '#ffb652', '#ffd27a', '#7fdc92', '#38d6c4', '#6aa8ff', '#9a8cff', '#ff4f7b'];

// ── the machine ─────────────────────────────────────────────────────────────
/** Large round parts, smoother than kit.lathe makes them. */
const turned = (kit, profile, mat, seg = 36) => new kit.THREE.Mesh(new kit.THREE.LatheGeometry(profile.map(([x, y]) => new kit.THREE.Vector2(x, y)), seg), mat);
/** Flat star with five points, facing +Z. */
function star(kit, r, mat) {
  const shape = new kit.THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? r * 0.45 : r; shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); }
  return new kit.THREE.Mesh(new kit.THREE.ShapeGeometry(shape), mat);
}
function still(kit, title) {
  const m = (color, rough = 0.5, metal = 0) => kit.mat({ color, rough, metal }), leather = m(LEATHER, 0.67), dark = m(DARK, 0.67), brass = m(BRASS, 0.34, 0.75), ink = m(INK), ivory = m(IVORY), lining = m(LINING, 0.83);
  const out = kit.group();
  // a folding stand: two pairs of crossed legs with feet of rubber
  for (const s of [-1, 1]) {
    const x = s * 0.5;
    out.add(kit.tube([[x, 0.05, 0.36], [x, 0.7, -0.26]], 0.026, ink), kit.tube([[x + s * 0.045, 0.05, -0.36], [x + s * 0.045, 0.7, 0.26]], 0.026, ink));
    for (const z of [-0.36, 0.36]) out.add(kit.cyl(0.04, 0.05, 0.07, dark, [x + (z < 0 ? s * 0.045 : 0), 0.035, z], 10));
  }
  for (const z of [-0.33, 0.33]) out.add(kit.tube([[-0.5, 0.11, z], [0.5, 0.11, z]], 0.016, brass));
  // the lower half of the case
  out.add(kit.box(1.24, 0.24, 0.66, leather, [0, 0.82, 0], { bevel: 0.035 }), kit.box(1.14, 0.03, 0.56, dark, [0, 0.935, 0], { bevel: 0 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.add(kit.box(0.12, 0.1, 0.12, brass, [sx * 0.575, 0.755, sz * 0.285], { bevel: 0.03 }));
  for (const x of [-0.36, 0.36]) out.add(kit.box(0.09, 0.12, 0.03, brass, [x, 0.87, 0.335], { bevel: 0.01 }));
  out.add(kit.tube([[-0.11, 0.8, 0.335], [-0.09, 0.8, 0.385], [0.09, 0.8, 0.385], [0.11, 0.8, 0.335]], 0.018, dark));
  // the lid, leaning back, with its lining and two straps that hold it
  const lid = kit.group(kit.box(1.24, 0.8, 0.13, leather, [0, 0.4, -0.065], { bevel: 0.035 }), kit.box(1.12, 0.68, 0.02, lining, [0, 0.4, 0.004], { bevel: 0 }));
  for (const sx of [-1, 1]) lid.add(kit.box(0.11, 0.11, 0.15, brass, [sx * 0.575, 0.755, -0.065], { bevel: 0.03 }));
  for (const [w, h, x, y] of [[1.14, 0.014, 0, 0.055], [1.14, 0.014, 0, 0.745], [1.14, 0.01, 0, 0.555], [0.014, 0.69, -0.565, 0.4], [0.014, 0.69, 0.565, 0.4]]) lid.add(kit.box(w, h, 0.02, brass, [x, y, 0.012], { bevel: 0 }));
  lid.position.set(0, 0.94, -0.3); lid.rotation.x = -0.2;
  out.add(lid);
  for (const s of [-1, 1]) out.add(kit.tube([[s * 0.59, 0.94, 0.12], [s * 0.59, 1.36, -0.38]], 0.009, dark));
  // seven pipes on the left, like a very small organ
  out.add(kit.box(0.6, 0.09, 0.17, m('#5a2c1d', 0.5), [-0.24, 0.985, -0.13], { bevel: 0.015 }));
  for (let i = 0; i < PIPES; i++) { const h = pipeHeight(i), x = pipeX(i); out.add(kit.cyl(0.033, 0.033, h, brass, [x, 1.03 + h / 2, -0.13], 12), kit.box(0.036, 0.03, 0.012, dark, [x, 1.1, -0.1], { bevel: 0 })); }
  // the bed of the bellows, the rail of the bells, the shelf of the drum
  out.add(kit.box(0.36, 0.05, 0.36, m('#5a2c1d', 0.5), [0.33, 0.965, -0.08], { bevel: 0.012 }));
  out.add(kit.box(1.04, 0.03, 0.03, dark, [0, 0.965, 0.2], { bevel: 0 }), kit.box(1.04, 0.03, 0.03, dark, [0, 0.965, 0.27], { bevel: 0 }));
  // the drum hangs under the case, its skin to the front
  const drum = kit.group(kit.cyl(0.27, 0.27, 0.26, m(ROSE), [0, 0, 0], 28), kit.cyl(0.285, 0.285, 0.035, brass, [0, 0.125, 0], 28), kit.cyl(0.285, 0.285, 0.035, brass, [0, -0.125, 0], 28), kit.cyl(0.255, 0.255, 0.01, ivory, [0, 0.142, 0], 28));
  drum.rotation.x = Math.PI / 2; drum.position.set(0, 0.4, 0.05);
  const badge = star(kit, 0.15, m(LINING)), hoop = turned(kit, [[0.225, 0], [0.225, 0.004], [0.21, 0.004], [0.21, 0]], m(ROSE));
  badge.position.set(0, 0.4, 0.202); hoop.position.set(0, 0.4, 0.198); hoop.rotation.x = Math.PI / 2;
  out.add(drum, badge, hoop);
  // the horn grows out of the right side and looks over the lid
  out.add(kit.tube([[0.6, 0.86, -0.05], [0.72, 0.9, -0.06], [0.76, 1.1, -0.1], [0.72, 1.42, -0.16], [0.68, 1.6, -0.12], [0.665, 1.66, 0.0]], 0.032, brass));
  const bell = turned(kit, [[0.03, 0], [0.045, 0.08], [0.08, 0.17], [0.15, 0.25], [0.245, 0.3], [0.255, 0.305], [0.24, 0.298], [0.14, 0.235], [0.07, 0.16], [0.03, 0.08], [0, 0.06]], brass), throat = turned(kit, [[0.075, 0.172], [0.04, 0.1], [0, 0.09]], dark, 24);
  for (const part of [bell, throat]) { part.position.set(0.665, 1.655, -0.03); part.rotation.x = Math.PI / 2 - 0.12; out.add(part); }
  // the rod with the cymbals on the left, and the gauge that shows how far the tune has come
  out.add(kit.tube([[-0.68, 0.84, -0.05], [-0.7, 1.0, -0.05], [-0.7, 1.72, -0.05]], 0.014, brass), kit.tube([[0, 1.62, -0.5], [0, 1.8, -0.45]], 0.02, brass));
  const gauge = kit.group(kit.cyl(0.17, 0.17, 0.06, brass, [0, 0, 0], 28), kit.cyl(0.15, 0.15, 0.012, ivory, [0, 0.03, 0], 28), kit.cyl(0.018, 0.018, 0.03, brass, [0, 0.045, 0], 12));
  for (let i = 0; i < 12; i++) { const a = -2.3 + i * 4.6 / 11, tick = kit.box(0.01, 0.006, i % 11 ? 0.022 : 0.036, i > 8 ? m(EMBER) : ink, [Math.sin(a) * 0.125, 0.038, -Math.cos(a) * 0.125], { bevel: 0 }); tick.rotation.y = -a; gauge.add(tick); }
  gauge.rotation.x = Math.PI / 2 - 0.12; gauge.position.set(0, 1.9, -0.44);
  out.add(gauge);
  const joined = kit.join(out), sign = kit.sign(title, { font: 'barlow', color: '#ffd27a', size: 0.17 });
  const board = kit.group(sign);
  sign.position.set(-0.11, 0.65, 0.02);                // the horn stands before the right end of the lid
  sign.scale.setScalar(Math.min(1, 0.88 / sign.userData.size[0]));
  board.position.copy(lid.position); board.rotation.copy(lid.rotation);
  return { joined, board };
}
const pipeX = i => -0.49 + i * 0.083, pipeHeight = i => 0.41 - i * 0.034;

/** Everything that moves. Each part is one mesh, or very few. */
function moving(kit) {
  const m = (color, rough = 0.5, metal = 0) => kit.mat({ color, rough, metal }), brass = m(BRASS, 0.34, 0.75), dark = m(DARK, 0.67), ivory = m(IVORY), u = { caps: [], bars: [] };
  const out = kit.group(), add = part => { out.add(part); return part; };
  for (let i = 0; i < PIPES; i++) u.caps.push(add(kit.cyl(0.04, 0.036, 0.022, m(EMBER), [pipeX(i), 1.045 + pipeHeight(i), -0.13], 12)));
  for (let i = 0; i < BELLS; i++) { const mat = kit.mat({ color: BAR_COLORS[i], rough: 0.34, glow: true, glowPower: 0.12, own: true }); u.bars.push(add(kit.box(0.105, 0.02, 0.17 - i * 0.009, mat, [-0.455 + i * 0.13, 0.99, 0.235], { bevel: 0.005 }))); }
  const folds = kit.group();
  for (let i = 0; i < 4; i++) folds.add(kit.box(0.3, 0.035, 0.3, m(ROSE, 0.67), [0, 0.022 + i * 0.05, 0], { bevel: 0.008 }), kit.box(0.25, 0.02, 0.25, dark, [0, 0.048 + i * 0.05, 0], { bevel: 0 }));
  u.bellows = add(kit.join(folds)); u.bellows.position.set(0.33, 0.99, -0.08);
  u.lid = add(kit.join(kit.group(kit.box(0.35, 0.035, 0.35, m('#5a2c1d', 0.5), null, { bevel: 0.01 }), kit.box(0.09, 0.05, 0.09, m('#8d8f98', 0.5, 0.5), [0, 0.04, 0], { bevel: 0.01 }))));
  // the key at the left side of the case: two round wings on a shaft
  const key = kit.group(), shaft = kit.cyl(0.02, 0.02, 0.16, brass, [-0.05, 0, 0], 10);
  shaft.rotation.z = Math.PI / 2;
  key.add(shaft);
  for (const s of [-1, 1]) { const wing = kit.lathe([[0.04, -0.012], [0.085, -0.012], [0.09, 0], [0.085, 0.012], [0.04, 0.012], [0.035, 0], [0.04, -0.012]], brass); wing.rotation.z = Math.PI / 2; wing.position.set(-0.14, s * 0.095, 0); key.add(wing); }
  u.key = add(kit.join(key)); u.key.position.set(-0.63, 0.82, 0.12);
  const plate = () => kit.lathe([[0, 0.045], [0.035, 0.045], [0.06, 0.012], [0.19, 0], [0.19, -0.004], [0.06, 0.004], [0, 0.03]], brass);
  u.high = add(plate()); u.low = add(plate()); u.low.rotation.x = Math.PI;
  u.high.position.set(-0.7, 1.64, -0.05); u.low.position.set(-0.7, 1.5, -0.05);
  const beater = kit.group(kit.tube([[0, 0, 0], [0, 0.26, 0]], 0.011, brass), kit.ball(0.05, ivory, [0, 0.28, 0]));
  u.beater = add(kit.join(beater)); u.beater.position.set(0, 0.13, 0.31);
  u.needle = add(kit.box(0.012, 0.12, 0.008, m(INK), null, { bevel: 0 }));
  u.needle.geometry = u.needle.geometry.clone().translate(0, 0.045, 0);
  const hand = kit.group(u.needle);
  hand.position.set(0, 1.895, -0.393); hand.rotation.x = -0.12;
  add(hand);
  return { parts: out, u };
}

// ── playing ─────────────────────────────────────────────────────────────────
export function createBusker(club, player) {
  const { app } = club, scores = [], bands = new Map();
  const scoreOf = tune => (scores[tune] ??= score(tune));
  const startOf = data => data.at ?? EPOCH;

  const what = { drum: null, midi: 0 };
  function strike(band, n, when) {
    const s = band.score, list = n < 0 ? null : s.teeth[n % s.steps];
    if (!list || band.gain <= 0) return;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      what.drum = e.drum; what.midi = e.midi;
      player.note(e.instrument, what, when, e.part === 'horn' ? band.horn : band.mouth, e.loud * band.gain, e.part === 'lead' ? 1 : 0.8);
    }
  }
  function pump(now, ahead) {
    for (const band of bands.values()) {
      const p = band.prop, d = Math.hypot(p.x - app.player.x, p.y + 1 - app.player.y, p.z - app.player.z);
      band.gain = d < REACH ? 0.95 * (1 - (d / REACH) ** 2) : 0;
      if (!band.gain) { band.runner.next = null; continue; }
      band.runner.run(now, ahead, band.score.stepMs, startOf(p.data), band.key, band.play);
      if (d < LOWER) player.lower(now);
    }
  }
  let stop = null;
  function dress(band) {
    const { data } = band.prop, tune = data.tune % TUNES.length;
    band.score = scoreOf(tune);
    band.key = `${tune}|${startOf(data)}`;
    band.step = -1;
  }

  /** The strongest recent movement of a part, 1 at the strike and 0 later. */
  const after = (now, at, ms) => { const d = now - at; return d < 0 || d > ms ? 0 : 1 - d / ms; };

  function move(view, prop, dt) {
    const band = bands.get(prop.id);
    if (!band) return;
    const { u } = band, near = Math.hypot(prop.x - app.player.x, prop.z - app.player.z) < SEEN;
    if (!near) return;
    const now = club.now(), s = band.score, at = (now - startOf(prop.data)) / s.stepMs, n = Math.floor(at);
    if (n >= 0 && n !== band.step) {
      const from = band.step < 0 || n - band.step > 4 || n < band.step ? n : band.step + 1;
      for (let k = from; k <= n; k++) {
        const list = s.teeth[k % s.steps], t = startOf(prop.data) + k * s.stepMs;
        if (list) for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.instrument === 'bell') band.bar[e.midi % BELLS] = t;
          else if (e.part === 'lead' || e.part === 'chord') band.pipe[e.midi % PIPES] = t + (e.instrument === 'held' ? 420 : 0);
          else if (e.part === 'kick') band.kick = t;
          else if (e.part === 'tick') band.tick = t;
          else band.oom = t;
        }
      }
      band.step = n;
    }
    for (let i = 0; i < PIPES; i++) { const d = now - band.pipe[i], open = d < 170 ? 1 : Math.max(0, 1 - (d - 170) / 90); u.caps[i].position.y = 1.045 + pipeHeight(i) + 0.045 * open; }
    for (let i = 0; i < BELLS; i++) { const hit = after(now, band.bar[i], 420); u.bars[i].position.y = 0.99 - 0.012 * hit; u.bars[i].material.glowPower = 0.12 + (club.flashes() ? 1.5 : 0.5) * hit * hit; }
    const bar = Math.max(0, at) / s.bar, breath = at < 0 ? 0.55 : 0.72 + 0.28 * Math.sin(bar * Math.PI * 2) - 0.1 * after(now, band.oom, 160);
    u.bellows.scale.y = breath;
    u.lid.position.set(0.33, 1.0 + 0.2 * breath, -0.08);
    band.turn += dt * (at < 0 ? -19 : 0.9);                       // wound up fast, running down slowly
    u.key.rotation.x = band.turn;
    const clash = after(now, band.tick, 150);
    u.high.position.y = 1.64 - 0.105 * clash; u.low.position.y = 1.5 + 0.01 * clash;
    u.beater.rotation.x = 0.5 - 0.72 * after(now, band.kick, 190);
    const done = at < 0 ? 0 : (at % s.steps) / s.steps;
    u.needle.rotation.z = 2.3 - 4.6 * done + 0.05 * after(now, band.oom, 200);
  }

  /** Where its sound and its light come from. Told again when somebody moves the band: the model only hears of data. */
  function stand(band) {
    const { prop } = band;
    band.mouth = pointOf(prop, [-0.1, 1.2, 0.1]); band.horn = pointOf(prop, [0.66, 1.65, 0.2]);
    app.voxels.emitter(`club:busker:${prop.id}`, pointOf(prop, [0, 1.3, 0.7]), lightOf('#ffb652', 9));
  }
  app.bus.on('prop:update', ({ prop, patch }) => { const band = prop.type === PROP.busker && moves(patch) ? bands.get(prop.id) : null; if (band) stand(band); });

  app.props.model(PROP.busker, {
    build(kit, data, prop) {
      const { title } = TUNES[data.tune % TUNES.length], { joined, board } = still(kit, title), { parts, u } = moving(kit), view = kit.group(joined, board, parts);
      u.lid.position.set(0.33, 1.17, -0.08); u.bellows.scale.y = 0.85; u.beater.rotation.x = 0.4;
      if (!prop) return view;
      const band = { prop, u, score: null, key: '', step: -1, gain: 0, runner: new Runner(), pipe: new Float64Array(PIPES), bar: new Float64Array(BELLS), kick: 0, tick: 0, oom: 0, turn: 0, mouth: null, horn: null, play: null };
      band.play = (n, when) => strike(band, n, when);
      stand(band);
      dress(band);
      bands.set(prop.id, band);
      stop ??= player.also(pump);
      view.userData.board = board;
      board.traverse(o => { o.castShadow = false; });
      return view;
    },
    data(view, prop) {
      const band = bands.get(prop.id);
      if (!band) return;
      band.prop = prop;
      dress(band);
      const { title } = TUNES[prop.data.tune % TUNES.length], next = still(app.props.kit, title).board;
      app.engine.dispose(view.userData.board);
      view.userData.board = next;
      view.add(next);
      app.engine.lit(next);
      next.traverse(o => { o.castShadow = false; });
      const d = Math.hypot(prop.x - app.player.x, prop.z - app.player.z);
      app.audio.play('club:wind', { at: band.mouth });
      if (d < TOLD) app.ui.toast(`The suitcase band plays "${title}".`, { icon: 'music' });
    },
    update: move,
    dispose(view, prop) {
      bands.delete(prop.id);
      app.voxels.emitter(`club:busker:${prop.id}`, null);
      if (!bands.size) { stop?.(); stop = null; }
    },
  });
  return { bands };
}
