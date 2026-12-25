// What of the ring line stands still: rails where the cars run on the street, the cable all the way round with its bulbs, the masts and the four shelters. Two draw calls.
import * as THREE from 'three';
import { CABLE, MASTS, MAST_RING, RAIL_Y, RING, SHELTER, SHELTERS, liftAt } from '../../shared/tram.js';
import { brushes, materials, melted, relight, solid, weld } from './weld.js';

const M = 192, RAD = Math.PI / 180, G = 40;
const IRON = '#3d4a58', BRASS = '#d8a44c', INK = '#241a38', CREAM = '#f0dfbe', TEAL = '#1f7a72', WARM = '*#ffcf8a';
const LOW = 0.02;                               // metres of lift up to which a car still stands on its rails
const PIECE = 3;                                // degrees of one piece of rail and cable
/**
 * What is round on the ground, [from, to, r0, r1, color], from and to in degrees: blocks can only draw a circle as a saw. The rim of the Glass lies over the teeth of the pane, the thin
 * line and the two kerbs lie flat on the pavement beside theirs (server/city/ground.js leaves those cells plain). The outer kerb stops at the avenues and at the canal.
 */
const STONE = '#8f8a86', DULL = '#74603f';
const EDGES = [[0, 360, 29.3, 30.9, DULL], [0, 360, 36.3, 36.7, DULL], [0, 360, 43.4, 44.1, STONE], ...[[7.6, 82.4], [97.6, 167.6], [192.4, 262.4], [277.6, 352.4]].map(arc => [...arc, 57.7, 58.95, STONE])];
const UP = new THREE.Vector3(0, 1, 0);

const at = (deg, r, y) => new THREE.Vector3(M + Math.cos(deg * RAD) * r, y, M + Math.sin(deg * RAD) * r);
/** Bulbs hang on the cable where it is low: a street that one can read from the terrace. */
const lit = deg => liftAt(deg) < 3;

function mast(m, high) {
  m.c(0.075, 0.12, high, IRON, 0, high / 2, 0, null, 8); m.c(0.18, 0.22, 0.3, IRON, 0, 0.15, 0, null, 8); m.c(0.13, 0.13, 0.06, BRASS, 0, 1.1, 0, null, 8); m.s(0.12, BRASS, 0, high + 0.08, 0);
  const reach = MAST_RING - RING, y = high - 0.36;                                       // -Z looks to the middle of the city
  m.b(0.07, 0.09, reach + 0.1, IRON, 0, y, -reach / 2);
  m.t([[0, y - 1.1, 0], [0, y - 0.55, -0.35], [0, y - 0.12, -1.3], [0, y, -2.4]], 0.03, IRON);
  m.t([[0, high, 0], [0, y + 0.12, -reach * 0.6], [0, y, -reach]], 0.014, BRASS);
  m.c(0.05, 0.05, 0.18, BRASS, 0, y - 0.09, -reach, null, 8);
}

function shelter(m) {
  const { wide, high, deep } = SHELTER, u = wide / 2 - 0.15;
  for (const s of [-1, 1]) {
    m.c(0.06, 0.07, high - 0.2, TEAL, s * u, (high - 0.2) / 2, 0, null, 10); m.c(0.13, 0.17, 0.16, IRON, s * u, 0.08, 0, null, 10); m.c(0.09, 0.09, 0.05, BRASS, s * u, 1.0, 0, null, 10);
    m.t([[s * u, high - 0.75, 0], [s * (u - 0.12), high - 0.45, 0.16], [s * (u - 0.3), high - 0.26, deep * 0.38]], 0.022, BRASS); m.t([[s * u, high - 0.75, 0], [s * (u - 0.12), high - 0.45, -0.16], [s * (u - 0.3), high - 0.26, -deep * 0.38]], 0.022, BRASS);
    m.c(0.24, 0.24, 0.07, CREAM, s * (wide / 2 + 0.02), high - 0.02, 0, [0, 0, Math.PI / 2], 20); m.c(0.19, 0.19, 0.08, '*#38d6c4', s * (wide / 2 + 0.02), high - 0.02, 0, [0, 0, Math.PI / 2], 20); m.b(0.09, 0.05, 0.2, CREAM, s * (wide / 2 + 0.02), high + 0.03, 0); m.b(0.09, 0.18, 0.05, CREAM, s * (wide / 2 + 0.02), high - 0.05, 0);
  }
  m.e(wide, 0.07, deep, CREAM, 0, high - 0.21, 0); m.e(wide - 0.1, 0.09, deep - 0.12, TEAL, 0, high - 0.14, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.b(0.06, 0.06, 0.05, WARM, -wide / 2 + 0.2 + i * (wide - 0.4) / 8, high - 0.21, s * deep / 2);
  m.b(wide - 0.8, 0.025, 0.12, WARM, 0, high - 0.255, 0);
  m.e(wide - 0.42, 0.48, 0.1, INK, 0, high - 0.62, 0); for (const s of [-1, 1]) m.b(0.03, 0.14, 0.03, BRASS, s * 1.1, high - 0.32, 0);
}

export function createLine(app) {
  const { kit } = app.props, begin = brushes(kit), mats = materials(kit), paint = [], glow = [];
  const add = (model, matrix, where) => { const s = melted(kit, model.done()); if (s.paint) paint.push({ geometry: s.paint, matrix, at: where }); if (s.glow) glow.push({ geometry: s.glow, matrix, at: where }); };
  const still = new THREE.Matrix4();

  for (let deg = 0; deg < 360; deg += PIECE) {
    const m = begin(), a = at(deg, RING, 0), next = deg + PIECE, here = at(deg + PIECE / 2, RING, RAIL_Y + liftAt(deg + PIECE / 2) + 1);
    if (liftAt(deg) < LOW && liftAt(next) < LOW) {
      for (const [r, wide, high, y, color] of [[RING, 1.7, 0.02, 0.02, '#2b2834'], [RING - 0.55, 0.075, 0.04, 0.05, '#aeb4bf'], [RING + 0.55, 0.075, 0.04, 0.05, '#aeb4bf']]) {
        const p = at(deg + PIECE / 2, r, RAIL_Y + y);
        m.b(wide, high, 2 * r * Math.sin(PIECE / 2 * RAD) + 0.03, color, p.x, p.y, p.z, [0, -(deg + PIECE / 2) * RAD, 0]);
      }
    } else if (deg % (2 * PIECE) === 0) {                                                   // no rails: the marks of a street, each piece turned with the curve
      const p = at(deg + PIECE / 2, RING, RAIL_Y + 0.012);
      m.b(0.16, 0.02, 2 * RING * Math.sin(PIECE / 2 * RAD), '#d9cfae', p.x, p.y, p.z, [0, -(deg + PIECE / 2) * RAD, 0]);
    }
    const points = [0, 1, 2, 3].map(k => { const d = deg + k * PIECE / 3, p = at(d, RING, RAIL_Y + liftAt(d) + CABLE); return [p.x - a.x, p.y, p.z - a.z]; });
    m.t(points, 0.035, '#15131d', a.x, 0, a.z, 3);
    for (let k = 0; k < 2; k++) { const d = deg + (k + 0.5) * PIECE / 2; if (lit(d)) { const p = at(d, RING, RAIL_Y + liftAt(d) + CABLE - 0.13); m.b(0.09, 0.13, 0.09, WARM, p.x, p.y, p.z); } }
    add(m, still, [here.x, here.y, here.z]);
  }
  for (const [from, to, r0, r1, color] of EDGES) {
    const n = Math.round((to - from) / PIECE), step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const m = begin(), deg = from + (i + 0.5) * step, p = at(deg, (r0 + r1) / 2, G + 0.006);
      m.b(r1 - r0, 0.024, 2 * r1 * Math.sin(step / 2 * RAD) + 0.01, color, p.x, p.y, p.z, [0, -deg * RAD, 0]);
      add(m, still, [p.x, G + 1, p.z]);
    }
  }
  for (const { deg, x, z, top } of MASTS) {
    const m = begin();
    mast(m, top - G);
    add(m, new THREE.Matrix4().makeRotationAxis(UP, Math.PI / 2 - deg * RAD).setPosition(x, G, z), [x, G + 2.5, z]);
  }
  for (const { x, z, yaw } of SHELTERS) {
    const m = begin();
    shelter(m);
    add(m, new THREE.Matrix4().makeRotationAxis(UP, yaw).setPosition(x, G, z), [x, G + 1.6, z]);
  }

  const a = weld(paint, true), b = weld(glow, false), object = new THREE.Group(), mesh = solid(a.geometry, mats.paint);
  let turn = 0;
  object.name = 'hub:tram-line';
  object.add(mesh, new THREE.Mesh(b.geometry, mats.glow));
  for (const span of a.spans) relight(app.voxels, a.geometry, span);
  return {
    object,
    look() { relight(app.voxels, a.geometry, a.spans[turn = (turn + 1) % a.spans.length]); },
    free() { object.removeFromParent(); a.geometry.dispose(); b.geometry.dispose(); mesh.dispose(); mats.paint.dispose(); mats.glow.dispose(); },
  };
}
