// Street furniture: seats, boxes, planters, awnings, machines and the fountain.
import { rng } from '../../../../shared/rng.js';
import { Parts, fit } from '../parts.js';
import { coinFace } from './coin.js';

const IRON = '#23252f';
const BRASS = '#b98a45';
const BULB = '#ffd27a';

export function bench(kit, data = {}) {
  const p = new Parts(kit), wood = data.color ?? '#a5532f';
  for (const x of [-0.85, 0.85]) {
    p.tube([[x, 0, 0.32], [x, 0.3, 0.28], [x, 0.42, 0.05], [x, 0.36, -0.2], [x, 0, -0.32]], 0.03, IRON, { finish: 'gloss', seg: 12, sides: 5 });
    p.tube([[x, 0.4, -0.16], [x, 0.7, -0.27], [x, 0.93, -0.34]], 0.028, IRON, { finish: 'gloss', seg: 6, sides: 5 });
    p.tube([[x, 0.42, 0.24], [x, 0.63, 0.26], [x, 0.66, 0.05], [x, 0.66, -0.24]], 0.024, IRON, { finish: 'gloss', seg: 9, sides: 5 });
  }
  for (let i = 0; i < 4; i++) p.box(2.1, 0.04, 0.115, wood, [0, 0.455 - (i === 3 ? 0.012 : 0), 0.24 - i * 0.135], { finish: 'wood' });
  for (let i = 0; i < 3; i++) p.box(2.1, 0.115, 0.035, wood, [0, 0.6 + i * 0.145, -0.225 - i * 0.05], { finish: 'wood', rot: [-0.33, 0, 0] });
  return p.build();
}

export function chair(kit, data = {}) {
  const p = new Parts(kit), paint = data.color ?? '#38d6c4';
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.tube([[x * 0.21, 0, z * 0.21], [x * 0.17, 0.44, z * 0.17]], 0.014, IRON, { finish: 'gloss', seg: 1, sides: 5 });
  p.box(0.42, 0.035, 0.42, paint, [0, 0.455, 0], { finish: 'gloss', bevel: 0.012 });
  p.tube([[-0.18, 0.46, -0.19], [-0.19, 0.8, -0.24], [-0.1, 0.9, -0.25], [0.1, 0.9, -0.25], [0.19, 0.8, -0.24], [0.18, 0.46, -0.19]], 0.016, paint, { finish: 'gloss', seg: 14, sides: 5 });
  for (const x of [-0.07, 0, 0.07]) p.box(0.03, 0.42, 0.012, paint, [x, 0.68, -0.222], { finish: 'gloss', rot: [-0.12, 0, 0] });
  return p.build();
}

export function table(kit, data = {}) {
  const p = new Parts(kit);
  p.cyl(0.48, 0.48, 0.035, data.color ?? '#f5ecdd', [0, 0.755, 0], { finish: 'gloss', seg: 24 });
  p.cyl(0.495, 0.495, 0.022, BRASS, [0, 0.745, 0], { finish: 'metal', seg: 24 });
  p.lathe([[0, 0], [0.26, 0], [0.26, 0.025], [0.06, 0.07], [0.035, 0.14], [0.035, 0.66], [0.1, 0.735], [0, 0.735]], IRON, undefined, { finish: 'gloss' });
  return p.build();
}

export function crate(kit, data = {}) {
  const p = new Parts(kit), random = rng('crate');
  p.box(0.92, 0.92, 0.92, '#6f4f33', [0, 0.5, 0], { finish: 'wood' });
  for (const [rot, at] of [[[0, 0, 0], [0, 0, 1]], [[0, Math.PI, 0], [0, 0, -1]], [[0, Math.PI / 2, 0], [1, 0, 0]], [[0, -Math.PI / 2, 0], [-1, 0, 0]]]) {
    p.within({ at: [at[0] * 0.47, 0.5, at[2] * 0.47], rot }, () => {
      for (let i = 0; i < 4; i++) p.box(0.8, 0.19, 0.03, ['#a67a4c', '#9a6f44', '#b08554'][random.int(0, 2)], [0, -0.3 + i * 0.2, 0], { finish: 'wood' });
      for (const x of [-0.44, 0.44]) p.box(0.12, 1, 0.055, '#8b6239', [x, 0, 0], { finish: 'wood' });
      for (const y of [-0.44, 0.44]) p.box(0.76, 0.12, 0.05, '#8b6239', [0, y, 0], { finish: 'wood' });
    });
  }
  p.box(0.98, 0.04, 0.98, '#9a6f44', [0, 0.97, 0], { finish: 'wood' });
  const text = (data.label ?? 'PARTS').toUpperCase();
  const stencil = text && fit(kit.THREE, kit.sign(text, { color: '#241a38', size: 0.2, font: 'bungee', glow: 0 }), 0.62, 0.2, [0, 0.5, 0.492]);
  return p.build(stencil);
}

export function barrel(kit, data = {}) {
  const p = new Parts(kit), paint = data.color ?? '#2f6f8f';
  p.lathe([[0, 0.02], [0.32, 0.02], [0.34, 0], [0.34, 0.05], [0.325, 0.07], [0.325, 0.32], [0.345, 0.345], [0.325, 0.37], [0.325, 0.63], [0.345, 0.655], [0.325, 0.68], [0.325, 0.93], [0.34, 0.95], [0.34, 1], [0.31, 1], [0.31, 0.965], [0, 0.965]], paint, undefined, { finish: 'gloss', seg: 20 });
  p.cyl(0.05, 0.05, 0.03, BRASS, [0.18, 0.975, 0.06], { finish: 'metal', seg: 8 });
  p.cyl(0.327, 0.327, 0.1, '#f5ecdd', [0, 0.5, 0], { seg: 20 });
  return p.build();
}

export function planter(kit, data = {}) {
  const p = new Parts(kit), random = rng('planter'), { THREE } = kit;
  p.box(1.6, 0.52, 0.68, '#a79fa8', [0, 0.32, 0], { bevel: 0.03 });
  p.box(1.66, 0.07, 0.74, '#c4bcc2', [0, 0.57, 0], { bevel: 0.015 });
  p.box(1.44, 0.08, 0.56, '#4c4652', [0, 0.04, 0]);
  for (let i = 0; i < 30; i++) {
    const front = i % 2 ? 1 : -1;
    p.box(0.05, 0.035, 0.006, ['#ff7a3d', '#38d6c4', '#f5ecdd', '#6f6878'][random.int(0, 3)], [random.range(-0.72, 0.72), random.range(0.12, 0.5), front * 0.342], { rot: [0, 0, random() * 3] });
  }
  p.box(1.5, 0.04, 0.58, '#3a2c2a', [0, 0.6, 0]);
  for (let i = 0; i < 8; i++) {
    const g = new THREE.IcosahedronGeometry(random.range(0.17, 0.25), 0);
    p.add(g, ['#3f6b4a', '#4f8055', '#386049'][i % 3], 'leaf', [-0.62 + i * 0.177, 0.72 + random() * 0.08, random.range(-0.12, 0.12)], [random() * 3, random() * 3, 0]);
  }
  for (let i = 0; i < 22; i++) p.add(p.bulbShape(random.range(0.045, 0.075)), data.color ?? '#ffd27a', 'leaf', [random.range(-0.7, 0.7), random.range(0.82, 0.97), random.range(-0.24, 0.24)]);
  return p.build();
}

export function fence(kit) {
  const p = new Parts(kit);
  for (const x of [-0.94, 0.94]) {
    p.box(0.07, 1.02, 0.07, IRON, [x, 0.51, 0], { finish: 'gloss' });
    p.ball(0.055, BRASS, [x, 1.06, 0], { finish: 'metal', detail: [8, 6] });
  }
  p.box(1.84, 0.04, 0.03, IRON, [0, 0.9, 0], { finish: 'gloss' });
  p.box(1.84, 0.04, 0.03, IRON, [0, 0.14, 0], { finish: 'gloss' });
  for (let i = 0; i < 11; i++) p.box(0.018, 0.74, 0.018, '#30323f', [-0.8 + i * 0.16, 0.52, 0], { finish: 'gloss' });
  return p.build();
}

export function awning(kit, data = {}) {
  const p = new Parts(kit), { THREE } = kit, n = 10, w = 3 / n;
  const profile = [[0.92, 0.04], [0.82, 0.5], [0.6, 1], [0.34, 1.4]];
  for (let i = 0; i < n; i++) {
    const x0 = -1.5 + i * w, x1 = x0 + w, xm = (x0 + x1) / 2, pos = [], idx = [];
    for (const [y, z] of profile) pos.push(x0, y, z, x1, y, z);
    for (let k = 0; k < profile.length - 1; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const b = pos.length / 3 - 2, c = pos.length / 3;
    pos.push(x0, 0.16, 1.42, x1, 0.16, 1.42, xm, 0.08, 1.42);              // scalloped hem
    idx.push(b, c, b + 1, b + 1, c, c + 1, c, c + 2, c + 1);
    const top = new THREE.BufferGeometry();
    top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    top.setIndex(idx); top.computeVertexNormals();
    const under = top.clone(); under.setIndex(idx.slice().reverse()); under.computeVertexNormals();
    const color = i % 2 ? data.color2 ?? '#f5ecdd' : data.color ?? '#ff4f7b';
    p.add(top, color, 'wood'); p.add(under, new THREE.Color(color).multiplyScalar(0.6), 'wood');
  }
  for (const x of [-1.46, 1.46]) p.tube([[x, 0.2, 0.02], [x, 0.34, 1.38]], 0.016, IRON, { finish: 'gloss', seg: 1, sides: 5 });
  p.box(3.02, 0.08, 0.08, IRON, [0, 0.94, 0.04], { finish: 'gloss' });
  return p.build();
}

export function vending(kit, data = {}) {
  const p = new Parts(kit), random = rng('vending'), paint = data.color ?? '#38d6c4';
  const dark = `#${new kit.THREE.Color(paint).multiplyScalar(0.42).getHexString()}`;
  p.box(1.04, 1.9, 0.72, dark, [0, 1, -0.02], { finish: 'gloss', bevel: 0.04 });
  p.box(1.06, 0.34, 0.74, paint, [0, 0.42, -0.02], { finish: 'gloss', bevel: 0.03 });                    // a painted belt, so the machine has a colour from every side
  for (const x of [-0.45, 0.45]) p.box(0.1, 1.2, 0.02, paint, [x, 1.05, 0.342], { finish: 'gloss' });
  p.box(0.76, 0.74, 0.02, IRON, [0, 1.3, -0.385], { finish: 'gloss' });                                  // the grille of its cooler at the back
  for (let i = 0; i < 8; i++) p.box(0.68, 0.03, 0.02, '#3a3d4a', [0, 1.02 + i * 0.08, -0.398], { finish: 'gloss' });
  p.box(0.98, 0.1, 0.66, IRON, [0, 0.05, -0.02], { finish: 'gloss' });
  p.box(0.66, 1.16, 0.02, '#101626', [-0.13, 1.06, 0.342], { finish: 'gloss' });
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.56 + shelf * 0.28;
    p.box(0.62, 0.016, 0.05, '#dfe9f2', [-0.13, y - 0.012, 0.365], { finish: { glow: 1.1 } });
    for (let i = 0; i < 5; i++) p.box(0.075, 0.15, 0.06, ['#ff4f7b', '#ffd27a', '#6aa8ff', '#ff7a3d', '#f5ecdd'][random.int(0, 4)], [-0.37 + i * 0.12, y + 0.08, 0.37], { finish: 'gloss' });
  }
  p.box(0.2, 0.32, 0.03, IRON, [0.36, 1.24, 0.35], { finish: 'gloss' });
  for (let i = 0; i < 6; i++) p.box(0.04, 0.03, 0.02, BULB, [0.33 + (i % 2) * 0.06, 1.33 - Math.floor(i / 2) * 0.06, 0.37], { finish: { glow: 1.2 } });
  p.box(0.09, 0.02, 0.02, BRASS, [0.36, 1.12, 0.37], { finish: 'gloss' });
  p.box(0.64, 0.2, 0.04, '#0b0f1a', [-0.13, 0.27, 0.35], { finish: 'gloss' });
  p.box(0.98, 0.28, 0.05, '#0d1020', [0, 1.79, 0.345], { finish: 'gloss', bevel: 0.01 });
  const name = fit(kit.THREE, kit.sign((data.text || 'COLD FIZZ').toUpperCase(), { color: '#f5ecdd', size: 0.2, font: 'bungee', glow: 0.22 }), 0.88, 0.2, [0, 1.79, 0.376]);
  return p.build(name);
}

export function telescope(kit) {
  const p = new Parts(kit);
  p.lathe([[0, 0], [0.22, 0], [0.22, 0.05], [0.1, 0.12], [0.07, 0.3], [0.06, 1.1], [0.1, 1.18], [0, 1.18]], IRON, undefined, { finish: 'gloss' });
  p.box(0.2, 0.18, 0.1, BRASS, [0, 1.27, 0], { finish: 'metal', bevel: 0.02 });
  p.within({ at: [0, 1.42, 0], rot: [-0.14, 0, 0] }, () => {
    const along = [Math.PI / 2, 0, 0];
    p.cyl(0.1, 0.12, 0.72, '#2f4a4c', [0, 0, -0.1], { finish: 'gloss', seg: 16, rot: [-Math.PI / 2, 0, 0] });
    p.cyl(0.13, 0.13, 0.07, BRASS, [0, 0, -0.46], { finish: 'metal', seg: 16, rot: along });
    p.cyl(0.105, 0.105, 0.05, BRASS, [0, 0, 0.27], { finish: 'metal', seg: 14, rot: along });
    p.cyl(0.06, 0.045, 0.22, BRASS, [0, 0, 0.39], { finish: 'metal', seg: 12, rot: along });
    p.cyl(0.1, 0.1, 0.01, '#6aa8ff', [0, 0, -0.5], { finish: { glow: 0.5 }, seg: 16, rot: along });
    for (const x of [-0.13, 0.13]) p.tube([[x, -0.02, 0.1], [x * 1.4, 0.02, 0.3]], 0.016, BRASS, { finish: 'metal', seg: 1, sides: 5 });
  });
  return p.build();
}

// ── flag ──────────────────────────────────────────────────────────────────
const CLOTH = { x: 12, y: 4, w: 2.1, h: 1.35, top: 5.85 };

export function flag(kit, data = {}) {
  const { THREE } = kit, p = new Parts(kit);
  p.lathe([[0, 0], [0.16, 0], [0.16, 0.08], [0.07, 0.16], [0.045, 0.4], [0.035, 6], [0, 6]], '#c9c6cf', undefined, { finish: 'gloss', seg: 8 });
  p.ball(0.09, BRASS, [0, 6.08, 0], { finish: 'gloss', detail: [10, 8] });
  const g = new THREE.PlaneGeometry(CLOTH.w, CLOTH.h, CLOTH.x, CLOTH.y);
  const cloth = new THREE.Color(data.color ?? '#ff7a3d'), mark = new THREE.Color(data.color2 ?? '#241a38'), pos = g.attributes.position;
  g.translate(CLOTH.w / 2 + 0.04, CLOTH.top - CLOTH.h / 2, 0);
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - 0.04) / CLOTH.w;
    (u > 0.82 ? mark : cloth).toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, kit.mat({ vertexColors: true, rough: 0.9, side: THREE.DoubleSide }));
  const badge = coinFace(p, { r: 0.38, color: data.color2 ?? '#241a38', lit: '#ffd27a' });
  mesh.frustumCulled = false;                       // the cloth leaves its first bounds as it waves
  const view = p.build(mesh, badge.front, badge.back);
  view.userData.flag = { mesh, badge, rest: pos.array.slice() };
  return view;
}

/** Waves the cloth: ripples travel outwards and grow with the distance from the pole. */
export function waveFlag(view, t, wind) {
  const f = view.userData.flag, pos = f.mesh.geometry.attributes.position, a = pos.array, r = f.rest;
  const power = Math.min(1.5, 0.35 + wind);
  for (let i = 0; i < a.length; i += 3) {
    const u = (r[i] - 0.04) / CLOTH.w;
    a[i + 2] = Math.sin(u * 7 - t * (3 + power * 3) + r[i + 1] * 0.7) * 0.2 * u * power;
    a[i + 1] = r[i + 1] - u * u * 0.22 * (1.4 - power * 0.6);
  }
  pos.needsUpdate = true;
  f.mesh.geometry.computeVertexNormals();
  const u = 0.45, z = Math.sin(u * 7 - t * (3 + power * 3) + (CLOTH.top - CLOTH.h / 2) * 0.7) * 0.2 * u * power;
  const slope = Math.cos(u * 7 - t * (3 + power * 3) + (CLOTH.top - CLOTH.h / 2) * 0.7) * 0.2 * 7 * u * power / CLOTH.w;
  const x = 0.04 + u * CLOTH.w, y = CLOTH.top - CLOTH.h / 2 - u * u * 0.22 * (1.4 - power * 0.6);
  f.badge.front.position.set(x, y, z + 0.05); f.badge.front.rotation.y = -Math.atan(slope);
  f.badge.back.position.set(x, y, z - 0.05); f.badge.back.rotation.y = Math.PI - Math.atan(slope);
}

// ── fountain ──────────────────────────────────────────────────────────────
const JETS = 8, DROPS = 20, SPOUT = 40;                 // jets over the rim of the bowl, drops in each, drops out of the middle
const THIN = 0.0065, LONG = 0.075;                       // metres: half the width and half the length of a drop
const CLOSE = 1.2, CLEAR = 2.6;                          // metres from the eye: nearer than this there is no drop, from there on it has its full size
const GOLDEN = 0.618034;

/** A drop in flight: two pyramids with three sides each, one unit wide and long. */
function splinter(THREE) {
  const pos = [0, 1, 0, 0, -1, 0], idx = [];
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; pos.push(Math.cos(a), 0, Math.sin(a)); idx.push(0, 2 + (i + 1) % 3, 2 + i, 1, 2 + i, 2 + (i + 1) % 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function fountain(kit) {
  const { THREE } = kit, p = new Parts(kit), stone = '#8f8894';
  p.lathe([[2.5, 0], [2.5, 0.12], [2.38, 0.18], [2.38, 0.46], [2.48, 0.5], [2.48, 0.6], [2, 0.6], [1.98, 0.5], [1.98, 0.14], [0, 0.14]], stone, undefined, { seg: 24 });
  p.lathe([[0.5, 0.14], [0.42, 0.3], [0.2, 0.5], [0.16, 1.2], [0.3, 1.35], [0.98, 1.62], [1.02, 1.72], [0.94, 1.7], [0.2, 1.56], [0, 1.56]], stone, undefined, { seg: 16 });
  p.lathe([[0.1, 1.56], [0.08, 2], [0.2, 2.1], [0.38, 2.22], [0.34, 2.24], [0, 2.16]], BRASS, undefined, { finish: 'metal' });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; p.cyl(0.07, 0.07, 0.02, '#9ff5ea', [Math.cos(a) * 1.86, 0.462, Math.sin(a) * 1.86], { finish: { glow: 1.8 }, seg: 10 }); }
  const water = kit.mat({ color: '#5fd8d0', glow: '#38d6c4', glowPower: 0.35, rough: 0.08, opacity: 0.62 });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2, 28), water), bowl = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20), water);
  pool.rotation.x = bowl.rotation.x = -Math.PI / 2;
  pool.position.y = 0.48; bowl.position.y = 1.68;
  const spray = kit.mat({ color: '#d8fffb', glow: '#9ff5ea', glowPower: 0.35, rough: 0.2, opacity: 0.34 });
  const jets = new THREE.InstancedMesh(splinter(THREE), spray, JETS * DROPS + SPOUT);
  jets.castShadow = false;
  jets.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 2.6);      // the drops never leave it, so nobody has to measure them
  const view = p.build(pool, bowl, jets);
  view.userData.fountain = { jets, pool, bowl };
  moveFountain(view, 0);
  return view;
}

/**
 * Drops run along fixed arcs from the bowl's rim into the pool, and up out of the middle, each stretched along its way: a thin line of water, never a shape.
 * eye: where the camera is, as the fountain sees it. Close to it a drop grows thinner and is gone, so that none ever fills the picture.
 */
export function moveFountain(view, t, eye = null) {
  const { jets, pool, bowl } = view.userData.fountain, a = jets.instanceMatrix.array, all = JETS * DROPS + SPOUT;
  for (let n = 0; n < all; n++) {
    const inner = n >= JETS * DROPS, own = (n * GOLDEN) % 1, turn = inner ? own * 6.2832 : (n % JETS) / JETS * 6.2832 + 0.2 + (own - 0.5) * 0.16;
    const u = (t * 1.1 + (inner ? n / SPOUT : Math.floor(n / JETS) / DROPS) + own * 0.13) % 1, c = Math.cos(turn), s = Math.sin(turn), wide = inner ? 0.34 + own * 0.3 : 0.62 + own * 0.14;
    const r = inner ? u * wide : 0.97 + u * wide, y = inner ? 2.2 + u * 2.4 - u * u * 3 : 1.72 + u * 0.35 - u * u * 1.6;
    // the way it flies: outwards and up or down
    const vy = inner ? 2.4 - 6 * u : 0.35 - 3.2 * u, v = Math.hypot(wide, vy), out = wide / v, up = vy / v, x = c * r, z = s * r;
    let k = Math.min(1, u * 9, (1 - u) * 9) * (0.7 + own * 0.6);                           // it is born and ends small
    if (eye) k *= Math.min(1, Math.max(0, (Math.hypot(x - eye.x, y - eye.y, z - eye.z) - CLOSE) / (CLEAR - CLOSE)));
    const w = THIN * k, l = LONG * k * (0.6 + v * 0.22), i = n * 16;
    a[i] = -up * c * w; a[i + 1] = out * w; a[i + 2] = -up * s * w;                        // across its way, in the plane of the arc
    a[i + 4] = out * c * l; a[i + 5] = up * l; a[i + 6] = out * s * l;                      // along its way
    a[i + 8] = s * w; a[i + 9] = 0; a[i + 10] = -c * w;                                    // and sideways
    a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
  }
  jets.instanceMatrix.needsUpdate = true;
  pool.position.y = 0.48 + Math.sin(t * 2.1) * 0.012;
  bowl.position.y = 1.68 + Math.sin(t * 2.9) * 0.008;
}
