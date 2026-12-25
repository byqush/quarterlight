// Doors and goods of the city. Hundreds of small shapes that never move: each eighth of the city becomes one painted and one shining shape, drawn only while one is near.
// Elsewhere (and for the icons) hub:door and hub:goods are ordinary models.
import * as THREE from 'three';
import { ORDER } from '../../../../shared/constants.js';
import { door } from './door.js';
import { FITTINGS } from './fittings.js';
import { GOODS } from './goods.js';
import { brushes, materials, melted, relight, solid, weld } from './weld.js';

const SECTORS = 8, NEAR = 46, SHADOW = 16;      // eighths, metres from which they are drawn, metres from which they throw shadows
const BUDGET = 3;                               // ms per frame for preparing shapes
const LOOK = 12;                                // frames between two looks at who is near
const UP = new THREE.Vector3(0, 1, 0);

export function createStreet(hub) {
  const { app } = hub, { kit } = app.props, begin = brushes(kit), shapes = new Map();
  const model = (type, data) => { const m = begin(); if (type === 'hub:door') door(m, data); else (FITTINGS[data.kind] ?? GOODS[data.kind] ?? GOODS.loaves)(m); return m.done(); };
  for (const type of ['hub:door', 'hub:goods']) {
    app.props.model(type, { build: (_, data, prop) => (prop && hub.inCity() ? kit.group() : kit.join(model(type, data))) });
  }

  /** The melted shape of a look, made once. */
  function shapeOf(prop) {
    const key = prop.type === 'hub:door' ? `door ${prop.data.color} ${!!prop.data.open} ${!!prop.data.card}` : prop.data.kind;
    let s = shapes.get(key);
    if (!s) shapes.set(key, s = melted(kit, model(prop.type, prop.data)));
    return s;
  }

  function sector(mats, parent) {
    const group = new THREE.Group(), props = [];
    let todo = null, paint = null, turn = 0;
    group.visible = false;
    parent.add(group);
    return {
      props, group,
      /** Metres to the nearest thing of this sector. */
      far(eye) { let d = Infinity; for (let i = 0; i < props.length; i++) { const p = props[i]; d = Math.min(d, (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2); } return Math.sqrt(d); },
      /** Prepares shapes for a few milliseconds per call and welds everything at the end; true when it stands. */
      build() {
        if (paint) return true;
        todo ??= [...props];
        if (todo.length) { const end = performance.now() + BUDGET; do shapeOf(todo.pop()); while (todo.length && performance.now() < end); return false; }
        const lists = { paint: [], glow: [] };
        for (const p of props) {
          const s = shapeOf(p), k = p.scale || 1, matrix = new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UP, p.yaw), new THREE.Vector3(k, k, k));
          const out = 0.45, at = [p.x + Math.sin(p.yaw) * out, p.y + 0.9, p.z + Math.cos(p.yaw) * out];                    // measured in front of it: behind is the wall
          for (const key of ['paint', 'glow']) if (s[key]) lists[key].push({ geometry: s[key], matrix, at });
        }
        const a = weld(lists.paint, true), b = weld(lists.glow, false), mesh = solid(a.geometry, mats.paint);
        for (const span of a.spans) relight(app.voxels, a.geometry, span);
        group.add(mesh, new THREE.Mesh(b.geometry, mats.glow));
        paint = { ...a, mesh };
        return true;
      },
      /** Lamps come and go: one thing per frame is measured again. */
      look(d) {
        if (!paint) return;
        relight(app.voxels, paint.geometry, paint.spans[turn = (turn + 1) % paint.spans.length]);
        paint.mesh.castShadow = d < SHADOW;
      },
      free() { group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } }); },
    };
  }

  hub.whileInCity(() => {
    const mats = materials(kit), parent = new THREE.Group(), eye = app.engine.camera.position;
    let sectors = null, frame = 0;
    parent.name = 'hub:street';
    app.engine.scene.add(parent);

    function sort() {
      for (const s of sectors ?? []) { s.free(); s.group.removeFromParent(); }
      sectors = Array.from({ length: SECTORS }, () => sector(mats, parent));
      for (const type of ['hub:door', 'hub:goods']) for (const p of app.props.all(type)) sectors[Math.floor((Math.atan2(p.z - 192, p.x - 192) / (2 * Math.PI) + 1) * SECTORS) % SECTORS].props.push(p);
      sectors = sectors.filter(s => s.props.length || (s.group.removeFromParent(), false));
    }
    sort();
    let stale = false;
    const changed = ({ prop }) => { if (prop.type === 'hub:door' || prop.type === 'hub:goods') stale = true; };              // a keeper of the city may put something else there
    const offs = [app.bus.on('prop:add', changed), app.bus.on('prop:remove', changed), app.engine.onUpdate(() => {
      if (stale) { stale = false; sort(); }
      if (!sectors.length) return;
      const s = sectors[frame++ % sectors.length];
      if (frame % LOOK < sectors.length) s.d = s.far(eye);
      const near = (s.d ?? Infinity) < NEAR, ready = near && s.build();
      s.group.visible = ready;
      if (ready) s.look(s.d);
    }, ORDER.FX)];
    return () => {
      for (const off of offs) off?.();
      for (const s of sectors) s.free();
      parent.removeFromParent();
      mats.paint.dispose(); mats.glow.dispose();
    };
  });
}
