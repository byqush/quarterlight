// A profile swept around the middle of the globe: the one shape behind balconies, rims and the ring. Owner: W17.3.
import { GLOBE } from '../../shared/defs/float.js';

const DEG = Math.PI / 180;

/**
 * profile: [distance from the middle, height] pairs; the outside lies to the left of the way they run (inwards when it climbs, up when it leads
 * away from the middle). a0, a1: degrees. uv.x is the turn 0..1, uv.y the number of the strip plus the way along it. Edges stay sharp.
 */
export function sweep(THREE, profile, a0 = 0, a1 = 360, step = 3) {
  const n = Math.max(1, Math.ceil((a1 - a0) / step)), position = [], normal = [], uv = [], index = [];
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y0 - y1) / l, ny = (r1 - r0) / l, first = position.length / 3;
    for (let k = 0; k <= n; k++) {
      const deg = a0 + (a1 - a0) * k / n, s = Math.sin(deg * DEG), c = Math.cos(deg * DEG);
      for (const [r, y, v] of [[r0, y0, 0], [r1, y1, 1]]) {
        position.push(GLOBE.x + s * r, y, GLOBE.z - c * r); normal.push(s * nr, ny, -c * nr); uv.push(deg / 360, i + v);
      }
    }
    for (let k = 0; k < n; k++) { const a = first + k * 2; index.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** A bent tube along points of [x, y, z], for rails and neon that climb. */
export function bend(THREE, points, r, sides = 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), points.length * 3, r, sides, false);
}
