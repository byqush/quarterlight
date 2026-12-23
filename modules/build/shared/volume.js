// Shapes made of cells. Every function returns the flat list [x, y, z, cell, ...] that voxels.edit and voxels.ghost take, lowest layer first.
// A box is { min: [x, y, z], max: [x, y, z] }, both corners included.

export const boxOf = (a, b) => ({
  min: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
  max: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
});
export const sizeOf = box => [box.max[0] - box.min[0] + 1, box.max[1] - box.min[1] + 1, box.max[2] - box.min[2] + 1];
export const volumeOf = box => { const [w, h, d] = sizeOf(box); return w * h * d; };
export const inBox = (box, x, y, z) => x >= box.min[0] && y >= box.min[1] && z >= box.min[2] && x <= box.max[0] && y <= box.max[1] && z <= box.max[2];
export const moveBox = (box, dx, dy, dz) => ({ min: [box.min[0] + dx, box.min[1] + dy, box.min[2] + dz], max: [box.max[0] + dx, box.max[1] + dy, box.max[2] + dz] });

/** The part of a box inside a world of the given size, or null when nothing is left. */
export function clipBox(box, size) {
  const min = box.min.map(v => Math.max(0, v)), max = box.max.map((v, i) => Math.min(size[i] - 1, v));
  return min.every((v, i) => v <= max[i]) ? { min, max } : null;
}

/** hollow: only the six walls. frame: only the twelve edges. */
export function boxCells(box, cell, { hollow = false, frame = false } = {}) {
  const [x0, y0, z0] = box.min, [x1, y1, z1] = box.max, out = [];
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (hollow || frame) {
      const walls = (x === x0 || x === x1) + (y === y0 || y === y1) + (z === z0 || z === z1);
      if (walls < (frame ? 2 : 1)) continue;
    }
    out.push(x, y, z, cell);
  }
  return out;
}

/** An ellipsoid that fills its box, so that even and odd sizes are both round. hollow leaves a shell one cell thick. */
export function ballCells(box, cell, { hollow = false } = {}) {
  const s = sizeOf(box), c = box.min.map((v, i) => v + (s[i] - 1) / 2), out = [];
  const within = (x, y, z, less) => {
    let sum = 0;
    for (let i = 0; i < 3; i++) { const r = s[i] / 2 - less; if (r <= 0) return false; const d = ((i === 0 ? x : i === 1 ? y : z) - c[i]) / r; sum += d * d; }
    return sum <= 1.0001;
  };
  for (let y = box.min[1]; y <= box.max[1]; y++) for (let z = box.min[2]; z <= box.max[2]; z++) for (let x = box.min[0]; x <= box.max[0]; x++) {
    if (within(x, y, z, 0) && !(hollow && within(x, y, z, 1))) out.push(x, y, z, cell);
  }
  return out;
}

/** An upright cylinder that fills its box. hollow leaves the wall only: a tower without floor and roof. */
export function tubeCells(box, cell, { hollow = false } = {}) {
  const [w, , d] = sizeOf(box), cx = box.min[0] + (w - 1) / 2, cz = box.min[2] + (d - 1) / 2, out = [];
  const within = (x, z, less) => { const a = w / 2 - less, b = d / 2 - less; return a > 0 && b > 0 && ((x - cx) / a) ** 2 + ((z - cz) / b) ** 2 <= 1.0001; };
  for (let y = box.min[1]; y <= box.max[1]; y++) for (let z = box.min[2]; z <= box.max[2]; z++) for (let x = box.min[0]; x <= box.max[0]; x++) {
    if (within(x, z, 0) && !(hollow && within(x, z, 1))) out.push(x, y, z, cell);
  }
  return out;
}

/** The straight row of cells from a to b, without gaps between faces or edges. */
export function lineCells(a, b, cell) {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2])), out = [];
  for (let i = 0; i <= n; i++) { const k = n ? i / n : 0; out.push(Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k), cell); }
  return out;
}

/** The smallest box around a flat cell list, or null for an empty one. */
export function boundsOf(cells) {
  if (!cells.length) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < cells.length; i += 4) for (let k = 0; k < 3; k++) { const v = cells[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  return { min, max };
}

/** Words for a size: "12 × 4 × 9". */
export const sizeText = box => sizeOf(box).join(' × ');
