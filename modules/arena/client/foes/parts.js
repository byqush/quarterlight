// Drawing machines: every part of a kind is ONE instanced mesh, whole machines and the parts that lie about after a blow alike. Twenty-four machines cost about twenty draw calls. Owner: W15.3.
//
//   parts.begin()                                      a new frame
//   parts.machine(kind, matrix, light, tint, lamp, thin, dumb)     then pose with parts.put(...) as models.js asks for. thin: it stands before the lens, only its lit part is drawn whole. dumb: not even that, it has nothing to tell
//   parts.ghost(k, d)                                  how much is left of the thin ones, 0..1, and how many metres they are from the lens
//   parts.shatter(kind, matrix, pose, light, push)     the same machine, but its parts fly
//   parts.shadow(x, y, z, r, dark)                     a soft dark spot on the floor
//   parts.end(dt)                                      moves what flies, hands everything to the graphics card
import { MODELS } from './models.js';

const MACHINES = 40, LOOSE = 72;           // machines of one kind at once; loose parts of one kind of part
const LIE = 4.2, GO = 0.5, PULL = 20;      // seconds a part lies there, seconds in which it is gone, m/s²
const FLAT = 0.09;                         // half the thickness of a part that lies
const THIN = 6;                            // machines of one kind that can stand before the lens at once
const DOTS = 14;                           // metres over which the surface of the engine leaves out ever more dots before uReach, see engine-material.js

export function createParts(app) {
  const { THREE, scene } = app.engine, { kit } = app.props, kinds = new Map(), loose = [], group = new THREE.Group();
  const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), angles = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), spin = new THREE.Quaternion(), axis = new THREE.Vector3();
  group.name = 'arena:foes';
  scene.add(group);
  let now = null, base = null, light = null, tint = 1, lamp = null, throwing = null, lit = false, faint = false;

  /** One instanced mesh with a light and a colour for each. */
  function batch(object, material, most) {
    const joined = kit.join(object).children;
    if (joined.length !== 1) throw new Error(`a part of a machine must be one surface, this one has ${joined.length}`);
    return instances(joined[0].geometry, material, most);
  }
  function instances(geometry, material, most) {
    const mesh = new THREE.InstancedMesh(geometry, material, most), dynamic = (n) => new THREE.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = dynamic(3);
    mesh.geometry.setAttribute('instanceLight', dynamic(4));
    mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
    group.add(mesh);
    return { mesh, most, n: 0, matrices: mesh.instanceMatrix, colors: mesh.instanceColor, lights: mesh.geometry.attributes.instanceLight };
  }
  /** The same part once more for machines before the lens. It thins out the way things do where the fine world ends, so it needs no shader of its own. */
  function twin(b, most) {
    const g = new THREE.BufferGeometry(), from = b.mesh.geometry;
    g.setIndex(from.index);
    for (const [name, a] of Object.entries(from.attributes)) if (!a.isInstancedBufferAttribute) g.setAttribute(name, a);
    const t = instances(g, veil, most);
    t.mesh.castShadow = true;
    return t;
  }
  let skin = null, glow = null, veil = null;
  function kindOf(name) {
    let k = kinds.get(name);
    if (k) return k;
    const model = MODELS[name];
    skin ??= app.engine.material({ vertexColors: true, rough: 0.5, metal: 0.25, rim: 0.7, name: 'arena:enamel' });
    glow ??= app.engine.material({ color: '#ffffff', glow: true, glowPower: 1, rough: 0.4, name: 'arena:lamp' });
    if (!veil) { veil = skin.clone(); veil.uniforms.uReach = { value: 1e9 }; }
    k = { model, parts: {}, thin: {}, lamp: batch(model.lamp.build(kit), glow, MACHINES) };
    k.lamp.mesh.castShadow = false;
    for (const [id, part] of Object.entries(model.parts)) { k.parts[id] = batch(part.build(kit), skin, part.most * MACHINES + LOOSE); k.parts[id].mesh.castShadow = true; k.thin[id] = twin(k.parts[id], part.most * THIN); }
    kinds.set(name, k);
    return k;
  }

  function add(b, matrix, r, g, bl, l) {
    if (b.n >= b.most) return;
    const i = b.n++;
    matrix.toArray(b.matrices.array, i * 16);
    b.colors.array[i * 3] = r; b.colors.array[i * 3 + 1] = g; b.colors.array[i * 3 + 2] = bl;
    const o = i * 4, a = b.lights.array;
    a[o] = l[0]; a[o + 1] = l[1]; a[o + 2] = l[2]; a[o + 3] = l[3];
  }

  /** One part of the machine that is being drawn, in its own space. flat squeezes it from above. */
  function put(id, x, y, z, rx, ry, rz, flat = 1) {
    turn.setFromEuler(angles.set(rx, ry, rz, 'YXZ'));
    m.compose(at.set(x, y, z), turn, size.set(1, flat, 1)).premultiply(base);
    if (throwing) { fling(id); return; }
    add((faint ? now.thin : now.parts)[id], m, tint, tint, tint, light);
    if (id !== now.model.lamp.on || lit) return;
    lit = true;
    add(now.lamp, m, lamp.r, lamp.g, lamp.b, light);
  }

  // ── parts that fly ──────────────────────────────────────────────────────
  function fling(id) {
    if (loose.length >= LOOSE) loose.shift();
    const p = { b: now.parts[id], at: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), age: 0, still: false, floor: -Infinity, light: [...light] };
    m.decompose(p.at, p.q, size);
    const { push, x, z } = throwing, out = 1.5 + Math.random() * 2.6, a = Math.atan2(p.at.x - x, p.at.z - z) + (Math.random() - 0.5) * 1.6;
    p.v.set(Math.sin(a) * out + push[0] * (0.5 + Math.random() * 0.6), 2.6 + Math.random() * 4, Math.cos(a) * out + push[2] * (0.5 + Math.random() * 0.6));
    p.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(17);
    loose.push(p);
  }
  const solid = (x, y, z) => app.voxels.world?.solid(Math.floor(x), Math.floor(y), Math.floor(z)) ?? false;
  function move(p, dt) {
    p.age += dt;
    if (p.still) return;
    p.v.y -= PULL * dt;
    const { x, y, z } = p.at, nx = x + p.v.x * dt, ny = y + p.v.y * dt, nz = z + p.v.z * dt;
    if (solid(nx, y, z)) p.v.x *= -0.4; else p.at.x = nx;
    if (solid(p.at.x, y, nz)) p.v.z *= -0.4; else p.at.z = nz;
    if (p.v.y < 0 && solid(p.at.x, ny - FLAT, p.at.z)) {
      p.at.y = Math.floor(ny - FLAT) + 1 + FLAT;
      if (p.v.y < -4) app.audio.play('arena:foe-bit', { at: [p.at.x, p.at.y, p.at.z], volume: Math.min(1, -p.v.y / 12), rate: 0.8 + Math.random() * 0.5 });
      p.v.y *= -0.32; p.v.x *= 0.6; p.v.z *= 0.6; p.w.multiplyScalar(0.5);
      if (p.v.y < 0.8) { p.still = true; return; }
    } else p.at.y = ny;
    const w = p.w.length();
    if (w > 0.01) p.q.premultiply(spin.setFromAxisAngle(axis.copy(p.w).divideScalar(w), w * dt));
  }

  // ── soft shadows on the floor: they say where a stamp hangs ─────────────
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'varying vec3 v; void main() { v = vec3(position.xz, instanceColor.r); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 v; void main() { float d = length(v.xy); if (d > 1.0) discard; float a = 1.0 - d; gl_FragColor = vec4(0.02, 0.015, 0.05, v.z * a * a * (3.0 - 2.0 * a)); }',
  }), MACHINES * 2);
  spots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spots.setColorAt(0, new THREE.Color(1, 1, 1)); spots.instanceColor.setUsage(THREE.DynamicDrawUsage);
  spots.frustumCulled = false; spots.count = 0; spots.visible = false; spots.renderOrder = 3;
  group.add(spots);
  let dark = 0;

  return {
    put,
    model: kind => kindOf(kind).model,
    get busy() { return loose.length > 0; },
    begin() { for (const k of kinds.values()) { for (const id in k.parts) k.parts[id].n = k.thin[id].n = 0; k.lamp.n = 0; } dark = 0; },
    machine(kind, matrix, l, bright, color, thin = false, dumb = false) { now = kindOf(kind); base = matrix; light = l; tint = bright; lamp = color; lit = dumb; throwing = null; faint = thin; },
    ghost(k, d) { if (veil) { veil.uniforms.uReach.value = d + k * DOTS; veil.uniformsNeedUpdate = true; } },
    shatter(kind, matrix, pose, l, push) {
      now = kindOf(kind); base = matrix; light = l;
      throwing = { push, x: matrix.elements[12], z: matrix.elements[14] };
      pose(put);
      throwing = null;
    },
    shadow(x, y, z, r, strength) {
      if (dark >= MACHINES * 2) return;
      spots.setMatrixAt(dark, m.makeScale(r, 1, r).setPosition(x, y + 0.03, z));
      spots.instanceColor.array[dark * 3] = strength;
      dark++;
    },
    end(dt) {
      for (let i = loose.length - 1; i >= 0; i--) {
        const p = loose[i];
        move(p, dt);
        if (p.age > LIE + GO) { loose.splice(i, 1); continue; }
        const k = p.age < LIE ? 1 : 1 - (p.age - LIE) / GO;
        add(p.b, m.compose(p.at, p.q, size.set(k, k, k)), 0.75, 0.75, 0.75, p.light);
      }
      const show = b => {
        b.mesh.count = b.n; b.mesh.visible = b.n > 0;
        if (!b.n) return;
        for (const a of [b.matrices, b.colors, b.lights]) { a.clearUpdateRanges(); a.addUpdateRange(0, b.n * a.itemSize); a.needsUpdate = true; }
      };
      for (const k of kinds.values()) { for (const id in k.parts) { show(k.parts[id]); show(k.thin[id]); } show(k.lamp); }
      spots.count = dark; spots.visible = dark > 0;
      if (dark) spots.instanceMatrix.needsUpdate = spots.instanceColor.needsUpdate = true;
    },
    clear() { loose.length = 0; this.begin(); this.end(0); },
  };
}
