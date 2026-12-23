// A ring of light that lies on the ground and shows how far the earth tool reaches. One mesh, one draw call, made once.
const PARTS = 72, EDGES = 4;
const THIN = 0.0042, LEAST = 0.03, MOST = 0.2;          // thickness per metre of distance, and its limits
const REST = 140;                                       // ms after which the ground is asked again even if nothing moved

export function createRing(app) {
  const { THREE, scene, camera } = app.engine, place = new Float32Array(PARTS * EDGES * 3), index = [];
  for (let i = 0; i < PARTS; i++) for (let k = 0; k < EDGES; k++) {
    const a = i * EDGES + k, b = i * EDGES + (k + 1) % EDGES, c = ((i + 1) % PARTS) * EDGES + k, d = ((i + 1) % PARTS) * EDGES + (k + 1) % EDGES;
    index.push(a, c, b, b, c, d);
  }
  const shape = new THREE.BufferGeometry(), points = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('position', points);
  shape.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(place.length).fill(0.577), 3));
  shape.setIndex(index);
  const mat = app.engine.material({ color: '#ffffff', glow: true, glowPower: 0.8, opacity: 0.9, side: THREE.DoubleSide }), mesh = new THREE.Mesh(shape, mat);
  Object.assign(mat, { transparent: true, depthWrite: false, depthTest: false });
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 8; mesh.name = 'build earth ring';
  scene.add(mesh);
  const heights = new Float32Array(PARTS);
  let x = NaN, z = NaN, r = 0, asked = 0, color = '';

  return {
    /** at: the cell in the middle. ground(x, z, from) -> first free cell of a column. */
    show(at, radius, tone, ground) {
      const now = performance.now();
      if (tone !== color) { color = tone; mat.color.set(tone); }
      mesh.visible = true;
      if (at[0] !== x || at[2] !== z || radius !== r || now - asked > REST) {
        x = at[0]; z = at[2]; r = radius; asked = now;
        for (let i = 0; i < PARTS; i++) { const a = i / PARTS * Math.PI * 2; heights[i] = ground(Math.floor(x + 0.5 + Math.cos(a) * (r + 0.5)), Math.floor(z + 0.5 + Math.sin(a) * (r + 0.5)), at[1]) + 0.06; }
      }
      const c = camera.position;
      for (let i = 0; i < PARTS; i++) {
        const a = i / PARTS * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a), px = x + 0.5 + cos * (r + 0.5), pz = z + 0.5 + sin * (r + 0.5), y = heights[i];
        const t = Math.min(MOST, Math.max(LEAST, Math.hypot(px - c.x, y - c.y, pz - c.z) * THIN)) / 2, o = i * EDGES * 3;
        place[o] = px + cos * t; place[o + 1] = y; place[o + 2] = pz + sin * t;
        place[o + 3] = px; place[o + 4] = y + t; place[o + 5] = pz;
        place[o + 6] = px - cos * t; place[o + 7] = y; place[o + 8] = pz - sin * t;
        place[o + 9] = px; place[o + 10] = y - t; place[o + 11] = pz;
      }
      points.needsUpdate = true;
    },
    hide() { mesh.visible = false; x = NaN; },
  };
}
