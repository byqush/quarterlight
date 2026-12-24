// The solid world as the browser knows it: the colliders object, the space the player and the camera move in,
// and one ray that asks blocks, props, people and entities at once.
import * as THREE from 'three';
import { BODY } from '../../shared/constants.js';
import { Colliders, Space, raycast } from '../../shared/physics.js';

/** Nearest entry of a ray into a box around the origin, or null. Writes the axis and side of the hit into out. */
function enterBox(px, py, pz, dx, dy, dz, hx, hy, hz, out) {
  let near = -Infinity, far = Infinity;
  for (let i = 0; i < 3; i++) {
    const p = i === 0 ? px : i === 1 ? py : pz, v = i === 0 ? dx : i === 1 ? dy : dz, h = i === 0 ? hx : i === 1 ? hy : hz;
    if (Math.abs(v) < 1e-12) { if (Math.abs(p) > h) return null; continue; }
    const a = (v > 0 ? -h - p : h - p) / v, e = (v > 0 ? h - p : -h - p) / v;
    if (a > near) { near = a; out.axis = i; out.side = v > 0 ? -1 : 1; }
    if (e < far) far = e;
  }
  return near > far || near < 0 ? null : near;
}

export function createPhysics(app) {
  const colliders = new Colliders(), space = new Space(null, colliders);
  const soft = new Colliders();                       // props without a solid part, so that they can still be pointed at
  const bounds = new WeakMap(), face = { axis: 0, side: 1 };
  const q = new THREE.Quaternion(), back = new THREE.Quaternion(), o3 = new THREE.Vector3(), d3 = new THREE.Vector3(), box3 = new THREE.Box3();

  // ── props one can walk through ────────────────────────────────────────
  function soften(prop) {
    const def = app.reg.props.get(prop.type);
    if (def?.colliders !== 'none') return;
    const [w, h, d] = def.size ?? [1, 1, 1], k = prop.scale || 1;
    soft.set(prop.id, [{ c: [prop.x, prop.y + h * k / 2, prop.z], h: [w * k / 2, h * k / 2, d * k / 2], yaw: prop.yaw }], { kind: 'prop', id: prop.id });
  }
  app.bus.on('world:enter', () => { soft.clear(); for (const prop of app.props.all()) soften(prop); }, { order: -100 });
  app.bus.on('prop:add', ({ prop }) => soften(prop));
  app.bus.on('prop:update', ({ prop }) => soften(prop));
  app.bus.on('prop:remove', ({ prop }) => soft.remove(prop.id));
  app.bus.on('world:leave', () => { soft.clear(); colliders.clear(); }, { order: 1000 });   // whatever a module forgot must not haunt the next world

  // ── the ray ───────────────────────────────────────────────────────────
  /** Size of an entity's figure in its own space, measured once. */
  function boundsOf(object) {
    let b = bounds.get(object);
    if (b) return b;
    const { parent } = object, at = object.position.clone(), turn = object.quaternion.clone();
    object.removeFromParent();
    object.position.set(0, 0, 0); object.quaternion.identity();
    object.updateMatrixWorld(true);
    box3.setFromObject(object);
    object.position.copy(at); object.quaternion.copy(turn);
    parent?.add(object);
    object.updateMatrixWorld(true);
    if (box3.isEmpty()) box3.set(o3.set(-0.3, 0, -0.3), d3.set(0.3, 0.6, 0.3));
    b = { c: box3.getCenter(new THREE.Vector3()), h: box3.getSize(new THREE.Vector3()).multiplyScalar(0.5) };
    bounds.set(object, b);
    return b;
  }

  function hitOf(o, d, t, nx, ny, nz, kind, more) {
    return { t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], normal: [nx, ny, nz], kind, ...more };
  }

  function named(o, d, h) {
    const { tag } = h, kind = tag?.kind;
    if (kind === 'prop') { const prop = app.props.get(tag.id); if (prop) return hitOf(o, d, h.t, h.nx, h.ny, h.nz, 'prop', { prop }); }
    if (kind === 'ent') { const ent = app.ents.get(tag.id); if (ent) return hitOf(o, d, h.t, h.nx, h.ny, h.nz, 'ent', { ent }); }
    return hitOf(o, d, h.t, h.nx, h.ny, h.nz, 'mover', { id: h.id, tag });
  }

  /**
   * The first thing on a ray. Blocks always count; props and other solid boxes unless props is false; people and entities only when asked for.
   * ents may be a function that says which ones. kind 'mover' is a platform or any other box a module put into colliders, with its id and tag.
   * plants: also stops at blocks one walks through, for whoever wants to pick a flower. solid: looks through things without a solid part, like rings and gates.
   */
  function ray(o, dir, max, { props = true, players = false, ents = false, liquids = false, plants = false, solid = false } = {}) {
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    if (!(len > 0)) return null;
    const d = [dir[0] / len, dir[1] / len, dir[2] / len], world = app.voxels?.world;
    let best = null, reach = max;
    const block = world ? raycast(world, o, d, max, { liquids, plants }) : null;
    if (block) { best = hitOf(o, d, block.t, block.nx, block.ny, block.nz, 'block', { block: [block.x, block.y, block.z], cell: block.cell }); reach = block.t; }
    if (props) {
      colliders.seek(app.net.now());
      const hard = colliders.ray(o, d, reach);
      if (hard) { best = named(o, d, hard); reach = hard.t; }
      const thin = solid ? null : soft.ray(o, d, reach);
      if (thin) { best = named(o, d, thin); reach = thin.t; }
    }
    if (players) for (const p of app.players.all()) {
      if (p.me) continue;
      const h = (p.avatar?.height ?? BODY.height) / 2, w = BODY.width / 2 + 0.05;
      const t = enterBox(o[0] - p.x, o[1] - p.y - h, o[2] - p.z, d[0], d[1], d[2], w, h, w, face);
      if (t === null || t > reach) continue;
      reach = t;
      best = hitOf(o, d, t, face.axis === 0 ? face.side : 0, face.axis === 1 ? face.side : 0, face.axis === 2 ? face.side : 0, 'player', { player: p });
    }
    if (ents) for (const ent of app.ents.all()) {
      if (!ent.object?.isObject3D || (typeof ents === 'function' && !ents(ent))) continue;
      const b = boundsOf(ent.object);
      q.set(ent.q[0], ent.q[1], ent.q[2], ent.q[3]);
      back.copy(q).invert();
      o3.set(o[0] - ent.x, o[1] - ent.y, o[2] - ent.z).applyQuaternion(back).sub(b.c);
      d3.set(d[0], d[1], d[2]).applyQuaternion(back);
      const t = enterBox(o3.x, o3.y, o3.z, d3.x, d3.y, d3.z, b.h.x, b.h.y, b.h.z, face);
      if (t === null || t > reach) continue;
      reach = t;
      o3.set(face.axis === 0 ? face.side : 0, face.axis === 1 ? face.side : 0, face.axis === 2 ? face.side : 0).applyQuaternion(q);
      best = hitOf(o, d, t, o3.x, o3.y, o3.z, 'ent', { ent });
    }
    return best;
  }

  return {
    colliders, ray,
    /** The space of the current world, for the player and the camera. */
    get _space() { space.voxels = app.voxels?.world ?? null; return space; },
  };
}
