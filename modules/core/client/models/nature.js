// Trees, bushes and stones: leaning trunks and clumps of leaves, darker underneath, so they read as volumes even in flat light.
import { rng } from '../../../../shared/rng.js';
import { Parts } from '../parts.js';

/** A lumpy ball whose vertices carry shade: `low` at the bottom, `high` on top. */
function clump(THREE, r, random, { low = 0.45, high = 1.1, squash = 0.8, lumps = 0.18, detail = 1 } = {}) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, seen = new Map();
  const col = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (random() * 2 - 1) * lumps);
    const k = seen.get(key), t = v.y / r * 0.5 + 0.5, shade = low + (high - low) * t;
    v.toArray(nor, i * 3);
    p.setXYZ(i, v.x * k, v.y * k * squash, v.z * k);
    col.fill(shade, i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.normalizeNormals();
  return g;
}

/** Leaves: [x, y, z, radius] clumps in alternating colours. */
function crown(p, random, balls, colors, opts) {
  balls.forEach(([x, y, z, r], i) => p.add(clump(p.THREE, r, random, opts), colors[i % colors.length], 'leaf', [x, y, z], [0, random() * 6, 0]));
}

export function treePlane(kit) {
  const p = new Parts(kit), random = rng('plane');
  p.tube([[0, 0, 0], [0.05, 1.4, 0.03], [-0.04, 2.8, 0], [0.08, 4.4, 0.05]], 0.17, '#5b4a3e', { finish: 'wood', seg: 6, sides: 7 });
  p.cyl(0.19, 0.3, 0.35, '#51423a', [0, 0.17, 0], { finish: 'wood', seg: 7 });
  p.tube([[0, 2.5, 0], [0.5, 3.3, 0.2], [1.1, 4, 0.3]], 0.08, '#5b4a3e', { finish: 'wood', seg: 4, sides: 5 });
  p.tube([[0, 2.7, 0], [-0.5, 3.4, -0.3], [-1, 4.1, -0.5]], 0.08, '#5b4a3e', { finish: 'wood', seg: 4, sides: 5 });
  crown(p, random, [
    [0, 5.3, 0, 1.45], [1.25, 4.6, 0.4, 1.15], [-1.2, 4.7, -0.5, 1.2], [0.3, 4.5, -1.3, 1.1], [-0.4, 4.5, 1.3, 1.1], [0.7, 5.7, -0.5, 0.95], [-0.5, 3.9, 0.1, 0.9], [1.7, 5, -0.6, 0.6], [-1.6, 5.4, 0.3, 0.62], [-0.2, 6.1, 0.6, 0.6],
  ], ['#3f6b4a', '#4a7a4e', '#35603f']);
  return p.build();
}

export function treePine(kit, data = {}) {
  const p = new Parts(kit), random = rng('pine');
  p.tube([[0, 0, 0], [0.03, 3, 0], [0, 7.4, 0.03]], 0.13, '#4a382f', { finish: 'wood', seg: 4, sides: 6 });
  p.cyl(0.14, 0.25, 0.4, '#43332b', [0, 0.2, 0], { finish: 'wood', seg: 7 });
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), r = 1.8 * (1 - t * 0.82), h = 1.5 - t * 0.45, y = 1.7 + t * 5.4;
    const skirt = needles(p.THREE, r, h, random);
    p.add(skirt, i % 2 ? '#2d5547' : '#264a40', 'leaf', [0, y, 0], [0, random() * 6, 0]);
    if (data.snow) p.add(needles(p.THREE, r * 0.8, h * 0.72, random, 1), '#e8eef8', 'leaf', [0, y + h * 0.2, 0], [0, random() * 6, 0]);
  }
  return p.build();
}

/** One skirt of a conifer: a cone with a ragged, drooping hem. */
function needles(THREE, r, h, random, low = 0.5) {
  const n = 11, pos = [], col = [], nor = [], idx = [];
  const put = (x, y, z, nx, ny, nz, c) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c, c, c); };
  put(0, h * 0.62, 0, 0, 1, 0, 1.15);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, k = r * (i % 2 ? 0.78 : 1) * (0.92 + random() * 0.16), y = -h * (i % 2 ? 0.2 : 0.38);
    put(Math.cos(a) * k, y, Math.sin(a) * k, Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8, low);
  }
  put(0, -h * 0.05, 0, 0, -1, 0, low * 0.5);
  for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n; idx.push(0, b, a, n + 1, a, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export function treeBirch(kit) {
  const p = new Parts(kit), random = rng('birch');
  p.tube([[0, 0, 0], [0.06, 2, 0.04], [-0.03, 4, 0], [0.1, 6.2, 0.05]], 0.11, '#d9d4cb', { finish: 'wood', seg: 6, sides: 7 });
  for (let i = 0; i < 8; i++) {
    const a = random() * 6.28, y = 0.4 + i * 0.42;
    p.box(0.13, 0.05, 0.03, '#2b2730', [Math.cos(a) * 0.1 + 0.03, y, Math.sin(a) * 0.1 + 0.02], { rot: [0, Math.PI / 2 - a, 0] });
  }
  p.tube([[0, 3.2, 0], [0.4, 4, 0.2], [0.7, 4.8, 0.3]], 0.045, '#cfc9bf', { finish: 'wood', seg: 4, sides: 5 });
  p.tube([[0, 3.6, 0], [-0.4, 4.4, -0.2], [-0.6, 5.2, -0.3]], 0.045, '#cfc9bf', { finish: 'wood', seg: 4, sides: 5 });
  crown(p, random, [
    [0.1, 6.3, 0, 0.95], [0.7, 5.3, 0.3, 0.85], [-0.65, 5.5, -0.3, 0.88], [0.1, 4.8, -0.75, 0.75], [-0.2, 4.7, 0.75, 0.78], [0.35, 4, 0.1, 0.6], [-0.5, 4.2, 0.1, 0.55],
  ], ['#c9a63f', '#d9b650', '#a98f38'], { squash: 1.05 });
  return p.build();
}

export function treeCherry(kit) {
  const p = new Parts(kit), random = rng('cherry');
  p.tube([[0, 0, 0], [0.16, 0.7, 0.05], [-0.05, 1.5, 0.1], [0.12, 2.3, 0]], 0.19, '#4b3338', { finish: 'wood', seg: 6, sides: 7 });
  p.cyl(0.2, 0.32, 0.3, '#432d32', [0.01, 0.15, 0], { finish: 'wood', seg: 7 });
  for (const [x, y, z] of [[1.5, 3.4, 0.5], [-1.5, 3.3, 0.4], [0.2, 3.5, -1.5], [-0.3, 3.7, 1.4]]) {
    p.tube([[0.08, 1.9, 0], [x * 0.5, 2.6, z * 0.5], [x, y, z]], 0.075, '#4b3338', { finish: 'wood', seg: 4, sides: 5 });
  }
  crown(p, random, [
    [0, 4.2, 0, 1.15], [1.45, 3.6, 0.5, 1], [-1.45, 3.5, 0.4, 1.02], [0.25, 3.6, -1.45, 1], [-0.3, 3.8, 1.4, 1], [1, 4.1, -0.8, 0.8], [-1, 4.2, -0.8, 0.8],
  ], ['#f2a0b6', '#ffbccb', '#e88fa9'], { low: 0.62, squash: 0.68 });
  return p.build();
}

export function bush(kit) {
  const p = new Parts(kit), random = rng('bush');
  crown(p, random, [[0, 0.5, 0, 0.6], [0.4, 0.38, 0.2, 0.42], [-0.4, 0.4, -0.1, 0.45], [0, 0.36, 0.42, 0.38], [0.1, 0.36, -0.42, 0.4]], ['#3c6b48', '#467850', '#345f41'], { low: 0.35 });
  return p.build();
}

export function bushFlower(kit, data = {}) {
  const p = new Parts(kit), random = rng('flowers');
  crown(p, random, [[0, 0.45, 0, 0.52], [0.36, 0.36, 0.14, 0.38], [-0.34, 0.38, -0.14, 0.4], [0.02, 0.34, 0.38, 0.34]], ['#35614a', '#3f7053'], { low: 0.35 });
  for (let i = 0; i < 26; i++) {
    const a = random() * 6.28, h = random(), r = 0.62 * Math.sqrt(1 - h * h * 0.8);
    p.add(p.bulbShape(0.07 + random() * 0.03), data.color ?? '#ff4f7b', 'leaf', [Math.cos(a) * r, 0.4 + h * 0.55, Math.sin(a) * r * 0.95]);
  }
  return p.build();
}

export function rock(kit, data = {}) {
  const { THREE } = kit, p = new Parts(kit), random = rng('rock'), color = data.color ?? '#6d6878';
  const stone = (r, at, squash) => {
    const g = clump(THREE, r, random, { low: 0.7, high: 1.08, squash, lumps: 0.16 });
    g.computeVertexNormals();
    p.add(g, color, 'paint', at);
  };
  stone(0.9, [0, 0.42, 0], 0.72);
  stone(0.6, [-0.1, 0.85, 0.02], 0.62);
  stone(0.34, [0.78, 0.16, 0.42], 0.7);
  return p.build();
}
