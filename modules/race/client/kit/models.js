// How the racing shelf looks: pieces of road, their legs, the start arch, the checkpoint and the cart stand. Owner: W14.5.
//
// A road that lies in the world is not drawn by its prop: the lacquer of client/strip.js needs more about every corner than a melted prop keeps. So the props of the pieces
// are nearly empty, and createRoads() draws all pieces of a kind with one call. The ghost in the hand and the picture on the shelf are the real shape in plain colours.
import { PROP } from '../../shared/ids.js';
import { isPiece, localRibbon, network, openEnds } from '../../shared/defs/kit.js';
import { nextGate } from '../../shared/track.js';
import { PART, stripGeometry, stripMaterial } from '../strip.js';

const INK = '#17131f', STEEL = '#3b3350', EMBER = '#ff7a3d', BULB = '#ffd27a', TEAL = '#38d6c4', PAPER = '#f5ecdd';
const THICK = 0.18, KEEL = 0.75;             // of client/strip.js: the wall across, and how deep the belly hangs
const ACROSS = [-1, -0.94, -0.75, -0.5, 0.5, 0.75, 0.94, 1];             // the same corners as the deck there, or the lid would stick out of the road
const DASH = 6;                              // metres after which the painted lines repeat
const ROWS = { [PROP.straight]: 4, [PROP.boost]: 4, [PROP.jump]: 0.5, [PROP.bend]: 1, [PROP.ramp]: 1, [PROP.loop]: 1 };      // metres between two rows of corners
const LEG = { every: 8, side: 3.4, from: 1.1, most: 60 };        // metres: between two pairs of legs, from the middle, height from which a road needs them, longest
const SPARE = 24;                            // pieces of a kind that can still be added before the buffers are made anew

// ── the shape of a piece ────────────────────────────────────────────────────
/** The strip of a type with both ends closed, its lines stretched so that they go on without a break in the next piece. */
function pieceGeometry(THREE, type) {
  const r = localRibbon(type), every = ROWS[type], g = stripGeometry(THREE, r, { every, patches: r.pads.map(p => ({ ...p, part: PART.pad })) });
  const whole = Math.max(1, Math.round(r.length / DASH)) * DASH / r.length, road = g.attributes.road, rows = Math.round(r.length / every), step = r.length / rows, f = {};
  for (let i = 0; i < road.count; i++) road.setX(i, road.getX(i) * whole);
  const lists = { position: [], normal: [], color: [], road: [], strip: [] }, idx = [...g.index.array];
  let n = g.attributes.position.count;
  /** A lid across the road at s. way: 1 looks ahead, -1 back. mark: which line of the paint it gets, so an open end glows and the edge of a gap does not. */
  const lid = (s, way, mark) => {
    r.at(s, f);
    const top = r.rise(f.half, f.half, f.curl), low = top * 0.55 - 0.35, line = [[0, -KEEL], [-f.half - THICK, low], ...ACROSS.map(k => [k * f.half, r.rise(k * f.half, f.half, f.curl) - 0.01]), [f.half + THICK, low]], first = n;
    for (const [u, v] of line) {
      lists.position.push(f.x + f.rx * u + f.ux * v, f.y + f.ry * u + f.uy * v, f.z + f.rz * u + f.uz * v);
      lists.normal.push(f.tx * way, f.ty * way, f.tz * way); lists.color.push(0.75, 0.36, 0.2); lists.road.push(mark, u); lists.strip.push(v, u / f.half, PART.side);
      n++;
    }
    for (let i = 1; i < line.length - 1; i++) if (way > 0) idx.push(first, first + i, first + i + 1); else idx.push(first, first + i + 1, first + i);
  };
  lid(0, -1, 0); lid(r.length, 1, 0);
  for (const [a, b] of r.gaps) { lid(Math.floor(a / step) * step, 1, DASH / 2); lid(Math.ceil(b / step) * step, -1, DASH / 2); }
  for (const [name, list] of Object.entries(lists)) {
    const old = g.attributes[name], all = new Float32Array(old.array.length + list.length);
    all.set(old.array); all.set(list, old.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(all, old.itemSize));
  }
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The frame that carries the top of the loop. */
function gantry(kit) {
  const steel = kit.mat({ color: STEEL, rough: 0.5, metal: 0.4 }), lamp = kit.mat({ color: BULB, glow: true, glowPower: 1.1 }), out = kit.group(kit.box(18.9, 0.34, 0.34, steel, [0, 14.2, 0]));
  for (const x of [-9.2, 9.2]) {
    out.add(kit.box(0.42, 14.3, 0.42, steel, [x, 7.15, 0]), kit.box(1.1, 0.2, 1.6, steel, [x, 0.1, 0]));
    for (let y = 1.6; y < 14; y += 1.5) out.add(kit.ball(0.075, lamp, [x + Math.sign(x) * 0.24, y, 0]));
  }
  for (const x of [-3, 3]) out.add(kit.box(0.22, 0.5, 0.5, steel, [x, 14.02, 0]));
  return out;
}

// ── all roads of the world ──────────────────────────────────────────────────
export function createRoads(race) {
  const { app } = race, { THREE } = app.engine, group = new THREE.Group(), kinds = new Map(), m4 = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  let plain = null, quick = null, legs = null, marks = null, building = false;
  group.name = 'race.kit.roads';
  app.engine.scene.add(group);

  /** One mesh for many of the same, with room for a few more. */
  function many(old, geometry, material, list, write, lit = true) {
    let mesh = old;
    if (!mesh || mesh.instanceMatrix.count < list.length) {
      if (mesh) { mesh.removeFromParent(); mesh.dispose(); }
      mesh = new THREE.InstancedMesh(mesh?.geometry ?? geometry(), material, list.length + SPARE);
      group.add(mesh);
    }
    list.forEach((e, i) => { write(e, m4); mesh.setMatrixAt(i, m4); });
    mesh.count = list.length;
    mesh.visible = list.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (list.length) mesh.computeBoundingSphere();
    if (lit) app.engine.lit(mesh, { every: 1500 });
    return mesh;
  }
  const stand = (p, m) => m.compose(at.set(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.yaw), size.set(1, 1, 1));

  /** Where roads hang in the air something carries them, unless another road runs below. */
  function legsOf(pieces) {
    const out = [], f = {}, foot = {};
    for (const { prop, ribbon: r } of pieces) {
      const n = Math.max(1, Math.round(r.length / LEG.every));
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * r.length / n;
        r.at(s, f);
        if (f.uy < 0.93 || r.isGap(s) || (prop.type === PROP.loop && f.y - prop.y > 3)) continue;
        for (const side of [-1, 1]) {
          r.point(s, side * Math.min(LEG.side, f.half - 1), -0.5, foot);
          const hit = app.physics.ray([foot.x, foot.y - 0.3, foot.z], [0, -1, 0], LEG.most, { props: false }), down = hit ? hit.point[1] : null;
          if (down === null || foot.y - down < LEG.from) continue;
          if (pieces.some(q => q.ribbon !== r && over(q.ribbon, foot, down))) continue;
          out.push({ x: foot.x, z: foot.z, low: down - 0.2, high: foot.y });
        }
      }
    }
    return out;
  }
  function over(r, p, low) {
    for (let i = 0; i < r.count; i += 2) if (r.py[i] < p.y - 0.5 && r.py[i] > low - 0.5 && (r.px[i] - p.x) ** 2 + (r.pz[i] - p.z) ** 2 < 34) return true;
    return false;
  }

  function arrow() {
    const s = new THREE.Shape();
    s.moveTo(0, 1.5); s.lineTo(1.5, 0); s.lineTo(0.7, 0); s.lineTo(0.7, -1.2); s.lineTo(-0.7, -1.2); s.lineTo(-0.7, 0); s.lineTo(-1.5, 0); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);                                                         // it lies flat now and points towards -Z
    return g;
  }
  let ends = [];
  function markEnds(pieces) {
    if (pieces) ends = openEnds(pieces);
    const shown = building ? ends : [];
    if (!shown.length && !marks) return;
    marks = many(marks, arrow, marks?.material ?? app.engine.material({ color: TEAL, glow: true, glowPower: 0.55, name: 'race.end' }), shown, (e, m) => m.compose(at.set(e.x + e.dx * 1.3, e.y + 0.35, e.z + e.dz * 1.3), turn.setFromAxisAngle(UP, Math.atan2(-e.dx, -e.dz)), size.set(0.6, 0.6, 0.6)), false);
    marks.castShadow = false;
  }

  function rebuild() {
    const props = race.inChutes() ? [] : app.props.all().filter(p => isPiece(p.type));
    if (!props.length && !kinds.size) return;
    if (!plain) {
      plain = stripMaterial(app);
      plain.uniforms.uFlow.value = 0;                                                // light that runs would jump from piece to piece
      quick = stripMaterial(app, { edge: '#ffb04a' });
    }
    quick.uniforms.uFlow.value = race.flashes() ? 1 : 0;
    const by = new Map([...kinds.keys()].map(type => [type, []]));
    for (const p of props) { if (!by.has(p.type)) by.set(p.type, []); by.get(p.type).push(p); }
    for (const [type, list] of by) kinds.set(type, many(kinds.get(type), () => pieceGeometry(THREE, type), type === PROP.boost ? quick : plain, list, stand));
    const pieces = network(props), poles = legsOf(pieces);
    if (poles.length || legs) {
      legs = many(legs, () => new THREE.CylinderGeometry(0.17, 0.24, 1, 10), legs?.material ?? app.engine.material({ color: STEEL, rough: 0.5, metal: 0.4 }), poles,
        (p, m) => m.compose(at.set(p.x, (p.low + p.high) / 2, p.z), turn.identity(), size.set(1, p.high - p.low, 1)));
    }
    markEnds(pieces);
  }

  return {
    rebuild,
    /** While somebody builds, arrows show where a road is open. */
    set building(on) { if (building !== on) { building = on; markEnds(null); } },
    steady(on) { if (quick) quick.uniforms.uFlow.value = on ? 0 : 1; },
    /** For tests: pieces, legs and open ends that are drawn now. */
    count: () => ({ pieces: [...kinds.values()].reduce((n, m) => n + m.count, 0), legs: legs?.count ?? 0, ends: ends.length }),
    clear() {
      for (const mesh of [...group.children]) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
      for (const m of [plain, quick, legs?.material, marks?.material]) m?.dispose();
      kinds.clear();
      plain = quick = legs = marks = null;
      ends = [];
    },
  };
}

// ── the things that stand at the road ───────────────────────────────────────
/** The sentence of the arch on two or three lines. */
function lines(text, wide = 30) {
  const out = [''];
  for (const word of text.split(' ')) if (out.at(-1).length + word.length > wide) out.push(word); else out[out.length - 1] += `${out.at(-1) ? ' ' : ''}${word}`;
  return out.join('\n');
}
/** A sign no wider than `wide` metres. */
function fitted(kit, text, wide, opts) {
  const s = kit.sign(text, opts), [w] = s.userData.size;
  return w <= wide ? s : kit.sign(text, { ...opts, size: opts.size * wide / w });
}
/** The same thing towards both sides of the road. */
function bothSides(kit, make, y, z) {
  const front = make(), back = make();
  front.position.set(0, y, z);
  back.position.set(0, y, -z);
  back.rotation.y = Math.PI;
  return kit.group(front, back);
}

export function addModels(race) {
  const { app } = race, { THREE } = app.engine, seen = { run: null, id: null };

  /** Without the paint of the shader: a violet deck, tubes of ember, and pads one can tell from afar. */
  function plainly(g) {
    const tones = { [PART.deck]: [0.2, 0.15, 0.3], [PART.wall]: [0.55, 0.2, 0.1], [PART.cap]: [1, 0.42, 0.16], [PART.side]: [0.3, 0.16, 0.22], [PART.belly]: [0.1, 0.08, 0.14], [PART.pad]: [1, 0.78, 0.36] }, { strip, color } = g.attributes;
    for (let i = 0; i < color.count; i++) { const part = strip.getZ(i), edge = part === PART.deck && Math.abs(strip.getY(i)) > 0.9; color.setXYZ(i, ...(edge ? tones[PART.cap] : tones[part] ?? tones[PART.deck])); }
    return g;
  }
  for (const type of [PROP.straight, PROP.bend, PROP.ramp, PROP.loop, PROP.jump, PROP.boost]) app.props.model(type, {
    build(kit, data, prop) {
      const more = type === PROP.loop ? gantry(kit) : null;
      if (prop) return kit.group(more);                                              // its road is drawn by createRoads()
      return kit.group(new THREE.Mesh(plainly(pieceGeometry(THREE, type)), kit.mat({ vertexColors: true, own: true, rough: 0.45 })), more);
    },
  });

  /** Two rows of squares across the road. bent: they follow the hollow of a road, or lie flat on the ground. */
  function chequer(bent) {
    const road = localRibbon(PROP.straight), pos = [], nor = [], col = [], idx = [], n = 20, wide = 9.4;
    for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
      const a = (i / n - 0.5) * wide, b = ((i + 1) / n - 0.5) * wide, z = (row - 1.5) * 0.47, y = u => (bent ? road.rise(u, 5, 0.2) : 0) + 0.04, c = (row + i) % 2 ? [0.9, 0.85, 0.76] : [0.03, 0.025, 0.04], k = pos.length / 3;
      for (const [u, d] of [[a, 0.47], [b, 0.47], [a, 0], [b, 0]]) { pos.push(u, y(u), z + d); nor.push(0, 1, 0); col.push(...c); }
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    g.setIndex(idx);
    return g;
  }

  app.props.model(PROP.start, {
    build(kit, data) {
      const steel = kit.mat({ color: STEEL, rough: 0.45, metal: 0.3 }), dark = kit.mat({ color: INK, rough: 0.6 }), edge = kit.mat({ color: EMBER, glow: true, glowPower: 1 }), on = kit.mat({ color: BULB, glow: true, glowPower: 1.5 }), off = kit.mat({ color: '#6a5a44', rough: 0.4 });
      const frame = kit.group(), lit = kit.group(), dim = kit.group(), laps = data.end === 'last' ? 'ONE WAY' : `${data.laps} ${data.laps === 1 ? 'LAP' : 'LAPS'}`;
      for (const x of [-5.85, 5.85]) frame.add(kit.box(0.5, 6.9, 0.5, steel, [x, 2.65, 0]), kit.box(0.08, 5.2, 0.54, edge, [x - Math.sign(x) * 0.26, 2.4, 0]), kit.box(1, 0.16, 1.1, dark, [x, 0.08, 0]));
      frame.add(kit.box(12.2, 1.5, 0.44, dark, [0, 5.75, 0]), kit.box(12.4, 0.1, 0.52, steel, [0, 6.52, 0]), kit.box(12.4, 0.1, 0.52, steel, [0, 4.98, 0]));
      for (const [set, mat] of [[lit, on], [dim, off]]) for (const z of [-0.27, 0.27]) for (let i = 0; i < 22; i++) for (const y of [5.14, 6.36]) set.add(kit.ball(0.065, mat, [(i / 21 - 0.5) * 11.7, y, z]));
      const title = String(data.name || 'START').toUpperCase();
      frame.add(bothSides(kit, () => fitted(kit, title, 7.6, { color: PAPER, size: 1.25 }), 5.78, 0.235));
      frame.add(bothSides(kit, () => { const s = fitted(kit, laps.replace(' ', '\n'), 1.9, { color: BULB, size: 0.62 }), box = kit.group(s); s.position.x = 4.75; return box; }, 5.75, 0.235));
      const view = kit.group(kit.join(frame), kit.join(lit), kit.join(dim)), [, lamps, dull] = view.children, paint = kit.mat({ vertexColors: true, own: true, rough: 0.5 });
      const bent = new THREE.Mesh(chequer(true), paint), flat = new THREE.Mesh(chequer(false), paint), note = kit.group();
      dull.visible = flat.visible = false;
      view.add(bent, flat, note);
      Object.assign(view.userData, { kit, lamps, dull, bent, flat, note, layout: null, text: '' });
      return view;
    },
    update(view, prop) {
      const u = view.userData, layout = race.layout();
      if (u.layout === layout) return;
      u.layout = layout;
      const text = layout.problems.find(p => p.id === prop.id)?.text ?? '', on = layout.road?.near(prop.x, prop.y + 0.2, prop.z, {}) ?? false;
      u.bent.visible = !!on; u.flat.visible = !on;
      u.lamps.visible = !text; u.dull.visible = !!text;
      if (text === u.text) return;
      u.text = text;
      app.engine.dispose(u.note);
      u.note = u.kit.group(text ? bothSides(u.kit, () => u.kit.sign(lines(text), { color: PAPER, back: '#7c2743', size: 0.42, font: 'barlow' }), 3.3, 0.1) : null);
      view.add(u.note);
      app.engine.lit(u.note);
    },
  });

  /** The prop of the checkpoint I drive to now. Worked out once for each message about my run. */
  function next() {
    const { run } = race;
    if (seen.run !== run) { const track = run && race.track(run.track); seen.run = run; seen.id = track ? nextGate(track, run)?.gate.prop ?? null : null; }
    return seen.id;
  }
  app.props.model(PROP.gate, {
    build(kit, data) {
      const steel = kit.mat({ color: STEEL, rough: 0.45, metal: 0.3 }), frame = kit.group(), calm = kit.group(), bright = kit.group();
      for (const x of [-5.75, 5.75]) frame.add(kit.box(0.26, 5.3, 0.26, steel, [x, 1.85, 0]), kit.box(0.7, 0.12, 0.7, steel, [x, 0.06, 0]));
      frame.add(kit.box(11.7, 0.2, 0.2, steel, [0, 4.45, 0]), kit.box(1.7, 1.1, 0.16, kit.mat({ color: INK, rough: 0.6 }), [0, 4.35, 0]));
      for (const [set, color, power] of [[calm, TEAL, 0.75], [bright, BULB, 2]]) {
        const tube = kit.mat({ color, glow: true, glowPower: power });
        for (const x of [-5.6, 5.6]) set.add(kit.cyl(0.05, 0.05, 4.2, tube, [x, 2.2, 0]));
        for (const x of [-3.2, 3.2]) set.add(kit.box(4.6, 0.08, 0.08, tube, [x, 4.31, 0]));
        set.add(bothSides(kit, () => fitted(kit, String(data.n), 1.3, { color: set === calm ? TEAL : BULB, size: 1.15, glow: set === calm ? 0.3 : 0.7 }), 4.36, 0.09));
      }
      const view = kit.group(kit.join(frame), kit.join(calm), kit.join(bright));
      [, view.userData.calm, view.userData.bright] = view.children;
      view.userData.bright.visible = false;
      return view;
    },
    update({ userData: u }, prop) { const mine = next() === prop.id; if (u.bright.visible !== mine) { u.bright.visible = mine; u.calm.visible = !mine; } },
  });

  app.props.model(PROP.stand, {
    build(kit) {
      const steel = kit.mat({ color: STEEL, rough: 0.45, metal: 0.3 }), dark = kit.mat({ color: INK, rough: 0.6 }), edge = kit.mat({ color: EMBER, glow: true, glowPower: 0.9 }), lamp = kit.mat({ color: BULB, glow: true, glowPower: 1.3 }), cloth = kit.mat({ color: '#b5442f', rough: 0.85 }), pale = kit.mat({ color: '#e9d9bd', rough: 0.85 });
      const out = kit.group(kit.box(3.3, 0.06, 3.7, dark, [0, 0.03, 0]), kit.box(3, 2.3, 0.12, steel, [0, 1.2, -1.75]), kit.box(3.3, 0.08, 0.1, edge, [0, 0.05, 1.85]));
      for (const x of [-1.6, 1.6]) out.add(kit.box(0.1, 0.05, 3.6, edge, [x, 0.06, 0]), kit.box(0.14, 2.75, 0.14, steel, [x * 0.94, 1.38, -1.7]));
      for (let i = 0; i < 6; i++) { const strip = kit.box(0.58, 0.05, 2.5, i % 2 ? cloth : pale, [(i - 2.5) * 0.58, 2.72, -0.55]); strip.rotation.x = 0.1; out.add(strip); }
      for (let i = 0; i < 7; i++) out.add(kit.ball(0.055, lamp, [(i - 3) * 0.5, 2.5, 0.68]));
      const name = kit.sign('CARTS', { color: BULB, size: 0.8, glow: 0.35 });
      name.position.set(0, 1.72, -1.68);
      for (let i = 0; i < 3; i++) { const a = kit.box(0.7, 0.02, 0.12, lamp, [-0.22, 0.07, 0.35 + i * 0.5]), b = kit.box(0.7, 0.02, 0.12, lamp, [0.22, 0.07, 0.35 + i * 0.5]); a.rotation.y = -0.6; b.rotation.y = 0.6; out.add(a, b); }
      out.add(name);
      return kit.group(kit.join(out));
    },
  });
}
