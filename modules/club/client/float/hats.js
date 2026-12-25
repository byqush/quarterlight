// Two hats that lose their hold when gravity does: they leave the head, turn over a few times above it, and are caught before the floor comes back.
// Both are one instanced mesh, so one draw call.
const RISE = 0.95, OUT = 0.5;                            // metres a hat flies above its head and beside it

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createHats(club, group) {
  const { engine } = club.app, { THREE } = engine, owners = [], size = new THREE.Vector3(), one = new THREE.Vector3(1.06, 1.06, 1.06);
  // A short brim, a soft crown with a dent: the outline of a cloth hat, turned like on a lathe.
  const outline = [[0, 0.135], [0.05, 0.128], [0.085, 0.142], [0.122, 0.118], [0.143, 0.04], [0.146, 0.012], [0.2, 0], [0.252, 0.014], [0.254, 0.004], [0.2, -0.012], [0.14, -0.006]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const geometry = new THREE.LatheGeometry(outline, 20), material = engine.material({ color: '#ffffff', rough: 0.9, side: THREE.DoubleSide, name: 'club.hat' });
  const mesh = new THREE.InstancedMesh(geometry, material, 2), m = new THREE.Matrix4(), head = new THREE.Vector3(), at = new THREE.Vector3(), free = new THREE.Vector3(), hq = new THREE.Quaternion(), fq = new THREE.Quaternion(), turn = new THREE.Euler();
  mesh.name = 'club.hats';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;                            // they fly about; two hats are cheaper to draw than to look for
  engine.lit(mesh, { every: 300 });
  mesh.count = 0;
  group.add(mesh);

  const flight = (f, me) => free.set(f.x + OUT * Math.cos(me.yaw), f.y + 1.75 * f.size + RISE * me.reach, f.z - OUT * Math.sin(me.yaw));
  return {
    /** Before the body is posed: where the hand has to go. */
    place(f, me, into) {
      me.grab = me.act === 'air' ? smooth(3.7, 3.1, me.left) * (1 - smooth(1.7, 1.1, me.left)) : 0;
      if (!me.grab) return;
      f.avatar.anchor('head').updateWorldMatrix(true, false);
      head.setFromMatrixPosition(f.avatar.anchor('head').matrixWorld);
      into(f, at.copy(head).lerp(flight(f, me), me.reach), me.hat, 0);
      me.hat[0] += 0.2;                                  // by the brim
    },
    /** After it: on the head, or on its way. */
    wear(f, me) {
      let n = owners.indexOf(f);
      if (n < 0) { n = owners.length; owners.push(f); mesh.setColorAt(n, new THREE.Color(f.who.hat)); mesh.instanceColor.needsUpdate = true; }
      const anchor = f.avatar.anchor('head');
      anchor.updateWorldMatrix(true, false);
      anchor.matrixWorld.decompose(at, hq, size);
      at.addScaledVector(head.set(0, 1, 0).applyQuaternion(hq), -0.055 * f.size);
      if (me.reach > 0) {
        at.lerp(flight(f, me), me.reach);
        fq.setFromEuler(turn.set(me.since * 1.7, me.since * 1.1, 0.5)); hq.slerp(fq, me.reach);
      }
      mesh.setMatrixAt(n, m.compose(at, hq, one));
      mesh.instanceMatrix.needsUpdate = true;
    },
    /** Whoever has gone has taken the hat along. */
    show() {
      let n = 0;
      owners.forEach((f, i) => { if (f.avatar && f.there === 1 && f.avatar.object.visible) n = i + 1; else mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); });
      mesh.count = n;
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose?.(); owners.length = 0; },
  };
}
