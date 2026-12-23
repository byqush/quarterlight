// The skeleton: twenty bones, forward kinematics into one flat palette for the shader, and two-bone reach for hands and feet.
// Angles are radians. For a hanging limb: x swings it forward, z lifts it outward on the right side (negative on the left), y twists it.

export const B = {
  hips: 0, chest: 1, head: 2, armR: 3, foreR: 4, handR: 5, armL: 6, foreL: 7, handL: 8, legR: 9, shinR: 10, footR: 11, legL: 12, shinL: 13, footL: 14,
  cape: 15, hem: 16, hair: 17, tail: 18, tip: 19,
};
export const BONES = 20;
const PARENT = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13, 1, 15, 2, 0, 18];
const isLimb = b => b >= B.armR && b <= B.footL;

// A pose is one flat array: three angles per bone, then the values below.
export const DX = 60, DY = 61, DZ = 62;                                   // offset of the hips
export const SMILE = 63, OPEN = 64, BROW = 65, SHUT = 66;                 // face: extra smile, open mouth, raised brows, closed eyes
export const POSE = 67;

/** Joint positions in the bind pose for one body build. */
export function skeleton({ shoulder = 0.196, hip = 0.087 } = {}) {
  const pivots = new Float32Array(BONES * 3);
  const put = (b, x, y, z = 0) => { pivots[b * 3] = x; pivots[b * 3 + 1] = y; pivots[b * 3 + 2] = z; };
  put(B.hips, 0, 0.86); put(B.chest, 0, 0.95); put(B.head, 0, 1.345);
  for (const [s, arm, fore, hand, leg, shin, foot] of [[1, B.armR, B.foreR, B.handR, B.legR, B.shinR, B.footR], [-1, B.armL, B.foreL, B.handL, B.legL, B.shinL, B.footL]]) {
    put(arm, s * shoulder, 1.232); put(fore, s * shoulder, 1.0); put(hand, s * shoulder, 0.785);
    put(leg, s * hip, 0.8); put(shin, s * hip, 0.44); put(foot, s * hip, 0.085);
  }
  put(B.cape, 0, 1.25, 0.1); put(B.hem, 0, 0.8, 0.17); put(B.hair, 0, 1.6, 0.17); put(B.tail, 0, 0.88, 0.1); put(B.tip, 0, 0.78, 0.4);
  return pivots;
}
export const LEG = [0.36, 0.355], ARM = [0.232, 0.215], HIP_Y = 0.8, ANKLE = 0.085;

/** Pose angles to one quaternion per bone, so that any two poses blend without surprises. */
export function toQuats(pose, out) {
  for (let b = 0; b < BONES; b++) {
    const x = pose[b * 3] / 2, y = pose[b * 3 + 1] / 2, z = pose[b * 3 + 2] / 2, o = b * 4;
    const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
    if (isLimb(b)) {                                                       // X Z Y: twist, lift outward, swing forward
      out[o] = sx * cy * cz - cx * sy * sz; out[o + 1] = cx * sy * cz - sx * cy * sz;
      out[o + 2] = cx * cy * sz + sx * sy * cz; out[o + 3] = cx * cy * cz + sx * sy * sz;
    } else {                                                               // Y X Z: roll, nod, turn
      out[o] = sx * cy * cz + cx * sy * sz; out[o + 1] = cx * sy * cz - sx * cy * sz;
      out[o + 2] = cx * cy * sz - sx * sy * cz; out[o + 3] = cx * cy * cz + sx * sy * sz;
    }
  }
  return out;
}

// ── turns as matrices, row by row, for poses that must know where a hand is in the room ──
/** Pose angles of a trunk bone (hips, chest, head) as a matrix, order Y X Z. */
export function trunkTurn(x, y, z, o) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  o[0] = cy * cz + sy * sx * sz; o[1] = sy * sx * cz - cy * sz; o[2] = sy * cx;
  o[3] = cx * sz; o[4] = cx * cz; o[5] = -sx;
  o[6] = cy * sx * sz - sy * cz; o[7] = sy * sz + cy * sx * cz; o[8] = cy * cx;
  return o;
}
/** Pose angles of a limb bone as a matrix, order X Z Y. */
export function limbTurn(x, y, z, o) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  o[0] = cz * cy; o[1] = -sz; o[2] = cz * sy;
  o[3] = cx * sz * cy + sx * sy; o[4] = cx * cz; o[5] = cx * sz * sy - sx * cy;
  o[6] = sx * sz * cy - cx * sy; o[7] = sx * cz; o[8] = sx * sz * sy + cx * cy;
  return o;
}
/** The other way round: writes the pose angles of a limb bone that is to be turned like the matrix. */
export function limbAngles(pose, bone, m) {
  pose[bone * 3] = Math.atan2(m[7], m[4]);
  pose[bone * 3 + 1] = Math.atan2(m[2], m[0]);
  pose[bone * 3 + 2] = Math.asin(m[1] < -1 ? 1 : m[1] > 1 ? -1 : -m[1]);
}
/** a times b. */
export function times(a, b, o) {
  for (let r = 0; r < 9; r += 3) for (let c = 0; c < 3; c++) o[r + c] = a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6];
  return o;
}
/** The inverse of a, times b. */
export function under(a, b, o) {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r] * b[c] + a[r + 3] * b[c + 3] + a[r + 6] * b[c + 6];
  return o;
}

/** One loose bone (cloak, hair, tail) by its angles, order Y X Z. */
export function putQuat(out, b, ax, ay, az) {
  const o = b * 4, cx = Math.cos(ax / 2), sx = Math.sin(ax / 2), cy = Math.cos(ay / 2), sy = Math.sin(ay / 2), cz = Math.cos(az / 2), sz = Math.sin(az / 2);
  out[o] = sx * cy * cz + cx * sy * sz; out[o + 1] = cx * sy * cz - sx * cy * sz;
  out[o + 2] = cx * cy * sz - sx * sy * cz; out[o + 3] = cx * cy * cz + sx * sy * sz;
}

/** a towards b by t for one bone. */
export function blendQuat(a, b, bone, t, out) {
  const o = bone * 4, dot = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3], k = dot < 0 ? -t : t, i = 1 - t;
  const x = a[o] * i + b[o] * k, y = a[o + 1] * i + b[o + 1] * k, z = a[o + 2] * i + b[o + 2] * k, w = a[o + 3] * i + b[o + 3] * k;
  const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
  out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = w * l;
}

/** Scratch space for one rig: world rotation (9) and joint position (3) per bone. */
export const makeRig = pivots => ({ pivots, rot: new Float32Array(BONES * 9), at: new Float32Array(BONES * 3), palette: new Float32Array(BONES * 12) });

/** Bone quaternions to the palette: three rows of a 3x4 matrix per bone, straight from bind pose to posed. */
export function solve(rig, quats, dx, dy, dz, yaw, scale) {
  const { pivots, rot, at, palette } = rig, sy = Math.sin(yaw), cy = Math.cos(yaw);
  for (let b = 0; b < BONES; b++) {
    const q = b * 4, r = b * 9, p = b * 3, m = b * 12;
    const x = quats[q], y = quats[q + 1], z = quats[q + 2], w = quats[q + 3];
    const l0 = 1 - 2 * (y * y + z * z), l1 = 2 * (x * y - w * z), l2 = 2 * (x * z + w * y);
    const l3 = 2 * (x * y + w * z), l4 = 1 - 2 * (x * x + z * z), l5 = 2 * (y * z - w * x);
    const l6 = 2 * (x * z - w * y), l7 = 2 * (y * z + w * x), l8 = 1 - 2 * (x * x + y * y);
    let p0, p1, p2, p3, p4, p5, p6, p7, p8;
    if (b === 0) {
      p0 = cy * scale; p1 = 0; p2 = sy * scale; p3 = 0; p4 = scale; p5 = 0; p6 = -sy * scale; p7 = 0; p8 = cy * scale;
      at[0] = p0 * dx + p2 * dz; at[1] = scale * (pivots[1] + dy); at[2] = p6 * dx + p8 * dz;
    } else {
      const parent = PARENT[b], R = parent * 9, P = parent * 3;
      p0 = rot[R]; p1 = rot[R + 1]; p2 = rot[R + 2]; p3 = rot[R + 3]; p4 = rot[R + 4]; p5 = rot[R + 5]; p6 = rot[R + 6]; p7 = rot[R + 7]; p8 = rot[R + 8];
      const ox = pivots[p] - pivots[P], oy = pivots[p + 1] - pivots[P + 1], oz = pivots[p + 2] - pivots[P + 2];
      at[p] = at[P] + p0 * ox + p1 * oy + p2 * oz; at[p + 1] = at[P + 1] + p3 * ox + p4 * oy + p5 * oz; at[p + 2] = at[P + 2] + p6 * ox + p7 * oy + p8 * oz;
    }
    const r0 = rot[r] = p0 * l0 + p1 * l3 + p2 * l6, r1 = rot[r + 1] = p0 * l1 + p1 * l4 + p2 * l7, r2 = rot[r + 2] = p0 * l2 + p1 * l5 + p2 * l8;
    const r3 = rot[r + 3] = p3 * l0 + p4 * l3 + p5 * l6, r4 = rot[r + 4] = p3 * l1 + p4 * l4 + p5 * l7, r5 = rot[r + 5] = p3 * l2 + p4 * l5 + p5 * l8;
    const r6 = rot[r + 6] = p6 * l0 + p7 * l3 + p8 * l6, r7 = rot[r + 7] = p6 * l1 + p7 * l4 + p8 * l7, r8 = rot[r + 8] = p6 * l2 + p7 * l5 + p8 * l8;
    const vx = pivots[p], vy = pivots[p + 1], vz = pivots[p + 2];
    palette[m] = r0; palette[m + 1] = r1; palette[m + 2] = r2; palette[m + 3] = at[p] - (r0 * vx + r1 * vy + r2 * vz);
    palette[m + 4] = r3; palette[m + 5] = r4; palette[m + 6] = r5; palette[m + 7] = at[p + 1] - (r3 * vx + r4 * vy + r5 * vz);
    palette[m + 8] = r6; palette[m + 9] = r7; palette[m + 10] = r8; palette[m + 11] = at[p + 2] - (r6 * vx + r7 * vy + r8 * vz);
  }
  return rig;
}

/** A point given in the bind pose, where it is now. */
export function carry(rig, bone, x, y, z, out) {
  const m = rig.palette, o = bone * 12;
  out[0] = m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3];
  out[1] = m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7];
  out[2] = m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11];
  return out;
}

/**
 * Bends a two-bone limb so that its end reaches (x, y, z), measured from its root joint in the parent's frame.
 * (px, py, pz) says where the elbow or knee should point. sign 1: elbow (bends forward), -1: knee (bends backward).
 */
export function reach(pose, bone, lengths, sign, x, y, z, px, py, pz) {
  const a = lengths[0], b = lengths[1], far = (a + b) * 0.998, near = Math.abs(a - b) + 0.02;
  let d = Math.sqrt(x * x + y * y + z * z) || 1e-4;
  const fx = x / d, fy = y / d, fz = z / d;
  d = d > far ? far : d < near ? near : d;
  const bend = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  // limb frame: e1 along root to end, e3 towards the elbow, e2 the hinge
  const c1 = (-a - b * Math.cos(bend)) / d, s1 = -b * Math.sin(bend) * sign / d;
  let k = px * fx + py * fy + pz * fz, gx = px - k * fx, gy = py - k * fy, gz = pz - k * fz;
  let l = Math.sqrt(gx * gx + gy * gy + gz * gz);
  if (l < 1e-3) { k = fz; gx = -k * fx; gy = -k * fy; gz = 1 - k * fz; l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; }
  gx = gx / l * sign; gy = gy / l * sign; gz = gz / l * sign;
  const hx = gy * fz - gz * fy, hy = gz * fx - gx * fz, hz = gx * fy - gy * fx;
  // rotation = [f, h, g] * transpose([e1, e2, e3]) with e1 = (0, c1, s1), e2 = (1, 0, 0), e3 = (0, s1, -c1)
  const r01 = fx * c1 + gx * s1, r11 = fy * c1 + gy * s1, r21 = fz * c1 + gz * s1, r00 = hx, r02 = fx * s1 - gx * c1;
  pose[bone * 3] = Math.atan2(r21, r11);
  pose[bone * 3 + 1] = Math.atan2(r02, r00);
  pose[bone * 3 + 2] = Math.asin(r01 < -1 ? 1 : r01 > 1 ? -1 : -r01);
  pose[bone * 3 + 3] = bend * sign; pose[bone * 3 + 4] = 0; pose[bone * 3 + 5] = 0;
}
