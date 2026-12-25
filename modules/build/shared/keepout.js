// The room that a thing with a front needs for itself: its own box as it is turned, and a few steps before it. No screen and no world here.
const FRONT = 1.5;                     // metres in front of it that stay free: whoever uses it stands there
const SKIN = 0.05;                     // touching is not standing in the way

/** Does the ground plan of a thing, with the steps in front of it, meet a rectangle along the axes? p: { x, z, yaw, scale }, its front looks along +z before it is turned. */
function meets(p, [w, , d], x0, z0, x1, z1) {
  const k = p.scale || 1, c = Math.cos(p.yaw ?? 0), s = Math.sin(p.yaw ?? 0), a = w * k / 2 - SKIN, b = (d * k + FRONT) / 2 - SKIN;
  const mx = p.x + s * FRONT / 2, mz = p.z + c * FRONT / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2, dx = (x0 + x1) / 2 - mx, dz = (z0 + z1) / 2 - mz;
  const ac = Math.abs(c), as = Math.abs(s);
  if (Math.abs(dx) >= rx + a * ac + b * as || Math.abs(dz) >= rz + a * as + b * ac) return false;
  return Math.abs(dx * c - dz * s) < a + rx * ac + rz * as && Math.abs(dx * s + dz * c) < b + rx * as + rz * ac;
}
const tall = (p, size, y0, y1) => y0 < p.y + size[1] * (p.scale || 1) - SKIN && y1 > p.y + SKIN;

/** The same for a whole box: lowest corner and size in cells. */
export const blocksBox = (p, size, at, [w, h, d]) => tall(p, size, at[1], at[1] + h) && meets(p, size, at[0], at[2], at[0] + w, at[2] + d);

/** And for the blocks of a clip alone: a gate may stand around it. Only the cells near the thing are looked at, so a large clip costs no more than a small one. */
export function blockedCells(p, size, at, clip) {
  const [w, h, d] = clip.size, k = p.scale || 1, r = Math.hypot(size[0], size[2] + FRONT * 2) * k / 2 + 1;
  if (!blocksBox(p, size, at, clip.size)) return false;
  const from = (v, i) => Math.max(0, Math.floor(v - r) - at[i]), to = (v, i, n) => Math.min(n - 1, Math.ceil(v + r) - at[i]);
  for (let y = Math.max(0, Math.floor(p.y) - at[1]); y < h && tall(p, size, at[1] + y, at[1] + y + 1); y++) for (let z = from(p.z, 2); z <= to(p.z, 2, d); z++) for (let x = from(p.x, 0); x <= to(p.x, 0, w); x++) {
    if (clip.cells[x + w * (z + d * y)] && meets(p, size, at[0] + x, at[2] + z, at[0] + x + 1, at[2] + z + 1)) return true;
  }
  return false;
}
