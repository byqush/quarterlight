// How the gates, the tables of records and the trampolines look. Owner: W03.5.
// A gate says with its light what it is for you: the next one burns and holds a curtain of light, those behind you glow teal, all others are asleep.
import { FLIGHT, CLOTH, clockText } from '../../shared/defs/course.js';

const IRON = '#23252f', BRASS = '#b98a45', ENAMEL = '#f5ecdd', INK = '#0d1020', TEAL = '#38d6c4', BULB = '#ffd27a';
const NEARBY = 45;                       // metres in which sleeping gates can be seen by somebody who is not on their flight
const BLINK = 3.2;                       // times a second
const ARROW = [[0, 2.3], [1.15, 1.1], [0.42, 1.1], [0.42, 0], [-0.42, 0], [-0.42, 1.1], [-1.15, 1.1]];

/** Places every `gap` metres along the inside of the opening: up the left post, over the beam, down the right one. */
function bulbsAround(w, h, gap) {
  const out = [], n = Math.max(3, Math.round(h / gap)), k = Math.max(3, Math.round(w / gap));
  for (let i = 0; i < n; i++) out.push([-w / 2 - 0.02, h * (i + 0.5) / n], [w / 2 + 0.02, h * (i + 0.5) / n]);
  for (let i = 0; i < k; i++) out.push([-w / 2 + w * (i + 0.5) / k, h + 0.02]);
  return out;
}

export function gateModel(app, state) {
  const mats = new Map();                                 // course -> its four lights
  const lights = (kit, course) => {
    let m = mats.get(course);
    if (!m) {
      const { color } = FLIGHT[course], lamp = (c, power) => kit.mat({ color: c, glow: c, glowPower: power });
      mats.set(course, m = {
        next: lamp(BULB, 3), blink: lamp(BULB, 1.5), start: lamp(color, 1.7), passed: lamp(TEAL, 0.9), asleep: lamp(BULB, 0.16),
        sheet: kit.mat({ color, glow: color, glowPower: 0.75, opacity: 0.16, transparent: true, side: kit.THREE.DoubleSide }),
      });
    }
    return m;
  };

  function build(kit, data) {
    const { THREE } = kit, { course, n, last, w, h } = data, { name, color } = FLIGHT[course], m = lights(kit, course), big = w > 9;
    const t = big ? 0.42 : 0.3, iron = kit.mat({ color: IRON, rough: 0.3 }), brass = kit.mat({ color: BRASS, rough: 0.32, metal: 0.85 }), paint = kit.mat({ color, rough: 0.35 });
    const frame = kit.group();
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + t / 2 + 0.06);
      frame.add(kit.box(t, h + 0.3, 0.4, iron, [x, h / 2 + 0.15, 0]), kit.box(t + 0.14, 0.22, 0.56, brass, [x, 0.11, 0]), kit.box(t + 0.03, 0.9, 0.43, paint, [x, 1.5, 0]), kit.box(t + 0.06, 0.07, 0.46, brass, [x, 1.98, 0]), kit.box(t + 0.06, 0.07, 0.46, brass, [x, 1.02, 0]));
    }
    frame.add(kit.box(w + t * 2 + 0.3, 0.34, 0.44, iron, [0, h + 0.27, 0]), kit.box(w + t * 2 + 0.42, 0.07, 0.52, brass, [0, h + 0.47, 0]));

    const shape = new THREE.OctahedronGeometry(big ? 0.13 : 0.085, 0), bulbs = kit.group();
    shape.setAttribute('normal', shape.attributes.position.clone());
    shape.normalizeNormals();
    for (const [x, y] of bulbsAround(w, h, big ? 1 : 0.5)) for (const z of [-0.23, 0.23]) { const b = new THREE.Mesh(shape, m.asleep); b.position.set(x, y, z); bulbs.add(b); }
    // the first and the last gate carry a name, those between a number, readable from both sides
    const words = n === 0 ? name.toUpperCase() : last ? 'FINISH' : String(n), wide = n === 0 || last, plateW = wide ? Math.min(w * 0.94, 4.6) : 1.5, plateH = wide ? 1.05 : 0.95, y = h + 0.5 + plateH / 2;
    frame.add(kit.box(plateW, plateH, 0.26, n === 0 ? kit.mat({ color, rough: 0.2, glow: color, glowPower: 0.55 }) : kit.mat({ color: wide ? color : ENAMEL, rough: 0.2 }), [0, y, 0]), kit.box(plateW + 0.12, 0.07, 0.34, brass, [0, y + plateH / 2, 0]));
    if (FLIGHT[course].at?.[n]) {                           // from here the way goes up: an arrow over the number, burning like the bulbs
      const arrow = new THREE.ExtrudeGeometry(new THREE.Shape(ARROW.map(([ax, ay]) => new THREE.Vector2(ax, ay))), { depth: 0.2, bevelEnabled: false }), mesh = new THREE.Mesh(arrow, m.asleep);
      mesh.position.set(0, y + plateH / 2 + 0.25, -0.1);
      bulbs.add(mesh);
    }
    const lit = kit.join(bulbs).children[0], faces = [];
    for (const s of [1, -1]) {
      const text = kit.sign(words, { color: INK, size: 0.6 }), [tw, th] = text.userData.size;
      text.scale.setScalar(Math.min(plateW * 0.92 / tw, plateH * 1.25 / th));
      text.position.set(0, y, s * 0.137);
      if (s < 0) text.rotation.y = Math.PI;
      faces.push(text);
    }
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m.sheet);
    sheet.position.y = h / 2;
    sheet.visible = false;
    sheet.renderOrder = 4;
    const view = kit.group(kit.join(frame), lit, ...faces, sheet);
    view.userData = { lit, faces, sheet, now: '', m };
    return view;
  }

  function update(view, prop, dt, t) {
    const u = view.userData, { course, n } = prop.data, run = state.run, mine = run?.course === course;
    const next = mine && n === run.gate + 1, start = n === 0 && !run;
    let now = next ? (state.calm() || Math.floor(t * BLINK) % 2 ? 'next' : 'blink') : mine && n <= run.gate ? 'passed' : start ? 'start' : 'asleep';
    if (now === 'asleep' && n > 0 && !mine) { const { player } = app; if (Math.hypot(player.x - prop.x, player.y - prop.y, player.z - prop.z) > NEARBY || run) now = 'away'; }
    if (now === u.now) return;
    u.now = now;
    u.lit.visible = now !== 'away';
    for (const child of view.children) if (child !== u.sheet) child.visible = now !== 'away';
    if (now !== 'away') u.lit.material = u.m[now];
    u.sheet.visible = next || now === 'start';
  }
  return { build, update };
}

// ── table of records ──────────────────────────────────────────────────────
const LINES = 5;

export function recordsModel(app, state) {
  /** Five lines in the letters of a screen, so that the columns stand under each other. */
  function lines(course) {
    const top = app.store.get('state')?.[`motion.top.${course}`] ?? [];
    return Array.from({ length: LINES }, (_, i) => { const r = top[i]; return `${i + 1}  ${(r?.initials ?? '---').padEnd(3)}  ${(r ? clockText(r.ms) : '--.--').padStart(7)}`; }).join('\n');
  }
  function write(view, prop) {
    const u = view.userData, text = lines(prop?.data.course ?? 'stairs');
    if (u.text === text) return;
    u.text = text;
    if (u.sign) { u.sign.removeFromParent(); }
    u.sign = u.kit.sign(text, { color: '#8ff5df', size: 0.335, font: 'vt323', glow: 0.5 });
    const [w] = u.sign.userData.size;
    u.sign.scale.setScalar(Math.min(1, 2.5 / w));
    u.sign.position.set(0, 1.55, 0.115);
    view.add(u.sign);
  }
  return {
    build(kit, data, prop) {
      const { name, color } = FLIGHT[data.course], iron = kit.mat({ color: IRON, rough: 0.3 }), brass = kit.mat({ color: BRASS, rough: 0.32, metal: 0.85 }), body = kit.group();
      for (const x of [-1.36, 1.36]) body.add(kit.box(0.16, 3.2, 0.2, iron, [x, 1.6, 0]), kit.box(0.34, 0.12, 0.5, brass, [x, 0.06, 0]), kit.ball(0.12, brass, [x, 3.28, 0]));
      body.add(kit.box(2.66, 1.96, 0.14, kit.mat({ color: '#071512', rough: 0.15 }), [0, 1.55, 0.02]));
      for (const y of [0.54, 2.56]) body.add(kit.box(2.74, 0.09, 0.24, brass, [0, y, 0.02]));
      body.add(kit.box(2.74, 0.56, 0.2, kit.mat({ color, rough: 0.2 }), [0, 2.9, 0.02]));
      const title = kit.sign(name.toUpperCase(), { color: INK, size: 0.6 }), [tw] = title.userData.size;
      title.scale.setScalar(Math.min(1, 2.5 / tw));
      title.position.set(0, 2.9, 0.127);
      const view = kit.group(kit.join(body), title);
      view.userData = { kit, text: null, sign: null };
      write(view, prop ?? { data });
      return view;
    },
    update(view, prop) { write(view, prop); },
    use(prop) { state.records(prop.data.course); },
  };
}

// ── trampoline ────────────────────────────────────────────────────────────
export function trampolineModel(app, { onThrow }) {
  const RINGS = 5, SEG = 20;
  /** A round cloth that can be pressed in: rings around the middle, moved in y only. */
  function cloth(THREE) {
    const pos = [], idx = [], r0 = CLOTH.half * 0.86;
    pos.push(0, 0, 0);
    for (let r = 1; r <= RINGS; r++) for (let i = 0; i < SEG; i++) { const a = i / SEG * Math.PI * 2; pos.push(Math.cos(a) * r0 * r / RINGS, 0, Math.sin(a) * r0 * r / RINGS); }
    for (let i = 0; i < SEG; i++) idx.push(0, 1 + (i + 1) % SEG, 1 + i);
    for (let r = 1; r < RINGS; r++) for (let i = 0; i < SEG; i++) { const a = 1 + (r - 1) * SEG + i, b = 1 + (r - 1) * SEG + (i + 1) % SEG, c = a + SEG, d = b + SEG; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  return {
    build(kit, data) {
      const { THREE } = kit, iron = kit.mat({ color: IRON, rough: 0.3 }), brass = kit.mat({ color: BRASS, rough: 0.32, metal: 0.85 }), frame = kit.group(), r = CLOTH.half * 0.95, n = 12, y = CLOTH.top - 0.06;
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), rim = kit.box(0.17, 0.12, r * 2 * Math.tan(Math.PI / n) + 0.05, i % 2 ? iron : kit.mat({ color: ENAMEL, rough: 0.35 }), [x * r, y, z * r]);
        rim.rotation.y = -a;
        frame.add(rim);
        if (i % 3 === 0) frame.add(kit.cyl(0.05, 0.05, y, brass, [x * r, y / 2, z * r], 8), kit.cyl(0.12, 0.14, 0.05, iron, [x * r, 0.025, z * r], 10));
      }
      const skin = new THREE.Mesh(cloth(THREE), kit.mat({ color: data.color, rough: 0.85, glow: data.color, glowPower: 0.22, side: THREE.DoubleSide }));
      skin.position.y = CLOTH.top - 0.04;
      const mark = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.46, 24).rotateX(-Math.PI / 2), kit.mat({ color: ENAMEL, rough: 0.7, glow: ENAMEL, glowPower: 0.3 }));
      mark.position.y = CLOTH.top - 0.03;
      const view = kit.group(kit.join(frame), skin, mark);
      view.userData = { skin, mark, deep: 0, speed: 0, near: false };
      return view;
    },
    /** A spring of its own: pressed in by whoever lands, trembling afterwards. */
    update(view, prop, dt) {
      const u = view.userData, k = prop.scale || 1, half = CLOTH.half * k;
      let landed = 0;
      for (const q of app.players.all()) {
        if (Math.abs(q.x - prop.x) > half + 0.3 || Math.abs(q.z - prop.z) > half + 0.3) continue;
        const over = q.y - (prop.y + CLOTH.top * k), vy = q.me ? app.player.vy : q.vy;
        if (over < 0.75 && over > -0.4 && vy > 3) landed = Math.max(landed, vy);
      }
      if (landed && !u.near) { u.speed = -Math.min(9, 2.5 + landed * 0.22); onThrow(prop, landed); }
      u.near = landed > 0;
      if (!u.speed && !u.deep) return;
      const step = Math.min(dt, 0.05);
      u.speed += (-260 * u.deep - 7 * u.speed) * step;
      u.deep = Math.max(-0.42, Math.min(0.3, u.deep + u.speed * step));
      if (Math.abs(u.deep) < 0.003 && Math.abs(u.speed) < 0.05) u.deep = u.speed = 0;
      const at = u.skin.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) { const f = i ? Math.ceil(i / SEG) / RINGS : 0; at.setY(i, u.deep * (1 - f * f)); }
      at.needsUpdate = true;
      u.mark.position.y = CLOTH.top - 0.03 + u.deep * 0.93;
    },
  };
}
