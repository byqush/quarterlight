// Colour for the bare wood. The blocks of the landscape know which colour they will have (`paint` in shared/defs/craft.js). One mesh lies a finger's
// width over all of them: where the coin has not been yet it draws pencil lines, behind the coin it is paint, with the strokes of a brush in it.
// One number moves the whole picture, so nothing is edited, sent or built anew while the coin rolls. Owner: W13.4.
import { cellNum, cellRot, cellShape, SHAPE } from '../../../../shared/cells.js';

const LIFT = 0.012;                        // metres above the wood
const SPREAD = 0.55;                       // cells of the way by which paint is later, per metre away from the rails
const SIDES = [                            // normal, and the two directions along the face; u x v points outwards
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] }, { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];

const VOLUME = /* glsl */`
precision highp sampler3D;
uniform sampler3D uVolRgb, uVolSd;
uniform vec3 uVolSize;
vec4 lampsAt(vec3 p, out float open) {
  if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, uVolSize))) { open = 1.0; return vec4(0.0, 0.0, 0.0, 1.0); }
  vec3 t = p.xzy / uVolSize.xzy;
  vec2 sd = textureLod(uVolSd, t, 0.0).rg;
  open = 1.0 - sd.r;
  float k = 1.0 / max(open, 0.03);
  return vec4(textureLod(uVolRgb, t, 0.0).rgb * k, clamp(1.0 - sd.g * k, 0.0, 1.0));
}
`;
const LIGHT_NOW = 'vec3 c = qlLight(base.rgb, n, v, vWorld, cameraPosition, vLight.rgb, vLight.a, 1.0, uRough, uMetal);';
const CUT_NOW = 'if (base.a < uCut) discard;';

/** The light of the lamps where every dot of a large object stands, instead of one light for all of it. Without the lines it looks for the material stays as it was. */
export function litBySpot(app, material, { head = '', cut = '', rough = 'uRough' } = {}) {
  const f = material.fragmentShader;
  if (!f.includes(LIGHT_NOW) || !f.includes(CUT_NOW)) app.log.warn('The shader of the platform has changed, the Unfinished World is painted in a simpler way');
  material.fragmentShader = f.replace('void main() {', `${VOLUME}${head}\nvoid main() {`).replace(CUT_NOW, `${CUT_NOW}\n${cut}`)
    .replace(LIGHT_NOW, `float open; vec4 here = lampsAt(vWorld + n * 0.5, open);\n  vec3 c = qlLight(base.rgb, n, v, vWorld, cameraPosition, here.rgb, here.a, 0.3 + 0.7 * open, ${rough}, uMetal);`);
  Object.assign(material.uniforms, app.voxels.lightUniforms);
  return material;
}

const HEAD = /* glsl */`
uniform float uFront, uWetEdge;
varying vec4 vPaint;                      // when, shine, gloss, pencil lines
varying vec2 vAt;
float speck(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
const CUT = /* glsl */`
  vec3 flatN = abs(vNormal3);
  vec2 q = flatN.y > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
  float stroke = cloud(vec2(q.x * 0.55, q.y * 8.0)), wet = uFront - vPaint.x + (stroke - 0.5) * 3.2 + (cloud(q * 0.6) - 0.5) * 3.0;
  float soft = fwidth(vAt.x) + fwidth(vAt.y);
  float paintRough = 0.8;
  if (wet < 0.0) {
    // Not painted yet: a pencil line wherever two colours will meet, a little shaky, thinner than a finger.
    int e = int(vPaint.w + 0.5);
    vec4 d = vec4((e & 1) != 0 ? vAt.x : 9.0, (e & 2) != 0 ? 1.0 - vAt.x : 9.0, (e & 4) != 0 ? vAt.y : 9.0, (e & 8) != 0 ? 1.0 - vAt.y : 9.0);
    float line = min(min(d.x, d.y), min(d.z, d.w)) - 0.012 * cloud(q * 3.0), wide = max(0.045, soft * 0.55);
    if (line > wide || soft > 0.75) discard;
    base.rgb = vec3(0.10, 0.09, 0.11);
  } else {
    float fresh = 1.0 - smoothstep(0.0, 5.0, wet);
    base.rgb *= 0.84 + 0.3 * stroke * (1.0 - smoothstep(0.1, 0.5, soft)) + 0.02;
    paintRough = mix(mix(0.8, 0.16, vPaint.z), 0.25, fresh);
    glow += vec3(1.0, 0.62, 0.22) * uWetEdge * (1.0 - smoothstep(0.0, 0.7, wet)) * 0.5;
    if (vPaint.y > 0.5) {
      // a window with somebody at home: four panes
      vec2 pane = abs(vAt - 0.5);
      float wood = step(0.42, max(pane.x, pane.y)) + (1.0 - step(0.045, min(pane.x, pane.y)));
      float on = smoothstep(2.0, 6.0, wet) * (0.55 + 0.45 * speck(floor(vWorld.xz + vWorld.y * 7.0)));
      base.rgb = wood > 0.5 ? vec3(0.09, 0.06, 0.05) : base.rgb * 0.35;
      if (wood < 0.5) glow += vTint.rgb * on * 1.35;
    }
  }
`;

/** The number from which on a place is painted: where the nearest rails are, and later the farther away it is. line: [[x, z, s]] */
export function whenOf(line, x, z) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az, as] = line[i - 1], [bx, bz, bs] = line[i], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0, far = Math.hypot(ax + dx * t - x, az + dz * t - z);
    best = Math.min(best, as + (bs - as) * t + far * SPREAD);
  }
  return best;
}

/** Every open face of bare wood as plain arrays: position, normal, colour, when, corner. looks: block number -> { rgb, shine, gloss } or undefined. */
export function facesOf(world, looks, line) {
  const pos = [], nor = [], col = [], paint = [], at = [], index = [], whens = new Map(), [sx, sy, sz] = world.size, { solid } = world.info;
  const when = (x, z) => { const k = x * 256 + z; let v = whens.get(k); if (v === undefined) whens.set(k, v = whenOf(line, x, z)); return v; };
  const covers = c => c !== 0 && solid[cellNum(c)] === 1 && cellShape(c) === SHAPE.CUBE;
  const quad = (corners, n, look, x, y, z, lines) => {
    const base = pos.length / 3, low = 0.94 + ((x * 7 + y * 3 + z * 13) % 5) * 0.03;
    corners.forEach(([px, py, pz], i) => {
      pos.push(px + n[0] * LIFT, py + n[1] * LIFT, pz + n[2] * LIFT); nor.push(...n);
      col.push(look.rgb[0] * low, look.rgb[1] * low, look.rgb[2] * low);
      paint.push(when(Math.round(px), Math.round(pz)), look.shine ? 1 : 0, look.gloss ? 1 : 0, lines); at.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0);
    });
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let i = 0; i < world.count; i++) {
    const cells = world.data[i];
    if (!cells) continue;
    const [cx, cy, cz] = world.chunkCoords(i);
    for (let k = 0; k < cells.length; k++) {
      const look = cells[k] && looks[cellNum(cells[k])];
      if (!look) continue;
      const x = cx * 32 + (k & 31), z = cz * 32 + ((k >> 5) & 31), y = cy * 32 + (k >> 10), shape = cellShape(cells[k]);
      if (x < 1 || z < 1 || x > sx - 2 || z > sz - 2 || y > sy - 2) continue;
      if (shape === SHAPE.SLOPE) {
        // the pitched top alone. At turn 0 it rises towards +Z
        const r = cellRot(cells[k]), turn = (px, pz) => (r === 0 ? [px, pz] : r === 1 ? [pz, 1 - px] : r === 2 ? [1 - px, 1 - pz] : [1 - pz, px]);
        const p = [[0, 1, 1], [1, 1, 1], [1, 0, 0], [0, 0, 0]].map(([px, py, pz]) => { const [a, b] = turn(px, pz); return [x + a, y + py, z + b]; }), [nx, nz] = turn(0.5, 0);
        quad(p, [(nx - 0.5) * 1.4142, 0.7071, (nz - 0.5) * 1.4142], look, x, y, z, 0);
        continue;
      }
      const top = shape === SHAPE.SLAB ? 0.5 : 1;
      if (shape !== SHAPE.CUBE && shape !== SHAPE.SLAB) continue;
      for (const { n, u, v } of SIDES) {
        if (top === 1 && covers(world.get(x + n[0], y + n[1], z + n[2]))) continue;
        // where the same colour goes on in the same plane there is no line
        let lines = 0;
        [[-1, u], [1, u], [-1, v], [1, v]].forEach(([s, d], bit) => {
          const ax = x + d[0] * s, ay = y + d[1] * s, az = z + d[2] * s, beside = world.get(ax, ay, az);
          if (cellNum(beside) !== cellNum(cells[k]) || covers(world.get(ax + n[0], ay + n[1], az + n[2]))) lines |= 1 << bit;
        });
        const cx0 = x + 0.5 + n[0] * 0.5, cy0 = y + 0.5 + n[1] * 0.5, cz0 = z + 0.5 + n[2] * 0.5;
        const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx0 + (u[0] * a + v[0] * b) / 2, cy0 + (u[1] * a + v[1] * b) / 2, cz0 + (u[2] * a + v[2] * b) / 2]);
        if (top < 1) for (const c of p) if (c[1] > y + top) c[1] = y + top;
        quad(p, n, look, x, y, z, lines);
      }
    }
  }
  return { pos, nor, col, paint, at, index };
}

const linear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

export function createPaint(app) {
  const { THREE, scene } = app.engine, looks = [];
  for (const def of app.reg.blocks.all()) if (def.paint) looks[def.num] = { rgb: [1, 3, 5].map(i => linear(parseInt(def.paint.slice(i, i + 2), 16) / 255)), shine: def.shine, gloss: def.gloss };
  let mesh = null, material = null, seen = -1;

  function make() {
    material = litBySpot(app, app.engine.material({ vertexColors: true, rough: 0.8, rim: 0, name: 'hunt-paint' }), { head: HEAD, cut: CUT, rough: 'paintRough' });
    material.vertexShader = material.vertexShader.replace('void main() {', 'attribute vec4 aPaint; attribute vec2 aAt; varying vec4 vPaint; varying vec2 vAt;\nvoid main() {\n  vPaint = aPaint; vAt = aAt;');
    Object.assign(material.uniforms, { uFront: { value: 0 }, uWetEdge: { value: 0 } });
    material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -1;
  }
  function clear() { if (!mesh) return; scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }

  return {
    /** Looks at the blocks and lays the mesh over them, when more of the world has arrived than last time. */
    build(line) {
      const { world } = app.voxels;
      if (!world || !line) return;
      let have = 0;
      for (const c of world.data) if (c) have++;
      if (have === seen) return;
      seen = have;
      if (!material) make();
      clear();
      const f = facesOf(world, looks, line), g = new THREE.BufferGeometry(), attr = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
      if (!f.index.length) return;
      attr('position', f.pos, 3); attr('normal', f.nor, 3); attr('color', f.col, 3); attr('aPaint', f.paint, 4); attr('aAt', f.at, 2);
      g.setIndex(f.index);
      g.computeBoundingSphere();
      mesh = new THREE.Mesh(g, material);
      mesh.name = 'hunt-paint';
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    },
    /** front: how far the colour lies. edge: 0..1 how much its wet edge shines, while a coin is under way. */
    set(front, edge) { if (!material) return; material.uniforms.uFront.value = front; material.uniforms.uWetEdge.value = edge; material.uniformsNeedUpdate = true; },
    end() { clear(); material?.dispose(); material = null; seen = -1; },
    get quads() { return mesh ? mesh.geometry.index.count / 6 : 0; },
  };
}
