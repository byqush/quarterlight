// Miniatures, part one: from the bytes of /api/worlds/mini/:id or /api/worlds/sketch to plain arrays of a mesh. No three.js in here.
// The format is written by server/core/sketch-worker.js: [u32 length][JSON head][u16 pairs: block number, run], order x, z, y.
import { linear } from './light.js';

/** -> { size: [nx, ny, nz], step, y0, spawn: [x, y, z, yaw], floats, trees, lamps, things, cells: Uint16Array } */
export function unpackMini(buffer) {
  const n = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  const pairs = new Uint16Array(buffer, 4 + n), [nx, ny, nz] = head.size, cells = new Uint16Array(nx * ny * nz);
  for (let p = 0, i = 0; p < pairs.length; p += 2) { const end = i + pairs[p + 1]; if (pairs[p]) cells.fill(pairs[p], i, end); i = end; }
  return { ...head, cells };
}

const srgb = v => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
const bytes = hex => linear(hex).map(srgb);
const between = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** What one block looks like from far away: a colour for the top, one for the sides, and how much it shines. By block number. */
export function miniPalette(blocks) {
  const table = [];
  for (const b of blocks) {
    const base = bytes(b.color), second = bytes(b.color2 ?? b.color), shines = b.glow > 0;
    const top = b.pattern === 'grass' ? base : between(base, second, shines ? 0.45 : 0.22);
    table[b.num] = { top, side: b.pattern === 'grass' ? between(base, second, 0.7) : b.pattern === 'window' ? between(base, second, 0.75) : top, glow: Math.min(255, Math.round((b.glow ?? 0) * 110)), clear: (b.opacity ?? 1) < 0.7, light: b.light ?? null };
  }
  return table;
}

// face: normal, then for its four corners the offsets from the block, and the two directions along the face
const FACES = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }, { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
const TREE = [['#5d7a3a', 0.5], ['#2f5145', 0.36], ['#a9a44e', 0.4], ['#e6a3b4', 0.55]].map(([c, w]) => ({ color: bytes(c), wide: w }));
const TRUNK = bytes('#4a3a34'), OPEN = [1, 0.8, 0.62, 0.48];
const noise = i => { const v = Math.imul(i ^ (i >>> 13), 0x5bd1e995); return ((v ^ (v >>> 15)) & 255) / 255; };

class Sink {
  constructor(quads) { this.at = 0; this.make(Math.max(quads, 256)); }
  make(quads) {
    const old = this.position && { ...this };
    this.quads = quads;
    this.position = new Float32Array(quads * 12);
    this.normal = new Int8Array(quads * 16);
    this.color = new Uint8Array(quads * 16);
    this.lamp = new Uint8Array(quads * 16);
    if (old) for (const k of ['position', 'normal', 'color', 'lamp']) this[k].set(old[k]);
  }
  vertex(x, y, z, n, rgb, glow, light, open) {
    const v = this.at++, p = v * 3, q = v * 4;
    this.position[p] = x; this.position[p + 1] = y; this.position[p + 2] = z;
    for (let i = 0; i < 3; i++) { this.normal[q + i] = Math.round(n[i] * 127); this.color[q + i] = rgb[i]; this.lamp[q + i] = light[i]; }
    this.color[q + 3] = glow;
    this.lamp[q + 3] = open * 255;
  }
  room() { if (this.at + 4 > this.quads * 4) this.make(this.quads * 2); }
}

const BULBS = 400;                                            // lamps that are seen as a small light of their own
const reachOf = step => Math.max(2, Math.min(9, Math.round(9 / step)));

/** Light of lamps, spread over the neighbourhood: rgb bytes per block of the miniature, and of the air above its highest block, where the light on that one is looked up. */
function spread(mini, palette) {
  const { size: [nx, own, nz], step, y0, cells, lamps } = mini, r = reachOf(step), ny = own + 1, layer = nx * nz, light = new Uint8Array(layer * ny * 3);
  /** down: how much a metre below the lamp counts. A lamp on a post is made to shine on the street. */
  function shine(x, y, z, cr, cg, cb, down = 1) {
    for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const X = x + dx, Y = y + dy, Z = z + dz;
      if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
      const h = dy < 0 ? dy * down : dy, f = 1 - Math.sqrt(dx * dx + h * h + dz * dz) / (r + 0.6);
      if (f <= 0) continue;
      const i = (X + Z * nx + Y * layer) * 3, p = f * f * 15;
      light[i] = Math.max(light[i], cr * p); light[i + 1] = Math.max(light[i + 1], cg * p); light[i + 2] = Math.max(light[i + 2], cb * p);
    }
  }
  for (let i = 0; i < lamps.length; i += 6) shine(Math.floor(lamps[i] / step), Math.floor((lamps[i + 1] - y0) / step), Math.floor(lamps[i + 2] / step), lamps[i + 3], lamps[i + 4], lamps[i + 5], 0.45);
  let left = 5000;                                                                 // a world made of lamps must not take seconds
  for (let i = 0; i < cells.length && left > 0; i++) {
    const l = cells[i] ? palette[cells[i]]?.light : null;
    if (l) { left--; shine(i % nx, Math.floor(i / layer), Math.floor((i % layer) / nx), l[0], l[1], l[2]); }
  }
  return light;
}

/** -> { position, normal, color (sRGB + glow), lamp (rgb + openness), index } in metres of the world, y starting at mini.y0. */
export function meshMini(mini, palette) {
  const { size: [nx, ny, nz], step, y0, cells, trees, things, lamps } = mini, layer = nx * nz, sink = new Sink(nx * nz * 3), light = spread(mini, palette);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : cells[x + z * nx + y * layer]);
  const dark = [0, 0, 0], here = [0, 0, 0], tint = [0, 0, 0], corner = [0, 0, 0];
  const lightAt = (x, y, z) => {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y > ny || z >= nz) return dark;
    const i = (x + z * nx + y * layer) * 3;
    here[0] = light[i]; here[1] = light[i + 1]; here[2] = light[i + 2];
    return here;
  };

  for (let y = 0, i = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++, i++) {
    const num = cells[i], look = num ? palette[num] : null;
    if (!look) continue;
    const shade = 0.9 + noise(i) * 0.2;
    for (const { n, c } of FACES) {
      const X = x + n[0], Y = y + n[1], Z = z + n[2], next = at(X, Y, Z);
      if (next && (!palette[next]?.clear || next === num)) continue;
      if (n[1] < 0 && !mini.floats) continue;                                      // nobody looks at the underside of the ground
      const rgb = n[1] > 0 ? look.top : look.side, l = lightAt(X, Y, Z);
      for (let k = 0; k < 3; k++) tint[k] = Math.min(255, rgb[k] * shade);
      sink.room();
      for (const v of c) {
        for (let k = 0; k < 3; k++) corner[k] = n[k] ? 0 : v[k] * 2 - 1;
        const a = n[0] ? 1 : 0, b = n[2] ? 1 : 2;                                  // the two axes of this face
        const s1 = at(X + (a === 0 ? corner[0] : 0), Y + (a === 1 ? corner[1] : 0), Z) ? 1 : 0;
        const s2 = at(X, Y + (b === 1 ? corner[1] : 0), Z + (b === 2 ? corner[2] : 0)) ? 1 : 0;
        const s3 = at(X + corner[0], Y + corner[1], Z + corner[2]) ? 1 : 0;
        sink.vertex((x + v[0]) * step, y0 + (y + v[1]) * step, (z + v[2]) * step, n, tint, look.glow, l, OPEN[s1 && s2 ? 3 : s1 + s2 + s3]);
      }
    }
  }

  /** A box around a point on its base, turned by yaw; top < 1 makes it narrower at the top. */
  function box(x, y, z, w, h, d, yaw, rgb, top = 1, glow = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), l = lightAt(Math.floor(x / step), Math.floor((y + h / 2 - y0) / step), Math.floor(z / step));
    for (const { n, c } of FACES) {
      if (n[1] < 0) continue;
      sink.room();
      const turned = [n[0] * cos + n[2] * sin, n[1], n[2] * cos - n[0] * sin];
      for (const v of c) {
        const s = v[1] ? top : 1, px = (v[0] - 0.5) * w * s, pz = (v[2] - 0.5) * d * s;
        sink.vertex(x + px * cos + pz * sin, y + v[1] * h, z + pz * cos - px * sin, turned, rgb, glow, l, v[1] ? 1 : 0.6);
      }
    }
  }
  for (let i = 0; i < trees.length; i += 5) {
    const kind = TREE[trees[i]] ?? TREE[0], x = trees[i + 1], y = trees[i + 2], z = trees[i + 3], h = trees[i + 4], w = Math.max(h * kind.wide, step * 0.6), yaw = noise(i) * 1.5;
    box(x, y, z, h * 0.09, h * 0.4, h * 0.09, yaw, TRUNK);
    if (trees[i] === 1) { box(x, y + h * 0.18, z, w * 1.1, h * 0.45, w * 1.1, yaw, kind.color, 0.45); box(x, y + h * 0.5, z, w * 0.75, h * 0.5, w * 0.75, yaw + 0.6, kind.color, 0.05); } else {
      box(x, y + h * 0.32, z, w, h * 0.42, w, yaw, kind.color, 0.86);
      box(x, y + h * 0.62, z, w * 0.72, h * 0.34, w * 0.72, yaw + 0.7, kind.color, 0.6);
    }
  }
  for (let i = 0; i < things.length; i += 8) box(things[i], things[i + 1], things[i + 2], things[i + 3], things[i + 4], things[i + 5], things[i + 6], bytes(things[i + 7]));

  for (let i = 0, wide = Math.max(0.5, step * 0.3); i < Math.min(lamps.length, BULBS * 6); i += 6) box(lamps[i], lamps[i + 1] - wide / 2, lamps[i + 2], wide, wide, wide, 0, [0, 1, 2].map(k => Math.min(255, 90 + lamps[i + 3 + k] * 11)), 1, 255);

  const quads = sink.at / 4, index = new Uint32Array(quads * 6);
  for (let q = 0, i = 0; q < quads; q++) { const v = q * 4; index[i++] = v; index[i++] = v + 1; index[i++] = v + 2; index[i++] = v; index[i++] = v + 2; index[i++] = v + 3; }
  return { position: sink.position.slice(0, sink.at * 3), normal: sink.normal.slice(0, sink.at * 4), color: sink.color.slice(0, sink.at * 4), lamp: sink.lamp.slice(0, sink.at * 4), index };
}
