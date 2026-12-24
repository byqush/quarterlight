// What the crosshair rests on, worked out once per frame for all tools.
import { cellNum } from '../../../shared/cells.js';
import { LIMIT } from '../shared/ids.js';

const SKIN = 0.02;
const NEARLY = 90;                      // metres up to which a target counts as "too far away" for somebody who flies; beyond it there is only air

const FAR_LOOK = { props: false }, GREEN = { plants: true };

export function createAim(app) {
  const { THREE, camera } = app.engine, from = new THREE.Vector3(), dir = new THREE.Vector3(), eye = new THREE.Vector3(), o = [0, 0, 0], d = [0, 0, -1];
  const aim = {
    /** 'block', 'prop', 'solid' (a platform; one looks past other people, who stand in the way all the time), 'air' (a free place in front of somebody who flies) or 'none'. */
    kind: 'none',
    t: 0,
    point: [0, 0, 0],               // where the ray ends, metres
    normal: [0, 1, 0],              // the face it ends on, always along one axis
    cell: [0, 0, 0],                // the block that is hit; the same as `at` when no block is hit
    value: 0,                       // and what it is made of
    at: [0, 0, 0],                  // the free cell in front of it: where a new block goes
    height: 0,                      // 0..1, how high on the face the crosshair rests
    prop: null,                     // the live prop, kind 'prop' only
    /**
     * The flower or the tuft of grass in front of all that, or null. One walks through plants, so the ray above looks past them. A block may take
     * their place: { kind: 'plant', cell and at (both its own cell), value, normal (up), point, height, inside }.
     */
    plant: null,
    inside: false,                  // is `at` inside the world
    origin: o, dir: d,              // the ray itself, d has length 1

    /** The point of the ray on a plane across an axis (0 x, 1 y, 2 z), or null when it looks away from it or it is too far. */
    onPlane(axis, value, far = LIMIT.reach * 1.5, out = [0, 0, 0]) {
      if (Math.abs(d[axis]) < 1e-4) return null;
      const t = (value - o[axis]) / d[axis];
      if (t < 0 || t > far) return null;
      for (let i = 0; i < 3; i++) out[i] = o[i] + d[i] * t;
      return out;
    },
    /** How far along a line (point p, unit direction v) the crosshair points: the place on the line that is nearest to the ray. */
    alongLine(p, v) {
      const wx = p[0] - o[0], wy = p[1] - o[1], wz = p[2] - o[2], b = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], n = 1 - b * b;
      if (n < 1e-4) return null;    // looking exactly along the line: no answer
      return (b * (wx * d[0] + wy * d[1] + wz * d[2]) - (wx * v[0] + wy * v[1] + wz * v[2])) / n;
    },
    update,
  };

  const plant = { kind: 'plant', cell: [0, 0, 0], at: [0, 0, 0], value: 0, normal: [0, 1, 0], point: [0, 0, 0], height: 0, inside: true };
  /** The first plant on the ray before anything solid. physics.ray stops at them only when asked to. */
  function green(hit) {
    const { solid, liquid } = app.voxels.info, num = cellNum(hit.cell);
    if (!num || solid[num] || liquid[num]) return null;
    for (let i = 0; i < 3; i++) plant.cell[i] = plant.at[i] = hit.block[i];
    // As if the ground under it had been hit: that is the plane in which a floor is drawn.
    const t = d[1] < -0.02 ? (plant.cell[1] - o[1]) / d[1] : hit.t;
    for (let i = 0; i < 3; i++) plant.point[i] = i === 1 ? plant.cell[1] : o[i] + d[i] * t;
    plant.value = hit.cell;
    return plant;
  }
  function free(point, n, k) { for (let i = 0; i < 3; i++) aim.at[i] = Math.floor(point[i] + n[i] * k); }

  function update() {
    const world = app.voxels.world;
    aim.kind = 'none'; aim.prop = null; aim.plant = null; aim.value = 0; aim.inside = false;
    if (!world) return aim;
    camera.getWorldPosition(from);
    camera.getWorldDirection(dir);
    const e = app.player.eye(), ahead = Math.max(0, eye.set(e[0], e[1], e[2]).sub(from).dot(dir));     // nothing between the camera and the own head counts
    from.addScaledVector(dir, ahead);
    o[0] = from.x; o[1] = from.y; o[2] = from.z; d[0] = dir.x; d[1] = dir.y; d[2] = dir.z;
    let hit = app.physics.ray(o, d, LIMIT.reach, GREEN);
    if (hit?.kind === 'block' && (aim.plant = green(hit))) hit = app.physics.ray(o, d, LIMIT.reach);
    if (hit) {
      aim.t = hit.t;
      let main = 0;
      for (let i = 0; i < 3; i++) { aim.point[i] = hit.point[i]; if (Math.abs(hit.normal[i]) > Math.abs(hit.normal[main])) main = i; }
      for (let i = 0; i < 3; i++) aim.normal[i] = i === main ? Math.sign(hit.normal[i]) || 1 : 0;
      if (hit.kind === 'block') {
        aim.kind = 'block'; aim.value = hit.cell;
        for (let i = 0; i < 3; i++) { aim.cell[i] = hit.block[i]; aim.at[i] = hit.block[i] + aim.normal[i]; }
      } else {
        aim.kind = hit.kind === 'prop' ? 'prop' : 'solid'; aim.prop = hit.prop ?? null;
        free(aim.point, aim.normal, SKIN);
        for (let i = 0; i < 3; i++) aim.cell[i] = aim.at[i];
      }
      aim.height = Math.min(1, Math.max(0, aim.point[1] - (aim.kind === 'block' ? aim.cell[1] : aim.at[1])));
    } else if (app.player.mode === 'fly' && !app.physics.ray(o, d, NEARLY, FAR_LOOK)) {
      aim.kind = 'air'; aim.t = LIMIT.hand; aim.height = 0;
      for (let i = 0; i < 3; i++) { aim.point[i] = o[i] + d[i] * LIMIT.hand; aim.cell[i] = aim.at[i] = Math.floor(aim.point[i]); aim.normal[i] = i === 1 ? 1 : 0; }
    }
    aim.inside = aim.kind !== 'none' && world.inside(aim.at[0], aim.at[1], aim.at[2]);
    return aim;
  }
  return aim;
}
