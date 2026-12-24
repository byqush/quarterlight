// Note blocks: a frame with five glowing bars that go down when somebody steps on them, and a small brass plate that says which note it is.
//
// All blocks of a world are three draw calls, however many there are: frames, bars, plates. Only a block that was struck is touched again, for
// about a second. What is under one's own feet is found out here; everybody strikes for themselves and the server tells the others.
import { MSG, PROP } from '../../shared/ids.js';
import { INSTRUMENTS, NOTE, blockOf, notesOf } from '../../shared/defs/make.js';

const BARS = 5, PITCH = 0.146, BACK = -0.055;        // the bars lie across, the plate in front of them
const TOP = NOTE.size[1], DOWN = 0.055, BAR = [NOTE.cap, 0.1, 0.132];
const SEEN = 110, AGAIN = 12;                        // metres to which blocks are drawn, and the way after which that is looked at again
const NEAR = 14, NEAR_MS = 250;                      // blocks that can come under a foot before the next look
const STEP = 0.3, EDGE = 0.07;                       // a fast runner is followed in pieces; a block must be left by this much before it can sound again
const LONG = 1.5;                                    // seconds until the light of a hit is gone
const RUN = 0.034;                                   // seconds from bar to bar
const IDLE = 0.42, HOT = 2.5;
const REST_MS = 220;                                 // after the last turn of the tuning key it is sent

// The twelve tones once round the lamps of the city. Sequencers use the same colours for the same tones.
const TONES = ['#ff7a3d', '#ff9a45', '#ffb652', '#ffd27a', '#cfe07a', '#7fdc92', '#38d6c4', '#4fc3e8', '#6aa8ff', '#9a8cff', '#d878d8', '#ff4f7b'];
const DRUM_TONES = { kick: 0, snare: 11, clap: 10, tom: 2, rim: 3, shaker: 5, hat: 6, openhat: 8 };
/** '#rrggbb' of what rowOf or blockOf returned. */
export const toneOf = what => TONES[what.drum ? DRUM_TONES[what.drum] : ((what.midi % 12) + 12) % 12];

const INK = '#1b1f36', BRASS = '#bd8d46', WELL = '#0a0c16';

/** Everything that does not move. One family of materials, so that it stays one draw call. */
function frame(kit) {
  const mat = color => kit.mat({ color, rough: 0.5, metal: 0.25 }), ink = mat(INK), brass = mat(BRASS), [w] = NOTE.size, h = TOP - 0.035, out = kit.group(kit.box(w, h - 0.06, w, ink, [0, (h - 0.06) / 2, 0], { bevel: 0.02 }));
  const deep = BARS * PITCH + 0.03;
  out.add(kit.box(NOTE.cap + 0.04, 0.02, deep, mat(WELL), [0, h - 0.055, BACK], { bevel: 0 }));
  for (const s of [-1, 1]) out.add(kit.box(0.07, 0.07, w, ink, [s * (w / 2 - 0.035), h - 0.035, 0], { bevel: 0.015 }), kit.box(0.016, 0.012, deep, brass, [s * (NOTE.cap / 2 + 0.03), h + 0.002, BACK], { bevel: 0 }));
  const back = BACK - deep / 2, front = BACK + deep / 2;
  out.add(kit.box(w - 0.14, 0.07, w / 2 + back, ink, [0, h - 0.035, (back - w / 2) / 2], { bevel: 0.012 }), kit.box(w - 0.14, 0.07, w / 2 - front, ink, [0, h - 0.035, (front + w / 2) / 2], { bevel: 0.012 }));
  out.add(kit.box(0.34, 0.012, 0.085, brass, [0, h + 0.002, (front + w / 2) / 2], { bevel: 0 }));
  return out;
}
const barZ = i => BACK + (i - (BARS - 1) / 2) * PITCH;

// ── plates ──────────────────────────────────────────────────────────────────
const COLS = 10, LINES = 10, CELL = [100, 44];
/** One sheet with all names a block can have, drawn once. */
function plates(app) {
  const { THREE } = app.engine, c = document.createElement('canvas'), at = new Map();
  c.width = COLS * CELL[0]; c.height = LINES * CELL[1];
  const names = new Set();
  for (const { value } of INSTRUMENTS) for (let n = 0; n < notesOf(value); n++) names.add(blockOf(value, n).label);
  [...names].forEach((name, i) => at.set(name, [i % COLS, Math.floor(i / COLS)]));
  const map = new THREE.CanvasTexture(c), draw = () => {
    const g = c.getContext('2d');
    g.fillStyle = BRASS; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#170f08'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [name, [x, y]] of at) {
      g.font = `700 ${name.length > 4 ? 25 : 37}px Barlow`;
      g.fillText(name.toUpperCase(), (x + 0.5) * CELL[0], (y + 0.54) * CELL[1], CELL[0] - 8);
    }
    map.needsUpdate = true;
  };
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  draw();
  document.fonts?.load('700 37px Barlow', 'A0').then(draw, () => {});
  return { mat: app.engine.material({ map, rough: 0.45, metal: 0.2, glow: '#ffffff', glowPower: 0.1, name: 'club-plates' }), at };
}

export function createNotes(club, sounds) {
  const { app } = club, { THREE, scene } = app.engine, kit = app.props.kit;
  const recs = new Map(), moving = new Set(), color = new THREE.Color(), group = new THREE.Group();
  let shape = null, frames = null, bars = null, tags = null, sheet = null, room = 0, shown = [], dirty = false, seenX = 1e9, seenZ = 1e9;
  let near = [], nearAt = -1e9, wasX = 0, wasY = 0, wasZ = 0, quiet = 0;
  group.name = 'club.notes';
  scene.add(group);

  // ── drawing ─────────────────────────────────────────────────────────────
  /** Writes the matrix of a part that lies at (0, y, z) of a block. */
  function put(array, at, p, y, z) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), k = p.scale;
    array[at] = c * k; array[at + 1] = 0; array[at + 2] = -s * k; array[at + 3] = 0;
    array[at + 4] = 0; array[at + 5] = k; array[at + 6] = 0; array[at + 7] = 0;
    array[at + 8] = s * k; array[at + 9] = 0; array[at + 10] = c * k; array[at + 11] = 0;
    array[at + 12] = p.x + z * s * k; array[at + 13] = p.y + y * k; array[at + 14] = p.z + z * c * k; array[at + 15] = 1;
  }
  function tint(rec) { const what = blockOf(rec.prop.data.instrument, rec.note); rec.what = what; color.set(toneOf(what)); rec.r = color.r; rec.g = color.g; rec.b = color.b; }

  function grow(n) {
    room = Math.max(16, room * 2, n);
    shape ??= { frame: kit.join(frame(kit)).children[0], bar: kit.box(...BAR, null, null, { bevel: 0.022 }).geometry, light: app.engine.material({ color: '#ffffff', rough: 0.34, glow: true, glowPower: 0.42, name: 'club-bars' }) };
    for (const mesh of [frames, bars, tags]) mesh?.removeFromParent();
    frames?.dispose(); bars?.dispose(); tags?.geometry.dispose();
    frames = new THREE.InstancedMesh(shape.frame.geometry, shape.frame.material, room);
    bars = new THREE.InstancedMesh(shape.bar, shape.light, room * BARS);
    bars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * BARS * 3), 3);
    for (const a of [bars.instanceMatrix, bars.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry(), index = [];
    for (let i = 0; i < room; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(room * 4 * size), size));
    geo.setIndex(index);
    sheet ??= plates(app);
    tags = new THREE.Mesh(geo, sheet.mat);
    frames.boundingSphere = new THREE.Sphere(); bars.boundingSphere = new THREE.Sphere(); geo.boundingSphere = new THREE.Sphere();
    group.add(frames, bars, tags);
  }

  function plate(rec, i) {
    const { position, normal, uv } = tags.geometry.attributes, p = rec.prop, k = p.scale, c = Math.cos(p.yaw), s = Math.sin(p.yaw), [col, line] = sheet.at.get(rec.what.label) ?? [0, 0];
    const at = tags.position, z = (BACK + (BARS * PITCH + 0.03) / 2 + 0.5) / 2, y = TOP - 0.035 + 0.0095;
    [[-0.16, 0.038, 0, 1], [0.16, 0.038, 1, 1], [0.16, -0.038, 1, 0], [-0.16, -0.038, 0, 0]].forEach(([x, dz, u, v], n) => {
      const lz = z + dz;
      position.setXYZ(i * 4 + n, p.x + (x * c + lz * s) * k - at.x, p.y + y * k - at.y, p.z + (lz * c - x * s) * k - at.z);
      normal.setXYZ(i * 4 + n, 0, 1, 0);
      uv.setXY(i * 4 + n, (col + u) / COLS, 1 - (line + v) / LINES);
    });
  }
  /** The bars of one block as they are now. push 0..1 and light for each of them. */
  function draw(rec, now) {
    const matrix = bars.instanceMatrix.array, tone = bars.instanceColor.array, t = (now - rec.hit) / 1000, soft = !club.flashes();
    let busy = rec.on || t < LONG;
    for (let b = 0; b < BARS; b++) {
      const i = rec.slot * BARS + b, d = t - order(rec, b) * RUN;
      const press = d < 0 ? 0 : d < 0.04 ? d / 0.04 : rec.on ? 1 : Math.max(0, 1 - Math.max(0, d - 0.1) / 0.2) ** 2;
      const shine = d < 0 || d > LONG ? 0 : soft ? 0.35 * Math.min(1, d / 0.3) * Math.max(0, 1 - d / LONG) : Math.exp(-d * 4.6);
      const k = IDLE + (rec.on ? 0.5 : 0) + HOT * shine, white = 0.5 * shine;
      put(matrix, i * 16, rec.prop, TOP - 0.05 - DOWN * press, barZ(b));
      tone[i * 3] = rec.r * k + white; tone[i * 3 + 1] = rec.g * k + white; tone[i * 3 + 2] = rec.b * k + white;
    }
    return busy;
  }
  /** Which bar the light reaches first: it runs the way the feet run, and from the middle outwards when they cross the block. */
  const order = (rec, b) => (rec.way > 0 ? b : rec.way < 0 ? BARS - 1 - b : Math.abs(b - 2) * 1.6);

  function arrange(now) {
    dirty = false;
    const { x, z } = app.player;
    seenX = x; seenZ = z;
    shown = [];
    for (const rec of recs.values()) { rec.slot = -1; if ((rec.prop.x - x) ** 2 + (rec.prop.z - z) ** 2 < SEEN * SEEN) { rec.slot = shown.length; shown.push(rec); } }
    if (!shown.length) { group.visible = false; return; }
    if (shown.length > room) grow(shown.length);
    group.visible = true;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const { prop: p } of shown) {
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); z0 = Math.min(z0, p.z); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); z1 = Math.max(z1, p.z);
    }
    tags.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);        // the plates take their light from there
    for (const rec of shown) { put(frames.instanceMatrix.array, rec.slot * 16, rec.prop, 0, 0); plate(rec, rec.slot); draw(rec, now); }
    frames.count = shown.length; bars.count = shown.length * BARS;
    tags.geometry.setDrawRange(0, shown.length * 6);
    const wide = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 3;
    for (const mesh of [frames, bars]) { mesh.boundingSphere.center.copy(tags.position); mesh.boundingSphere.radius = wide; }
    tags.geometry.boundingSphere.radius = wide;
    frames.instanceMatrix.needsUpdate = true;
    for (const a of [bars.instanceMatrix, bars.instanceColor]) { a.clearUpdateRanges(); a.needsUpdate = true; }
    for (const name of ['position', 'normal', 'uv']) tags.geometry.attributes[name].needsUpdate = true;
    app.engine.lit(frames, { every: 600 }); app.engine.lit(bars, { every: 600 }); app.engine.lit(tags);
    bars.castShadow = tags.castShadow = false;
  }
  function glow(now) {
    let low = Infinity, high = -1;
    for (const rec of moving) {
      if (rec.slot < 0) { moving.delete(rec); continue; }
      const busy = draw(rec, now);
      low = Math.min(low, rec.slot); high = Math.max(high, rec.slot);
      if (!busy) moving.delete(rec);
    }
    if (high < 0) return;
    for (const [a, size] of [[bars.instanceMatrix, 16], [bars.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(low * BARS * size, (high - low + 1) * BARS * size); a.needsUpdate = true; }
  }

  // ── sounding ────────────────────────────────────────────────────────────
  const middle = p => [p.x, p.y + 0.3 * p.scale, p.z];
  function sound(rec, volume, when) {
    const v = sounds.voice(rec.prop.data.instrument, rec.what);
    app.audio.play(v.id, { when, at: middle(rec.prop), volume, rate: v.rate });
  }
  /** way: along which side of the block the feet run, -1, 0 or 1. when: server time, for what is still to come. */
  function hit(rec, volume, way = 0, when = club.now()) {
    sound(rec, volume, when);
    rec.way = way;
    rec.hit = performance.now() + Math.max(0, Math.min(1000, when - club.now()));
    if (rec.slot >= 0) moving.add(rec);
  }
  function strike(rec, way = 0) {
    hit(rec, 1, way);
    app.net.request(MSG.play, { id: rec.prop.id, note: rec.note }).catch(() => {});      // refused or lost: the others miss one note, nothing else
  }
  app.net.on(MSG.played, ({ id, by, when }) => {
    const rec = recs.get(id);
    if (!rec) return;
    if (by && !when) { const p = app.players.get(by), c = Math.cos(rec.prop.yaw), s = Math.sin(rec.prop.yaw), z = p ? p.vx * s + p.vz * c : 0, x = p ? p.vx * c - p.vz * s : 0; hit(rec, 0.85, Math.abs(z) > Math.abs(x) && Math.abs(z) > 1 ? Math.sign(z) : 0); } else hit(rec, 0.9, 0, when ?? undefined);
  });

  // ── feet ────────────────────────────────────────────────────────────────
  function look(now) {
    nearAt = now;
    const { x, y, z } = app.player;
    near = near.filter(r => r.on && recs.get(r.prop.id) === r);
    for (const r of recs.values()) if (!r.on && Math.abs(r.prop.x - x) < NEAR + r.prop.scale && Math.abs(r.prop.z - z) < NEAR + r.prop.scale && Math.abs(r.prop.y - y) < NEAR) near.push(r);
  }
  /** Every block sounds once when a foot comes onto it, and again only after the foot has left it. */
  function tread(x, y, z, grounded, silent) {
    for (let i = 0; i < near.length; i++) {
      const rec = near[i], p = rec.prop, k = p.scale, dx = x - p.x, dz = z - p.z, half = k / 2, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const lx = Math.abs(dx * c - dz * s), lz = Math.abs(dx * s + dz * c), over = y - p.y - TOP * k;
      if (!rec.on) {
        if (!grounded || lx > half || lz > half || over < -0.08 || over > 0.12) continue;
        rec.on = true;
        if (silent) continue;
        const { vx, vz } = app.player, along = vx * s + vz * c, across = vx * c - vz * s;
        strike(rec, Math.abs(along) > Math.abs(across) && Math.abs(along) > 0.6 ? Math.sign(along) : 0);
      } else if (!grounded || lx > half + EDGE || lz > half + EDGE || Math.abs(over) > 0.3) { rec.on = false; if (rec.slot >= 0) moving.add(rec); }
    }
  }
  function walk(now) {
    const { player } = app, { x, y, z } = player, way = Math.hypot(x - wasX, z - wasZ), jumped = way > 8 || Math.abs(y - wasY) > 8;
    if (now - nearAt > NEAR_MS || jumped) look(now);
    if (near.length) {
      const n = jumped ? 1 : Math.min(24, Math.max(1, Math.ceil(way / STEP))), silent = now < quiet;
      for (let i = 1; i <= n; i++) { const t = i / n; tread(wasX + (x - wasX) * t, wasY + (y - wasY) * t, wasZ + (z - wasZ) * t, player.grounded && player.mode !== 'seat', silent); }
    }
    wasX = x; wasY = y; wasZ = z;
  }
  app.bus.on('world:enter', () => { quiet = performance.now() + 400; nearAt = -1e9; });

  // ── tuning ──────────────────────────────────────────────────────────────
  let plateEl = null, saying = null, words = '';
  /** The block a builder is looking at, or null. */
  function target() {
    if (!recs.size) return null;
    const id = app.interact.current()?.id;
    const rec = id?.startsWith('prop:') ? recs.get(id.slice(5)) : null;
    return rec && app.player.can('build') && app.store.get('mode') !== 'build' ? rec : null;
  }
  function tune(by) {
    const rec = target();
    if (!rec) return;
    const n = notesOf(rec.prop.data.instrument);
    rec.note = (rec.note % n + by + n) % n;
    tint(rec);
    dirty = true;
    hit(rec, 0.8);
    clearTimeout(rec.timer);
    rec.timer = setTimeout(async () => {
      rec.timer = 0;
      const { id } = rec.prop, { note } = rec;
      try { await app.props.update(id, { data: { note } }); } catch (err) {
        if (recs.get(id) !== rec || rec.timer) return;
        rec.note = rec.prop.data.note; tint(rec); dirty = true;
        app.ui.toast(err.message, { kind: 'warn' });
      }
    }, REST_MS);
  }
  const when = () => target() !== null;
  app.input.action('club.tune', { label: 'Tune a note block up', group: 'Building', keys: ['KeyR'], pad: 'RB', when, touch: { label: 'Tune', order: 42 } }, { down: () => tune(1) });
  app.input.action('club.tuneDown', { label: 'Tune a note block down', group: 'Building', keys: ['Shift+KeyR'], pad: 'LB', when }, { down: () => tune(-1) });
  const strip = app.ui.hud({
    id: 'club.tune', slot: 'bottom', order: 1, modes: ['play'],
    mount(el) {
      const { h } = app.ui, up = h('kbd'), down = h('kbd'), name = h('b'), kind = h('span.dim');
      plateEl = h('div.club-tune', { hidden: true }, name, kind, h('span.club-tune-keys', null, up, 'up', down, 'down'));
      saying = { up, down, name, kind };
      el.append(plateEl);
      return () => { plateEl = saying = null; };
    },
  });
  function say() {
    if (!plateEl) return;
    const rec = target(), next = rec ? `${rec.what.label}|${rec.prop.data.instrument}` : '';
    if (next === words) return;
    words = next;
    plateEl.hidden = !rec;
    if (!rec) return;
    saying.name.textContent = rec.what.label;
    saying.name.style.color = toneOf(rec.what);
    saying.kind.textContent = INSTRUMENTS.find(i => i.value === rec.prop.data.instrument)?.label ?? '';
    saying.up.textContent = app.input.glyph('club.tune'); saying.down.textContent = app.input.glyph('club.tuneDown');
  }

  // ── every frame ─────────────────────────────────────────────────────────
  let frameNo = 0;
  app.engine.onUpdate(() => {
    if (!recs.size) { if (words) say(); return; }
    const now = performance.now();
    walk(now);
    if (!dirty && ++frameNo % 30 === 0 && (Math.abs(app.player.x - seenX) > AGAIN || Math.abs(app.player.z - seenZ) > AGAIN)) dirty = true;
    if (dirty) arrange(now);
    if (moving.size) glow(now);
    if (frameNo % 6 === 0) say();
  });
  app.bus.on('prop:update', ({ prop, patch }) => { const rec = prop.type === PROP.note ? recs.get(prop.id) : null; if (rec && Object.keys(patch).some(k => k !== 'data')) { rec.on = false; dirty = true; nearAt = -1e9; } });

  app.props.model(PROP.note, {
    build(k, data, prop) {
      if (!prop) {
        const what = blockOf(data.instrument, data.note), mat = k.mat({ color: toneOf(what), rough: 0.34, glow: true, glowPower: 0.25 }), out = frame(k);
        for (let b = 0; b < BARS; b++) out.add(k.box(...BAR, mat, [0, TOP - 0.05, barZ(b)], { bevel: 0.022 }));
        return out;
      }
      const rec = { prop, note: prop.data.note, what: null, r: 1, g: 1, b: 1, slot: -1, hit: -1e9, way: 0, on: false, timer: 0 };
      tint(rec);
      recs.set(prop.id, rec);
      dirty = true; nearAt = -1e9;
      return k.group();                                  // the block itself is drawn together with all the others
    },
    data(view, prop) {
      const rec = recs.get(prop.id);
      if (!rec) return;
      if (!rec.timer) rec.note = prop.data.note;
      tint(rec);
      dirty = true;
    },
    dispose(view, prop) {
      const rec = recs.get(prop.id);
      if (!rec) return;
      clearTimeout(rec.timer);
      recs.delete(prop.id); moving.delete(rec);
      dirty = true; nearAt = -1e9;
      if (!recs.size) { group.visible = false; shown = []; near = []; }
    },
    use(prop) { const rec = recs.get(prop.id); if (rec) strike(rec); },
  });

  return { recs, strike, strip, hits: () => [...moving].map(r => r.prop.id) };
}
