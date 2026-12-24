// Shared by the models of the games: one paint for every body (one draw call), glass that lights up, painted screens, the beam over the next gate.
import { lampMat } from '../gadgets.js';

export const INK = '#20232f', INK_HI = '#343949', BRASS = '#c4934a', STEEL = '#b9bec9', PAPER = '#f5ecdd';
export const EMBER = '#ff7a3d', BULB = '#ffd27a', TEAL = '#38d6c4', ROSE = '#ff4f7b', SKY = '#6aa8ff', ASH = '#8d8799';

const DARK = 0.2;                        // how much of its colour glass keeps when the lamp behind it is off
const BEAM = 26;                         // metres

export const paint = (kit, color) => kit.mat({ color, rough: 0.33, metal: 0.25 });
export const put = (object, at, rot) => { object.position.set(...at); if (rot) object.rotation.set(...rot); return object; };
export const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const plain = { bevel: 0 };

/** Glass over a lamp of its own. */
export function glass(kit, color, power = 0) {
  const mat = lampMat(kit, color, 0);
  mat.userData.hue = color;
  shine(mat, power);
  return mat;
}
/** power 0: dark glass. Around 1.5: lit. color: another colour from now on. */
export function shine(mat, power, color = mat.userData.hue) {
  const u = mat.userData;
  if (u.power === power && u.shown === color) return;
  u.power = power; u.shown = u.hue = color;
  mat.color.set(color).multiplyScalar(DARK + (1 - DARK) * Math.min(1, power));
  mat.glow.set(color);
  mat.glowPower = power;
}

/** A flat face out of four corners, seen from +Z. uv: [left, bottom, right, top] on its picture. */
export function quad(kit, mat, corners, uv = [0, 0, 1, 1]) {
  const { THREE } = kit, g = new THREE.BufferGeometry(), [l, b, r, t] = uv;
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([l, b, r, b, r, t, l, t], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

/** A picture that is painted again whenever what it says has changed. draw(pen, w, h) */
export function picture(kit, w, h, glowPower = 0.85) {
  const { THREE } = kit, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = w; canvas.height = h;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = kit.mat({ map, rough: 0.4, glow: '#ffffff', glowPower, own: true });
  let said = null;
  return {
    mat,
    show(key, draw) {
      if (key === said) return;
      said = key;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      draw(pen, w, h);
      map.needsUpdate = true;
    },
  };
}
/** Writes a line as large as the room allows. */
export function line(pen, text, x, y, size, room, color, { font = 'VT323', weight = 400, align = 'center' } = {}) {
  pen.font = `${weight} ${size}px ${font}`;
  const w = pen.measureText(text).width;
  if (w > room) pen.font = `${weight} ${size * room / w}px ${font}`;
  pen.textAlign = align;
  pen.textBaseline = 'middle';
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

/** The column of light over the gate that is next, seen above the roofs: a soft strip that turns towards the eye. Hidden until step(true). */
export function beam(kit, y) {
  const { THREE } = kit, group = kit.group(), colors = [], g = new THREE.PlaneGeometry(1.5, BEAM, 8, 8).translate(0, y + BEAM / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const up = (p.getY(i) - y) / BEAM, side = Math.abs(p.getX(i)) / 0.75, k = (1 - up) ** 1.5 * (1 - side) ** 2 * Math.min(1, up * 10 + 0.15);
    colors.push(k, k, k);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.75, y, 0), new THREE.Vector3(0.75, y, 0));                              // the picture on the shelf frames the gate, not 26 metres of light nobody sees there
  const mat = new THREE.MeshBasicMaterial({ color: EMBER, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = false;
  mesh.renderOrder = 6;
  group.add(mesh);
  group.visible = false;
  let strength = 0;
  return {
    object: group,
    /** on: is it wanted; eye: the camera's position; prop: the gate, whose own turn is taken back. */
    step(on, color, eye, prop, dt, t) {
      const x = eye.x - prop.x, z = eye.z - prop.z;
      strength = ease(strength, on ? Math.min(1, Math.max(0, (Math.hypot(x, z) - 3) / 9)) : 0, 6, dt);          // close up it would be in the way
      group.visible = strength > 0.02;
      if (!group.visible) return;
      group.rotation.y = Math.atan2(x, z) - prop.yaw;
      mat.color.set(color);
      mat.opacity = strength * (0.95 + 0.15 * Math.sin(t * 3));
    },
  };
}
