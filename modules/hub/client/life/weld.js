// Welds many things that never move into two shapes: one that is painted, one that shines. A street full of doors, goods and masts is then two draw calls.
// Every corner of the painted shape carries the light of the lamps at its own place (`instanceLight` of the kernel's material), so a long shape is still lit like the street.
import * as THREE from 'three';

export const GLOW = 1.15;

/** The brushes for models that shall be welded. Colours that start with * shine. All of them share two materials once their colour lies in the corners. */
export function brushes(kit) {
  const mat = color => (color[0] === '*' ? kit.mat({ color: color.slice(1), glow: true, glowPower: GLOW }) : kit.mat({ color, rough: 0.5 }));
  const put = (list, mesh, x, y, z, rot) => { mesh.position.set(x, y, z); if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]); list.push(mesh); return mesh; };
  return function begin() {
    const list = [];
    const m = {
      /** box: width, height, depth, colour, middle, turn */
      b: (w, h, d, color, x = 0, y = 0, z = 0, rot) => put(list, kit.box(w, h, d, mat(color), undefined, { bevel: 0 }), x, y, z, rot),
      /** box with worn edges */
      e: (w, h, d, color, x = 0, y = 0, z = 0, rot) => put(list, kit.box(w, h, d, mat(color)), x, y, z, rot),
      /** cylinder: radius above and below, height */
      c: (r1, r0, h, color, x = 0, y = 0, z = 0, rot, seg = 12) => put(list, kit.cyl(r1, r0, h, mat(color), undefined, seg), x, y, z, rot),
      /** ball, flattened by k */
      s: (r, color, x = 0, y = 0, z = 0, k = 1) => { const o = put(list, new THREE.Mesh(ball(r), mat(color)), x, y, z); o.scale.y = k; return o; },
      /** turned shape: [[radius, height], ...] from bottom to top; from and arc cut a piece out of the round */
      l: (profile, color, x = 0, y = 0, z = 0, seg = 14, rot, from = 0, arc = Math.PI * 2) => put(list, new THREE.Mesh(new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg, from, arc), mat(color)), x, y, z, rot),
      /** tube through points */
      t: (points, r, color, x = 0, y = 0, z = 0, seg = 8) => put(list, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), seg, r, 6), mat(color)), x, y, z),
      /** ring: radius, thickness, colour; it stands and faces the reader unless it is turned */
      o: (r, thick, color, x = 0, y = 0, z = 0, rot, arc = Math.PI * 2) => put(list, new THREE.Mesh(new THREE.TorusGeometry(r, thick, 6, 18, arc), mat(color)), x, y, z, rot),
      done: () => kit.group(...list),
    };
    return m;
  };
}
const balls = new Map();
function ball(r) { let g = balls.get(r); if (!g) { g = new THREE.SphereGeometry(r, 10, 7); g.userData.shared = true; balls.set(r, g); } return g; }

/** Melts a model of the brushes: { paint, glow }, geometries or null. */
export function melted(kit, model) {
  const out = { paint: null, glow: null };
  for (const mesh of kit.join(model).children) out[mesh.material.ownGlow ? 'glow' : 'paint'] = mesh.geometry;
  return out;
}

const v = new THREE.Vector3(), turn = new THREE.Matrix3();

/**
 * One shape out of many. parts: [{ geometry, matrix, at: [x, y, z] }], at is where the light of the part is measured.
 * Returns { geometry, spans }: spans [{ at, from, count }] tells which corners belong to which part.
 */
export function weld(parts, withLight) {
  let n = 0;
  for (const { geometry } of parts) n += geometry.attributes.position.count;
  const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Float32Array(n * 3), light = withLight ? new Float32Array(n * 4) : null, spans = [];
  let i = 0;
  for (const { geometry: g, matrix, at } of parts) {
    const p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, from = i;
    turn.getNormalMatrix(matrix);
    for (let k = 0; k < p.count; k++, i++) {
      v.fromBufferAttribute(p, k).applyMatrix4(matrix).toArray(position, i * 3);
      v.fromBufferAttribute(q, k).applyMatrix3(turn).normalize().toArray(normal, i * 3);
      color[i * 3] = c.getX(k); color[i * 3 + 1] = c.getY(k); color[i * 3 + 2] = c.getZ(k);
      if (light) light[i * 4 + 3] = 1;
    }
    spans.push({ at, from, count: p.count, last: [0, 0, 0, 1] });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (light) geometry.setAttribute('instanceLight', new THREE.BufferAttribute(light, 4).setUsage(THREE.DynamicDrawUsage));
  geometry.computeBoundingSphere();
  return { geometry, spans };
}

/** The two materials of welded shapes. They belong to whoever asks and are thrown away with them. */
export function materials(kit) {
  return { paint: kit.mat({ rough: 0.5, vertexColors: true, own: true }), glow: kit.mat({ glow: true, glowPower: GLOW, vertexColors: true, own: true }) };
}

/** An instanced mesh of one: that is how the material of the kernel takes its light from the corners. */
export function solid(geometry, material) {
  const mesh = new THREE.InstancedMesh(geometry, material, 1);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  mesh.matrixAutoUpdate = false;
  return mesh;
}

const seen = [0, 0, 0, 1];
/** Measures the light of one span again. True when it changed so much that one would see it. */
export function relight(voxels, geometry, span) {
  const l = voxels.light(span.at[0], span.at[1], span.at[2], seen), { last } = span;
  if (!l || Math.abs(l[0] - last[0]) + Math.abs(l[1] - last[1]) + Math.abs(l[2] - last[2]) + Math.abs(l[3] - last[3]) < 0.02) return false;
  const a = geometry.attributes.instanceLight, { array } = a;
  for (let k = 0; k < 4; k++) last[k] = l[k];
  for (let i = span.from * 4, end = i + span.count * 4; i < end; i += 4) { array[i] = l[0]; array[i + 1] = l[1]; array[i + 2] = l[2]; array[i + 3] = l[3]; }
  a.addUpdateRange(span.from * 4, span.count * 4);
  a.needsUpdate = true;
  return true;
}
