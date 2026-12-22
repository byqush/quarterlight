// The wheels and pistons under the Glass. A gear of 24 teeth has a pitch circle of 3.72 m at scale 1; the city scales by teeth / 10,
// so the size of a tooth is the same for every wheel and they really mesh.
const PITCH = 3.72, TOOTH = 0.34;

/** A flat ring with teeth: outline, spokes and hub, cut from one shape. */
function wheel(THREE, teeth) {
  const shape = new THREE.Shape(), step = Math.PI * 2 / teeth, half = TOOTH * 10 / teeth, outer = PITCH + half, inner = PITCH - half;
  for (let i = 0; i < teeth; i++) {
    [[-0.27, inner], [-0.14, outer], [0.14, outer], [0.27, inner]].forEach(([k, r], j) => {
      const a = (i + k) * step;
      if (i + j) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    });
  }
  const spokes = teeth > 18 ? 6 : 5, wide = Math.PI * 2 / spokes;
  for (let i = 0; i < spokes; i++) {
    const hole = new THREE.Path(), a0 = i * wide + 0.14, a1 = (i + 1) * wide - 0.14, steps = 3;
    for (let k = 0; k <= steps; k++) { const a = a0 + (a1 - a0) * k / steps, r = PITCH * 0.8; if (k) hole.lineTo(Math.cos(a) * r, Math.sin(a) * r); else hole.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    for (let k = steps; k >= 0; k--) { const a = a0 + 0.12 + (a1 - a0 - 0.24) * k / steps, r = PITCH * 0.32; hole.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    hole.closePath();
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
  g.translate(0, 0, -0.25);
  return g;
}

export function gear(kit, data) {
  const { THREE } = kit, metal = kit.mat({ color: data.color, metal: 0.85, rough: 0.34 }), spin = new THREE.Group();
  spin.add(new THREE.Mesh(wheel(THREE, data.teeth), metal));
  const tilt = new THREE.Group();
  if (!data.upright) tilt.rotation.x = -Math.PI / 2;
  else tilt.position.y = PITCH + 0.2;
  tilt.add(spin);
  const view = kit.group(tilt);
  view.userData.spin = spin; view.userData.speed = data.speed; view.userData.offset = data.offset;
  return view;
}
export function turnGear(view, t) { const u = view.userData; u.spin.rotation.z = u.offset + (t * u.speed) % (Math.PI * 2); }

const turned = (kit, profile, mat) => new kit.THREE.Mesh(new kit.THREE.LatheGeometry(profile.map(p => new kit.THREE.Vector2(p[0], p[1])), 16), mat);

export function piston(kit, data) {
  const steel = kit.mat({ color: '#cfd4da', metal: 0.9, rough: 0.25 }), metal = kit.mat({ color: data.color, metal: 0.85, rough: 0.35 });
  const body = turned(kit, [[0.86, 0], [0.86, 0.36], [0.62, 0.4], [0.62, 1.3], [0.7, 1.34], [0.7, 1.86], [0.62, 1.9], [0.62, 2.88], [0.76, 2.9], [0.76, 3.14], [0.22, 3.16]], metal);
  const rod = turned(kit, [[0.2, 0], [0.2, 3.4], [0.6, 3.44], [0.6, 3.94], [0, 3.96]], steel), view = kit.group(body, rod);
  view.userData.rod = rod;
  return view;
}
export function movePiston(view, data, t) { view.userData.rod.position.y = 1.15 + Math.sin((t / data.beat + data.offset) * Math.PI * 2) * 1.05; }
