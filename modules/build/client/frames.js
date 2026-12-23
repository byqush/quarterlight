// Boxes of light: what is being drawn, what is selected, what a friend is working on. All of them together are three draw calls.
// Edges keep about the same width on the screen; where something stands in front of them they shine through faintly.
import { TONE } from '../shared/ids.js';

const MAX = 48, EDGES = 12;
const THIN = 0.0032, LEAST = 0.014, MOST = 0.16;      // width of an edge per metre of distance, and its limits in metres
const AIR = 0.006;                                    // how far a frame stands off the blocks

export function createFrames(app) {
  const { THREE, scene, camera } = app.engine, frames = new Map(), color = new THREE.Color(), m = new THREE.Matrix4(), box = new THREE.BoxGeometry(1, 1, 1);
  const make = (count, opts, order, tweak) => {
    const mat = app.engine.material({ color: '#ffffff', glow: true, ...opts }), mesh = new THREE.InstancedMesh(box, mat, count);
    Object.assign(mat, { transparent: true, depthWrite: false }, tweak);
    mesh.setColorAt(0, color);
    mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.name = 'build frames';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  };
  const lines = make(MAX * EDGES, { glowPower: 0.75, opacity: 1 }, 8), behind = make(MAX * EDGES, { glowPower: 0.3, opacity: 0.22 }, 7, { depthFunc: THREE.GreaterDepth });
  const faces = make(MAX, { glowPower: 0.12, opacity: 0.1 }, 6, { side: THREE.DoubleSide });
  let edges = 0, plates = 0;

  function bar(x, y, z, w, h, d) {
    m.makeScale(w, h, d).setPosition(x, y, z);
    lines.setMatrixAt(edges, m); lines.setColorAt(edges, color); behind.setMatrixAt(edges, m); behind.setColorAt(edges, color);
    edges++;
  }

  function draw(f) {
    if (edges + EDGES > MAX * EDGES) return;
    const a = f.lo, b = f.hi, c = camera.position;
    const dx = Math.max(a[0] - c.x, 0, c.x - b[0]), dy = Math.max(a[1] - c.y, 0, c.y - b[1]), dz = Math.max(a[2] - c.z, 0, c.z - b[2]);
    const t = Math.min(MOST, Math.max(LEAST, Math.hypot(dx, dy, dz) * THIN)) * f.width;
    const w = b[0] - a[0], h = b[1] - a[1], d = b[2] - a[2], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, z = (a[2] + b[2]) / 2;
    color.set(f.color);
    for (let i = 0; i < 4; i++) {
      const s = i & 1, r = i >> 1;
      bar(x, s ? b[1] : a[1], r ? b[2] : a[2], w + t, t, t);
      bar(s ? b[0] : a[0], y, r ? b[2] : a[2], t, h - t, t);
      bar(s ? b[0] : a[0], r ? b[1] : a[1], z, t, t, d - t);
    }
    if (!f.fill) return;
    m.makeScale(w, h, d).setPosition(x, y, z);
    faces.setMatrixAt(plates, m); faces.setColorAt(plates++, color);
  }

  const done = (mesh, n) => { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };

  return {
    /**
     * Shows or changes a frame; null takes it away. box in cells, both corners included: { min, max }.
     * opts: color (#hex), fill (a faint tint on its faces), width (1 = normal), exact: true when min and max are metres instead of cells.
     */
    set(id, b, { color: tone = TONE.bulb, fill = false, width = 1, exact = false } = {}) {
      if (!b) { frames.delete(id); return; }
      let f = frames.get(id);
      if (!f) frames.set(id, f = { lo: [0, 0, 0], hi: [0, 0, 0], color: tone, fill, width });
      f.color = tone; f.fill = fill; f.width = width;
      for (let i = 0; i < 3; i++) { f.lo[i] = b.min[i] - AIR; f.hi[i] = b.max[i] + (exact ? 0 : 1) + AIR; }
    },
    clear() { frames.clear(); },
    update() {
      edges = plates = 0;
      for (const f of frames.values()) draw(f);
      if (!edges && !lines.visible) return;
      done(lines, edges); done(behind, edges); done(faces, plates);
    },
  };
}
