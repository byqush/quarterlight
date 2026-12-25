// What belongs to the Mile and moves or shines, but is not the road: the roll on the tower it is wound on, the cradles under it, the gantries over start and finish, the
// milestones, and the coins that keep falling out of the chutes in the wall. Owner: W14.2. The tower, the columns and the wall are blocks (server/world/chutes.js).
import { G, SIZE } from '../../shared/site.js';
import { MILE, MOUTHS, supports } from '../../shared/defs/tracks.js';

const REEL = 7;                              // radius of the full roll
const FALLING = 70, FALL = 3.4;              // coins in the air, seconds from the mouth to the heap
/** The mouths as [x, y, z, way out x, way out z], at the lip. */
const LIPS = MOUTHS.map(({ side, at, y }) => { const w = SIZE[0] * 32, d = 15; return side === 'N' ? [at, y, d, 0, 1] : side === 'W' ? [d, y, at, 1, 0] : [w - d, y, at, -1, 0]; });

export function createScenery(race, road) {
  const { app } = race, { THREE } = app.engine, kit = app.props.kit, group = new THREE.Group(), main = road.main, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(0.6, 0.3, 0.74).normalize();
  const dark = kit.mat({ color: '#2a2440', rough: 0.55, metal: 0.3 }), ember = kit.mat({ color: '#ff7a3d', glow: true, glowPower: 0.8 }), bulb = kit.mat({ color: '#ffd27a', glow: true, glowPower: 0.9 }), paper = kit.mat({ color: '#f5ecdd', rough: 0.85 });
  group.name = 'race.mile.scenery';
  const stand = (object, ribbon, s, u = 0, h = 0) => { const p = ribbon.pose(s, u, h); object.position.set(p.x, p.y, p.z); object.quaternion.fromArray(p.q); group.add(object); return object; };

  // ── the roll on the tower ─────────────────────────────────────────────
  const reel = new THREE.Group(), start = main.at(0, {});
  {
    const turned = m => { m.rotation.z = Math.PI / 2; return m; }, body = kit.group(turned(kit.cyl(REEL, REEL, 13, kit.mat({ color: '#1a1526', rough: 0.4 }), [0, 0, 0], 40)));
    // the wound road: its two lit edges, and the seams between the boards
    for (const x of [-5.9, 5.9]) body.add(turned(kit.cyl(REEL + 0.08, REEL + 0.08, 0.3, ember, [x, 0, 0], 40)));
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, dash = kit.box(0.18, 1.5, 0.1, bulb, [0, Math.cos(a) * (REEL + 0.03), Math.sin(a) * (REEL + 0.03)]); dash.rotation.x = a + Math.PI / 2; body.add(dash); }
    for (const x of [-6.7, 6.7]) {
      body.add(turned(kit.cyl(REEL + 0.7, REEL + 0.7, 0.5, kit.mat({ color: '#5a2a1c', rough: 0.5 }), [x, 0, 0], 40)), turned(kit.cyl(1.5, 1.5, 0.8, bulb, [x, 0, 0], 20)));
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, spoke = kit.box(0.56, REEL * 1.7 / 2, 0.5, ember, [x, Math.cos(a) * REEL * 0.52, Math.sin(a) * REEL * 0.52]); spoke.rotation.x = a; body.add(spoke); }
    }
    reel.add(kit.join(body));
    // The road leaves it at the bottom, so its middle stands one radius above the beginning of the road.
    reel.position.set(start.x - start.tx * 1.5, start.y + REEL + 0.1, start.z - start.tz * 1.5);
    group.add(reel);
  }

  // ── cradles ───────────────────────────────────────────────────────────
  {
    const parts = kit.group(kit.box(13.4, 0.5, 1.1, dark, [0, -1.15, 0]), kit.box(0.5, 1.3, 1.1, dark, [-6.7, -0.75, 0]), kit.box(0.5, 1.3, 1.1, dark, [6.7, -0.75, 0]), kit.box(3.2, 0.7, 2, dark, [0, -1.6, 0]));
    const lamps = kit.group(kit.box(0.24, 0.5, 0.5, bulb, [-7.02, -0.6, 0]), kit.box(0.24, 0.5, 0.5, bulb, [7.02, -0.6, 0]), kit.box(9, 0.1, 0.3, ember, [0, -1.45, 0]));
    const arm = kit.group(kit.box(4.4, 0.6, 0.9, dark, [8.6, -1.25, 0]));
    const where = supports();
    for (const [parts_, list] of [[parts, where], [lamps, where], [arm, where.filter(p => p.u)]]) for (const child of [...kit.join(parts_).children]) {
      const mesh = new THREE.InstancedMesh(child.geometry, kit._instanced ? kit._instanced(child.material) : child.material, Math.max(1, list.length));
      mesh.count = list.length;
      list.forEach((s, i) => {
        const pose = (s.id === 'short' ? road.short : main).pose(s.s, 0, 0);
        q.fromArray(pose.q);
        if (s.u < 0) q.multiply(new THREE.Quaternion(0, 1, 0, 0));                    // the arm points to the other side
        mesh.setMatrixAt(i, m4.compose(v.set(pose.x, pose.y, pose.z), q, one));
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  // ── gantries and milestones ───────────────────────────────────────────
  // Painted boards with a lamp behind them, no tubes: the haze of a tube on a light board swallows its own letters. `high` is where a board hangs, metres over the road.
  const board = (text, back, size) => {
    const sign = kit.sign(text, { color: '#fff6e6', back, size }), [face] = sign.children;
    face.material = kit.mat({ ...face.material.userData.kit, glow: '#ffffff', glowPower: 0.3 });
    return sign;
  };
  const gantry = (ribbon, s, text, { back = '#8c2f12', high = 7.4, size = 1.7 } = {}) => {
    const half = ribbon.at(s, {}).half + 1, sign = board(text, back, size), other = board(text, back, size), [wide] = sign.userData.size;
    sign.position.set(0, high + 0.2, 0.42); other.position.set(0, high + 0.2, -0.42); other.rotation.y = Math.PI;
    const frame = kit.group(kit.box(0.7, high + 2.6, 0.7, dark, [-half, high / 2 - 0.3, 0]), kit.box(0.7, high + 2.6, 0.7, dark, [half, high / 2 - 0.3, 0]), kit.box(half * 2 + 1.6, 0.5, 0.8, dark, [0, high - 1, 0]), kit.box(half * 2 + 1.6, 0.5, 0.8, dark, [0, high + 1.5, 0]));
    for (let x = -half; x <= half + 0.01; x += half / 7) frame.add(kit.box(0.24, 0.24, 0.94, bulb, [x, high + 1.86, 0]));
    if (wide > half * 2) { sign.scale.setScalar(half * 2 / wide); other.scale.setScalar(half * 2 / wide); }
    return stand(kit.group(kit.join(frame), sign, other), ribbon, s);
  };
  const { tracks } = race.layout(), change = tracks.get('change').ribbon, line = 40;
  // The names hang low enough to stand under the upper edge of the picture for whoever waits in the first row of the grid.
  gantry(main, line + 1, 'THE UNWINDING MILE', { high: 5.9 });
  // These two stand behind their lines: right on them, whoever arrives in the yard saw them from the side, as dark posts in the word on the tower.
  gantry(main, line + MILE + 7, 'FINISH', { size: 2 });
  gantry(change, 7, 'SMALL CHANGE', { back: '#6b4310', high: 8.3, size: 1.9 });
  // Its lamps shine on the carts that wait. What stands on the grid takes its light from here.
  const lamps = [];
  for (const [ribbon, s] of [[main, line], [change, change.length]]) for (const back of [4, 15]) { const p = ribbon.point(ribbon.closed ? ribbon.wrap(s - back) : s - back, 0, 4.5, {}), id = `race.start.${lamps.length}`; lamps.push(id); app.voxels.emitter(id, [p.x, p.y, p.z], [15, 11, 7]); }
  // What is left of the mile, on a small sign at the edge.
  for (const left of [1200, 800, 400]) {
    const s = line + MILE - left, half = main.at(s, {}).half, sign = kit.sign(`${left} M`, { color: '#0d1020', back: '#ffd27a', size: 0.9 });
    sign.position.set(0, 2.5, 0.06);
    stand(kit.group(kit.box(0.16, 3, 0.16, dark, [-0.9, 1.1, -0.05]), kit.box(0.16, 3, 0.16, dark, [0.9, 1.1, -0.05]), sign), main, s, half + 1.4, -main.rise(half, half, main.at(s, {}).curl));
  }

  // ── coins falling out of the wall ─────────────────────────────────────
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 12), app.engine.material({ color: '#e8ae45', metal: 0.7, rough: 0.3, glow: '#5a3408', glowPower: 0.5 }), FALLING);
  coins.frustumCulled = false;
  group.add(coins);
  let last = 0;
  function rain(now) {
    for (let i = 0; i < FALLING; i++) {
      const [x, y, z, ox, oz] = LIPS[i % LIPS.length], late = i * 0.6180339 % 1, t = (now / 1000 / FALL + late) % 1, round = Math.floor(now / 1000 / FALL + late), wild = (i * 7.31 + round * 3.77) % 1, side = (wild - 0.5) * 7;
      // first it rolls to the lip, then it falls
      const out = t < 0.25 ? t * 14 : 3.5 + (t - 0.25) * 10, drop = t < 0.25 ? 0 : (t - 0.25) ** 2 * 1.78, low = y - 5 - (y - 5 - G - 2.5) * Math.min(1, drop);
      q.setFromAxisAngle(axis, t * 14 + i);
      coins.setMatrixAt(i, m4.compose(v.set(x + ox * out + oz * side, low, z + oz * out + ox * side), q, one));
    }
    coins.instanceMatrix.needsUpdate = true;
  }
  app.engine.lit(reel);

  let wound = 0;
  return {
    object: group,
    update(dt) {
      // every second frame is enough for something that far away
      const now = race.now();
      if ((last ^= 1)) rain(now % 3.6e6);
      // the roll turns while the road is paid out or taken in
      const open = road.whole ? main.length : road.farthest();
      const go = Math.max(-60, Math.min(60, (open - wound) / Math.max(dt, 0.001)));
      wound = Math.abs(open - wound) > 400 && dt > 0.5 ? open : wound + go * dt;
      if (Math.abs(go) > 0.5 && !race.calm()) reel.rotateX(go * dt / REEL);
    },
    dispose() { for (const id of lamps) app.voxels.emitter(id, null); coins.dispose(); group.removeFromParent(); app.engine.dispose(group); },
  };
}
