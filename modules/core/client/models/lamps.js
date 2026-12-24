// Lamps and the street clock.
import { Parts } from '../parts.js';

const IRON = '#23252f';
const IRON_HI = '#3a3d4b';
const BRASS = '#b98a45';
const SODIUM = '#ffb04a';
const WARM = '#ffd9a0';

/** Cast-iron foot shared by the tall lamps. */
function foot(p, r = 0.2) {
  p.lathe([[0, 0], [r, 0], [r, 0.08], [r * 0.72, 0.14], [r * 0.62, 0.5], [r * 0.8, 0.56], [r * 0.45, 0.66], [r * 0.36, 0.9]], IRON, undefined, { finish: 'gloss' });
}

export function lampStreet(kit) {
  const p = new Parts(kit);
  foot(p, 0.22);
  p.cyl(0.05, 0.08, 3.9, IRON, [0, 2.8, 0], { finish: 'gloss', seg: 8 });
  p.cyl(0.09, 0.09, 0.08, BRASS, [0, 1.9, 0], { finish: 'metal', seg: 10 });
  p.tube([[0, 4.7, 0], [0, 5.25, 0.08], [0, 5.48, 0.5], [0, 5.4, 0.95], [0, 5.2, 1.1]], 0.045, IRON, { finish: 'gloss', seg: 12 });
  p.tube([[0, 4.3, 0.05], [0, 4.7, 0.32], [0, 5.3, 0.42]], 0.025, IRON_HI, { finish: 'gloss', seg: 8, sides: 5 });
  p.lathe([[0.05, 0.3], [0.09, 0.26], [0.14, 0.14], [0.36, 0], [0.37, -0.03], [0.3, -0.01], [0.1, 0.1], [0, 0.11]], '#2f4a4c', [0, 4.95, 1.1], { finish: 'gloss', seg: 16 });
  p.ball(0.15, SODIUM, [0, 4.94, 1.1], { finish: { glow: 2.6 }, squash: 0.8 });
  return p.build();
}

export function lampGlobe(kit) {
  const p = new Parts(kit);
  foot(p, 0.24);
  p.cyl(0.055, 0.08, 2.5, IRON, [0, 2.1, 0], { finish: 'gloss', seg: 8 });
  p.lathe([[0.06, 0], [0.13, 0.05], [0.06, 0.14]], BRASS, [0, 3.2, 0], { finish: 'metal', seg: 10 });
  for (const side of [-1, 1]) {
    p.tube([[0, 3.05, 0], [0.32 * side, 2.98, 0], [0.56 * side, 3.1, 0], [0.56 * side, 3.28, 0]], 0.03, IRON, { finish: 'gloss' });
    p.lathe([[0.04, 0], [0.12, 0.04], [0.13, 0.09], [0.08, 0.1]], BRASS, [0.56 * side, 3.26, 0], { finish: 'metal', seg: 10 });
    p.ball(0.2, WARM, [0.56 * side, 3.53, 0], { finish: { glow: 1.7 } });
  }
  p.ball(0.24, WARM, [0, 3.56, 0], { finish: { glow: 1.7 } });
  p.lathe([[0.1, 0], [0.05, 0.05], [0.02, 0.18], [0, 0.2]], BRASS, [0, 3.78, 0], { finish: 'metal', seg: 8 });
  return p.build();
}

export function lampLow(kit) {
  const p = new Parts(kit);
  p.lathe([[0, 0], [0.17, 0], [0.17, 0.06], [0.12, 0.1], [0.11, 0.74], [0.14, 0.78], [0, 0.78]], IRON, undefined, { finish: 'gloss' });
  p.cyl(0.1, 0.1, 0.16, SODIUM, [0, 0.86, 0], { finish: { glow: 2 }, seg: 12 });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    p.box(0.025, 0.18, 0.025, IRON, [Math.cos(a) * 0.12, 0.86, Math.sin(a) * 0.12], { finish: 'gloss' });
  }
  p.lathe([[0.18, 0], [0.18, 0.03], [0.06, 0.11], [0, 0.12]], IRON_HI, [0, 0.94, 0], { finish: 'gloss' });
  return p.build();
}

export function lampWall(kit) {
  const p = new Parts(kit);
  p.box(0.16, 0.42, 0.05, BRASS, [0, 0.4, 0.025], { finish: 'metal', bevel: 0.01 });
  p.tube([[0, 0.45, 0.04], [0, 0.62, 0.2], [0, 0.62, 0.42], [0, 0.5, 0.5]], 0.024, IRON, { finish: 'gloss' });
  p.lathe([[0.03, 0.18], [0.07, 0.15], [0.22, 0], [0.225, -0.02], [0.17, 0], [0, 0.1]], '#7a2f3f', [0, 0.32, 0.5], { finish: 'gloss' });
  p.ball(0.09, SODIUM, [0, 0.29, 0.5], { finish: { glow: 2.4 }, detail: [8, 6] });
  return p.build();
}

// ── clock ─────────────────────────────────────────────────────────────────
const FACE_Y = 3.6;

/** The clock without its hands. */
export function clock(kit) {
  const p = new Parts(kit);
  foot(p, 0.26);
  p.cyl(0.07, 0.1, 2.2, IRON, [0, 1.95, 0], { finish: 'gloss', seg: 8 });
  p.lathe([[0.07, 0], [0.18, 0.05], [0.08, 0.14], [0.12, 0.2]], BRASS, [0, 2.9, 0], { finish: 'gloss' });
  p.cyl(0.58, 0.58, 0.34, IRON, [0, FACE_Y, 0], { finish: 'gloss', seg: 24, rot: [Math.PI / 2, 0, 0] });
  p.lathe([[0.07, 0], [0.13, 0.06], [0.04, 0.14], [0, 0.26]], BRASS, [0, FACE_Y + 0.55, 0], { finish: 'gloss', seg: 8 });
  for (const side of [1, -1]) {
    p.within({ at: [0, FACE_Y, 0], rot: [0, side > 0 ? 0 : Math.PI, 0] }, () => {
      p.cyl(0.5, 0.5, 0.02, '#ffe9c4', [0, 0, 0.175], { finish: { glow: 0.85 }, seg: 24, rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, long = i % 3 === 0;
        p.box(long ? 0.045 : 0.02, long ? 0.1 : 0.06, 0.01, IRON, [Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.19], { rot: [0, 0, -a], finish: 'gloss' });
      }
    });
  }
  return p;
}

const HANDS = [{ long: 0.32, wide: 0.05, z: 0.205, color: IRON, turns: 1 / 12 }, { long: 0.46, wide: 0.03, z: 0.225, color: '#8a2b3f', turns: 1 }];

/** A clock as an object of its own, for icons and ghosts: it says ten past ten, as clocks in shops do. */
export function clockAlone(kit) {
  const p = clock(kit);
  for (const side of [0, Math.PI]) for (const h of HANDS) {
    p.within({ at: [0, FACE_Y, 0], rot: [0, side, 0] }, () => p.within({ at: [0, 0, h.z], rot: [0, 0, -(10 + 1 / 6) * h.turns * Math.PI * 2] }, () => p.box(h.wide, h.long, 0.02, h.color, [0, h.long / 2 - 0.05, 0])));
  }
  return p.build();
}

/** The hands of all clocks of a world in one draw call. */
export function createHands(app) {
  const { engine } = app, { THREE } = engine, clocks = new Map(), m = new THREE.Matrix4(), part = new THREE.Matrix4(), size = new THREE.Matrix4(), color = new THREE.Color();
  let mesh = null, shown = NaN, stale = false;

  function make(n) {
    if (mesh) { mesh.removeFromParent(); engine.dispose(mesh); }
    mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), app.props.kit.mat({ own: true, rough: 0.72 }), n);
    mesh.name = 'core.batch hands';
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) mesh.setColorAt(i, color.set(HANDS[i % 2].color));
    engine.scene.add(mesh);
  }
  function draw(hour) {
    const n = clocks.size * 4, fresh = stale;
    stale = false;
    shown = hour;
    if (!mesh || mesh.instanceMatrix.count < n) make(Math.max(16, n * 2));
    let i = 0;
    for (const prop of clocks.values()) for (const side of [0, Math.PI]) for (const h of HANDS) {
      const k = prop.scale || 1;
      m.makeRotationY(prop.yaw + side).setPosition(prop.x, prop.y + FACE_Y * k, prop.z)
        .multiply(part.makeRotationZ(-hour * h.turns * Math.PI * 2).setPosition(0, 0, h.z * k))
        .multiply(size.makeScale(h.wide * k, h.long * k, 0.02 * k).setPosition(0, (h.long / 2 - 0.05) * k, 0));
      mesh.setMatrixAt(i++, m);
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (fresh) { engine.lit(mesh); mesh.castShadow = false; }
  }
  return {
    show(prop) { clocks.set(prop.id, prop); stale = true; },
    hide(id) { if (clocks.delete(id)) stale = true; },
    touch(id) { if (clocks.has(id)) stale = true; },
    /** hour: 0..24 */
    work(hour) { if (stale || (clocks.size && Math.abs(hour - shown) > 0.004)) draw(hour); },
  };
}
