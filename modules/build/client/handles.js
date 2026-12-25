// Things to take hold of with the crosshair: arrows that slide along a line, rings that turn. Used for selections and for props.
// Point at one, hold the left button, look where it should go. They always keep the same size on the screen and are never hidden.
import { TONE } from '../shared/ids.js';

const SIZE = 0.058;                    // size of a handle per metre of distance
const NEAR = 0.35, FAR = 3.2;          // limits of that size in metres
const EASY = 0.34, THUMB = 0.8;         // how far beside it, in its own size, one may point: with the crosshair, and with a finger

export const AXIS_TONE = { x: TONE.rose, y: TONE.teal, z: TONE.sky };

export function createHandles(app, aim) {
  const { THREE, scene, camera } = app.engine, group = new THREE.Group(), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  const shaft = new THREE.CylinderGeometry(0.055, 0.055, 0.62, 10).translate(0, 0.31, 0), head = new THREE.ConeGeometry(0.17, 0.4, 16).translate(0, 0.8, 0), ring = new THREE.TorusGeometry(1, 0.035, 8, 48).rotateX(Math.PI / 2);
  let list = [], tools = null, over = null, drag = null;
  group.name = 'build handles';
  group.visible = false;
  scene.add(group);

  function body(h) {
    const mat = app.engine.material({ color: h.color, glow: true, glowPower: 0.7, opacity: 0.95 }), g = new THREE.Group();
    Object.assign(mat, { depthTest: false, depthWrite: false, transparent: true });
    for (const geo of h.kind === 'ring' ? [ring] : [shaft, head]) { const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 30; mesh.frustumCulled = false; g.add(mesh); }
    if (h.kind !== 'ring') g.quaternion.setFromUnitVectors(UP, v.set(h.dir[0], h.dir[1], h.dir[2]));
    group.add(g);
    return { g, mat };
  }
  function free() { for (const h of list) { group.remove(h.g); h.mat.dispose(); } list = []; over = drag = null; }

  /** Distance between the crosshair and a handle, in sizes of the handle. */
  function miss(h) {
    if (h.kind === 'ring') {
      const p = aim.onPlane(1, h.at[1], 200);
      return p ? Math.abs(Math.hypot(p[0] - h.at[0], p[2] - h.at[2]) - h.radius) / h.size : Infinity;
    }
    const s = aim.alongLine(h.at, h.dir), k = Math.min(1, Math.max(0, (s ?? 0) / h.size)) * h.size, o = aim.origin, d = aim.dir;
    const x = h.at[0] + h.dir[0] * k - o[0], y = h.at[1] + h.dir[1] * k - o[1], z = h.at[2] + h.dir[2] * k - o[2], t = x * d[0] + y * d[1] + z * d[2];
    return t < 0 ? Infinity : Math.hypot(x - d[0] * t, y - d[1] * t, z - d[2] * t) / h.size;
  }
  /** Where the crosshair is on the way of a handle: metres for an arrow, radians for a ring. */
  function reading(h) {
    if (h.kind !== 'ring') return aim.alongLine(h.at, h.dir);
    const p = aim.onPlane(1, h.at[1], 200);
    return p ? Math.atan2(p[0] - h.at[0], p[2] - h.at[2]) : null;
  }

  return {
    /**
     * items: [{ id, kind: 'arrow' | 'ring', at: [x, y, z], dir: [unit vector, arrows only], radius: metres (rings only), color }], replaces what was there.
     * on: { start(id), move(id, delta), end(id, delta) }   delta since the start: metres along dir, or radians around +Y.
     */
    show(items, on) {
      free();
      tools = on;
      for (const it of items) list.push({ color: TONE.bulb, kind: 'arrow', radius: 1, size: 1, ...it, at: [...it.at], ...body({ color: TONE.bulb, ...it }) });
      group.visible = true;
    },
    /** Moves a shown handle along with what it belongs to. */
    move(id, at) { const h = list.find(q => q.id === id); if (h && drag?.h !== h) { h.at[0] = at[0]; h.at[1] = at[1]; h.at[2] = at[2]; } },
    hide() { free(); tools = null; group.visible = false; },
    get hover() { return over?.id ?? null; },
    get dragging() { return drag !== null; },

    /** Called by the core before the tool sees a press of the main button. True when a handle took it. */
    press(down) {
      if (!down) { if (!drag) return false; const { h, delta } = drag; drag = null; tools?.end?.(h.id, delta); return true; }
      if (!over) return false;
      const from = reading(over);
      if (from === null) return false;
      drag = { h: over, from, delta: 0, at: [...over.at] };
      app.audio.play('ui:click');
      tools?.start?.(over.id);
      return true;
    },
    cancel() { if (drag) { const { h } = drag; drag = null; tools?.end?.(h.id, 0); } },

    update() {
      if (!list.length) return;
      let best = aim.ray ? THUMB : EASY;
      const before = over;
      if (!drag) over = null;
      for (const h of list) {
        const far = Math.hypot(camera.position.x - h.at[0], camera.position.y - h.at[1], camera.position.z - h.at[2]);
        h.size = Math.min(FAR, Math.max(NEAR, far * SIZE * 1.6));
        if (!drag && !aim.idle) { const d = miss(h); if (d < best) { best = d; over = h; } }
      }
      if (over && over !== before) app.audio.play('ui:hover');
      if (drag) {
        const now = reading(drag.h);
        if (now !== null) {
          let delta = now - drag.from;
          if (drag.h.kind === 'ring') delta = Math.atan2(Math.sin(delta), Math.cos(delta));
          drag.delta = delta;
          tools?.move?.(drag.h.id, delta);
        }
      }
      if (!list.length) return;                       // the tool may have closed them in move()
      for (const h of list) {
        const lit = h === over, s = h.size * (lit ? 1.18 : 1), k = drag && h === drag.h && h.kind !== 'ring' ? drag.delta : 0;
        h.g.position.set(h.at[0] + (h.dir?.[0] ?? 0) * k, h.at[1] + (h.dir?.[1] ?? 0) * k, h.at[2] + (h.dir?.[2] ?? 0) * k);
        if (h.kind === 'ring') h.g.scale.set(h.radius, h.radius, h.radius); else h.g.scale.setScalar(s);
        h.mat.glowPower = lit ? 1.5 : 0.7;
        h.mat.opacity = drag && !lit ? 0.25 : 0.95;
      }
    },
  };
}
