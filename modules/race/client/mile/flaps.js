// A row of loose boards where the wall of Small Change is no wall. They stand like the rest of it, only their lamp is out, and they fold away under whoever drives against them.
// Wheels and walls know nothing of this file: the way is open there, boards or not.
const WIDE = 0.86, HIGH = 0.72, THICK = 0.14;            // metres of one board; they stand a finger apart
const REACH = 1.7;                           // metres: a cart this near pushes a board over
const DOWN = 1.45, FALL = 26, RISE = 2.6;    // radians it folds; how quickly it goes down, and comes up again, per second
const NEAR = 30;                             // metres from the row at which a cart is looked at at all

/** ribbon: the road whose edge it is, side: -1 left, 1 right, open(s): whether the way is open there; it is asked between from and to. */
export function createFlaps(race, { ribbon, side, open, from, to }) {
  const { app } = race, { THREE } = app.engine, list = [], f = {};
  for (let s = from; s < to; s += WIDE + 0.06) {
    if (!open(s)) continue;
    ribbon.at(s, f);
    const p = ribbon.point(s, side * (f.half + 0.09), 0, {}), way = new THREE.Vector3(f.tx, f.ty, f.tz), up = new THREE.Vector3(f.ux, f.uy, f.uz);
    list.push({ at: new THREE.Vector3(p.x, p.y, p.z), way, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(way, up, way.clone().cross(up))), lean: 0, set: false });
  }
  const box = new THREE.BoxGeometry(WIDE, HIGH, THICK).translate(0, HIGH / 2, 0), mesh = new THREE.InstancedMesh(box, app.engine.material({ color: '#c2702e', rough: 0.8 }), Math.max(1, list.length));
  const middle = list.reduce((sum, b) => sum.addScaledVector(b.at, 1 / list.length), new THREE.Vector3()), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), x = new THREE.Vector3(1, 0, 0), carts = [];
  mesh.count = list.length;

  function update(dt) {
    carts.length = 0;
    for (const c of app.ents.all('race:cart')) if (Math.abs(c.x - middle.x) < NEAR && Math.abs(c.z - middle.z) < NEAR && Math.abs(c.y - middle.y) < 4) carts.push(c);
    let moved = false, hit = false;
    for (const [i, b] of list.entries()) {
      const under = carts.some(c => (c.x - b.at.x) ** 2 + (c.z - b.at.z) ** 2 < REACH * REACH);
      if (b.set && !under && !b.lean) continue;
      if (under && b.lean < 0.2) hit = true;
      b.lean += ((under ? DOWN : 0) - b.lean) * Math.min(1, dt * (under ? FALL : RISE));
      if (b.lean < 0.01) b.lean = 0;
      b.set = moved = true;
      mesh.setMatrixAt(i, m4.compose(b.at, q.setFromAxisAngle(x, side * b.lean).premultiply(b.q), one));       // away from the road
    }
    if (moved) mesh.instanceMatrix.needsUpdate = true;
    if (hit) app.audio.play('race:mile-flaps', { at: [middle.x, middle.y + 0.5, middle.z] });
  }
  update(0);
  mesh.computeBoundingSphere();
  mesh.boundingSphere.radius += HIGH * 2;
  mesh.name = 'race.mile.flaps';
  return { object: mesh, update, count: list.length, dispose() { mesh.removeFromParent(); app.engine.dispose(mesh); } };
}
