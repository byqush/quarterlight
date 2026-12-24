// The body of the Press: a hydraulic press on crawler tracks. Closed, its ram covers the lit core; after a big blow the ram is stuck above and the core lies open on all sides. Owner: W15.5.
//   build(kit) -> { group, core: [x, y, z], times(act) -> [ms], pose(act, now, calm) }     times: when its ram strikes the floor
import { isOpen } from '../../shared/bosses.js';

const UP = 1.95;                           // metres the ram travels
const { sin, min, max } = Math;
const ease = k => { const t = min(1, max(0, k)); return t * t * (3 - 2 * t); };

let stripes = null;
/** Black and yellow, slanted. One picture for everything that wears it. */
export function hazard(THREE) {
  if (stripes) return stripes;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 128;
  g.fillStyle = '#c99232'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#17141f';
  for (let i = -128; i < 256; i += 64) { g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 32, 128); g.lineTo(i + 160, 0); g.lineTo(i + 128, 0); g.closePath(); g.fill(); }
  stripes = new THREE.CanvasTexture(c);
  stripes.colorSpace = THREE.SRGBColorSpace; stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping; stripes.anisotropy = 4; stripes.userData.shared = true;
  return stripes;
}
/** A flat strip of hazard paint, w by h metres, looking to +Z. */
export function strip(kit, w, h, at, turned = 0) {
  const geo = new kit.THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / h, uv.getY(i));
  const m = new kit.THREE.Mesh(geo, kit.mat({ map: hazard(kit.THREE), rough: 0.6, metal: 0.1 }));
  m.position.set(...at); m.rotation.y = turned;
  return m;
}

export function build(kit) {
  const enamel = kit.mat({ color: '#a79eae', rough: 0.42, metal: 0.12 }), deep = kit.mat({ color: '#5a5868', rough: 0.45, metal: 0.3 }), dark = kit.mat({ color: '#2b2d38', rough: 0.5, metal: 0.5 }), chrome = kit.mat({ color: '#cfd2da', rough: 0.2, metal: 0.8 });
  const heart = kit.mat({ color: '#ff7a3d', glow: '#ff7a3d', glowPower: 1, own: true }), slit = kit.mat({ color: '#ff7a3d', glow: '#ff7a3d', glowPower: 1, own: true });
  const { PI } = Math;

  // tracks, bed and lower die: everything that stays on the ground
  const base = kit.group(kit.box(3, 0.5, 3.6, dark, [0, 0.5, 0], { bevel: 0.06 }), kit.box(2.3, 0.3, 2.3, chrome, [0, 0.88, 0], { bevel: 0.05 }));
  for (const s of [-1, 1]) {
    base.add(kit.box(0.95, 0.62, 3.6, dark, [s * 2.02, 0.45, 0], { bevel: 0.12 }), kit.box(1.2, 0.14, 4.7, enamel, [s * 2.02, 1.02, 0], { bevel: 0.04 }));
    for (const z of [-1.8, 1.8]) { const w = kit.cyl(0.45, 0.45, 0.95, dark, [s * 2.02, 0.45, z], 14); w.rotation.z = PI / 2; base.add(w); }
    for (const z of [-1.8, -0.6, 0.6, 1.8]) { const w = kit.cyl(0.26, 0.26, 1.02, chrome, [s * 2.02, 0.45, z], 12); w.rotation.z = PI / 2; base.add(w); }
    for (let i = -5; i <= 5; i++) base.add(kit.box(1.02, 0.07, 0.16, deep, [s * 2.02, 0.05, i * 0.36], { bevel: 0 }), kit.box(1.02, 0.07, 0.16, deep, [s * 2.02, 0.86, i * 0.36], { bevel: 0 }));
  }

  // columns and crown
  const crown = kit.group(kit.box(4.9, 1.9, 3.8, enamel, [0, 5.95, 0], { bevel: 0.14 }), kit.box(5.05, 0.22, 3.95, dark, [0, 4.98, 0], { bevel: 0.05 }), kit.box(3.6, 0.5, 2.7, deep, [0, 7.08, 0], { bevel: 0.1 }));
  for (const x of [-1.5, 1.5]) for (const z of [-1.22, 1.22]) crown.add(kit.cyl(0.24, 0.24, 4.1, chrome, [x, 2.95, z], 14), kit.cyl(0.38, 0.42, 0.34, dark, [x, 1.05, z], 14), kit.cyl(0.38, 0.38, 0.26, dark, [x, 4.8, z], 14));
  for (const x of [-1.2, 1.2]) crown.add(kit.cyl(0.2, 0.2, 1.1, dark, [x, 7.6, 0.8], 12), kit.cyl(0.28, 0.22, 0.24, chrome, [x, 8.1, 0.8], 12));
  for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) crown.add(kit.box(0.07, 1.1, 0.34, dark, [s * 2.47, 6.05, i * 0.62], { bevel: 0 }));
  const body = kit.join(crown);
  for (const turned of [0, PI]) {
    const front = turned ? -1 : 1, name = kit.sign('AMALGAM', { color: '#f5ecdd', size: 0.86, glow: 0.12 });
    name.position.set(0, 6.12, front * 1.93); name.rotation.y = turned;
    body.add(name, strip(kit, 4.6, 0.34, [0, 5.32, front * 1.925], turned));
  }

  // the ram: a block that comes down over the core
  const block = kit.join(kit.group(kit.box(2.44, 1.8, 2.44, deep, [0, 2.0, 0], { bevel: 0.08 }), kit.box(2.62, 0.24, 2.62, chrome, [0, 1.16, 0], { bevel: 0.05 }), kit.cyl(0.42, 0.42, 2.3, chrome, [0, 3.95, 0], 16), kit.box(2.62, 0.2, 2.62, dark, [0, 2.86, 0], { bevel: 0.04 })));
  const lit = kit.group();
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2, face = kit.group(kit.box(1.5, 0.2, 0.05, slit, [0, 2.12, 1.225], { bevel: 0 }), strip(kit, 2.2, 0.26, [0, 1.52, 1.232]));
    face.rotation.y = a;
    lit.add(face);
  }
  const ram = kit.group(block, lit);

  // the core between the columns
  const core = kit.group(kit.cyl(0.6, 0.6, 1.72, heart, [0, 1.92, 0], 20), kit.join(kit.group(
    ...[1.04, 1.5, 1.95, 2.4, 2.82].map(y => kit.cyl(0.7, 0.7, 0.09, dark, [0, y, 0], 20)),
    ...[0, 1, 2, 3, 4, 5].map(i => kit.box(0.09, 1.8, 0.09, dark, [Math.sin(i * PI / 3) * 0.68, 1.92, Math.cos(i * PI / 3) * 0.68], { bevel: 0 })))));

  const group = kit.group(kit.join(base), body, ram, core);
  group.traverse(o => { if (o.isMesh) o.castShadow = true; });

  /** Times at which the ram strikes, by act. */
  const list = [];
  function times(act) {
    list.length = 0;
    if (!act?.land) return list;
    list.push(act.land);
    if (act.again) list.push(act.again);
    for (let i = 1; i < (act.steps ?? 1); i++) list.push(act.land + i * act.beat);
    return list;
  }
  function pose(act, now, calm) {
    const t = act ? now - act.at : 0, left = act ? act.until - now : 0, open = isOpen(act);
    let up = 0, tilt = 0, sink = 0, shake = 0, glow = 0.9 + sin(now / 420) * 0.2, bright = 0.25;
    if (act?.land) {
      let from = act.at, next = 0, first = true;
      for (const at of times(act)) { if (now < at) { next = at; break; } from = at; first = false; }
      if (next) { const k = (now - from) / (next - from); up = (first ? 1 : 0.55) * (k < 0.88 ? ease(k / 0.7) : 1 - ((k - 0.88) / 0.12) ** 2); glow = 1 + k * 2.4; }
    } else if (open) {
      up = min(ease(t / 380), ease(left / 320));
      glow = 0.3;
      bright = left < 900 ? 1.5 + sin(now / 60) * 0.7 : 3 + sin(now / 130) * 0.5;
      if (act.n === 'reel') tilt = sin(t / 90) * 0.05 * max(0, 1 - t / 900);
    } else if (act?.n === 'turn') { up = 0.3 + 0.3 * sin(t / 70); shake = 0.05; glow = 3; } else if (act?.n === 'call') glow = 1.5 + sin(t / 60) * 1.4;
    else if (act?.n === 'fall') {
      const k = max(0, t - 500) / 900;
      shake = t < 900 ? 0.09 : 0; tilt = ease(k) * 0.42; sink = ease(k) * 2.6; up = 0.6 * (1 - ease(k)); glow = max(0, 2 - t / 400); bright = max(0, 4 - t / 450);
    }
    if (calm) shake = 0;
    const away = act?.n === 'enter' ? 40 * (1 - min(1, t / (act.until - act.at)) ** 3) : 0, gone = act?.n === 'fall' ? ease((t - 2100) / 1000) * 5.5 : 0;
    group.position.y = away - gone;
    ram.position.y = up * UP - sink * 0.35;
    body.position.set(shake * sin(now / 17), -sink, shake * sin(now / 13));
    body.rotation.z = tilt; ram.rotation.z = tilt * 0.6;
    heart.glowPower = bright; slit.glowPower = glow;
  }
  return { group, core: [0, 1.9, 0], times, pose };
}
