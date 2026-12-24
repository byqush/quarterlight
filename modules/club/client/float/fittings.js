// Everything round that never moves: padded edges of the balconies, rails, neon, the rim of the floor, cables, the curtain at the way in.
// It is laid over the blocks of server/float/world.js and melted into a few meshes. Owner: W17.3.
import { GLOBE, around, inwards } from '../../shared/defs/float.js';
import { bend, sweep } from './sweep.js';

const PAD = 0.76;                                        // metres a smooth edge stands in front of its blocks, so that no corner looks out
const VELVET = '#1c2144', ROSE = '#5e1b33', CHROME = '#6d6a70', RIM = '#14161f', DARK = '#0c0e18';
const TEAL_GAS = '#38d6c4', ROSE_GAS = '#ff4f7b';

/** The way a curtain hangs: folds that get wider towards the floor. x0 is the wall side. */
function curtain(THREE, x0, x1, y0, y1, z) {
  const g = new THREE.PlaneGeometry(1, 1, 40, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, tied = 1 - 0.42 * Math.exp(-(((v - 0.36) / 0.16) ** 2));      // held together at the height of a hand
    p.setXYZ(i, x0 + (x1 - x0) * u * tied, y0 + (y1 - y0) * v, z + Math.sin(u * 34) * 0.1 * (0.6 + 0.4 * (1 - v)) * (0.6 + 0.4 * tied));
  }
  g.computeVertexNormals();
  return g;
}

export function createFittings({ app }) {
  const { THREE, scene } = app.engine, { kit } = app.props, still = new THREE.Group(), made = [];
  const add = (g, mat) => { made.push(g); still.add(new THREE.Mesh(g, mat)); };
  const velvet = kit.mat({ color: VELVET, rough: 1 }), rose = kit.mat({ color: ROSE, rough: 1 }), chrome = kit.mat({ color: CHROME, rough: 0.2, metal: 1 }), dark = kit.mat({ color: DARK, rough: 0.5 }), smoke = kit.mat({ color: RIM, rough: 0.2, metal: 0.5 });
  const teal = new THREE.Group(), pink = new THREE.Group();
  const gas = (g, group) => { made.push(g); group.add(new THREE.Mesh(g, dark)); };
  const F = GLOBE.floor;

  // the rim of the floor
  add(sweep(THREE, [[GLOBE.disc + 0.3, F + 0.05], [GLOBE.rim + 1.75, F + 0.03]]), smoke);
  gas(sweep(THREE, [[GLOBE.disc, F + 0.03], [GLOBE.disc, F + 0.07], [GLOBE.disc + 0.3, F + 0.07], [GLOBE.disc + 0.3, F + 0.04]]), teal);

  // the balconies
  GLOBE.balconies.forEach(({ y, r, arcs }, i) => {
    const a = r - PAD, b = r + 1.8;
    for (const [from, to] of arcs) {
      const s = from - 0.6, e = to + 0.6;
      add(sweep(THREE, [[r + 0.9, y - 1.04], [a + 0.16, y - 1.04], [a, y - 0.9], [a, y + 0.82], [a + 0.14, y + 1.02]], s, e), i === 1 ? rose : velvet);
      add(sweep(THREE, [[a - 0.05, y + 0.96], [a - 0.05, y + 1.05], [b, y + 1.05], [b, y + 0.92]], s, e), dark);
      for (const at of [y + 0.92, y - 0.98]) add(sweep(THREE, [[a - 0.03, at - 0.05], [a - 0.08, at], [a - 0.03, at + 0.05]], s, e), chrome);
      gas(sweep(THREE, [[a - 0.02, y - 0.79], [a - 0.09, y - 0.74], [a - 0.09, y - 0.68], [a - 0.02, y - 0.63]], s, e), i === 0 ? pink : teal);
      if (to - from < 359) for (const deg of [s, e]) {
        const [x, z] = around(deg, (a + b) / 2), post = kit.box(1.3, 2.16, b - a + 0.1, velvet, [x, y + 0.02, z]), cap = kit.box(1.4, 0.1, b - a + 0.2, dark, [x, y + 1.13, z]);
        post.rotation.y = cap.rotation.y = inwards(deg);
        still.add(post, cap);
      }
    }
  });

  // the crown under the top of the glass, and what the ring hangs on
  const { crown, ring } = GLOBE;
  add(sweep(THREE, [[crown.to + PAD, crown.y - 0.9], [crown.to - 0.6, crown.y - 1.05], [crown.r + 0.6, crown.y - 1.05], [crown.r - PAD, crown.y - 0.9], [crown.r - PAD, crown.y + 0.03], [crown.r + 0.6, crown.y + 0.03]]), velvet);
  add(sweep(THREE, [[crown.to - 0.6, crown.y + 0.03], [crown.to + PAD, crown.y + 0.03], [crown.to + PAD, crown.y - 0.9]]), velvet);
  gas(sweep(THREE, [[crown.r - PAD - 0.02, crown.y - 0.5], [crown.r - PAD - 0.08, crown.y - 0.44], [crown.r - PAD - 0.02, crown.y - 0.38]]), pink);
  for (let i = 0; i < 8; i++) {
    const deg = (i + 0.5) / 8 * 360, [x0, z0] = around(deg, ring.r), [x1, z1] = around(deg, (crown.r + crown.to) / 2);
    still.add(kit.tube([[x0, ring.y + ring.h / 2, z0], [x1, crown.y - 1, z1]], 0.03, chrome));
  }

  // stairs: a smooth side, a rail to hold on to and light along the foot
  const { stairs } = GLOBE, up = GLOBE.balconies[0].y - F, steps = 16;
  for (const side of [1, -1]) {
    const rail = [], foot = [], r = stairs.r - PAD;
    for (let i = 0; i < steps; i++) {
      const k0 = i / steps, k1 = (i + 1) / steps, d0 = stairs.low - k0 * (stairs.low - stairs.high), d1 = stairs.low - k1 * (stairs.low - stairs.high), top = F + Math.min(up, k1 * up + 0.5);
      add(sweep(THREE, [[r, F], [r, top], [r + 0.5, top + 0.02]], side > 0 ? d1 : -d0, side > 0 ? d0 : -d1), velvet);
    }
    for (let i = 0; i <= steps; i++) {
      const k = i / steps, deg = side * (stairs.low - k * (stairs.low - stairs.high)), y = F + Math.min(up, k * up + 0.4), [x, z] = around(deg, r + 0.1), [fx, fz] = around(deg, r - 0.05);
      rail.push([x, y + 0.95, z]); foot.push([fx, F + 0.1, fz]);
      if (i % 4 === 0) still.add(kit.cyl(0.035, 0.035, 0.95, chrome, [x, y + 0.47, z]));
    }
    add(bend(THREE, rail, 0.055), chrome);
    gas(bend(THREE, foot, 0.045), teal);
  }

  // the way in: a frame, a curtain on both sides, a bow of neon
  const { tunnel } = GLOBE, x0 = GLOBE.x - tunnel.half, x1 = GLOBE.x + tunnel.half, z = tunnel.from - 0.12;
  for (const x of [x0 - 0.55, x1 + 0.55]) still.add(kit.box(1.24, tunnel.top - F + 0.6, 0.3, velvet, [x, (F + tunnel.top + 0.6) / 2, z]));
  still.add(kit.box(tunnel.half * 2 + 2.34, 1.3, 0.32, velvet, [GLOBE.x, tunnel.top + 0.6, z]));
  const cloth = kit.mat({ color: '#7a2440', rough: 1, side: THREE.DoubleSide });
  for (const [from, to] of [[x0 - 0.05, x0 + 1.15], [x1 + 0.05, x1 - 1.15]]) add(curtain(THREE, from, to, F + 0.03, tunnel.top, tunnel.from + 0.5), cloth);
  gas(bend(THREE, [[x0 - 0.3, F + 0.1, z - 0.22], [x0 - 0.3, F + 2, z - 0.22], [x0 - 0.3, tunnel.top - 1.2, z - 0.22], [x0 + 0.5, tunnel.top + 0.1, z - 0.22], [GLOBE.x, tunnel.top + 0.45, z - 0.22], [x1 - 0.5, tunnel.top + 0.1, z - 0.22], [x1 + 0.3, tunnel.top - 1.2, z - 0.22], [x1 + 0.3, F + 2, z - 0.22], [x1 + 0.3, F + 0.1, z - 0.22]], 0.05), pink);

  // melt, and give the result materials of its own: its light is set by hand, because one measured point cannot stand for a whole hall
  const group = new THREE.Group(), mats = [], melted = kit.join(still);
  group.name = 'club.fittings';
  for (const m of [...melted.children]) {
    const own = app.engine.material({ ...m.material.userData.kit });
    own.uniforms.uLight.value.set(0.2, 0.2, 0.31, 0.25);
    mats.push(own); m.material = own; made.push(m.geometry); group.add(m);
  }
  const tubes = [[teal, TEAL_GAS], [pink, ROSE_GAS]].map(([from, color]) => {
    const glow = app.engine.material({ color, glow: color, glowPower: 1, rough: 0.4 }), m = kit.join(from).children[0];
    // one material went in, so one mesh comes out; its baked colour is replaced by the gas
    m.material = glow; made.push(m.geometry); mats.push(glow); group.add(m);
    return glow;
  });
  group.traverse(o => { o.castShadow = o.receiveShadow = false; });
  scene.add(group);
  return {
    group,
    /** How bright the neon is and how much of it lies on the velvet, 0..1. */
    light(v, wash) {
      tubes[0].glowPower = tubes[1].glowPower = 0.06 + 1.35 * v;
      const l = 0.1 + 0.13 * v + 0.05 * wash;
      for (let i = 0; i < mats.length - 2; i++) mats[i].uniforms.uLight.value.set(l * 1.05, l * 0.94, l * 1.15, 0.3);
    },
    dispose() { scene.remove(group); for (const g of made) g.dispose(); for (const m of mats) m.dispose(); },
  };
}
