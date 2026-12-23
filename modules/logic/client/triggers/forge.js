// How triggers and answers are made: ink-black enamel with brass edges, engraved white lettering, one lamp each.
// A gadget is at most three draw calls: the body that never moves, lettering included, the part that moves, and the part that shines.
import { lampMat } from '../gadgets.js';

export const INK = '#20232f';
export const INK_HI = '#313546';
export const BRASS = '#c4934a';
export const STEEL = '#b9bec9';
export const PAPER = '#f5ecdd';
export const ROSE = '#ff4f7b';
export const TEAL = '#38d6c4';
export const BULB = '#ffd27a';

const FINISH = { rough: 0.33, metal: 0.25 };         // one finish for everything, or every colour would be a draw call of its own
const ROW = 96;                                      // canvas pixels per line of lettering
const DARK = 0.2;                                    // how much of its colour glass keeps when the lamp behind it is off

export const paint = (kit, color) => kit.mat({ color, ...FINISH });
export const put = (object, at, rot) => { object.position.set(...at); if (rot) object.rotation.set(...rot); return object; };
export const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
export const clamp01 = v => Math.max(0, Math.min(1, v));

/** Glass over a lamp of its own. Change it with shine(). */
export function glass(kit, color, power = 0) {
  const mat = lampMat(kit, color, 0);
  mat.userData.hue = color;
  shine(mat, power);
  return mat;
}
/** power 0: dark glass. Around 1.5: lit. */
export function shine(mat, power) {
  if (mat.userData.power === power) return;
  mat.userData.power = power;
  mat.color.set(mat.userData.hue).multiplyScalar(DARK + (1 - DARK) * Math.min(1, power));
  mat.glowPower = power;
}

/** Everything in it becomes one object. All parts must be made with paint(), or all with the same glass. */
export function solid(kit, ...parts) {
  const joined = kit.join(kit.group(...parts)), [mesh] = joined.children;
  return joined.children.length === 1 ? mesh : joined;
}

/**
 * The body of a gadget in one draw call. prints: [{ text, w, h, at, rot, color, back, align }], engraved lettering in metres that lies on
 * the body; back must be the colour of the paint below it.
 */
export function body(kit, parts, prints = []) {
  const mesh = solid(kit, ...parts), rows = prints.filter(p => p.text);
  if (!rows.length) return mesh;
  const { THREE } = kit, canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  canvas.width = 512;
  canvas.height = ROW * rows.length + 32;
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, canvas.width, canvas.height);               // the paint of the body multiplies with white
  const from = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, old = from.attributes, n = old.position.count, all = n + rows.length * 6;
  const pos = new Float32Array(all * 3), nor = new Float32Array(all * 3), col = new Float32Array(all * 3).fill(1), uv = new Float32Array(all * 2).fill(1 - 8 / canvas.height);
  pos.set(old.position.array); nor.set(old.normal.array); col.set(old.color.array);
  const v = new THREE.Vector3(), turn = new THREE.Euler();
  rows.forEach((p, r) => {
    engrave(pen, p, 32 + r * ROW, canvas.width);
    const top = 1 - (32 + r * ROW + 1) / canvas.height, low = 1 - (32 + (r + 1) * ROW - 1) / canvas.height;
    turn.set(...(p.rot ?? [0, 0, 0]));
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      const at = n + r * 6 + i;
      v.set(sx * p.w / 2, sy * p.h / 2, 0).applyEuler(turn).toArray(pos, at * 3);
      for (let a = 0; a < 3; a++) pos[at * 3 + a] += p.at[a];
      v.set(0, 0, 1).applyEuler(turn).toArray(nor, at * 3);
      uv[at * 2] = sx > 0 ? 1 : 0; uv[at * 2 + 1] = sy > 0 ? top : low;
    });
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, array, size] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  geometry.computeBoundingSphere();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  mesh.geometry.dispose();
  return new THREE.Mesh(geometry, kit.mat({ map, vertexColors: true, own: true, ...FINISH }));
}

/** One line of lettering that fills its strip of the canvas and keeps its proportions. */
function engrave(pen, { text, w, h, color = PAPER, back = INK, align = 'center' }, y, wide) {
  pen.fillStyle = back;
  pen.fillRect(0, y, wide, ROW);
  pen.save();
  const squeeze = (wide / ROW) / (w / h);                        // the strip is as long as the canvas, whatever the shape of the plate
  pen.font = `400 ${Math.round(ROW * 0.72)}px Bungee`;
  pen.textBaseline = 'middle';
  pen.textAlign = align;
  pen.fillStyle = color;
  const long = pen.measureText(text).width * squeeze, room = wide * 0.92, k = Math.min(1, room / long);
  pen.translate(align === 'left' ? wide * 0.04 : wide / 2, y + ROW * 0.54);
  pen.scale(squeeze * k, k);
  pen.fillText(text, 0, 0);
  pen.restore();
}

/** A flat ring that looks up and can be filled from 0 to 1, clockwise from the back. gaps: into how many pieces it is cut. */
export function ring(kit, r0, r1, mat, { gaps = 0, seg = 60 } = {}) {
  const { THREE } = kit, pos = [], index = [], cut = gaps > 1 ? 0.045 / r1 : 0, arcs = Math.max(1, gaps), each = Math.max(2, Math.round(seg / arcs));
  for (let g = 0; g < arcs; g++) for (let i = 0; i <= each; i++) {
    const a0 = g / arcs * Math.PI * 2 + cut, a1 = (g + 1) / arcs * Math.PI * 2 - cut, a = a0 + (a1 - a0) * i / each, s = Math.sin(a), c = -Math.cos(a), at = pos.length / 3;
    pos.push(s * r0, 0, c * r0, s * r1, 0, c * r1);
    if (i < each) index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.full = index.length;
  return mesh;
}
export function fill(mesh, part) {
  const { full } = mesh.userData, count = Math.round(clamp01(part) * full / 6) * 6;
  if (mesh.geometry.drawRange.count !== count) mesh.geometry.setDrawRange(0, count);
  mesh.visible = count > 0;
}

/** Does a gadget that counts how often it did something have to do it now? A newcomer (first) only learns the number. */
export function fresh(object, n, first) {
  const before = object.userData.n;
  object.userData.n = n ?? 0;
  return !first && n !== undefined && n !== before && n > 0;
}
