// Everybody who is too far away for a real body: one shape in one draw call. Each has their own skin, coat, trousers and hat or hair, their own height,
// and legs and arms that step in the shader. Nothing is computed for somebody who stands.
const FIXED = [0.075, 0.066, 0.1];            // shoes and hands in gloves of dusk: the same for everybody (linear colour)
const SKIN = 0, COAT = 1, LEGS = 2, HAT = 3, SHOES = 4;
const STRIDE = 4.3;                           // radians of the step per metre walked: a step of 73 cm

/** [geometry, place, part, height of the joint it swings from (0: it does not), direction and strength of the swing] */
function parts(THREE) {
  const { CylinderGeometry: Cyl, SphereGeometry: Ball, BoxGeometry: Box } = THREE, list = [];
  for (const s of [1, -1]) {
    list.push([new Cyl(0.088, 0.066, 0.72, 6), [s * 0.095, 0.47, 0], LEGS, 0.82, s], [new Box(0.12, 0.1, 0.26), [s * 0.095, 0.05, -0.035], SHOES, 0.82, s]);
    list.push([new Cyl(0.058, 0.05, 0.54, 6), [s * 0.235, 1.07, 0], COAT, 1.32, s * -0.75], [new Ball(0.052, 6, 4), [s * 0.235, 0.77, 0], SKIN, 1.32, s * -0.75]);
  }
  list.push([new Cyl(0.185, 0.215, 0.36, 9), [0, 0.92, 0], COAT, 0, 0], [new Cyl(0.215, 0.185, 0.26, 9), [0, 1.21, 0], COAT, 0, 0], [new Cyl(0.08, 0.215, 0.07, 9), [0, 1.375, 0], COAT, 0, 0]);
  list.push([new Ball(0.185, 10, 7).scale(1, 1.14, 1), [0, 1.575, 0], SKIN, 0, 0]);
  list.push([new Ball(0.2, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(1, 0.95, 1), [0, 1.625, 0.022], HAT, 0, 0], [new Ball(0.17, 8, 5).scale(1, 0.95, 0.7), [0, 1.56, 0.085], HAT, 0, 0]);
  return list;
}

function shape(THREE) {
  const position = [], normal = [], part = [], swing = [];
  for (const [g, [x, y, z], kind, joint, dir] of parts(THREE)) {
    const flat = g.index ? g.toNonIndexed() : g, p = flat.attributes.position.array, n = flat.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) { position.push(p[i] + x, p[i + 1] + y, p[i + 2] + z); normal.push(n[i], n[i + 1], n[i + 2]); part.push(kind); swing.push(joint, dir); }
    g.dispose(); flat.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['aPart', part, 1], ['aSwing', swing, 2]]) out.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  return out;
}

/** The places in the shader of the kernel's material (client/kernel/engine-material.js) where the steps and the colours go in. The test looks whether they are still there. */
export const SEAMS = ['vec3 transformed = position, objectNormal = normal;', 'vTint.rgb *= instanceColor;'];
const HEAD = /* glsl */`
attribute float aPart;
attribute vec2 aSwing;
attribute vec2 aStep;
attribute vec3 aSkin, aLegs, aHat;
`;
const STEP = /* glsl */`
  if (aStep.y > 0.0) {
    if (aSwing.x > 0.0) {
      float a = sin(aStep.x) * aStep.y * aSwing.y, c = cos(a), s = sin(a), up = transformed.y - aSwing.x;
      transformed.yz = vec2(aSwing.x + up * c - transformed.z * s, up * s + transformed.z * c);
      objectNormal.yz = vec2(objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c);
    }
    transformed.y += (abs(cos(aStep.x)) - 1.0) * aStep.y * 0.07;
  }
`;
const TINT = `vTint.rgb *= aPart < 0.5 ? aSkin : aPart < 1.5 ? instanceColor : aPart < 2.5 ? aLegs : aPart < 3.5 ? aHat : vec3(${FIXED.map(v => v.toFixed(3))});`;

export function createFar(app, most) {
  const { THREE } = app.engine, matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const geometry = shape(THREE), material = app.engine.material({ color: '#ffffff', rough: 0.85, name: 'folk-far' }), more = {};
  for (const [name, n] of [['aSkin', 3], ['aLegs', 3], ['aHat', 3], ['aStep', 2]]) {
    more[name] = new THREE.InstancedBufferAttribute(new Float32Array(most * n), n);
    geometry.setAttribute(name, more[name]);
  }
  more.aStep.setUsage(THREE.DynamicDrawUsage);
  if (SEAMS.every(s => material.vertexShader.includes(s))) material.vertexShader = HEAD + material.vertexShader.replace(SEAMS[0], () => SEAMS[0] + STEP).replace(SEAMS[1], () => TINT);
  else app.log.warn('The material of the kernel has changed: people far away have one colour and do not step');
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.name = 'folk far away';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color('#ffffff'));
  mesh.count = 0; mesh.visible = false;
  mesh.frustumCulled = false;                 // they are all over the city
  mesh.castShadow = false;

  /** The four colours of a look, worked out once. */
  function colours(recipe) {
    const r = recipe ?? {}, has = part => part && part.style !== 'none' && part.color, coat = has(r.outer) && r.outer.style !== 'scarf' ? r.outer : r.bottom?.style === 'dungarees' ? r.bottom : r.top;
    const of = (color, other) => new THREE.Color(color ?? other);
    return { skin: of(r.skin, '#dba476'), coat: of(coat?.color, '#8d8799'), legs: of(r.bottom?.color, '#2a2838'), hat: of(has(r.hat) ? r.hat.color : r.hair?.color, '#2b1d18'), tall: r.height ?? 1, wide: { slim: 0.92, round: 1.2, strong: 1.12, curvy: 1.04 }[r.build] ?? 1 };
  }

  return {
    mesh, colours,
    /** Gives place n to somebody. */
    dress(n, look) {
      look.skin.toArray(more.aSkin.array, n * 3); look.legs.toArray(more.aLegs.array, n * 3); look.hat.toArray(more.aHat.array, n * 3);
      mesh.setColorAt(n, look.coat);
      more.aSkin.needsUpdate = more.aLegs.needsUpdate = more.aHat.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
    /** Puts them where they are; walked: metres of their way so far, speed 0 when they stand. */
    place(n, pose, yaw, look, walked, speed) {
      turn.setFromAxisAngle(up, yaw);
      size.set(look.tall * look.wide, look.tall, look.tall * look.wide);
      mesh.setMatrixAt(n, matrix.compose(at.set(pose.x, pose.y, pose.z), turn, size));
      const { array } = more.aStep;
      array[n * 2] = walked * STRIDE / look.tall; array[n * 2 + 1] = speed > 0 ? Math.min(0.85, 0.32 + speed * 0.15) : 0;
      mesh.instanceMatrix.needsUpdate = more.aStep.needsUpdate = true;
    },
    count(n) { mesh.count = n; mesh.visible = n > 0; },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}
