// The coin of Quarterlight: a rim, a ring of studs and an arched window of four panes, one of them lit.
// The arrival pad and the flag carry it; the forty-metre original stands in Overglass.
import { Parts } from '../parts.js';

/** Panes of the window in units of the coin's radius: [x, y, width, height]. The lower right one is lit. */
const PANES = [[-0.165, -0.2, 0.27, 0.4], [0.165, -0.2, 0.27, 0.4], [-0.165, 0.2, 0.27, 0.3], [0.165, 0.2, 0.27, 0.3]];

/** Draws the emblem into p, facing +Z, centred on `at`. */
export function drawEmblem(p, r, { color, lit, finish = 'paint', depth = 0.02, power = 1.6 }) {
  const { THREE } = p;
  const ring = (inner, outer, z) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, outer, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
    s.holes.push(hole);
    p.add(new THREE.ShapeGeometry(s, 16), color, finish, [0, 0, z]);
  };
  ring(r * 0.88, r, depth);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    p.add(new THREE.CircleGeometry(r * 0.035, 6), color, finish, [Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78, depth]);
  }
  PANES.forEach(([x, y, w, h], i) => {
    p.add(new THREE.PlaneGeometry(w * r, h * r), i === 1 ? lit : color, i === 1 ? { glow: power } : finish, [x * r, y * r, depth]);
  });
  const arch = new THREE.Shape();
  arch.absarc(0, 0, r * 0.3, 0, Math.PI, false);
  p.add(new THREE.ShapeGeometry(arch, 8), color, finish, [0, r * 0.4, depth]);
}

/** Two small cloth badges, front and back, as separate groups so they can ride on the flag. */
export function coinFace(p, { r, color, lit }) {
  const make = () => {
    const q = new Parts(p.kit), g = new p.THREE.Group();
    drawEmblem(q, r, { color, lit, finish: 'wood', depth: 0, power: 0.8 });
    g.add(...q.meshes());
    return g;
  };
  return { front: make(), back: make() };
}

export function spawnPad(kit) {
  const { THREE } = kit, p = new Parts(kit);
  p.lathe([[1.5, 0], [1.5, 0.05], [1.4, 0.1], [1.32, 0.12], [0, 0.12]], '#8c6a3a', undefined, { finish: 'metal', seg: 36 });
  p.lathe([[1.24, 0.12], [1.24, 0.135], [1.16, 0.135], [1.16, 0.12]], '#d9a955', undefined, { finish: 'metal', seg: 36 });
  p.within({ at: [0, 0.122, 0], rot: [-Math.PI / 2, 0, 0] }, () => drawEmblem(p, 1.08, { color: '#d9a955', lit: '#ffd27a', finish: 'metal', depth: 0.006, power: 1.5 }));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; p.bulb(0.035, '#ffd27a', [Math.cos(a) * 1.44, 0.085, Math.sin(a) * 1.44], 2); }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.012, 5, 40), kit.mat({ color: '#ffd27a', glow: '#ffd27a', glowPower: 1.4 }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.15;
  const view = p.build(halo);
  view.userData.halo = halo;
  return view;
}

/** A thin ring of light rises from the pad and shrinks away, again and again. */
export function movePad(view, t) {
  const u = (t * 0.35) % 1, { halo } = view.userData;
  halo.position.y = 0.14 + u * 1.5;
  halo.scale.setScalar(1 - u * u * 0.92);
}
