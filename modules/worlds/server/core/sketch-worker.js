// The thread that shrinks worlds. Every step x step x step blocks become one block of the miniature: the topmost one, or a lamp when there is one.
// Answer, gzipped: [u32 length of head][head as JSON, padded with spaces to a multiple of 4][u16 pairs: block number, run ...], order x, then z, then y.
// head: { size: [nx, ny, nz], step, y0 (first layer kept), spawn, floats, trees: [kind,x,y,z,scale ...], lamps: [x,y,z,r,g,b ...], things: [x,y,z,w,h,d,yaw,color ...] }
import { parentPort, workerData } from 'node:worker_threads';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { Registries } from '../../../../shared/registry.js';
import registerBlocks from '../../../../shared/blocks.js';

const ACROSS = 96;                       // blocks of the miniature along the longer side
const FULL = 0.24;                       // share of filled blocks from which the small block exists; a floor one block thick still does at step 4
const TREES = ['plane', 'pine', 'birch', 'cherry'];

const reg = new Registries();
registerBlocks(reg);
for (const part of ['shared', 'worlds']) {
  for (const m of workerData.modules) {
    reg.setOwner(m.id);
    try { if (m[part]) (await import(m[part])).default(reg); } catch { /* the server reports the same module and switches it off */ }
  }
}
reg.setOwner(null);
const { WorldBuilder } = await import(workerData.builder);

const lamp = new Uint8Array(1024);
for (const b of reg.blocks.all()) lamp[b.num] = b.light?.some(v => v > 4) && !b.liquid ? 1 : 0;

/** eachChunk(fn): fn(cx, cy, cz, pairs) with run-length pairs in the order of shared/protocol.js. */
function shrink(size, eachChunk) {
  const [sx, sy, sz] = size.map(n => n * 32), step = Math.max(1, Math.ceil(Math.max(sx, sz) / ACROSS));
  const nx = Math.ceil(sx / step), ny = Math.ceil(sy / step), nz = Math.ceil(sz / step), layer = nx * nz;
  const count = new Uint16Array(layer * ny), best = new Uint16Array(layer * ny), rank = new Uint8Array(layer * ny);
  eachChunk((cx, cy, cz, pairs) => {
    let i = 0;
    for (let p = 0; p < pairs.length; p += 2) {
      const num = pairs[p] & 1023, end = i + pairs[p + 1];
      if (num === 0) { i = end; continue; }
      const extra = lamp[num] ? 100 : 0;
      for (; i < end; i++) {
        const y = cy * 32 + (i >> 10), x = cx * 32 + (i & 31), z = cz * 32 + (i >> 5 & 31);
        const at = Math.floor(x / step) + Math.floor(z / step) * nx + Math.floor(y / step) * layer, r = 1 + y % step + extra;
        count[at]++;
        if (r > rank[at]) { rank[at] = r; best[at] = num; }
      }
    }
  });
  const enough = Math.max(1, step ** 3 * FULL);
  for (let i = 0; i < best.length; i++) if (count[i] < enough && rank[i] < 100) best[i] = 0;
  return { best, nx, ny, nz, step, layer };
}

/** Which layers are worth keeping: up to the highest block, and down to a little below the lowest ground. */
function trim({ best, ny, layer }) {
  let top = 0, low = ny, empty = 0;
  for (let c = 0; c < layer; c++) {
    let y = ny - 1;
    while (y >= 0 && best[c + y * layer] === 0) y--;
    if (y < 0) { empty++; continue; }
    top = Math.max(top, y);
    low = Math.min(low, y);
  }
  const floats = empty > layer * 0.25;                              // a hole or two does not make an island
  if (empty) { low = 0; while (low < top && best.subarray(low * layer, (low + 1) * layer).every(v => v === 0)) low++; }
  return { y0: Math.min(empty ? low : Math.max(0, low - 2), top), y1: top, floats };
}

const r1 = v => Math.round(v * 10) / 10;
const HEX = /^#[0-9a-f]{6}$/i;
function dress(props) {
  const trees = [], lamps = [], things = [];
  for (const p of props) {
    const def = reg.props.get(p.type);
    if (!def) continue;
    const s = p.scale ?? 1, yaw = p.yaw ?? 0, at = [r1(p.x), r1(p.y), r1(p.z)];
    if (def.light && lamps.length < 1800) {
      const [lx, ly, lz] = def.light.at ?? [0, 1, 0], c = Math.cos(yaw), n = Math.sin(yaw);
      lamps.push(r1(p.x + (lx * c + lz * n) * s), r1(p.y + ly * s), r1(p.z + (lz * c - lx * n) * s), ...def.light.rgb);
    }
    if (def.tags?.includes('tree')) {
      if (trees.length < 4000) trees.push(Math.max(0, TREES.findIndex(t => p.type.includes(t))), ...at, r1(s * def.size[1]));
    } else if (Math.max(...def.size) * s >= 1.6 && things.length < 2400) {
      const color = [p.data?.color, p.data?.accent, p.data?.back].find(v => HEX.test(v)) ?? '#5b4f5e';
      things.push(...at, r1(def.size[0] * s), r1(def.size[1] * s), r1(def.size[2] * s), Math.round(yaw * 100) / 100, color);
    }
  }
  return { trees, lamps, things };
}

function pack(mini, props, spawn) {
  const { best, nx, nz, step, layer } = mini, { y0, y1, floats } = trim(mini), cells = best.subarray(y0 * layer, (y1 + 1) * layer), pairs = [];
  for (let i = 0; i < cells.length;) {
    let run = 1;
    while (run < 65535 && i + run < cells.length && cells[i + run] === cells[i]) run++;
    pairs.push(cells[i], run);
    i += run;
  }
  let head = JSON.stringify({ size: [nx, y1 - y0 + 1, nz], step, y0: y0 * step, spawn, floats, ...dress(props) });
  while (Buffer.byteLength(head) % 4) head += ' ';
  const text = Buffer.from(head), out = Buffer.alloc(4 + text.length + pairs.length * 2);
  out.writeUInt32LE(text.length, 0);
  text.copy(out, 4);
  pairs.forEach((v, i) => out.writeUInt16LE(v, 4 + text.length + i * 2));
  return gzipSync(out);
}

function draw({ template, size, seed, chunks, props, spawn }) {
  if (!template) {
    const mini = shrink(size, fn => {
      for (const c of chunks) {
        const bytes = inflateRawSync(c.data);
        fn(c.cx, c.cy, c.cz, new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)));
      }
    });
    return pack(mini, JSON.parse(props), spawn);
  }
  const def = reg.templates.get(template);
  if (!def) throw new Error(`there is no template "${template}"`);
  const w = new WorldBuilder({ reg, size, seed, name: def.title });
  def.generate(w);
  return pack(shrink(size, fn => w.eachChunk(fn)), w.props, w.spawnPoint());
}

parentPort.on('message', ({ id, job }) => {
  try { parentPort.postMessage({ id, data: draw(job) }); } catch (err) { parentPort.postMessage({ id, error: err.message }); }
});
