// The chutes of the coinway: their brass, their bulbs, and the coins that pour through them after somebody pulled the lever. The paths come as marks of the world and are laid
// as rails here and on the server alike. Three draw calls for everything: metal, bulbs, coins. Owner: W12.5.
import { STATE } from '../../shared/ids.js';
import { railsOf } from '../../shared/defs/below.js';
import { ORDER } from '../../../../shared/constants.js';
import { createClear } from './clear.js';

const PROFILE = [[-0.8, 0.46], [-0.7, 0.14], [-0.4, -0.03], [0, -0.07], [0.4, -0.03], [0.7, 0.14], [0.8, 0.46], [0.9, 0.46], [0.8, 0.06], [0.46, -0.18], [0, -0.24], [-0.46, -0.18], [-0.8, 0.06], [-0.9, 0.46], [-0.8, 0.46]];
const BRASS = '#c98a2e', DARK = '#7a4a26', LIT = '#ffd27a', EMBER = '#ff7a3d';
const COINS = 420, GAP = 1.05, SPEED = 9.5, FALL = 3.2;            // most coins at once, metres between two, metres a second, metres they fly on behind the end
const RUN_MS = 60000;                                               // how long the server lets them run
const CHUNK = 12, HEARD = 40;                                       // rings whose light is measured in a frame; metres at which the coins are heard
const GLOW = { rest: 0.8, rush: 2 };

/** The way of the coins: { length, at(s, out) }. The points lie at even distances, so the right one is found without a search. */
function pathOf(points) {
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const length = far.at(-1), last = points.length - 1;
  return {
    length,
    at(s, out) {
      const f = Math.min(last - 1e-6, Math.max(0, s / length * last)), i = Math.floor(f), k = f - i, a = points[i], b = points[i + 1], step = far[i + 1] - far[i] || 1;
      out.x = a[0] + (b[0] - a[0]) * k; out.y = a[1] + (b[1] - a[1]) * k; out.z = a[2] + (b[2] - a[2]) * k;
      out.tx = (b[0] - a[0]) / step; out.ty = (b[1] - a[1]) / step; out.tz = (b[2] - a[2]) / step;
      return out;
    },
  };
}

export function createCoinway({ app, calm }) {
  const { THREE, scene } = app.engine, { kit } = app.props, stage = new THREE.Group(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), at = {}, near = {}, out = [0, 0, 0, 1], gap = createClear(app);
  let lines = [], rails = [], metal = null, bulbs = null, coins = null, rings = [], cursor = 0, dirty = false, run = null, loop = null, heardAt = 0, sparkAt = 0;
  stage.name = 'hub.coinway';
  scene.add(stage);

  /** One mesh out of many small pieces. Every piece knows where its light is measured. */
  function sheet() {
    const position = [], normal = [], color = [], index = [], places = [];
    return {
      places,
      /** A strip through rows of points: rows[i] = { at, points: [[x, y, z, nx, ny, nz], ...], color }. */
      strip(rows) {
        for (const [r, row] of rows.entries()) {
          const from = position.length / 3, n = row.points.length, c = new THREE.Color(row.color);
          for (const p of row.points) { position.push(p[0], p[1], p[2]); normal.push(p[3], p[4], p[5]); color.push(c.r, c.g, c.b); }
          places.push({ at: row.at, from, to: from + n });
          if (r) for (let i = 0; i < n - 1; i++) { const a = from - n + i, b = from + i; index.push(a, b, a + 1, a + 1, b, b + 1); }
        }
      },
      box(cx, cy, cz, hx, hy, hz, tint, place) {
        const from = position.length / 3, c = new THREE.Color(tint);
        for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
          const o = position.length / 3;
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { position.push(cx + (n[0] + u[0] * a + v[0] * b) * hx, cy + (n[1] + u[1] * a + v[1] * b) * hy, cz + (n[2] + u[2] * a + v[2] * b) * hz); normal.push(...n); color.push(c.r, c.g, c.b); }
          index.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
        places.push({ at: place, from, to: position.length / 3 });
      },
      mesh(material) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
        g.setAttribute('aShine', new THREE.BufferAttribute(new Float32Array(position.length / 3 * 4).fill(0).map((_, i) => (i % 4 === 3 ? 1 : 0)), 4));
        g.setIndex(index);
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, material);
        mesh.matrixAutoUpdate = false;
        return mesh;
      },
    };
  }
  /** A long thing passes many lamps: its light belongs to its corners, not to the whole. */
  function lit(opts) {
    const m = kit.mat({ own: true, vertexColors: true, ...opts });
    for (const [from, to] of [['void main() {', 'attribute vec4 aShine;\nvoid main() {'], ['  vLight = uLight;', '  vLight = aShine;']]) {
      if (!m.vertexShader.includes(from)) throw new Error(`the shader of the engine has changed: "${from}" is gone`);
      m.vertexShader = m.vertexShader.replace(from, () => to);
    }
    return gap.teach(m);
  }

  function build(list) {
    const brass = sheet(), glow = sheet();
    for (const { points, posts = [] } of list) {
      const rows = points.map((p, i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], flat = Math.hypot(dx, dz) || 1, len = Math.hypot(flat, dy);
        const sx = -dz / flat, sz = dx / flat, ux = -dx / len * dy / flat, uy = flat / len, uz = -dz / len * dy / flat;       // to the side, and up from the bottom of the chute
        const put = ([s, u]) => [p[0] + sx * s + ux * u, p[1] + uy * u, p[2] + sz * s + uz * u];
        const place = [p[0], p[1] + 0.7, p[2]];
        if (i % 2) for (const s of [-0.85, 0.85]) glow.box(...put([s, 0.5]), 0.07, 0.07, 0.07, i % 4 === 1 ? LIT : EMBER, place);
        return {
          at: place, color: i % 4 === 0 ? DARK : BRASS,
          points: PROFILE.map((q, k) => {
            const l = PROFILE[(k + PROFILE.length - 1) % PROFILE.length], r = PROFILE[(k + 1) % PROFILE.length], ns = -(r[1] - l[1]), nu = r[0] - l[0], n = Math.hypot(ns, nu) || 1;
            return [...put(q), (sx * ns + ux * nu) / n, uy * nu / n, (sz * ns + uz * nu) / n];
          }),
        };
      });
      brass.strip(rows);
      const level = (x, z) => { let best = points[0], d = Infinity; for (const p of points) { const e = Math.hypot(p[0] - x, p[2] - z); if (e < d) { d = e; best = p; } } return best; };
      for (let i = 0; i < posts.length; i++) {
        const [x, top, z, bar] = posts[i], b = bar ? posts[++i] : null, mx = b ? (x + b[0]) / 2 : x, mz = b ? (z + b[2]) / 2 : z, p = level(mx, mz), high = p[1] - 0.2 - top;
        if (b) for (let k = 0; k < 12; k++) { const t = (k + 0.5) / 12; brass.box(x + (b[0] - x) * t, top + 0.12, z + (b[2] - z) * t, Math.abs(b[0] - x) / 24 + 0.1, 0.12, Math.abs(b[2] - z) / 24 + 0.1, DARK, [mx, top + 1, mz]); }
        if (high > 0) brass.box(p[0], top + high / 2, p[2], 0.14, high / 2, 0.14, DARK, [p[0], p[1] + 0.7, p[2]]);
      }
    }
    metal = brass.mesh(lit({ metal: 0.35, rough: 0.5, rim: 0.06, name: 'hub-coinway' }));
    metal.castShadow = true;
    bulbs = glow.mesh(lit({ glow: true, glowPower: GLOW.rest, rough: 0.4, name: 'hub-coinway-bulbs' }));
    rings = [metal, bulbs].flatMap((mesh, i) => (i ? glow : brass).places.map(p => ({ ...p, mesh })));
    stage.add(metal, bulbs);
  }

  /** The coins are only there while they run. */
  function mint() {
    const disc = kit.lathe([[0, -0.03], [0.2, -0.03], [0.2, -0.045], [0.26, -0.045], [0.26, 0.045], [0.2, 0.045], [0.2, 0.03], [0, 0.03]], null).geometry, g = disc.clone();
    g.setAttribute('instanceLight', new THREE.InstancedBufferAttribute(new Float32Array(COINS * 4).map((_, i) => [0.7, 0.5, 0.25, 0.6][i % 4]), 4));
    coins = new THREE.InstancedMesh(g, gap.teach(kit.mat({ own: true, color: '#ffc24d', metal: 0.7, rough: 0.25, glow: '#ffb03a', glowPower: 0.35, name: 'hub-coins' })), COINS);
    coins.frustumCulled = false;
    coins.count = 0;
    stage.add(coins);
  }
  function drop() { if (coins) app.engine.dispose(coins); coins = null; loop?.stop(600); loop = null; if (bulbs) bulbs.material.glowPower = GLOW.rest; run = null; }

  function pour(now) {
    const longest = Math.max(...lines.map(l => l.length)), last = run.until + (longest + FALL) / SPEED * 1000;
    if (now > last) { drop(); return; }
    let n = 0;
    for (const line of lines) {
      const all = line.length + FALL, count = Math.floor(all / GAP);
      line.at(line.length, at);
      const { x: ex, y: ey, z: ez, tx, tz } = at;
      for (let i = 0; i < count && n < COINS; i++) {
        const s = ((now / 1000 * SPEED + i * GAP) % all + all) % all, born = now - s / SPEED * 1000;
        if (born < run.from || born > run.until) continue;
        const h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h), side = (r - 0.5) * 0.8, spin = now / 1000 * (5 + r * 5) + i;
        if (s > line.length) { const d = s - line.length; at.x = ex + tx * d; at.y = Math.max(ey - 0.7, ey + 0.1 - d * d * 0.22); at.z = ez + tz * d; } else line.at(s, at);
        const flat = Math.hypot(at.tx, at.tz) || 1;
        v3.set(at.x - at.tz / flat * side, at.y + 0.2 + side * side * 0.5 + Math.abs(Math.sin(now / 1000 * (4 + r * 3) + i)) * 0.22, at.z + at.tx / flat * side);
        m4.compose(v3, q4.setFromEuler(e3.set(spin, Math.atan2(at.tx, at.tz), r * 3)), one);
        coins.setMatrixAt(n++, m4);
      }
    }
    coins.count = n;
    coins.instanceMatrix.needsUpdate = true;
    bulbs.material.glowPower = calm() ? GLOW.rush : GLOW.rush + Math.sin(now / 1000 * 3) * 0.5;
    sound(now);
  }
  function sound(now) {
    if (now < heardAt) return;
    heardAt = now + 200;
    const { player: p } = app, found = app.physics.colliders.lineNear(p.x, p.y + 1, p.z, HEARD, near, 'rail');
    if (found && now < run.until + 3000) { const o = { at: [near.x, near.y, near.z], volume: 1 }; if (loop) loop.set(o); else loop = app.audio.loop('hub:coins-run', o); } else if (loop) { loop.stop(500); loop = null; }
    if (now < sparkAt || now > run.until + 4000) return;
    sparkAt = now + 600;
    for (const line of lines) { line.at(line.length, at); if (Math.hypot(at.x - p.x, at.z - p.z) < 60) app.fx.burst('coin', [at.x + at.tx * 1.5, at.y - 0.4, at.z + at.tz * 1.5]); }
  }

  function start(value) {
    if (!value || !lines.length || run?.until === value.until) return;
    run = { from: value.until - RUN_MS, until: value.until, by: value.by };
    if (!coins) mint();
  }

  /** Measures the light of a few rings per frame and hands it over once around. Lamps of the city do not move, so slowly is soon enough. */
  function measure() {
    for (let i = 0; i < CHUNK && cursor < rings.length; i++, cursor++) {
      const r = rings[cursor], l = app.voxels.light(...r.at, out), a = r.mesh.geometry.attributes.aShine.array;
      if (!l) continue;
      for (let v = r.from; v < r.to; v++) if (a[v * 4] !== l[0] || a[v * 4 + 1] !== l[1] || a[v * 4 + 3] !== l[3]) { a.set(l, v * 4); dirty = true; }
    }
    if (cursor < rings.length) return;
    cursor = 0;
    if (dirty) for (const mesh of [metal, bulbs]) mesh.geometry.attributes.aShine.needsUpdate = true;
    dirty = false;
  }

  function clear() {
    drop();
    for (const id of rails) app.physics.colliders.remove(id);
    for (const mesh of [metal, bulbs]) if (mesh) app.engine.dispose(mesh);
    lines = []; rails = []; rings = []; metal = bulbs = null; cursor = 0;
  }
  app.bus.on('world:leave', clear);
  app.bus.on('world:enter', ({ world }) => {
    clear();
    const list = world.system ? (world.marks?.coinway ?? []).map(m => m.data) : [], { colliders } = app.physics;
    if (!list.length) return;
    for (const chute of list) { lines.push(pathOf(chute.points)); for (const { id, points } of railsOf(chute)) { colliders.line(id, points, { kind: 'rail' }); rails.push(id); } }
    build(list);
    start(app.store.get('state')?.[STATE.rush]);
  });
  app.store.on('state', state => { const value = state?.[STATE.rush]; if (value) start(value); });

  app.engine.onUpdate(() => { if (!metal) return; gap.look(); measure(); if (run) pour(app.net.now()); }, ORDER.FX);
}
