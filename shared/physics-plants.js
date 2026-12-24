// Blocks one walks through, above all plants. A ray passes them, as a body does; only whoever wants to pick one asks for them.
// Everybody else takes raycast from shared/physics.js.

// The part of its cell a plant fills for the eye: beside and above it one points at what is behind it.
const LOW = 0.14, HIGH = 0.86, TOP = 0.82;
const FUZZ = 1e-9;

/** Metres along a ray of unit direction to the plant in cell x, y, z, or -1. */
function meets(o, d, x, y, z) {
  let near = 0, far = Infinity;
  for (let i = 0; i < 3; i++) {
    const p = o[i] - (i === 0 ? x : i === 1 ? y : z), v = d[i], lo = i === 1 ? 0 : LOW, hi = i === 1 ? TOP : HIGH;
    if (Math.abs(v) < 1e-12) { if (p < lo || p > hi) return -1; continue; }
    const a = (v > 0 ? lo - p : hi - p) / v, b = (v > 0 ? hi - p : lo - p) / v;
    if (a > near) near = a;
    if (b < far) far = b;
  }
  return near > far ? -1 : near;
}

/** The first plant on a ray of unit direction that is nearer than max, or null. What cannot be seen, like the light of a lamp, is no plant. */
function plantOn(voxels, o, d, max) {
  const { solid, liquid, defs } = voxels.info, at = [0, 0, 0], step = [0, 0, 0], next = [0, 0, 0], each = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    at[i] = Math.floor(o[i]);
    step[i] = d[i] > 0 ? 1 : -1;
    each[i] = d[i] === 0 ? Infinity : Math.abs(1 / d[i]);
    next[i] = d[i] === 0 ? Infinity : (at[i] + (d[i] > 0 ? 1 : 0) - o[i]) / d[i];
  }
  for (let t = 0; t < max;) {
    const cell = voxels.get(at[0], at[1], at[2]), num = cell & 1023;
    if (num !== 0 && solid[num] === 0 && liquid[num] === 0 && defs[num]?.opacity !== 0) {
      const far = meets(o, d, at[0], at[1], at[2]);
      if (far >= 0 && far < max - FUZZ) return { x: at[0], y: at[1], z: at[2], nx: 0, ny: 1, nz: 0, cell, t: far };
    }
    const i = next[0] <= next[1] && next[0] <= next[2] ? 0 : next[1] <= next[2] ? 1 : 2;
    t = next[i]; next[i] += each[i]; at[i] += step[i];
  }
  return null;
}

/**
 * voxels.raycast with one more option. plants: the ray also stops at blocks one walks through; the normal of such a hit points up, for a plant has
 * no faces. Without it everything is as before.
 */
export function raycast(voxels, o, d, max, opts) {
  const wall = voxels.raycast(o, d, max, opts);
  if (opts?.plants !== true) return wall;
  const len = Math.hypot(d[0], d[1], d[2]);
  if (!(len > 0) || !Number.isFinite(o[0] + o[1] + o[2] + len + max)) return wall;
  return plantOn(voxels, o, [d[0] / len, d[1] / len, d[2] / len], wall ? wall.t : max) ?? wall;
}
