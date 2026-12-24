// What lies on top of every column of the world: the height at which rain lands, and the highest open water. Frozen by L02.
// Kept up to date by itself, a little per frame: when chunks arrive, when somebody builds. Known to the CPU and, as one small texture, to shaders.
//
//   columns.roof(x, z)       height in metres where something falling from the sky lands (blocks and water). 0 when the column is empty, -1 outside the world
//   columns.water(x, z)      height in metres of the highest water surface with air above it, -1 when there is none
//   columns.kind(x, z)       block number of that liquid, 0 when there is none
//   columns.uniforms         { uColumns, uColumnsSize } for a ShaderMaterial
//   columns.GLSL             declares them and  vec2 atmosColumn(vec2 xz)  -> x: where rain lands, y: water surface, both in metres, -1 for none
//   columns.on(fn)           fn(x0, z0, x1, z1) in cells (x1 and z1 excluded) whenever a piece of 32 x 32 columns has changed; returns Off
//   columns.each(fn)         calls fn(x0, z0, x1, z1) at once for every piece that is known already
import { CHUNK, ORDER } from '../../../shared/constants.js';

const SPEND_MS = 0.7;                 // per frame, while there is something to look at
const LOOKS = 24;                     // pieces per frame that are asked whether anything has changed
const SURFACE = 0.875;                // height of a liquid inside its topmost cell, as in shared/physics.js
const UPLOAD_MS = 120;

export const GLSL = /* glsl */`
uniform sampler2D uColumns;
uniform vec2 uColumnsSize;
vec2 atmosColumn(vec2 xz) {
  if (any(lessThan(xz, vec2(0.0))) || any(greaterThanEqual(xz, uColumnsSize))) return vec2(-1.0);
  vec2 c = floor(texture2D(uColumns, (floor(xz) + 0.5) / uColumnsSize).rg * 255.0 + 0.5);
  float surface = c.y > 0.5 ? c.y - ${(1 - SURFACE).toFixed(3)} : -1.0;
  return vec2(c.y > 0.5 && c.y >= c.x ? surface : c.x, surface);
}
`;

/**
 * Reads the 32 x 32 columns above one chunk position. pairs holds two bytes per column of the world: top of the highest solid or liquid cell,
 * top of the highest liquid cell with something open above it. kinds holds the number of that liquid. True when anything is different now.
 */
export function readPiece(world, cx, cz, pairs, kinds) {
  const { solid, liquid } = world.info, wide = world.size[0], open = new Uint8Array(CHUNK * CHUNK).fill(1), tops = new Uint8Array(CHUNK * CHUNK), waters = new Uint8Array(CHUNK * CHUNK), found = new Uint16Array(CHUNK * CHUNK);
  for (let cy = world.chunks[1] - 1; cy >= 0; cy--) {
    const cells = world.getChunk(cx, cy, cz);
    if (cells === null) { open.fill(1); continue; }
    for (let y = CHUNK - 1; y >= 0; y--) {
      const layer = y << 10, height = cy * CHUNK + y + 1;
      for (let k = 0; k < CHUNK * CHUNK; k++) {
        const n = cells[layer | k] & 1023;
        if (n === 0) { open[k] = 1; continue; }
        const wet = liquid[n] === 1, hard = solid[n] === 1;
        if ((wet || hard) && tops[k] === 0) tops[k] = height;
        if (wet && open[k] === 1 && waters[k] === 0) { waters[k] = height; found[k] = n; }
        open[k] = wet || hard ? 0 : 1;
      }
    }
  }
  let changed = false;
  for (let z = 0, k = 0; z < CHUNK; z++) {
    for (let x = 0; x < CHUNK; x++, k++) {
      const i = cx * CHUNK + x + (cz * CHUNK + z) * wide;
      if (pairs[i * 2] === tops[k] && pairs[i * 2 + 1] === waters[k] && kinds[i] === found[k]) continue;
      pairs[i * 2] = tops[k]; pairs[i * 2 + 1] = waters[k]; kinds[i] = found[k];
      changed = true;
    }
  }
  return changed;
}

export function createColumns(app) {
  const { engine, voxels } = app, { THREE } = engine, listeners = new Set();
  const blank = () => { const t = new THREE.DataTexture(new Uint8Array(2), 1, 1, THREE.RGFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const uniforms = { uColumns: { value: blank() }, uColumnsSize: { value: new THREE.Vector2(0, 0) } };
  let world = null, pairs = null, kinds = null, signs = null, known = null, wide = 0, deep = 0, cursor = 0, fresh = false, sent = 0;
  const waiting = [];

  function forget() {
    world = pairs = kinds = signs = known = null;
    waiting.length = 0;
    wide = deep = 0;
    uniforms.uColumns.value.dispose();
    uniforms.uColumns.value = blank();
    uniforms.uColumnsSize.value.set(0, 0);
  }
  function enter(next) {
    forget();
    world = next;
    [wide, , deep] = world.size;
    pairs = new Uint8Array(wide * deep * 2);
    kinds = new Uint16Array(wide * deep);
    signs = new Float64Array(world.chunks[0] * world.chunks[2]).fill(-1);
    known = new Uint8Array(signs.length);
    uniforms.uColumns.value.dispose();
    const t = uniforms.uColumns.value = new THREE.DataTexture(pairs, wide, deep, THREE.RGFormat, THREE.UnsignedByteType);
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    uniforms.uColumnsSize.value.set(wide, deep);
  }

  /** Changes with every change of any chunk above this position. */
  function signOf(i) {
    const cx = i % world.chunks[0], cz = (i - cx) / world.chunks[0];
    let sum = 0;
    for (let cy = 0; cy < world.chunks[1]; cy++) { const c = world.chunkIndex(cx, cy, cz); sum = sum * 31 % 1e12 + world.versions[c] * 7 + world.filled[c]; }
    return sum;
  }
  function nearest() {
    const { x, z } = engine.camera.position, many = world.chunks[0];
    let best = 0, least = Infinity;
    for (let k = 0; k < waiting.length; k++) {
      const i = waiting[k], dx = (i % many + 0.5) * CHUNK - x, dz = (Math.floor(i / many) + 0.5) * CHUNK - z, d = dx * dx + dz * dz;
      if (d < least) { least = d; best = k; }
    }
    const i = waiting[best];
    waiting[best] = waiting[waiting.length - 1];
    waiting.pop();
    return i;
  }

  engine.onUpdate(() => {
    const now = voxels.world;
    if (now !== world) { if (now) enter(now); else forget(); }
    if (!world) return;
    for (let n = Math.min(LOOKS, signs.length); n > 0; n--) {
      cursor = (cursor + 1) % signs.length;
      if (signOf(cursor) !== signs[cursor] && !waiting.includes(cursor)) waiting.push(cursor);
    }
    const t0 = performance.now();
    while (waiting.length && performance.now() - t0 < SPEND_MS) {
      const i = nearest(), cx = i % world.chunks[0], cz = (i - cx) / world.chunks[0], first = known[i] === 0;
      signs[i] = signOf(i);
      known[i] = 1;
      if (!readPiece(world, cx, cz, pairs, kinds) && !first) continue;
      fresh = true;
      for (const fn of listeners) fn(cx * CHUNK, cz * CHUNK, (cx + 1) * CHUNK, (cz + 1) * CHUNK);
    }
    if (fresh && t0 - sent > UPLOAD_MS) { fresh = false; sent = t0; uniforms.uColumns.value.needsUpdate = true; }
  }, ORDER.CAMERA + 60);

  const at = (x, z) => { x = Math.floor(x); z = Math.floor(z); return x < 0 || z < 0 || x >= wide || z >= deep ? -1 : x + z * wide; };
  const water = i => (pairs[i * 2 + 1] ? pairs[i * 2 + 1] - 1 + SURFACE : -1);

  return {
    uniforms, GLSL,
    roof(x, z) { const i = at(x, z); return i < 0 ? -1 : pairs[i * 2 + 1] && pairs[i * 2 + 1] >= pairs[i * 2] ? water(i) : pairs[i * 2]; },
    water(x, z) { const i = at(x, z); return i < 0 ? -1 : water(i); },
    kind(x, z) { const i = at(x, z); return i < 0 ? 0 : kinds[i]; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    each(fn) {
      if (!world) return;
      for (let i = 0; i < known.length; i++) if (known[i]) { const cx = i % world.chunks[0], cz = (i - cx) / world.chunks[0]; fn(cx * CHUNK, cz * CHUNK, (cx + 1) * CHUNK, (cz + 1) * CHUNK); }
    },
  };
}
