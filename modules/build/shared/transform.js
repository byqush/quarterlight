// The arithmetic behind selecting, carrying and mirroring. Nothing here knows about a screen or a server.
// Boxes are { min, max } in cells, both corners included; cell lists are flat [x, y, z, cell, ...]; `world` is anything with get(x, y, z).
import { SHAPE, cellShape } from '../../../shared/cells.js';
import { mirrorCell, turnCell } from './orient.js';
import { mirrorClip, turnClip, wrap } from './clip.js';
import { boxOf, sizeOf, volumeOf } from './volume.js';
import { LIMIT } from './ids.js';

const NUM = 1023;                      // the bits of a cell that say what it is made of; the others say how it is turned
const QUARTER = Math.PI / 2;

// ── boxes that respect the limits ─────────────────────────────────────────

/** Why a selection did not grow any further. */
export const STOP = {
  side: `A selection can be ${LIMIT.side} blocks long at most.`,
  volume: `A selection can hold ${LIMIT.volume.toLocaleString('en-US')} blocks at most.`,
  world: 'The world ends here.',
};

/** The box between two corners. The first corner stays, the second gives way: { box, stop } with stop null or a key of STOP. */
export function fitBox(from, to, size) {
  let stop = null;
  const a = from.map((v, i) => Math.min(size[i] - 1, Math.max(0, v))), b = [0, 0, 0], long = [0, 0, 0], way = [1, 1, 1];
  for (let i = 0; i < 3; i++) {
    const v = Math.min(size[i] - 1, Math.max(0, to[i]));
    if (v !== to[i]) stop ??= 'world';
    way[i] = v < a[i] ? -1 : 1;
    long[i] = Math.abs(v - a[i]) + 1;
    if (long[i] > LIMIT.side) { long[i] = LIMIT.side; stop = 'side'; }
  }
  while (long[0] * long[1] * long[2] > LIMIT.volume) { long[long.indexOf(Math.max(...long))]--; stop = 'volume'; }
  for (let i = 0; i < 3; i++) b[i] = a[i] + way[i] * (long[i] - 1);
  return { box: boxOf(a, b), stop };
}

/** Pulls one face of a box along its axis by a number of cells. side: 1 for the face at max, -1 for the one at min. */
export function stretchBox(box, axis, side, steps, size) {
  const now = sizeOf(box), wish = now[axis] + steps, room = side > 0 ? size[axis] - box.min[axis] : box.max[axis] + 1;
  const most = Math.floor(LIMIT.volume / (volumeOf(box) / now[axis])), long = Math.max(1, Math.min(wish, room, LIMIT.side, most));
  const stop = wish <= long || wish < 1 ? null : long === room ? 'world' : long === LIMIT.side ? 'side' : 'volume', out = { min: [...box.min], max: [...box.max] };
  if (side > 0) out.max[axis] = box.min[axis] + long - 1; else out.min[axis] = box.max[axis] - long + 1;
  return { box: out, stop };
}

/** Is a box completely inside a world of this size? */
export const boxFits = (box, size) => box.min.every(v => v >= 0) && box.max.every((v, i) => v < size[i]);

/** The box that begins at a corner. */
export const boxAt = (at, size) => ({ min: [...at], max: at.map((v, i) => v + size[i] - 1) });

// ── carrying a clip ───────────────────────────────────────────────────────

/** A clip as the stamp shows it: quarter turns first, then the mirror ('', 'x' or 'z'). */
export function shapeClip(clip, turns, mirror) {
  const turned = turnClip(clip, turns);
  return mirror ? mirrorClip(turned, mirror) : turned;
}

/** The turns that make a stamp go round by `step` quarters as seen by the player. Behind a mirror everything turns the other way. */
export const turnsAfter = (turns, mirror, step) => (turns + (mirror ? -step : step)) & 3;

/**
 * Lowest corner of something of this size that is held against a face. at: the free cell in front of the face, normal: the face, lift: cells upwards.
 * It is centred on the crosshair, touches the face, and never leaves the world. Null when it is larger than the world.
 * eye: on floors and under ceilings a building stands behind the crosshair instead, seen from there: see ahead().
 */
export function holdAt(size, at, normal, lift, world, eye = null) {
  if (size.some((v, i) => v > world[i])) return null;
  const away = eye && normal[1] !== 0 && isLarge(size) ? ahead(size, at, eye) : null;
  return size.map((n, i) => {
    const v = away && i !== 1 ? away[i] : normal[i] > 0 || (i === 1 && normal[1] === 0) ? at[i] : normal[i] < 0 ? at[i] - n + 1 : at[i] - (n >> 1);
    return Math.max(0, Math.min(world[i] - n, v + (i === 1 ? lift : 0)));
  });
}
/**
 * The same corner, pushed so many cells away from whoever holds it, or nearer to them when `deep` is below zero: into the wall it hangs at, and over a floor
 * the way somebody looks. It never leaves the world.
 */
export function pushAt(at, size, normal, look, deep, world) {
  const flat = normal[1] !== 0, axis = flat ? (Math.abs(look[0]) > Math.abs(look[2]) ? 0 : 2) : normal[0] ? 0 : 2, sign = flat ? Math.sign(look[axis]) || 1 : -normal[axis];
  return at.map((v, i) => (i === axis ? Math.max(0, Math.min(world[i] - size[i], v + sign * deep)) : v));
}
const SMALL = 4;                         // up to this many metres it hangs around the crosshair
/** How far something large stays from the feet: at arm's length one sees a cottage, but of a lighthouse only a wall around oneself. */
const standOff = ([w, h, d]) => Math.max(2.5, Math.max(w, d) * 0.45, h * 0.22);

/** Would whoever stands here, { x, y, z }, be inside of it or have it right before the nose? */
export const swallows = (at, size, eye, room = 1) => eye.x > at[0] - room && eye.x < at[0] + size[0] + room && eye.z > at[2] - room && eye.z < at[2] + size[2] + room && eye.y < at[1] + size[1] && eye.y + 2 > at[1];
/** Is this so large that it stands behind the crosshair instead of around it? */
export const isLarge = size => Math.max(size[0], size[2]) > SMALL;

/**
 * A house does not hang around the crosshair but behind it: the crosshair rests on its near edge, so whoever puts it down stands in front of it.
 * It slides along that edge as the view turns, without a jump. eye: { x, z, dir }, where somebody stands and the way they look.
 */
function ahead(size, at, { x, z, dir }) {
  const long = Math.hypot(dir[0], dir[2]);
  if (long < 1e-3) return null;                                       // straight down: there is no way ahead
  const dx = dir[0] / long, dz = dir[2] / long, half = Math.min(Math.abs(dx) > 1e-6 ? size[0] / 2 / Math.abs(dx) : Infinity, Math.abs(dz) > 1e-6 ? size[2] / 2 / Math.abs(dz) : Infinity);
  // From the near side of the cell in the crosshair, but never closer to the feet than its size asks for.
  const px = at[0] + 0.5 - dx / 2, pz = at[2] + 0.5 - dz / 2, more = Math.max(0, standOff(size) - ((px - x) * dx + (pz - z) * dz));
  const low = (p, d, n) => Math.ceil(p + d * (more + half) - n / 2 - 0.5 - 1e-6);
  return [low(px, dx, size[0]), 0, low(pz, dz, size[2])];
}

/** Lowest corner after a quarter turn on the spot. Turning on and on never makes the box wander off. */
export function turnedCorner(box) {
  const [w, , d] = sizeOf(box), k = Math.trunc((w - d) / 2);
  return [box.min[0] + k, box.min[1], box.min[2] - k];
}

/** Where a cell of a clip of this size lies after shapeClip(clip, turns, mirror), along x and z: (x, z) -> x + width * z. Its height stays. */
function placeAfter([w, , d], turns, mirror) {
  const go = (x, z) => {
    let a = w, b = d;
    for (let n = turns & 3; n > 0; n--) { [x, z] = [z, a - 1 - x]; [a, b] = [b, a]; }
    return [mirror === 'x' ? a - 1 - x : x, mirror === 'z' ? b - 1 - z : z];
  };
  const [x0, z0] = go(0, 0), [x1, z1] = go(1, 0), [x2, z2] = go(0, 1), width = turns & 1 ? d : w;
  const base = x0 + width * z0, dx = x1 + width * z1 - base, dz = x2 + width * z2 - base;
  return (x, z) => base + dx * x + dz * z;
}

/**
 * The cells that take a clip from its old box to a new corner: what it leaves behind becomes air. Every cell is named once.
 * turns, mirror: how shapeClip made this clip out of the old box.
 * First what arrives, then what is left behind: a page that closes in the middle leaves a double, never a hole. Where the two places overlap, a block is
 * named before the one that takes its old place, or a house lifted by one would lose a floor in between. In a turn on the spot that goes round in a ring
 * of four, whose cells stand side by side in the list and so travel in one message. Taking it back goes the other way round, which is as safe.
 */
export function carryCells(clip, at, old, turns = 0, mirror = '') {
  const [w, h, d] = clip.size, { cells } = clip, out = [], named = new Uint8Array(cells.length), chain = [];
  const place = old && placeAfter(sizeOf(old), turns, mirror);
  /** The place in the clip to which goes what stands now where cell i arrives, or -1 when nothing of the old box stands there. */
  function displaced(i) {
    const x = at[0] + i % w, y = at[1] + Math.floor(i / (w * d)), z = at[2] + Math.floor(i / w) % d;
    if (x < old.min[0] || x > old.max[0] || y < old.min[1] || y > old.max[1] || z < old.min[2] || z > old.max[2]) return -1;
    return place(x - old.min[0], z - old.min[2]) + w * d * (y - old.min[1]);
  }
  for (let i = 0; i < cells.length; i++) {
    for (let k = i; k >= 0 && !named[k] && cells[k]; k = old ? displaced(k) : -1) { named[k] = 1; chain.push(k); }
    while (chain.length) { const k = chain.pop(); out.push(at[0] + k % w, at[1] + Math.floor(k / (w * d)), at[2] + Math.floor(k / w) % d, cells[k]); }
  }
  const covered = (x, y, z) => { const a = x - at[0], b = y - at[1], c = z - at[2]; return a >= 0 && b >= 0 && c >= 0 && a < w && b < h && c < d && cells[a + w * (c + d * b)] !== 0; };
  if (old) for (let y = old.min[1]; y <= old.max[1]; y++) for (let z = old.min[2]; z <= old.max[2]; z++) for (let x = old.min[0]; x <= old.max[0]; x++) if (!covered(x, y, z)) out.push(x, y, z, 0);
  return out;
}

/** Only the cells that differ from what stands there now. */
export function onlyChanges(world, cells) {
  const out = [];
  for (let i = 0; i < cells.length; i += 4) if (world.get(cells[i], cells[i + 1], cells[i + 2]) !== cells[i + 3]) out.push(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]);
  return out;
}

/**
 * As much of a clip, from the bottom up, as a ghost can show: { cells, whole }, cells counted from the lowest corner.
 * When already the lowest layer is too much, only its outline is left.
 */
export function lowerPart(clip, most = LIMIT.ghost) {
  const [w, h, d] = clip.size, cells = [];
  let i = 0;
  for (let y = 0; y < h; y++) {
    const layer = [];
    for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) { const c = clip.cells[i++]; if (c) layer.push(x, y, z, c); }
    if ((cells.length + layer.length) / 4 > most) {
      if (!cells.length) for (let k = 0; k < layer.length; k += 4) if (layer[k] === 0 || layer[k + 2] === 0 || layer[k] === w - 1 || layer[k + 2] === d - 1) cells.push(layer[k], y, layer[k + 2], layer[k + 3]);
      return { cells, whole: false };
    }
    for (const v of layer) cells.push(v);
  }
  return { cells, whole: true };
}

// ── working on what is selected ───────────────────────────────────────────

function sweep(world, { min, max }, fn) {
  const out = [];
  for (let y = min[1]; y <= max[1]; y++) for (let z = min[2]; z <= max[2]; z++) for (let x = min[0]; x <= max[0]; x++) {
    const old = world.get(x, y, z), next = fn(old, x, y, z);
    if (next !== old) out.push(x, y, z, next);
  }
  return out;
}

/**
 * Every cell of the box becomes this cell. Whole cubes that are made of it already are left alone, however they happen to be turned.
 * exact: the direction matters too, as it does for a belt.
 */
export function fillCells(world, box, cell, { exact = false } = {}) {
  const cube = cellShape(cell) === SHAPE.CUBE && !exact;
  return sweep(world, box, old => (cube && (old & NUM) === (cell & NUM) && cellShape(old) === SHAPE.CUBE ? old : cell));
}

/** One kind of block becomes another; shape, direction and all the rest stay as they are. from and to: block numbers. */
export const replaceCells = (world, box, from, to) => sweep(world, box, old => ((old & NUM) === from && from !== 0 ? (old & ~NUM) | (to & NUM) : old));

/** Takes out what nobody sees: cells with a neighbour on all six sides. The outermost layer of the box always stays. */
export function hollowCells(world, box) {
  const { min, max } = box;
  return sweep(world, box, (old, x, y, z) => {
    if (old === 0 || x === min[0] || y === min[1] || z === min[2] || x === max[0] || y === max[1] || z === max[2]) return old;
    return world.get(x - 1, y, z) && world.get(x + 1, y, z) && world.get(x, y - 1, z) && world.get(x, y + 1, z) && world.get(x, y, z - 1) && world.get(x, y, z + 1) ? 0 : old;
  });
}

export const clearCells = (world, box) => sweep(world, box, () => 0);

/** What a box holds: { blocks, main } with main the number of the block that is used most, 0 when it is empty. */
export function census(world, { min, max }) {
  const count = new Uint32Array(1024);
  let blocks = 0, main = 0;
  for (let y = min[1]; y <= max[1]; y++) for (let z = min[2]; z <= max[2]; z++) for (let x = min[0]; x <= max[0]; x++) { const n = world.get(x, y, z) & NUM; if (n) { blocks++; count[n]++; } }
  for (let n = 1; n < 1024; n++) if (count[n] > count[main]) main = n;
  return { blocks, main };
}

// ── symmetry ──────────────────────────────────────────────────────────────
// { kind, a, b }: kind 'x' (left and right along X), 'z', 'xz' (both) or 'turn' (four quarters). a and b are the centre in HALF cells, so a mirror can
// stand between two blocks or run through the middle of one. Four quarters only meet where a and b are both even or both odd.

export const SYMMETRIES = ['x', 'z', 'xz', 'turn'];

/** The centre nearest to a point of the world, in half cells. */
export function snapCentre(kind, x, z, size) {
  const at = (v, most) => Math.min(most * 2, Math.max(0, Math.round(v * 2)));
  let a = at(x, size[0]), b = at(z, size[2]);
  if (kind === 'turn' && (a + b) % 2 !== 0) {
    const da = x * 2 - a, db = z * 2 - b, step = (d, v, most) => ((d >= 0 && v < most) || v === 0 ? 1 : -1);      // the one that was rounded further gives way
    if (Math.abs(da) >= Math.abs(db)) a += step(da, a, size[0] * 2); else b += step(db, b, size[2] * 2);
  }
  return { a, b };
}

/** Does one of the mirrors of this kind run through the middle of a block and not between two? Only an axis that has a mirror counts. */
export const splits = ({ kind, a, b }) => (kind !== 'z' && a % 2 !== 0) || (kind !== 'x' && b % 2 !== 0);

/** (cells) -> cells with their reflections. What was drawn by hand always wins over a reflection, and no cell is named twice. */
export function reflector({ kind, a, b }, size) {
  const [sx, sy, sz] = size, inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz, key = (x, y, z) => x + sx * (z + sz * y);
  const p = (a - b) / 2, q = (a + b) / 2 - 1;
  return cells => {
    const seen = new Set(), out = [];
    for (let i = 0; i < cells.length; i += 4) if (inside(cells[i], cells[i + 1], cells[i + 2])) seen.add(key(cells[i], cells[i + 1], cells[i + 2]));
    const add = (x, y, z, c) => {
      if (!inside(x, y, z)) return;
      const k = key(x, y, z);
      if (!seen.has(k)) { seen.add(k); out.push(x, y, z, c); }
    };
    for (let i = 0; i < cells.length; i += 4) {
      const x = cells[i], y = cells[i + 1], z = cells[i + 2], c = cells[i + 3];
      if (!inside(x, y, z)) continue;
      out.push(x, y, z, c);
      if (kind === 'turn') for (let n = 1, u = x, v = z; n < 4; n++) { [u, v] = [v + p, q - u]; add(u, y, v, turnCell(c, n)); }
      else {
        if (kind !== 'z') add(a - 1 - x, y, z, mirrorCell(c, 'x'));
        if (kind !== 'x') add(x, y, b - 1 - z, mirrorCell(c, 'z'));
        if (kind === 'xz') add(a - 1 - x, y, b - 1 - z, mirrorCell(mirrorCell(c, 'x'), 'z'));
      }
    }
    return out;
  };
}

/** A thing and its reflections. One that stands on the axis is not doubled. */
export function reflectProps({ kind, a, b }, p) {
  const cx = a / 2, cz = b / 2, out = [p];
  const add = (x, z, yaw) => { if (!out.some(q => Math.hypot(q.x - x, q.z - z) < 0.05)) out.push({ ...p, x, z, yaw: wrap(yaw), data: structuredClone(p.data ?? {}) }); };
  if (kind === 'turn') for (let n = 1, x = p.x, z = p.z; n < 4; n++) { [x, z] = [cx + z - cz, cz - x + cx]; add(x, z, p.yaw + n * QUARTER); }
  else {
    if (kind !== 'z') add(a - p.x, p.z, -p.yaw);
    if (kind !== 'x') add(p.x, b - p.z, Math.PI - p.yaw);
    if (kind === 'xz') add(a - p.x, b - p.z, Math.PI + p.yaw);
  }
  return out;
}
