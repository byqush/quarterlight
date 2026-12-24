// The things of the Unfinished World: lever, lamps, signs, frames of light, crate, broom, mast and the marquee. Owner: W13.4.
import { THING } from '../../shared/defs/craft.js';
import { lightOf, pointOf } from '../lib.js';
import { labelModel } from '../label.js';

const PLY = '#c49d68', PLY_DARK = '#8f6b40', BRASS = '#c89b4a', IRON = '#2b2d38', PAPER = '#f5ecdd', BULB = '#ffd27a', TEAL = '#38d6c4', ROSE = '#ff4f7b', INK = '#0d1020';
const SWING_MS = 1300;
const LINES = ['THE UNFINISHED', 'WORLD'];

/** The edges of a box as dashes, in one geometry. The corners are always whole, so that the eye finds the box. */
export function dashes(THREE, [w, h, d], thick = 0.07) {
  const pos = [], nor = [], index = [], one = new THREE.BoxGeometry(1, 1, 1), p = one.attributes.position, n = one.attributes.normal, size = [w, h, d], half = thick / 2;
  const bar = (at, dim) => {
    const base = pos.length / 3;
    for (let i = 0; i < p.count; i++) { pos.push(at[0] + p.getX(i) * dim[0], at[1] + p.getY(i) * dim[1], at[2] + p.getZ(i) * dim[2]); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    for (let i = 0; i < one.index.count; i++) index.push(base + one.index.getX(i));
  };
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3, count = Math.max(2, Math.round(size[axis])), step = size[axis] / count;
    for (const a of [half, size[u] - half]) for (const b of [half, size[v] - half]) for (let i = 0; i <= count; i++) {
      const long = i === 0 || i === count ? step * 0.3 : step * 0.5, at = [0, 0, 0], dim = [thick, thick, thick];
      at[axis] = i === 0 ? long / 2 : i === count ? size[axis] - long / 2 : i * step; at[u] = a; at[v] = b; dim[axis] = long;
      at[0] -= w / 2; at[2] -= d / 2;
      bar(at, dim);
    }
  }
  one.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index); g.computeBoundingSphere();
  return g;
}

/** Everything that changes looks at `stage`, see craft.js: front, rolling, runAt, passed(gap). */
export function registerThings(hunt, stage, act) {
  const { app } = hunt, { props } = app, id = (what, prop) => `hunt.craft.${what}:${prop.id}`;

  props.model(THING.lever, {
    build(kit) {
      const still = kit.group(), wood = kit.mat({ color: PLY, rough: 0.8 }), iron = kit.mat({ color: IRON, rough: 0.4, metal: 0.6 }), brass = kit.mat({ color: BRASS, rough: 0.3, metal: 0.8 });
      still.add(kit.box(0.86, 0.16, 0.62, kit.mat({ color: PLY_DARK, rough: 0.85 }), [0, 0.08, 0]), kit.box(0.66, 0.44, 0.46, wood, [0, 0.38, 0]), kit.box(0.1, 0.02, 0.36, iron, [0, 0.61, 0]));
      for (const x of [-0.27, 0.27]) still.add(kit.cyl(0.03, 0.03, 0.02, brass, [x, 0.38, 0.235], 8));
      const arm = kit.group();
      arm.add(kit.join(kit.group(kit.cyl(0.035, 0.045, 0.78, brass, [0, 0.4, 0]))), kit.ball(0.11, kit.mat({ color: ROSE, rough: 0.25 }), [0, 0.84, 0]));
      arm.position.y = 0.6;
      const view = kit.group(kit.join(still), arm, labelModel(kit, 'GO ON THEN', { size: 0.13, at: [0, 0.32, 0.232], color: '#8a2440' }));
      view.userData.arm = arm;
      return view;
    },
    update(view) {
      const t = (app.net.now() - stage.runAt) / SWING_MS, k = t < 0 || t > 1 ? 0 : Math.sin(Math.min(1, t * 1.6) * Math.PI) ** 0.7;
      view.userData.arm.rotation.x = -0.5 + k * 1.05;
    },
    use: prop => act.pull(prop),
  });

  props.model(THING.lamp, {
    build(kit, data) {
      const still = kit.group(), post = kit.mat({ color: PLY_DARK, rough: 0.7 }), brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.7 });
      still.add(kit.cyl(0.2, 0.26, 0.14, post, [0, 0.07, 0], 12), kit.cyl(0.06, 0.08, 2.4, post, [0, 1.3, 0], 8), kit.cyl(0.17, 0.1, 0.12, brass, [0, 2.5, 0], 12), kit.cyl(0.03, 0.2, 0.14, brass, [0, 2.98, 0], 12));
      const off = kit.mat({ color: '#6f6552', rough: 0.25 }), on = kit.mat({ color: BULB, glow: BULB, glowPower: 1.7 }), bulb = kit.ball(0.23, off, [0, 2.75, 0]);
      const view = kit.group(kit.join(still), bulb);
      view.userData = { bulb, on, off, lit: null, s: data.s, reach: 140 };
      return view;
    },
    update(view, prop) {
      const u = view.userData, lit = stage.front >= u.s;
      if (lit === u.lit) return;
      const news = u.lit === false && lit;
      u.lit = lit; u.bulb.material = lit ? u.on : u.off;
      const at = pointOf(prop, [0, 2.75, 0]);
      app.voxels.emitter(id('lamp', prop), lit ? at : null, lightOf('#ffc164', 13), { wave: news });
      if (news) act.lampLit(prop, at);
    },
    dispose(view, prop) { app.voxels.emitter(id('lamp', prop), null); },
  });

  props.model(THING.sign, { build(kit, data) {
    const still = kit.group(), label = labelModel(kit, data.text, { size: 0.24, at: [0, 1, 0.05] }), wide = Math.max(1.1, (label.geometry.parameters?.width ?? 2) + 0.24), wood = kit.mat({ color: PLY, rough: 0.8 });
    still.add(kit.box(wide, 0.48, 0.06, wood, [0, 1.12, 0.01]));
    for (const x of [-wide / 2 + 0.2, wide / 2 - 0.2]) still.add(kit.box(0.08, 1.3, 0.06, kit.mat({ color: PLY_DARK, rough: 0.85 }), [x, 0.64, -0.04]));
    return kit.group(kit.join(still), label);
  } });

  props.model(THING.frame, {
    build(kit, data) {
      const mat = kit.mat({ own: true, color: TEAL, glow: TEAL, glowPower: 1.5 }), mesh = new kit.THREE.Mesh(dashes(kit.THREE, data.box), mat), view = kit.group(mesh);
      mesh.castShadow = false;
      view.userData = { mat, mesh, n: data.n, how: null, reach: 160 };
      return view;
    },
    update(view, prop, dt, t) {
      // Only the frame whose turn it is burns; the others can be found and do not call.
      const u = view.userData, how = stage.passed(u.n) ? 0.2 : u.n === stage.next ? 1.6 : 0.42;
      if (how !== u.how) { u.how = how; u.mat.glowPower = how; }
      if (how === 1.6 && !hunt.calm()) u.mat.glowPower = 1.6 + 0.5 * Math.sin(t * 2.2);
      u.mesh.visible = !stage.home || app.store.get('mode') === 'build';
    },
  });

  props.model(THING.crate, {
    build(kit) {
      const still = kit.group(), wood = kit.mat({ color: '#a87d4d', rough: 0.85 }), sheet = kit.mat({ color: '#d9b47c', rough: 0.8 }), edge = kit.mat({ color: PLY_DARK, rough: 0.9 });
      for (const [y, m] of [[0.12, edge], [0.36, wood], [0.6, wood]]) still.add(kit.box(1.4, 0.2, 0.07, m, [0, y, 0.48]), kit.box(1.4, 0.2, 0.07, m, [0, y, -0.48]), kit.box(0.07, 0.2, 0.9, m, [0.68, y, 0]), kit.box(0.07, 0.2, 0.9, m, [-0.68, y, 0]));
      for (const x of [-0.68, 0.68]) for (const z of [-0.48, 0.48]) still.add(kit.box(0.1, 0.76, 0.1, edge, [x, 0.38, z]));
      for (let i = 0; i < 5; i++) { const s = kit.box(0.15, 0.9, 0.62, i % 2 ? sheet : wood, [-0.44 + i * 0.21, 0.55 + (i % 3) * 0.06, 0]); s.rotation.z = -0.06 + i * 0.03; still.add(s); }
      return kit.group(kit.join(still), labelModel(kit, 'WOOD. ANY WILL DO', { size: 0.13, at: [0, 0.42, 0.52] }));
    },
    use: prop => act.startBuilding(prop),
  });

  props.model(THING.broom, {
    build(kit) {
      const still = kit.group(), stick = kit.cyl(0.022, 0.026, 1.25, kit.mat({ color: '#b8432f', rough: 0.4 }), [0, 0.86, 0], 8), straw = kit.mat({ color: '#c9a24e', rough: 0.95 });
      still.add(stick, kit.cyl(0.07, 0.17, 0.34, straw, [0, 0.2, 0], 10), kit.cyl(0.055, 0.075, 0.07, kit.mat({ color: IRON, rough: 0.5 }), [0, 0.4, 0], 10), kit.cyl(0.3, 0.32, 0.05, kit.mat({ color: PLY_DARK, rough: 0.85 }), [0, 0.025, 0], 16));
      return kit.join(still);
    },
    use: prop => act.sweep(prop),
  });

  props.model(THING.mast, { build(kit) {
    const { THREE } = kit, still = kit.group(), wood = kit.mat({ color: PLY_DARK, rough: 0.75 }), brass = kit.mat({ color: BRASS, rough: 0.3, metal: 0.8 });
    still.add(kit.cyl(0.5, 0.6, 0.5, wood, [0, 0.25, 0], 12), kit.cyl(0.1, 0.18, 11, wood, [0, 5.8, 0], 10), kit.ball(0.2, brass, [0, 11.4, 0]), kit.box(1.6, 0.1, 0.1, wood, [0.7, 9.2, 0]));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.1), kit.mat({ color: ROSE, rough: 0.9, side: THREE.DoubleSide }));
    flag.position.set(1.45, 10.4, 0);
    const view = kit.group(kit.join(still), flag, kit.ball(0.26, kit.mat({ color: BULB, glow: BULB, glowPower: 1.7 }), [1.45, 8.9, 0]));
    view.userData.reach = 140;
    return view;
  } });

  // The marquee: a dark board with dead bulbs. Once the coin is in, the bulbs catch one after another and the name stands there.
  props.model(THING.front, {
    build(kit, data, prop) {
      const { THREE } = kit, still = kit.group(), W = 24, H = 8.6, frame = kit.mat({ color: '#e6a637', rough: 0.4 });
      still.add(kit.box(W, H, 0.5, kit.mat({ color: INK, rough: 0.6 }), [0, H / 2, 0.3]));
      for (const [w, h, x, y] of [[W + 0.6, 0.4, 0, 0], [W + 0.6, 0.4, 0, H], [0.4, H, -W / 2, H / 2], [0.4, H, W / 2, H / 2]]) still.add(kit.box(w, h, 0.9, frame, [x, y, 0.35]));
      const words = kit.group(), glow = [];
      LINES.forEach((line, i) => { const s = kit.sign(line, { color: BULB, size: 3, glow: 0.14 }); s.position.set(0, H - 1.75 - i * 2.35, 0.6); const [w] = s.userData.size; s.scale.setScalar(Math.min(1, (W - 1.4) / w)); words.add(s); glow.push(s); });
      const places = [], step = 1.2;
      for (let x = -W / 2 + step / 2; x < W / 2; x += step) places.push([x, 0], [x, H]);
      for (let y = step; y < H - 0.4; y += step) places.push([-W / 2, y], [W / 2, y]);
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), kit.mat({ own: true, color: '#ffffff', glow: true, glowPower: 1.3 }), places.length), m = new THREE.Matrix4();
      places.forEach(([x, y], i) => { bulbs.setMatrixAt(i, m.makeTranslation(x, y, 0.84)); bulbs.setColorAt(i, new THREE.Color('#2a211b')); });
      bulbs.castShadow = false;
      const view = kit.group(kit.join(still), words, bulbs);
      view.userData = { words, bulbs, by: null, byText: '', lit: -1, places, reach: 170, color: new THREE.Color(), steady: false };
      if (prop) this.data(view, prop);
      return view;
    },
    data(view, prop) {
      const u = view.userData, { by } = prop.data;
      if (by === u.byText) return;
      u.byText = by;
      if (u.by) { u.words.remove(u.by); u.by = null; }
      if (!by) return;
      const s = props.kit.sign(by, { color: PAPER, size: 1.35, font: 'barlow' });
      s.scale.setScalar(Math.min(1, 22.4 / s.userData.size[0]));
      s.position.set(0, 1.55, 0.6);
      u.by = s; u.words.add(s);
    },
    update(view, prop, dt, t) {
      const u = view.userData, on = stage.homeFor();          // seconds since the coin went in, negative while it has not
      if (on < 0 && u.lit === 0) return;
      if (on > 3 && u.steady && Math.floor(t * 2.5) === u.beat) return;
      u.beat = Math.floor(t * 2.5); u.steady = on > 3;
      const n = u.places.length, flash = hunt.flashes() && !hunt.calm();
      for (let i = 0; i < n; i++) {
        const [x] = u.places[i], k = Math.max(0, Math.min(1, (on - 0.3 - Math.abs(x) / 14) * 5)), chase = flash && on > 2 && (i + u.beat) % 3 === 0 ? 0.45 : 1;
        u.bulbs.setColorAt(i, u.color.setRGB(0.024 + 1.0 * k * chase, 0.016 + 0.66 * k * chase, 0.012 + 0.2 * k * chase));
      }
      u.bulbs.instanceColor.needsUpdate = true;
      const lit = on > 1.1 ? 1 : 0;
      u.words.visible = lit === 1 && (!flash || on > 1.75 || Math.floor(on * 14) % 3 !== 0);
      if (lit === u.lit) return;
      u.lit = lit;
      for (const [k, x] of [[0, -8], [1, 0], [2, 8]]) app.voxels.emitter(`${id('front', prop)}.${k}`, lit ? pointOf(prop, [x, 2.4, 2]) : null, lightOf(BULB, 12), { wave: on < 4 });
    },
    dispose(view, prop) { for (const k of [0, 1, 2]) app.voxels.emitter(`${id('front', prop)}.${k}`, null); },
  });
}
