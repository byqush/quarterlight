// The light of the whole world as two 3D textures the block shader reads, and as plain arrays for everybody who asks on the CPU.
// Per cell: coloured lamp light in 5-6-5 bits, and [solid, darkness]. Solid cells hold zeros and are weighed out after filtering, so light
// never bleeds through a wall. A new texture is all zeros, which already means open air under the sky: only changed chunks are uploaded.
import * as THREE from 'three';
import { CHUNK, CHUNK_CELLS } from '../../shared/constants.js';
import { Waves } from './voxels-wave.js';

const ZERO_RGB = new Uint16Array(CHUNK_CELLS), ZERO_SD = new Uint8Array(CHUNK_CELLS * 2);
const boxed = new Uint16Array(CHUNK_CELLS);          // scratch: a box of lamp light on its way to the graphics card

/** Whoever asked for less motion sees new light at once. */
const still = () => typeof document !== 'undefined' && document.getElementById('ui')?.classList.contains('calm') === true;

/** A texture whose memory three.js creates but whose content we send ourselves, piece by piece. */
export function emptyTexture(Type, width, height, depth, setup) {
  const t = new Type(null, width, height, depth);
  Object.assign(t, setup);
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}

/** Sends a block of texels to one of those textures without disturbing what three.js believes about the state. */
export function uploadBox(renderer, texture, target, x, y, z, w, h, d, format, type, data) {
  const gl = renderer.getContext(), { state } = renderer;
  let handle = renderer.properties.get(texture).__webglTexture;
  if (!handle) { renderer.initTexture(texture); handle = renderer.properties.get(texture).__webglTexture; }
  state.bindTexture(target, handle);
  state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  state.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage3D(target, 0, x, y, z, w, h, d, format, type, data);
}

export class LightVolume {
  /** quiet: says whether new light has to be there at once, without the bright crest of a wave. */
  constructor(renderer, uniforms, quiet = still) {
    this.quiet = quiet;
    this.renderer = renderer;
    this.uniforms = uniforms;
    this.world = null;
    this.waves = new Waves();
    this.sendRgb = this.#sendRgb.bind(this);
  }

  enter(world) {
    this.leave();
    const [w, h, d] = world.size, common = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.world = world;
    this.rgb = new Array(world.count).fill(null);
    this.sd = new Array(world.count).fill(null);
    this.waves.enter(world, this.rgb);
    // Texture axes are x, z, y: the order of the cells in memory.
    this.texRgb = emptyTexture(THREE.Data3DTexture, w, d, h, { ...common, format: THREE.RGBFormat, internalFormat: 'RGB565' });
    this.texSd = emptyTexture(THREE.Data3DTexture, w, d, h, { ...common, format: THREE.RGFormat, internalFormat: 'RG8' });
    this.uniforms.uVolRgb.value = this.texRgb;
    this.uniforms.uVolSd.value = this.texSd;
    this.uniforms.uVolSize.value.set(w, h, d);
  }

  leave() {
    if (!this.world) return;
    this.texRgb.dispose(); this.texSd.dispose();
    this.uniforms.uVolRgb.value = this.uniforms.uVolSd.value = null;
    this.waves.leave();
    this.world = this.rgb = this.sd = null;
  }

  /** Light of a whole chunk, null for plain open air. Keeps the arrays. */
  putChunk(i, light) {
    const [cx, cy, cz] = this.world.chunkCoords(i);
    if (!light && !this.rgb[i]) return;
    this.rgb[i] = light?.rgb ?? null; this.sd[i] = light?.sd ?? null;
    const x = cx * CHUNK, y = cy * CHUNK, z = cz * CHUNK;
    this.waves.settle(x, y, z, x + CHUNK, y + CHUNK, z + CHUNK);           // writes into the very arrays that are sent now
    this.#send(x, y, z, CHUNK, CHUNK, CHUNK, light);
  }

  /** Once per frame, before anything is drawn. now: performance.now(). */
  frame(now) { if (this.waves.running > 0) this.waves.step(now, this.sendRgb); }

  /**
   * Light of any box of at most 32 cells per edge.
   * wave: the lamps that were just lit, [{ x, y, z, r, g, b }] in cells and 0..15, when this light should be seen spreading; otherwise null.
   */
  putBox([x0, y0, z0, x1, y1, z1], light, wave = null) {
    if (wave !== null && light && !this.quiet()) this.waves.begin(x0, y0, z0, x1, y1, z1, light, wave);
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, { world } = this;
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1;) {
      const i = world.chunkIndex(x >> 5, y >> 5, z >> 5), end = Math.min(x1, (x | 31) + 1), n = end - x;
      if (light && !this.rgb[i]) { this.rgb[i] = new Uint16Array(CHUNK_CELLS); this.sd[i] = new Uint8Array(CHUNK_CELLS * 2); }
      if (this.rgb[i]) {
        const to = (x & 31) | ((z & 31) << 5) | ((y & 31) << 10), from = x - x0 + (z - z0) * w + (y - y0) * w * d;
        if (light) { this.rgb[i].set(light.rgb.subarray(from, from + n), to); this.sd[i].set(light.sd.subarray(from * 2, (from + n) * 2), to * 2); }
        else { this.rgb[i].fill(0, to, to + n); this.sd[i].fill(0, to * 2, (to + n) * 2); }
      }
      x = end;
    }
    const held = this.waves.settle(x0, y0, z0, x1, y1, z1);
    this.#send(x0, y0, z0, w, h, d, light, held);
  }

  /** The lamp light of a box of at most 32 cells per edge, as it stands in the arrays. */
  #sendRgb(x0, y0, z0, x1, y1, z1) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, gl = this.renderer.getContext(), { world, rgb } = this;
    if (w <= 0 || h <= 0 || d <= 0) return;
    let o = 0;
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1;) {
      const a = rgb[world.chunkIndex(x >> 5, y >> 5, z >> 5)], end = Math.min(x1, (x | 31) + 1);
      let i = (x & 31) | ((z & 31) << 5) | ((y & 31) << 10);
      if (a === null) for (; x < end; x++) boxed[o++] = 0; else for (; x < end; x++) boxed[o++] = a[i++];
    }
    uploadBox(this.renderer, this.texRgb, gl.TEXTURE_3D, x0, z0, y0, w, d, h, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, boxed);
  }

  /** held: a wave holds some of the lamp light back, so the arrays know better than `light` what can be seen. */
  #send(x, y, z, w, h, d, light, held = false) {
    const gl = this.renderer.getContext(), n = w * h * d;
    if (held) this.#sendRgb(x, y, z, x + w, y + h, z + d);
    else uploadBox(this.renderer, this.texRgb, gl.TEXTURE_3D, x, z, y, w, d, h, gl.RGB, gl.UNSIGNED_SHORT_5_6_5, light ? light.rgb : ZERO_RGB.subarray(0, n));
    uploadBox(this.renderer, this.texSd, gl.TEXTURE_3D, x, z, y, w, d, h, gl.RG, gl.UNSIGNED_BYTE, light ? light.sd : ZERO_SD.subarray(0, n * 2));
  }

  /** Uploads everything again after the graphics context was lost. */
  restore() {
    if (!this.world) return;
    for (let i = 0; i < this.world.count; i++) if (this.rgb[i]) {
      const [cx, cy, cz] = this.world.chunkCoords(i);
      this.#send(cx * CHUNK, cy * CHUNK, cz * CHUNK, CHUNK, CHUNK, CHUNK, { rgb: this.rgb[i], sd: this.sd[i] });
    }
  }

  /** Smooth light at a point: out = [r, g, b, sky], 0..1. Solid cells do not count; deep inside something solid it is dark. */
  sample(x, y, z, out) {
    const { world } = this;
    out[0] = out[1] = out[2] = 0; out[3] = 1;
    if (!world) return out;
    const fx = x - 0.5, fy = y - 0.5, fz = z - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz), tx = fx - x0, ty = fy - y0, tz = fz - z0;
    let r = 0, g = 0, b = 0, s = 0, sum = 0;
    for (let k = 0; k < 8; k++) {
      const cx = x0 + (k & 1), cy = y0 + (k >> 1 & 1), cz = z0 + (k >> 2), w = (k & 1 ? tx : 1 - tx) * (k & 2 ? ty : 1 - ty) * (k & 4 ? tz : 1 - tz);
      if (w <= 0) continue;
      if (!world.inside(cx, cy, cz)) { s += w; sum += w; continue; }
      const i = world.chunkIndex(cx >> 5, cy >> 5, cz >> 5), rgb = this.rgb[i];
      if (rgb === null) { s += w; sum += w; continue; }
      const j = (cx & 31) | ((cz & 31) << 5) | ((cy & 31) << 10), sd = this.sd[i];
      if (sd[j * 2] !== 0) continue;
      const c = rgb[j];
      r += (c >> 11) * w; g += (c >> 5 & 63) * w; b += (c & 31) * w; s += (1 - sd[j * 2 + 1] / 255) * w; sum += w;
    }
    if (sum <= 0) { out[3] = 0; return out; }
    out[0] = r / (31 * sum); out[1] = g / (63 * sum); out[2] = b / (31 * sum); out[3] = s / sum;
    return out;
  }
}
