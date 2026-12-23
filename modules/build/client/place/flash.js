// Shells of light around what has just been built: they stand there in the very next frame, close in on the block and go out.
// A fixed pool, one draw call, and nothing at all while nobody builds.

const POOL = 40;
const OPEN = 0.16;                     // how much larger than the block a shell starts, metres on every side
const SNUG = 0.012;                    // and how close it gets, so that it never fights with the faces of the block

export function createFlash(app) {
  const { THREE, scene } = app.engine, m = new THREE.Matrix4(), tint = new THREE.Color(), pool = [];
  for (let i = 0; i < POOL; i++) pool.push({ until: 0, from: 0, x: 0, y: 0, z: 0, w: 1, h: 1, d: 1, r: 0, g: 0, b: 0, moves: true });
  // Light only ever adds to the picture, so a shell that has gone dark is a shell that is gone: no transparency needed per instance.
  const material = new THREE.MeshBasicMaterial({ color: '#ffffff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, POOL);
  mesh.setColorAt(0, tint);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.count = 0; mesh.visible = false; mesh.name = 'build flash';
  scene.add(mesh);
  let head = 0;

  return {
    /** box in cells, both corners included. power: 1 is a clear flash. moves: false keeps the shell at its size. */
    add(min, max, color, ms, power = 1, moves = true) {
      const s = pool[head], now = performance.now();
      head = (head + 1) % POOL;
      tint.set(color);
      s.from = now; s.until = now + ms; s.moves = moves;
      s.w = max[0] - min[0] + 1; s.h = max[1] - min[1] + 1; s.d = max[2] - min[2] + 1;
      s.x = min[0] + s.w / 2; s.y = min[1] + s.h / 2; s.z = min[2] + s.d / 2;
      // Dark blocks flash too: the colour is lifted until its brightest part is a real light.
      const lift = power / Math.max(0.25, tint.r, tint.g, tint.b);
      s.r = tint.r * lift; s.g = tint.g * lift; s.b = tint.b * lift;
    },
    frame() {
      const now = performance.now();
      let n = 0;
      for (let i = 0; i < POOL; i++) {
        const s = pool[i];
        if (s.until <= now) continue;
        const left = (s.until - now) / (s.until - s.from), grow = 2 * (SNUG + (s.moves ? OPEN * left * left : 0)), glow = left * left;
        m.makeScale(s.w + grow, s.h + grow, s.d + grow).setPosition(s.x, s.y, s.z);
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n++, tint.setRGB(s.r * glow, s.g * glow, s.b * glow));
      }
      if (n === 0 && !mesh.visible) return;
      mesh.count = n; mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    },
    /** Draws one shell of darkness, which nobody can see, so that the graphics chip knows the shader before the first real one. */
    warm(cell) { this.add(cell, cell, '#000000', 60, 0, false); },
    clear() { for (const s of pool) s.until = 0; },
  };
}
