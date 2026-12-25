// The coin: where it is at any moment, how it looks when it rolls, falls and lies there, and the rails it rolls on. Owner: W13.4.
//
// The server has worked out the whole way beforehand and says when it began. So every browser only looks at the clock and finds the coin in the same
// place, whoever comes in halfway through included.
import { cellNum } from '../../../../shared/cells.js';
import { COIN_R } from '../../shared/defs/craft.js';
import { coinModel } from '../coin.js';
import { litBySpot } from './paint.js';

const PULL = 13;                           // m/s², a little gentler than ours: it is a toy
const TIPS = 0.9;                          // seconds until it lies flat
const TURN = 0.16;                         // seconds a corner takes
const LIES_S = 6;                          // then it stands at its lamp again
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];

/** The floor below a place, or its own height when there is none. world: VoxelWorld */
export function groundBelow(world, x, y, z) {
  if (!world) return y;
  for (let k = Math.ceil(y) - 1; k >= 0; k--) { const c = world.get(x, k, z); if (c && world.info.solid[cellNum(c)]) return k + 1; }
  return 0;
}

/** What a run ends like: how fast it was, where it goes on to and how deep that is. Worked out once a run. */
export function endOf(run, world) {
  const p = run.path, last = p.at(-1), before = p.at(-2), v = before ? 1 / Math.max(0.05, last[3] - before[3]) : 4, on = run.why === 'nothing' || run.why === 'off';
  const dir = on ? [run.at[0] - last[0], run.at[2] - last[2]] : DIRS[run.dir] ?? [0, 1], speed = Math.min(8, Math.max(3, v));
  const floor = on ? Math.min(last[1], groundBelow(world, run.at[0], last[1], run.at[2])) : last[1], edge = 0.55 / speed;
  return { speed, dir, floor, on, edge, lands: on ? edge + Math.sqrt(2 * (last[1] - floor) / PULL) : 0.12 };
}

/** Writes where the coin is `t` seconds after the start into out: x, y, z (its lowest point), dx, dz, way (metres rolled), s, lean (0..1), phase. */
export function poseAt(run, end, t, out) {
  const p = run.path, n = p.length - 1, last = p[n];
  if (t < last[3] && n > 0) {
    let i = Math.min(out.i ?? 0, n - 1);
    if (p[i][3] > t) i = 0;
    while (i < n - 1 && p[i + 1][3] <= t) i++;
    const a = p[i], b = p[i + 1], u = Math.max(0, Math.min(1, (t - a[3]) / (b[3] - a[3]))), down = a[1] - b[1];
    // More than a ramp is a fall: over the edge first, then faster and faster.
    const w = down > 1.01 ? Math.max(0, (u - 0.3) / 0.7) ** 2 : u;
    out.i = i; out.x = a[0] + (b[0] - a[0]) * u; out.z = a[2] + (b[2] - a[2]) * u; out.y = a[1] - down * w;
    out.dx = b[0] - a[0]; out.dz = b[2] - a[2]; out.s = a[4] + (b[4] - a[4]) * u; out.way = i + u; out.lean = 0; out.phase = t < 0 ? 'wait' : 'roll';
    return out;
  }
  const e = Math.max(0, t - last[3]);
  out.i = 0; out.dx = end.dir[0]; out.dz = end.dir[1]; out.s = last[4]; out.lean = 0; out.phase = 'end';
  if (run.end === 'home') {
    const far = Math.min(1.6, e * end.speed);
    out.dx = 0; out.dz = -1; out.x = last[0]; out.z = last[2] - far; out.y = last[1]; out.way = n + far; out.phase = far >= 1.6 ? 'gone' : 'end';
    return out;
  }
  const far = end.on ? Math.min(1, e * end.speed) : run.why === 'shut' ? 0.12 * Math.sin(Math.min(1, e / 0.3) * Math.PI) : 0;
  out.x = last[0] + out.dx * far; out.z = last[2] + out.dz * far; out.way = n + far;
  out.y = end.on && e > end.edge ? Math.max(end.floor, last[1] - PULL / 2 * (e - end.edge) ** 2) : last[1];
  const lying = Math.max(0, e - end.lands), k = Math.min(1, lying / TIPS);
  if (end.on && lying > 0 && lying < 0.36) out.y += Math.sin(lying / 0.36 * Math.PI) * 0.35;
  out.lean = k < 1 ? k * k * (1 + 0.12 * Math.sin(lying * 26) * (1 - k)) : 1;
  if (lying > LIES_S) out.phase = 'over';
  return out;
}

/** Two rails and a sleeper for every cell, one mesh. way: [[x, y, z, s, ramp]] */
export function railsOf(THREE, way) {
  const pos = [], nor = [], col = [], index = [], one = new THREE.BoxGeometry(1, 1, 1), p = one.attributes.position, n = one.attributes.normal, at = new Map(way.map(c => [c[3], c]));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  const bar = (rgb, w, h, l, x, y, z) => {                       // in the direction of the rails: x across, z along
    const base = pos.length / 3, turn = m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).scale(size.set(w, h, l));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(turn); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyQuaternion(q); nor.push(v.x, v.y, v.z); col.push(...rgb); }
    for (let i = 0; i < one.index.count; i++) index.push(base + one.index.getX(i));
  };
  for (const [x, y, z, s, ramp] of way) {
    const next = at.get(s + 1), prev = at.get(s - 1), dx = next ? next[0] - x : x - prev[0], dz = next ? next[2] - z : z - prev[2];
    const corner = prev && next && (next[0] - x !== x - prev[0]);
    q.setFromEuler(e.set(ramp ? Math.PI / 4 : 0, Math.atan2(dx, dz), 0));
    m.compose(mid.set(x + 0.5, y - (ramp ? 0.5 : 0), z + 0.5), q, size.set(1, 1, 1));
    const long = ramp ? 1.45 : 1.02;
    bar([0.16, 0.09, 0.045], 0.98, 0.05, 0.24, 0, 0.03, -long / 4); bar([0.16, 0.09, 0.045], 0.98, 0.05, 0.24, 0, 0.03, long / 4);
    if (!corner) for (const side of [-0.3, 0.3]) bar([0.74, 0.5, 0.17], 0.07, 0.12, long, side, 0.1, 0);
    else bar([0.74, 0.5, 0.17], 0.8, 0.05, 0.8, 0, 0.07, 0);     // a turntable plate where it turns
  }
  one.dispose();
  const g = new THREE.BufferGeometry();
  for (const [name, list] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  g.setIndex(index); g.computeBoundingSphere();
  return g;
}

export function createCoin(app) {
  const { THREE, scene } = app.engine, { kit } = app.props, whole = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group();
  const flat = new THREE.Vector3();
  let rails = null, mark = null, yaw = 0, placed = false;
  spin.add(coinModel(kit, [], COIN_R));
  tilt.add(spin); whole.add(tilt);
  // A warm glow around it, so that nobody loses it among all the wood.
  const drawing = document.createElement('canvas'), pen = drawing.getContext('2d');
  drawing.width = drawing.height = 64;
  const shine = pen.createRadialGradient(32, 32, 6, 32, 32, 32);
  shine.addColorStop(0, 'rgba(255,205,120,0.95)'); shine.addColorStop(0.4, 'rgba(255,170,70,0.32)'); shine.addColorStop(1, 'rgba(255,150,50,0)');
  pen.fillStyle = shine; pen.fillRect(0, 0, 64, 64);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(drawing), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
  halo.scale.setScalar(COIN_R * 5.2);
  whole.add(halo);
  whole.visible = false;
  whole.name = 'hunt-coin';

  return {
    at: whole.position,
    lay(way) {
      if (rails) { scene.remove(rails); rails.geometry.dispose(); rails.material.dispose(); }
      rails = new THREE.Mesh(railsOf(THREE, way), litBySpot(app, app.engine.material({ vertexColors: true, rough: 0.35, metal: 0.45, rim: 0, name: 'hunt-rails' })));
      rails.name = 'hunt-rails'; rails.receiveShadow = true; rails.matrixAutoUpdate = false;
      scene.add(rails, whole);
    },
    show(p, dt) {
      whole.visible = p.phase !== 'gone';
      halo.material.opacity = p.phase === 'roll' ? 0.75 : 0.45;
      const to = Math.atan2(-p.dz, p.dx), turn = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
      yaw = placed ? yaw + turn * Math.min(1, dt / TURN * 1.8) : to;
      placed = true;
      const over = p.lean * (Math.PI / 2 - 0.05);
      // Lying it needs less room below its middle than standing.
      whole.position.set(p.x + 0.5, p.y + 0.13 * (1 - p.lean) + COIN_R * Math.max(0.09, Math.cos(over)), p.z + 0.5);
      whole.rotation.y = yaw;
      tilt.rotation.x = over;
      spin.rotation.z = -p.way / COIN_R;
    },
    /** The next pose is somewhere else altogether: no turning there. */
    jump() { placed = false; },
    hide() { whole.visible = false; },
    /** A strip of her tape where it went wrong. null takes it away. */
    mark(text, at) {
      if (mark) { scene.remove(mark); mark.traverse(o => o.material?.dispose()); mark = null; }
      if (!text) return;
      mark = kit.group(kit.sign(text, { back: '#8a2440', color: '#f5ecdd', font: 'barlow', size: 0.42 }));
      // What stands in front of it hides no word: half of "One too low" helps nobody.
      mark.traverse(o => { if (o.isMesh) { o.material = Object.assign(o.material.clone(), { depthTest: false, transparent: true }); o.renderOrder = o.material.map ? 31 : 30; } });      // the tape, then the words on it
      mark.position.set(...at);
      scene.add(mark);
    },
    /** The strip turns to whoever looks and stays legible from far away. */
    face(camera) {
      if (!mark) return;
      flat.copy(camera.position).sub(mark.position);
      mark.rotation.y = Math.atan2(flat.x, flat.z);
      mark.scale.setScalar(Math.max(1, Math.min(3.4, flat.length() / 11)));
    },
    end() {
      this.mark(null);
      scene.remove(whole);
      whole.visible = false; placed = false;
      if (rails) { scene.remove(rails); rails.geometry.dispose(); rails.material.dispose(); rails = null; }
    },
  };
}
