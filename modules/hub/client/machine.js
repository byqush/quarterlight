// The wheels and pistons under the Glass, in Underglass and wherever a wright puts one. However many there are, forty of them are one draw call:
// all shapes lie in one buffer, and the graphics card turns each part by a number per wheel, which follows the clock of the server. Owner: W12.5.
import { PISTON, PITCH, gearAngle, pistonRise, ridesOf } from '../shared/defs/below.js';
import { ORDER } from '../../../shared/constants.js';

const TOOTH = 0.34, ROOM = 40;           // wheels in one draw call: three vectors each have to fit into the smallest graphics card
const LIGHTS = 4;                        // wheels whose light is measured in every frame
const SETTLE_MS = 60;                    // things arrive in handfuls: the buffer is made once they are all there
const RING = '#ffd27a', MARK = '#ff7a3d';

// ── shapes ────────────────────────────────────────────────────────────────
/** A flat ring with teeth: outline, spokes and hub, cut from one shape. One that carries people has no holes, and a bright ring that shows which way it turns. */
function wheel(THREE, teeth, solid) {
  const shape = new THREE.Shape(), step = Math.PI * 2 / teeth, half = TOOTH * 10 / teeth, outer = PITCH + half, inner = PITCH - half;
  for (let i = 0; i < teeth; i++) {
    [[-0.27, inner], [-0.14, outer], [0.14, outer], [0.27, inner]].forEach(([k, r], j) => {
      const a = (i + k) * step;
      if (i + j) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    });
  }
  const spokes = teeth > 18 ? 6 : 5, wide = Math.PI * 2 / spokes;
  if (!solid) for (let i = 0; i < spokes; i++) {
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
const turned = (THREE, profile) => new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), 16);

/** The parts of a thing: [{ g, color, moves }], a gear lying in its own xy plane. moves: it goes with the wheel or the rod. */
function partsOf(THREE, type, data) {
  if (type === 'hub:gear') {
    const out = [{ g: wheel(THREE, data.teeth, data.carry), color: data.color, moves: 1 }];
    if (!data.carry) return out;
    const flat = (g, color, z) => { g.translate(0, 0, z); out.push({ g, color, moves: 1 }); };
    for (const z of [0.253]) {
      flat(new THREE.RingGeometry(PITCH * 0.84, PITCH * 0.885, 48), RING, z);
      flat(new THREE.RingGeometry(PITCH * 0.13, PITCH * 0.2, 24), RING, z);
      for (let i = 0; i < 6; i++) {                                            // arrows that point the way it goes
        const a = i / 6 * Math.PI * 2, way = Math.sign(data.speed) || 1, arrow = new THREE.Shape(), r = PITCH * 0.6;
        const at = (along, across) => [Math.cos(a + along * way) * (r + across), Math.sin(a + along * way) * (r + across)];
        arrow.moveTo(...at(0.16, 0)); arrow.lineTo(...at(-0.08, 0.42)); arrow.lineTo(...at(-0.02, 0)); arrow.lineTo(...at(-0.08, -0.42));
        const g = new THREE.ShapeGeometry(arrow);
        if (way < 0) g.index.array.reverse();
        flat(g, MARK, z);
      }
    }
    return out;
  }
  const { low, high, r } = PISTON, steel = data.carry ? RING : '#cfd4da';
  return [
    { g: turned(THREE, [[0.86, 0], [0.86, 0.36], [0.62, 0.4], [0.62, 1.3], [0.7, 1.34], [0.7, 1.86], [0.62, 1.9], [0.62, 2.88], [0.76, 2.9], [0.76, 3.14], [0.22, 3.16]]), color: data.color, moves: 0 },
    { g: turned(THREE, [[0.2, 0], [0.2, 3.4], [r, low], [r, high], [0, high + 0.004]]), color: steel, moves: 1 },
  ];
}

/** Where the plane of a part lies in the thing: a lying wheel is turned over, a standing one stands on its teeth. */
function layOf(THREE, type, data) {
  const m = new THREE.Matrix4();
  if (type !== 'hub:gear') return m;
  return data.upright ? m.makeTranslation(0, PITCH + 0.2, 0) : m.makeRotationX(-Math.PI / 2);
}

/** The thing as an ordinary object: for pictures in palettes and for the shape before it is put down. */
function still(kit, type, data) {
  const { THREE } = kit, inner = new THREE.Group();
  for (const p of partsOf(THREE, type, data)) {
    const mesh = new THREE.Mesh(p.g, kit.mat({ color: p.color, metal: 0.85, rough: 0.34 }));
    if (type === 'hub:piston' && p.moves) mesh.position.y = PISTON.rest;
    inner.add(mesh);
  }
  layOf(THREE, type, data).decompose(inner.position, inner.quaternion, inner.scale);
  return kit.group(inner);
}

// ── the one shape ─────────────────────────────────────────────────────────
const HEAD = /* glsl */`
attribute vec2 aPart;
uniform vec4 uPivot[${ROOM}], uAxis[${ROOM}], uShine[${ROOM}];`;
const TURN = /* glsl */`
  vec3 transformed = position, objectNormal = normal;
  int part = int(aPart.x + 0.5);
  if (aPart.y > 0.5) {
    vec4 pivot = uPivot[part], axis = uAxis[part];
    if (axis.w > 0.5) transformed += axis.xyz * pivot.w;
    else {
      float c = cos(pivot.w), s = sin(pivot.w);
      vec3 v = transformed - pivot.xyz;
      transformed = pivot.xyz + v * c + cross(axis.xyz, v) * s + axis.xyz * dot(axis.xyz, v) * (1.0 - c);
      objectNormal = objectNormal * c + cross(axis.xyz, objectNormal) * s + axis.xyz * dot(axis.xyz, objectNormal) * (1.0 - c);
    }
  }`;

export function createMachine({ app, inCity, inBelow }) {
  const { THREE, scene } = app.engine, stage = new THREE.Group(), recs = new Map(), shapes = new Map();
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), out = [0, 0, 0, 1];
  let sets = [], dueAt = 0, cursor = 0;
  stage.name = 'hub.machine';
  scene.add(stage);

  function material(uniforms) {
    const m = app.props.kit.mat({ own: true, vertexColors: true, metal: 0.8, rough: 0.34, name: 'hub-machine' });
    for (const [from, to] of [['void main() {', `${HEAD}\nvoid main() {`], ['  vec3 transformed = position, objectNormal = normal;', TURN], ['  vLight = uLight;', '  vLight = uShine[part];']]) {
      if (!m.vertexShader.includes(from)) throw new Error(`the shader of the engine has changed: "${from}" is gone`);
      m.vertexShader = m.vertexShader.replace(from, () => to);
    }
    Object.assign(m.uniforms, uniforms);
    return m;
  }

  function emptyUniforms() {
    const list = (...v) => ({ value: Array.from({ length: ROOM }, () => new THREE.Vector4(...v)) });
    return { uPivot: list(0, 0, 0, 0), uAxis: list(0, 1, 0, 0), uShine: list(0, 0, 0, 1) };
  }

  /** Every look is cut once: two wheels with the same number of teeth share their shape. */
  function shapeOf(type, data) {
    const key = JSON.stringify([type, data.teeth, data.color, !!data.carry, type === 'hub:gear' && data.carry && Math.sign(data.speed)]);
    if (!shapes.has(key)) {
      const list = partsOf(THREE, type, data).map(({ g, color, moves }) => {
        const flat = g.index ? g.toNonIndexed() : g;
        if (flat !== g) g.dispose();
        return { position: flat.attributes.position.array, normal: flat.attributes.normal.array, color: new THREE.Color(color), moves };
      });
      shapes.set(key, list);
    }
    return shapes.get(key);
  }

  function build(group) {
    const cut = group.map(r => shapeOf(r.prop.type, r.data)), count = cut.flat().reduce((n, p) => n + p.position.length / 3, 0);
    const position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3), part = new Float32Array(count * 2);
    const uniforms = emptyUniforms(), box = new THREE.Box3();
    let o = 0;
    group.forEach((rec, i) => {
      const { prop, data } = rec, k = prop.scale || 1, slides = prop.type === 'hub:piston', lay = layOf(THREE, prop.type, data);
      m4.compose(v3.set(prop.x, prop.y, prop.z), q4.setFromAxisAngle(UP, prop.yaw), new THREE.Vector3(k, k, k)).multiply(lay);
      const e = m4.elements;
      uniforms.uPivot.value[i].set(e[12], e[13], e[14], 0);
      if (slides) uniforms.uAxis.value[i].set(0, 1, 0, 1); else uniforms.uAxis.value[i].set(e[8] / k, e[9] / k, e[10] / k, 0);
      rec.pivot = uniforms.uPivot.value[i]; rec.shine = uniforms.uShine.value[i];
      for (const p of cut[i]) for (let j = 0; j < p.position.length; j += 3, o++) {
        const x = p.position[j], y = p.position[j + 1], z = p.position[j + 2], nx = p.normal[j], ny = p.normal[j + 1], nz = p.normal[j + 2], a = o * 3;
        position[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; position[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; position[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        normal[a] = (e[0] * nx + e[4] * ny + e[8] * nz) / k; normal[a + 1] = (e[1] * nx + e[5] * ny + e[9] * nz) / k; normal[a + 2] = (e[2] * nx + e[6] * ny + e[10] * nz) / k;
        p.color.toArray(color, a);
        part[o * 2] = i; part[o * 2 + 1] = p.moves;
      }
      const reach = (slides ? 7 : 5) * k;
      box.expandByPoint(v3.set(e[12] - reach, e[13] - reach, e[14] - reach)); box.expandByPoint(v3.set(e[12] + reach, e[13] + reach, e[14] + reach));
    });
    const g = new THREE.BufferGeometry();
    for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['aPart', part, 2]]) g.setAttribute(name, new THREE.BufferAttribute(array, size));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, material(uniforms));
    mesh.matrixAutoUpdate = false;
    // Under the Glass no sun arrives. In the open a wheel throws a shadow, and it turns with the wheel.
    mesh.castShadow = !inCity() && !inBelow();
    if (mesh.castShadow) mesh.customDepthMaterial = new THREE.ShaderMaterial({ name: 'hub-machine-shadow', side: THREE.DoubleSide, uniforms, vertexShader: `${HEAD}\nvoid main() {${TURN}\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed + objectNormal * 1e-6, 1.0);\n}`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
    stage.add(mesh);
    return mesh;
  }
  function clear() { for (const mesh of sets) app.engine.dispose(mesh); sets = []; }
  function rebuild() {
    dueAt = 0;
    clear();
    const all = [...recs.values()];
    for (let i = 0; i < all.length; i += ROOM) sets.push(build(all.slice(i, i + ROOM)));
    for (const rec of all) shine(rec);
  }
  const soon = () => { dueAt ||= performance.now() + SETTLE_MS; };
  // The machine is cut a moment after somebody has arrived. Its shader is ordered while the title stands, or the first look at the city would wait for it.
  app.engine._later?.([() => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aPart', 2]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
    return new THREE.Mesh(g, material(emptyUniforms()));
  }]);

  // ── the light they stand in ─────────────────────────────────────────────
  /** A great wheel is looked at in five places: its middle is often inside the shaft that carries it. */
  function shine(rec) {
    if (!rec.shine) return;
    const { prop, data } = rec, gear = prop.type === 'hub:gear', r = gear ? PITCH * 0.7 * prop.scale : 0, y = prop.y + (gear && data.upright ? PITCH * prop.scale : 0.7), sum = [0, 0, 0, 0];
    let n = 0;
    for (let i = 0; i < (gear ? 5 : 1); i++) {
      const a = i * Math.PI / 2, w = i ? r : 0, c = Math.cos(prop.yaw), s = Math.sin(prop.yaw);
      const l = data.upright ? app.voxels.light(prop.x + c * Math.cos(a) * w, y + Math.sin(a) * w, prop.z - s * Math.cos(a) * w, out) : app.voxels.light(prop.x + Math.cos(a) * w, y, prop.z + Math.sin(a) * w, out);
      if (!l || (l[0] + l[1] + l[2] === 0 && gear)) continue;
      n++;
      for (let k = 0; k < 4; k++) sum[k] += l[k];
    }
    if (n) rec.shine.set(sum[0] / n, sum[1] / n, sum[2] / n, sum[3] / n);
  }

  // ── things come and go ──────────────────────────────────────────────────
  function carry(rec) {
    const { colliders } = app.physics;
    for (const id of rec.rides) colliders.remove(id);
    rec.rides = ridesOf({ ...rec.prop, data: rec.data }).map(({ h, pose }, i) => { const id = `hub:ride:${rec.prop.id}:${i}`; colliders.mover(id, { h }, pose, { kind: 'prop', id: rec.prop.id }); return id; });
  }
  const dataOf = prop => ({ ...app.reg.props.get(prop.type).data, ...prop.data });
  for (const type of ['hub:gear', 'hub:piston']) {
    app.props.model(type, {
      build(kit, data, prop) {
        if (!prop) return still(kit, type, data);
        const rec = { prop, data, rides: [], pivot: null, shine: null };
        recs.set(prop.id, rec);
        carry(rec);
        soon();
        return kit.group();
      },
      dispose(_, prop) {
        const rec = recs.get(prop.id);
        if (!rec) return;
        for (const id of rec.rides) app.physics.colliders.remove(id);
        recs.delete(prop.id);
        soon();
      },
    });
  }
  app.bus.on('prop:update', ({ prop }) => {
    const rec = recs.get(prop.id);
    if (!rec) return;
    rec.prop = prop; rec.data = dataOf(prop);
    carry(rec);
    soon();
  });
  app.bus.on('world:leave', () => { recs.clear(); clear(); dueAt = 0; });

  app.engine.onUpdate(() => {
    if (dueAt && performance.now() > dueAt) rebuild();
    if (!sets.length) return;
    const t = app.net.now() / 1000;
    let i = 0, seen = false;
    for (const rec of recs.values()) {
      if (rec.pivot) rec.pivot.w = rec.prop.type === 'hub:piston' ? pistonRise(rec.data, t) * (rec.prop.scale || 1) : gearAngle(rec.data, t) % (Math.PI * 2);
      if (i >= cursor && i < cursor + LIGHTS) { shine(rec); seen = true; }
      i++;
    }
    cursor = seen ? cursor + LIGHTS : 0;
  }, ORDER.FX);
}
