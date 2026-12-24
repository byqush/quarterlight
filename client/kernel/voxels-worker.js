// One worker of the pool. It keeps a full copy of the world, fed by the same chunks and edits as the page, and answers three kinds of jobs:
// a chunk (mesh and light), a box of light after an edit, and painting a surface pattern. Messages arrive in order, so a job always
// sees every edit that was sent before it.
import { VoxelWorld } from '../../shared/voxel.js';
import { SkyMap, lightBox } from './voxels-light.js';
import { PADDED, meshChunk, padChunk } from './voxels-mesh.js';
import { paintLayer } from './voxels-patterns.js';
import { meshFar } from './voxels-lod.js';

let info = null, table = null, world = null, sky = null;
const lamps = new Map(), padded = new Uint16Array(PADDED);

const buffersOf = (mesh, light) => {
  const list = [];
  for (const part of mesh ? [mesh.solid, mesh.clear] : []) if (part) list.push(part.pos.buffer, part.dat.buffer);
  if (light) list.push(light.rgb.buffer, light.sd.buffer);
  return list;
};

const HANDLERS = {
  info(m) { ({ info, table } = m); },
  enter({ chunks }) { world = new VoxelWorld(chunks, info); sky = new SkyMap(world); lamps.clear(); },
  leave() { world = sky = null; lamps.clear(); },
  chunks({ list }) {
    if (world) for (const { cx, cy, cz, pairs } of list) { world.setRuns(cx, cy, cz, pairs); sky.chunk(cx, cy, cz); }
  },
  edits({ cells }) {
    for (let i = 0; i < cells.length; i += 4) { world.set(cells[i], cells[i + 1], cells[i + 2], cells[i + 3]); sky.cell(cells[i], cells[i + 1], cells[i + 2]); }
  },
  lamps({ list }) { for (const l of list) if (l.r === undefined) lamps.delete(l.id); else lamps.set(l.id, l); },
  build({ id, cx, cy, cz, mesh, light }) {
    const start = performance.now();
    let built = null, lit = null;
    if (mesh) built = padChunk(world, cx, cy, cz, padded) ? meshChunk(padded, table) : { solid: null, clear: null };
    const middle = performance.now();
    if (light) lit = lightBox(world, sky, lamps, cx * 32, cy * 32, cz * 32, cx * 32 + 32, cy * 32 + 32, cz * 32 + 32);
    postMessage({ id, mesh: built, light: lit, meshMs: middle - start, lightMs: performance.now() - middle }, buffersOf(built, lit));
  },
  relight({ id, box }) {
    const start = performance.now(), lit = lightBox(world, sky, lamps, ...box);
    postMessage({ id, light: lit, meshMs: 0, lightMs: performance.now() - start }, buffersOf(null, lit));
  },
  far({ id, cx, cy, cz }) {
    const start = performance.now(), mesh = meshFar(world, table, cx, cy, cz);
    postMessage({ id, mesh, ms: performance.now() - start }, mesh ? [mesh.pos.buffer, mesh.dat.buffer] : []);
  },
  paint({ id, layer }) {
    const bytes = paintLayer(layer);
    postMessage({ id, bytes }, [bytes.buffer]);
  },
};

onmessage = ({ data }) => {
  try { HANDLERS[data.t](data); } catch (err) { postMessage({ id: data.id ?? 0, error: `${data.t}: ${err?.stack ?? err}` }); }
};
