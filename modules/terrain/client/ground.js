// The tool "Ground" in the build bar: paint the earth, roughen it, let rain wear it down. createGround(app) -> { start() }.
// It also lets trees, bushes and stones follow the ground when it is shaped, by this tool or by the Earth tool: see createRooted.
import { cellFlip, cellNum, cellShape, SHAPE } from '../../../shared/cells.js';
import { ORDER } from '../../../shared/constants.js';
import { SCULPT } from '../shared/ids.js';
import { sculpt } from '../shared/sculpt.js';

const REACH = 48, STEP = 0.2;             // metres the hand reaches, as with every build tool, and how finely a stroke is followed
const TICK_MS = 100, HOLD_MS = 240;       // between two pushes while the button is held; a click is one push
const SOUND_MS = 210;
const SEEK = 60;                          // metres up and down in which the ground of a place is looked for
const TONE = { bulb: '#ffd27a', teal: '#38d6c4', rose: '#ff4f7b' };
const FAR = 'Look down at the ground close to you.';       // the same words as in every other build tool
// first: how much a click does. pace: how much a second of holding does. steps: dabs between two pushes when the hand is quick.
const WAYS = [
  { id: 'paint', title: 'Paint', icon: 'paint-roller', label: 'Painting the ground', first: 1, pace: 1, steps: 12, mix: 'The ground takes the colour of the block in your hand. Walls and floors do not.' },
  { id: 'roughen', title: 'Roughen', icon: 'mountain', label: 'Roughening the ground', first: 0.35, pace: 1, steps: 3, mix: 'Makes level ground rise and fall. The longer you hold, the wilder.' },
  { id: 'erode', title: 'Erode', icon: 'cloud-rain', label: 'Eroding the ground', first: 0.5, pace: 2.2, steps: 2, mix: 'Rain cuts gullies into a slope and leaves the soil at its foot.' },
];

/** Height of the ground at a place, half steps included, and the first free cell above it. Looked for from a height, up and down. */
function footing(world, x, z, from, out) {
  const { solid } = world.info, is = y => solid[cellNum(world.get(x, y, z))] === 1;
  let y = Math.max(0, Math.floor(from)), i = 0;
  if (is(y)) while (i++ < SEEK && is(y)) y++; else while (i++ < SEEK && y > 0 && !is(y - 1)) y--;
  if (i > SEEK || y <= 0) { out.y = Math.floor(from); out.high = out.y; out.found = false; return out; }
  const cell = world.get(x, y - 1, z);
  out.y = y; out.found = true;
  out.high = cellShape(cell) === SHAPE.SLAB && !cellFlip(cell) ? y - 0.5 : y;
  return out;
}

export function createGround(app) {
  const { audio, fx } = app;
  defineSounds(audio);
  fx.define('terrain:rain', [
    { shape: 'streak', count: 9, color: ['#bfe6ee', '#8fd8d4'], glow: 0.45, life: [0.3, 0.5], size: [0.012, 0.022], grow: 0.7, speed: [8, 11], cone: 0.02, radius: 1.1, gravity: 6, floor: true, extra: 0.05 },
  ]);
  return {
    start() {
      const build = app.tryUse('build'), service = app.tryUse('terrain');
      if (!build) return;
      if (service) createRooted(app, build, service);
      createTool(app, build, (...args) => (service?.sculpt ?? sculpt)(...args));
    },
  };
}

// ── the tool ──────────────────────────────────────────────────────────────
function createTool(app, build, shape) {
  const { audio, fx } = app, { aim } = build, ring = createRing(app), spot = { y: 0, high: 0, found: false };
  let way = 0, size = 5, stroke = null, own = null, rain = null, inside = false;
  const world = () => app.voxels.world;

  /** What paint uses: the block in the hand, or the ground that was picked up with the other button. */
  function dye() {
    const held = build.selected(), def = own ?? (held?.kind === 'block' ? held.def : null);
    return def ?? null;
  }
  const usable = def => app.voxels.info.solid[def.num] === 1;
  const named = def => def.title.toLowerCase();

  // ── where the crosshair points ────────────────────────────────────────
  function look() {
    const hit = world().raycast(aim.origin, aim.dir, REACH);
    return hit && [hit.x, hit.y + 1, hit.z];
  }
  /** During a stroke the ray ends on the ground as it was, or the brush would run after its own gully. */
  function lookBack(field) {
    const w = world(), o = aim.origin, d = aim.dir, { solid } = w.info;
    for (let t = 0; t < REACH; t += STEP) {
      const x = Math.floor(o[0] + d[0] * t), y = Math.floor(o[1] + d[1] * t), z = Math.floor(o[2] + d[2] * t);
      if (x < 0 || z < 0 || y < 0 || x >= w.size[0] || z >= w.size[2]) continue;
      const c = field.get(x + w.size[0] * z);
      if (c && c.top !== c.base ? y < c.base : solid[cellNum(w.get(x, y, z))] === 1) return [x, y + 1, z];
    }
    return null;
  }

  /** Why a click did nothing, in the place and with the sound of all build tools. */
  const say = text => { if (build.say) build.say(text); else { app.ui.toast(text, { kind: 'warn' }); audio.play('ui:error', { volume: 0.5 }); } };

  // ── a stroke ──────────────────────────────────────────────────────────
  function press() {
    const w = WAYS[way], block = w.id === 'paint' ? dye() : null;
    if (w.id === 'paint' && !block) { app.ui.toast('Take a block into your hand first. The ground gets its colour.', { kind: 'warn' }); return; }
    if (block && !usable(block)) { app.ui.toast(`Nobody can paint with ${named(block)}. Take something solid.`, { kind: 'warn' }); return; }
    const at = look();
    if (!at) { say(FAR); return; }
    const t = performance.now();
    stroke = { way: w, block, world: world(), at, last: at, fields: [], entry: null, changed: 0, from: t, pushed: t, saidAt: 0, seed: (Math.random() * 0xffffffff) >>> 0 };
    push([at], w.first);
    if (stroke && w.id === 'erode') rain = audio.loop('terrain:rain', { at: at.map(v => v + 0.5), volume: 0.9 });
    redraw();
  }

  /** One push at one or several places, and at their reflections when the build tools tell about mirrors. One message for all of them. */
  function push(places, strength) {
    const s = stroke, all = [], several = places.length > 1 && s.way.id !== 'paint';
    for (const place of places) {
      const spots = build.symmetry?.([...place, 1]) ?? [...place, 1], cells = [];
      for (let i = 0; i < spots.length; i += 4) {
        const field = s.fields[i / 4] ??= new Map();
        for (const v of shape(s.way.id, s.world, [spots[i], spots[i + 1], spots[i + 2]], size, { strength, field, block: s.block?.num, seed: s.seed })) cells.push(v);
      }
      if (several) { if (!write(cells)) return; } else for (const v of cells) all.push(v);
    }
    if (!several && !write(all)) return;
    feel(places.at(-1));
  }
  /** Everything goes through the build tools: they ask for the right to build and remember how to take it back. False when the stroke has ended. */
  function write(cells) {
    const s = stroke;
    if (!cells.length) return true;
    inside = true;
    const entry = build.edit(cells, { label: s.way.label, into: s.entry, quiet: true, mirror: false });
    inside = false;
    if (!entry) { if (!app.player.can('build')) { finish(); return false; } return true; }
    s.entry = entry;
    s.changed += cells.length / 4;
    s.fresh = true;
    return true;
  }

  function feel(at) {
    const s = stroke, t = performance.now(), wet = s.way.id === 'erode';
    if (wet) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * size, x = at[0] + 0.5 + Math.cos(a) * r, z = at[2] + 0.5 + Math.sin(a) * r; fx.burst('terrain:rain', [x, footing(s.world, Math.floor(x), Math.floor(z), at[1], spot).high + 3.4, z], { dir: [0, -1, 0] }); }
    if (!s.fresh || t - s.saidAt < SOUND_MS) return;
    s.saidAt = t; s.fresh = false;
    const a = Math.random() * 6.28, r = Math.random() * size * 0.7, x = at[0] + 0.5 + Math.cos(a) * r, z = at[2] + 0.5 + Math.sin(a) * r, ground = footing(s.world, Math.floor(x), Math.floor(z), at[1], spot);
    const def = app.voxels.info.defs[cellNum(s.world.get(Math.floor(x), ground.y - 1, Math.floor(z)))], where = [x, ground.high + 0.15, z];
    if (!wet) audio.play(s.way.id === 'paint' ? 'terrain:paint' : 'terrain:rough', { at: where });
    fx.burst('place', where, { color: def?.color2 ?? def?.color, count: 9, scale: 1.5 });
  }
  function follow() {
    const s = stroke, t = performance.now(), at = lookBack(s.fields[0]);
    if (at) s.at = at;
    rain?.set({ at: s.at.map(v => v + 0.5) });
    if (t - s.from < HOLD_MS || t - s.pushed < TICK_MS) return;
    const dt = Math.min(0.25, (t - s.pushed) / 1000), far = Math.hypot(s.at[0] - s.last[0], s.at[2] - s.last[2]), n = Math.min(s.way.steps, Math.max(1, Math.ceil(far / Math.max(1, size * 0.45)))), places = [];
    s.pushed = t;
    for (let i = 1; i <= n; i++) places.push(s.last.map((v, k) => Math.round(v + (s.at[k] - v) * i / n)));
    if (s.way.id !== 'paint' || far > 0) push(places, Math.min(1, s.way.pace * dt));
    if (stroke === s) s.last = s.at;
  }

  function finish() {
    const s = stroke;
    if (!s) return false;
    stroke = null;
    rain?.stop(500);
    rain = null;
    if (!s.changed && app.player.can('build')) explain(s);
    redraw();
    return s.changed > 0;
  }
  /** Nothing happened: say why, in one line. */
  function explain(s) {
    const [x, y, z] = s.last, def = app.voxels.info.defs[cellNum(s.world.get(x, y - 1, z))], still = !s.fields[0]?.get(x + s.world.size[0] * z);
    if (still) app.ui.toast('That is built, not ground, so it stays. The Brush changes buildings.', { kind: 'info' });
    else if (s.way.id === 'erode') app.ui.toast('The ground is level here, so the rain runs nowhere. It needs a slope.', { kind: 'info' });
    else if (s.way.id === 'paint') app.ui.toast(def === s.block ? `That is ${named(def)} already.` : 'There is nothing to paint here.', { kind: 'info' });
  }
  // Ctrl+Z in the middle of a stroke takes it back, and then it is over.
  app.bus.on('build:history', () => { if (stroke?.entry && !inside) finish(); });
  app.bus.on('build:slots', () => { own = null; redraw(); });
  app.bus.on('world:leave', () => { stroke = null; own = null; rain?.stop(0); rain = null; ring.hide(); }, { order: -20 });

  /** The ground one looks at becomes the paint. */
  function pick() {
    const at = look(), def = at && app.voxels.info.defs[cellNum(world().get(at[0], at[1] - 1, at[2]))];
    if (!def) { say(FAR); return; }
    own = def;
    audio.play('ui:tab');
    redraw();
  }

  const changed = () => { audio.play('ui:tab', { volume: 0.7 }); redraw(); };
  const setWay = i => { finish(); way = i; changed(); };
  const resize = n => { const next = Math.min(SCULPT.radius, Math.max(1, n)); if (next === size) return; size = next; changed(); };
  const tone = () => { const def = way === 0 ? dye() : null; return way === 2 ? TONE.teal : def && usable(def) ? def.color : way === 0 ? TONE.rose : TONE.bulb; };

  const def = {
    id: 'ground', title: 'Ground', icon: 'shovel', order: 110, takes: 'block', through: true,
    exit() { finish(); ring.hide(); },
    frame() {
      if (stroke) follow();
      const at = stroke ? stroke.at : look();
      if (at) ring.show(at, size, tone(), world()); else ring.hide();
    },
    pointer(e) {
      if (e.button === 'pick' || (e.button === 'alt' && !stroke && way === 0)) { if (e.down && !stroke) pick(); return; }
      if (e.button === 'main') { if (!e.down) finish(); else if (!stroke) press(); return; }
      if (!e.down) return;
      if (stroke) { if (finish()) app.input.press('build.undo'); } else say(`${WAYS[way].title} goes one way only. Take a step back instead.`);                 // the other button changes your mind
    },
    wheel(step, e) { if (!e.shift) return false; resize(size - step); return true; },
    key(name, down) { if (name !== 'extra') return false; if (down) setWay((way + 1) % WAYS.length); return true; },
    hud() {
      if (stroke) return [{ keys: [], text: 'Let go when it is done', press: 'build.main' }, { keys: ['build.alt'], text: 'Take it back' }];
      const lines = [{ keys: ['build.main'], text: `${WAYS[way].title}, hold for more` }];
      if (way === 0) lines.push({ keys: ['build.alt'], text: 'Paint with this' });
      if (app.input.device === 'touch') return lines;                                        // the plate has a button for the rest, and a second row of hints would lie over the picture
      return [...lines, { keys: ['Shift', 'Wheel'], text: 'Size' }, { keys: ['build.extra'], text: `Next: ${WAYS[(way + 1) % WAYS.length].title}` }];
    },
  };
  build.tool(def);

  // ── the plate at the side ─────────────────────────────────────────────
  const plate = createPlate(app, { setWay, resize });
  let active = false;
  function redraw() { plate.draw({ active, way, size, dye: way === 0 ? dye() : null, usable }); }
  app.bus.on('build:tool', ({ tool }) => { active = tool === def; redraw(); });
  app.bus.on('build:mode', e => { if (!e.active) active = false; redraw(); });
}

/** Which way, with what, how large. Everything on it also has a key; with a finger or a free pointer its buttons are pressed directly. */
function createPlate(app, { setWay, resize }) {
  const { h, icon } = app.ui;
  const button = (cls, label, run, ...inner) => h(`button.${cls}`, { type: 'button', title: label, 'aria-label': label, tabindex: '-1', onclick(e) { e.currentTarget.blur(); run(); } }, ...inner);
  const cap = (...keys) => h('span.terrain-ground-keys', { 'aria-hidden': 'true' }, keys.map(k => h('kbd', null, k)));
  const wide = h('span'), note = h('p.terrain-ground-note'), fill = h('i'), image = h('img', { alt: '', draggable: 'false' }), paint = h('b'), wayKey = h('div.terrain-ground-head', null, 'What it does');
  const ways = WAYS.map((w, i) => button('terrain-ground-way', w.title, () => setWay(i), icon(w.icon), h('span', null, w.title)));
  let size = 1;
  const less = button('terrain-ground-step', 'Smaller', () => resize(size - 1), icon('minus')), more = button('terrain-ground-step', 'Larger', () => resize(size + 1), icon('plus'));
  const with_ = h('div.terrain-ground-dye', { role: 'status' }, image, paint), sizeKey = h('div.terrain-ground-head', null, 'Size');
  const el = h('div.terrain-ground', { hidden: true, role: 'group', 'aria-label': 'Options of the tool' }, h('header', null, h('b', null, 'Ground'), wide), wayKey,
    h('div.terrain-ground-ways', { role: 'group', 'aria-label': 'What it does' }, ways), with_, note, sizeKey, h('div.terrain-ground-size', null, less, h('div.terrain-ground-track', null, fill), more));
  app.ui.hud({ id: 'terrain.ground', slot: 'right', order: 32, modes: ['build'], mount(slot) { slot.append(el); return () => {}; } });

  return {
    draw({ active, way, size: now, dye, usable }) {
      el.hidden = !active;
      if (!active) return;
      size = now;
      wayKey.replaceChildren('What it does', cap(app.input.glyph('build.extra')));
      sizeKey.replaceChildren('Size', cap(...(app.tryUse('build')?.signs?.(['Shift', 'Wheel']) ?? ['Shift', 'Wheel'])));
      ways.forEach((b, i) => b.setAttribute('aria-pressed', i === way));
      wide.textContent = `${size * 2 + 1} blocks wide`;
      fill.style.width = `${(size - 1) / (SCULPT.radius - 1) * 100}%`;
      less.disabled = size <= 1; more.disabled = size >= SCULPT.radius;
      note.textContent = WAYS[way].mix;
      with_.hidden = way !== 0;
      image.hidden = !dye;
      if (dye) { const url = app.voxels.icon(dye.num, 0); if (image.getAttribute('src') !== url) image.setAttribute('src', url); }
      paint.textContent = !dye ? 'No block in the hand' : usable(dye) ? dye.title : `${dye.title} does not stick`;
    },
  };
}

// ── the ring ──────────────────────────────────────────────────────────────
const PARTS = 72, EDGES = 4, THIN = 0.0042, LEAST = 0.03, MOST = 0.2, REST = 140;       // thickness per metre of distance and its limits; ms until the ground is asked again
/** A ring of light that lies on the ground, bent over every step. One mesh, made once. */
function createRing(app) {
  const { THREE, scene, camera } = app.engine, place = new Float32Array(PARTS * EDGES * 3), index = [], heights = new Float32Array(PARTS), spot = { y: 0, high: 0, found: false };
  for (let i = 0; i < PARTS; i++) for (let k = 0; k < EDGES; k++) {
    const a = i * EDGES + k, b = i * EDGES + (k + 1) % EDGES, c = ((i + 1) % PARTS) * EDGES + k, d = ((i + 1) % PARTS) * EDGES + (k + 1) % EDGES;
    index.push(a, c, b, b, c, d);
  }
  const shape = new THREE.BufferGeometry(), points = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage), white = new THREE.Color('#ffffff');
  shape.setAttribute('position', points);
  shape.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(place.length).fill(0.577), 3));
  shape.setIndex(index);
  const mat = app.engine.material({ color: '#ffffff', glow: true, glowPower: 0.9, opacity: 0.92, side: THREE.DoubleSide }), mesh = new THREE.Mesh(shape, mat);
  Object.assign(mat, { transparent: true, depthWrite: false, depthTest: false });
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 8; mesh.name = 'terrain ground ring';
  scene.add(mesh);
  let x = NaN, z = NaN, r = 0, asked = 0, color = '';

  return {
    show(at, radius, tone, world) {
      const t = performance.now();
      if (tone !== color) { color = tone; mat.color.set(tone).lerp(white, 0.35); }        // earth on earth would not be seen
      mesh.visible = true;
      if (at[0] !== x || at[2] !== z || radius !== r || t - asked > REST) {
        x = at[0]; z = at[2]; r = radius; asked = t;
        for (let i = 0; i < PARTS; i++) { const a = i / PARTS * Math.PI * 2; heights[i] = footing(world, Math.floor(x + 0.5 + Math.cos(a) * (r + 0.5)), Math.floor(z + 0.5 + Math.sin(a) * (r + 0.5)), at[1], spot).high + 0.06; }
      }
      const c = camera.position;
      for (let i = 0; i < PARTS; i++) {
        const a = i / PARTS * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a), px = x + 0.5 + cos * (r + 0.5), pz = z + 0.5 + sin * (r + 0.5), y = heights[i];
        const w = Math.min(MOST, Math.max(LEAST, Math.hypot(px - c.x, y - c.y, pz - c.z) * THIN)) / 2, o = i * EDGES * 3;
        place[o] = px + cos * w; place[o + 1] = y; place[o + 2] = pz + sin * w;
        place[o + 3] = px; place[o + 4] = y + w; place[o + 5] = pz;
        place[o + 6] = px - cos * w; place[o + 7] = y; place[o + 8] = pz - sin * w;
        place[o + 9] = px; place[o + 10] = y - w; place[o + 11] = pz;
      }
      points.needsUpdate = true;
    },
    hide() { mesh.visible = false; x = NaN; },
  };
}

// ── what stands on the ground ─────────────────────────────────────────────
const CALM_MS = 320, AT_ONCE = 8, MOST_MOVED = 200;                                       // the server lets one person move 260 things in ten seconds
/**
 * Trees, bushes and stones follow the ground they stand on, as a part of the same step, so taking it back takes them back too. Every other
 * thing (a lamp, a bench, a machine) keeps its ground: the columns below it do not move. Blocks cannot know this, so the service is told here.
 */
function createRooted(app, build, service) {
  const pure = service.sculpt, strokes = new WeakMap(), spot = { y: 0, high: 0, found: false };
  let last = null, waiting = new Set();

  function survey(world) {
    const rooted = [], keep = new Set(), [sx] = world.size;
    for (const p of app.props.all()) {
      const def = app.reg.props.get(p.type);
      if (!def) continue;
      const x = Math.floor(p.x), z = Math.floor(p.z), foot = footing(world, x, z, p.y + 0.6, spot);
      if (!foot.found || Math.abs(foot.high - p.y) > 1.2) continue;                         // it hangs on a wall or stands on a roof
      if (def.category === 'Nature') { rooted.push({ id: p.id, key: x + sx * z, x, z, over: p.y - foot.high }); continue; }
      const cos = Math.cos(p.yaw), sin = Math.sin(p.yaw), w = def.size[0] * p.scale / 2, d = def.size[2] * p.scale / 2, r = Math.ceil(Math.hypot(w, d));
      for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) {
        const dx = x + i + 0.5 - p.x, dz = z + k + 0.5 - p.z;
        if ((i === 0 && k === 0) || (Math.abs(dx * cos - dz * sin) <= w + 0.3 && Math.abs(dx * sin + dz * cos) <= d + 0.3)) keep.add(x + i + sx * (z + k));
      }
    }
    return { rooted, keep, entry: null, world, at: 0 };
  }

  service.sculpt = (op, voxels, at, radius, opts = {}) => {
    if (op === 'paint' || !opts.field || voxels !== app.voxels.world) return pure(op, voxels, at, radius, opts);
    let s = strokes.get(opts.field);
    if (!s) { s = survey(voxels); s.field = opts.field; strokes.set(opts.field, s); }
    const cells = pure(op, voxels, at, radius, { ...opts, keep: s.keep });
    if (cells.length) last = s;
    return cells;
  };
  // Whoever shaped the ground writes it right away, and the build tools say into which step.
  app.bus.on('build:edit', ({ entry }) => { if (!last) return; last.entry = entry; last.at = performance.now(); waiting.add(last); last = null; });
  app.bus.on('world:leave', () => { waiting = new Set(); last = null; });

  async function settle(s) {
    const moved = [];
    for (const r of s.rooted) {
      const c = s.field.get(r.key), p = c && app.props.get(r.id);
      if (!p || Math.floor(p.x) !== r.x || Math.floor(p.z) !== r.z) continue;
      const foot = footing(s.world, r.x, r.z, c.y, spot), y = Math.round((foot.high + r.over) * 100) / 100;
      if (foot.found && Math.abs(y - p.y) > 0.05) moved.push({ id: r.id, y });
    }
    for (let i = 0; i < Math.min(moved.length, MOST_MOVED); i += AT_ONCE) {
      if (app.voxels.world !== s.world || !app.player.can('build')) return;
      const done = await Promise.all(moved.slice(i, i + AT_ONCE).map(m => build.things.update(m.id, { y: m.y }, { label: s.entry.label, into: s.entry })));
      if (done.every(d => !d)) return;                                                       // refused: that has been said once
    }
  }
  app.engine.onUpdate(() => {
    if (!waiting.size) return;
    const t = performance.now();
    for (const s of waiting) if (t - s.at > CALM_MS) { waiting.delete(s); settle(s).catch(err => app.log.error('The trees could not follow the ground', err)); }
  }, ORDER.UI);
}

// ── sounds ────────────────────────────────────────────────────────────────
function defineSounds(audio) {
  const noise = (ctx, seconds, shape) => {
    const n = Math.floor(ctx.sampleRate * seconds), buffer = ctx.createBuffer(1, n, ctx.sampleRate), d = buffer.getChannelData(0), s = ctx.createBufferSource();
    let low = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; low += (w - low) * 0.12; d[i] = shape(w, low, i / n); }
    s.buffer = buffer;
    return s;
  };
  const chain = (ctx, out, at, seconds, source, { from, to, q, gain, attack }) => {
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, at); f.frequency.linearRampToValueAtTime(to, at + seconds);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    source.connect(f).connect(g).connect(out);
    source.start(at); source.stop(at + seconds);
  };
  // A broad brush over sand, stones that find a new place, and rain that runs down a slope.
  audio.define('terrain:paint', { bus: 'sfx', volume: 0.24, seconds: 0.3, near: 4, far: 50, jitter: 0.1, make(ctx, out, at) { chain(ctx, out, at, 0.28, noise(ctx, 0.3, w => w * 0.7), { from: 1500, to: 2600, q: 0.6, gain: 0.7, attack: 0.09 }); } });
  audio.define('terrain:rough', {
    bus: 'sfx', volume: 0.34, seconds: 0.42, near: 4, far: 60, jitter: 0.14,
    make(ctx, out, at) {
      chain(ctx, out, at, 0.4, noise(ctx, 0.42, (w, low) => low * 2.6), { from: 260, to: 420, q: 0.7, gain: 0.9, attack: 0.03 });
      for (let i = 0; i < 7; i++) chain(ctx, out, at + 0.02 + Math.random() * 0.26, 0.05, noise(ctx, 0.06, w => w), { from: 700 + Math.random() * 1400, to: 500, q: 5, gain: 0.5, attack: 0.003 });
    },
  });
  audio.define('terrain:rain', {
    bus: 'sfx', volume: 0.3, seconds: 3, loop: true, near: 6, far: 60,
    make(ctx, out, at) {
      const s = noise(ctx, 4, (w, low) => w * 0.16 + low * 0.5), f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 420;
      s.connect(f).connect(out);
      s.start(at); s.stop(at + 4);                                                         // a loop is recorded a little longer than it lasts
      for (let i = 0; i < 34; i++) {                                                       // single drops over the hiss
        const o = ctx.createOscillator(), g = ctx.createGain(), t = at + 0.05 + Math.random() * 3.8, p = 700 + Math.random() * 1500;
        o.frequency.setValueAtTime(p, t); o.frequency.exponentialRampToValueAtTime(p * 1.5, t + 0.05);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
        o.connect(g).connect(out); o.start(t); o.stop(t + 0.08);
      }
    },
  });
}
