// The banner of a Row in the world: an iron mast with an arm, and a cloth that hangs from it and moves in the wind of the place. Owner: W10.4.
//
//   createCloth(app, read)   registers the model of the prop social:banner. read(prop) runs when somebody presses E at one
import { cleanLook } from '../shared/banner.js';
import { drawBanner } from './banner-draw.js';

const IRON = '#2a2733', BRASS = '#c79a4e';
const MAST = -0.62;                      // x of the mast; the whole thing stands centred on its place
const CLOTH = { x: -0.53, top: 4.06, w: 1.2, h: 1.8, across: 14, down: 14 };
const PICTURE = 384;                     // pixels from top to bottom, enough to see the stitches from a step away
const GUST = 1.6;                        // seconds a new banner flutters after it was changed

function mast(kit) {
  const iron = kit.mat({ color: IRON, rough: 0.42, metal: 0.5 }), brass = kit.mat({ color: BRASS, rough: 0.42, metal: 0.5 }), arm = CLOTH.top + 0.09, tip = CLOTH.x + CLOTH.w + 0.07;
  const foot = kit.lathe([[0, 0], [0.17, 0], [0.17, 0.05], [0.09, 0.09], [0.06, 0.24], [0, 0.24]], iron);
  foot.position.x = MAST;
  /** A straight rod between two points in the plane of the arm: a tenth of the triangles of a bent tube. */
  const rod = (x0, y0, x1, y1, r) => {
    const m = kit.cyl(r, r, Math.hypot(x1 - x0, y1 - y0), iron, [(x0 + x1) / 2, (y0 + y1) / 2, 0], 8);
    m.rotation.z = Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2;
    return m;
  };
  const parts = [
    foot,
    kit.cyl(0.03, 0.042, 4.12, iron, [MAST, 2.2, 0], 10),
    kit.cyl(0.055, 0.055, 0.07, brass, [MAST, 1.15, 0], 10), kit.cyl(0.052, 0.052, 0.09, brass, [MAST, arm, 0], 10),
    kit.cyl(0.05, 0.02, 0.05, brass, [MAST, 4.27, 0], 10), kit.ball(0.062, brass, [MAST, 4.34, 0]),
    rod(MAST, arm, tip, arm, 0.019), kit.ball(0.034, brass, [tip + 0.01, arm, 0]),
    rod(MAST, arm + 0.14, MAST + 0.62, arm, 0.009),                                                                      // a stay from the top of the mast
  ];
  for (let i = 0; i < 5; i++) parts.push(kit.box(0.034, 0.12, 0.05, brass, [CLOTH.x + 0.06 + i * (CLOTH.w - 0.12) / 4, arm - 0.035, 0], { bevel: 0 }));     // clips on the arm
  return kit.join(kit.group(parts));
}

function clothOf(kit, look) {
  const { THREE } = kit, { x, top, w, h, across, down } = CLOTH;
  const shape = new THREE.PlaneGeometry(w, h, across, down), canvas = drawBanner(document.createElement('canvas'), look, PICTURE), map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  shape.translate(x + w / 2, top - h / 2, 0);
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(x + w / 2, top - h / 2, 0), Math.hypot(w, h) / 2 + 0.35);         // room for the wind
  const mat = kit.mat({ map, rough: 0.92, rim: 0.12, side: THREE.DoubleSide, glow: '#ffffff', glowPower: 0.035, own: true });      // a breath of light, as cloth lets through
  const mesh = new THREE.Mesh(shape, mat);
  mesh.userData.canvas = canvas;
  return mesh;
}

/**
 * Hangs the cloth into the wind: held at the arm, freer the further down. along is the wind through the cloth (local z), power its strength.
 * The slope is known from the same formula, so the light on the folds is exact and nothing has to be measured afterwards.
 */
function wave(mesh, t, along, power) {
  const { attributes } = mesh.geometry, pos = attributes.position.array, nor = attributes.normal.array, { x, top, w, h, across, down } = CLOTH;
  const pace = 2.1 + power * 1.9, lean = Math.max(-0.24, Math.min(0.24, along * 0.3)), swing = 0.05 + power * 0.1;
  let i = 0;
  for (let r = 0; r <= down; r++) {
    const v = r / down, free = v * (0.35 + 0.65 * v), dfree = 0.35 + 1.3 * v, rise = lean * free;
    for (let c = 0; c <= across; c++, i += 3) {
      const u = c / across;
      const a = v * 4.6 + u * 2.3 - t * pace, b = u * 7.4 - v * 1.7 - t * pace * 0.63, f = u * 17.6 + 0.6;
      const sa = Math.sin(a), sb = Math.sin(b), sf = Math.sin(f), body = sa * 0.72 + sb * 0.34, folds = 0.016 + 0.012 * v;
      const z = rise + swing * free * body + folds * sf;
      const du = swing * free * (Math.cos(a) * 1.656 + Math.cos(b) * 2.516) + folds * 17.6 * Math.cos(f);
      const dv = lean * dfree + swing * (dfree * body + free * (Math.cos(a) * 3.312 - Math.cos(b) * 0.578)) + 0.012 * sf;
      pos[i] = x + u * w + free * 0.022 * power * sb;
      pos[i + 1] = top - v * h + z * z * 0.7 * v;            // cloth does not stretch: what swings out comes up
      pos[i + 2] = z;
      const nx = -du / w, ny = dv / h, k = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      nor[i] = nx * k; nor[i + 1] = ny * k; nor[i + 2] = k;
    }
  }
  attributes.position.needsUpdate = attributes.normal.needsUpdate = true;
}

export function createCloth(app, read) {
  app.props.model('social:banner', {
    build(kit, data) {
      const look = cleanLook(data.look), mesh = clothOf(kit, look), view = kit.group(mast(kit), mesh);
      view.userData.banner = { mesh, look: JSON.stringify(look), gust: 0 };
      wave(mesh, 1.3, 0.1, 0.5);
      return view;
    },
    update(view, prop, dt, t) {
      const b = view.userData.banner, wind = app.engine.uniforms.uWind.value;
      if (b.gust > 0) b.gust = Math.max(0, b.gust - dt / GUST);
      const along = wind.x * Math.sin(prop.yaw) + wind.y * Math.cos(prop.yaw), power = Math.min(1.5, 0.25 + Math.hypot(wind.x, wind.y)) + b.gust * 0.9;
      wave(b.mesh, t + prop.x * 0.37 + prop.z * 0.21, along, power);
    },
    /** The captain has changed the banner: the same cloth gets a new picture, and flutters once. */
    data(view, prop) {
      const b = view.userData.banner, look = cleanLook(prop.data.look), key = JSON.stringify(look);
      if (key === b.look) return;
      b.look = key;
      b.gust = 1;
      drawBanner(b.mesh.userData.canvas, look, PICTURE);
      b.mesh.material.map.needsUpdate = true;
    },
    use: prop => read(prop),
  });
}
