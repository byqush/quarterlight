// A building thinks in its own terms: u runs along the front from left to right as you look at it, v goes into the house, y is up.
// dir says where the front looks, in the order of block rotations: 0 +Z, 1 +X, 2 -Z, 3 -X.
import { SHAPE } from '../../../../shared/cells.js';
import { G } from './ground.js';

const RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]], INTO = [[0, -1], [-1, 0], [0, 1], [1, 0]];

export class Frame {
  /** (x, z) is the front left cell. */
  constructor(w, x, z, dir) {
    this.w = w; this.x = x; this.z = z; this.dir = dir;
    [this.rx, this.rz] = RIGHT[dir]; [this.vx, this.vz] = INTO[dir];
  }
  at(u, v) { return [this.x + this.rx * u + this.vx * v, this.z + this.rz * u + this.vz * v]; }
  /** A cell of a block id; rot is relative to the front: 0 rises towards the reader, 2 rises into the house. */
  cell(id, shape = 0, rot = 0, flip = false) { return this.w.block(id.includes(':') ? id : `core:${id}`, shape, (rot + this.dir) & 3, flip); }
  set(u, y, v, c) { this.w.set(this.x + this.rx * u + this.vx * v, y, this.z + this.rz * u + this.vz * v, c); }
  get(u, y, v) { return this.w.get(this.x + this.rx * u + this.vx * v, y, this.z + this.rz * u + this.vz * v); }
  box(u0, y0, v0, u1, y1, v1, c) {
    const [ax, az] = this.at(u0, v0), [bx, bz] = this.at(u1, v1);
    this.w.box(ax, y0, az, bx, y1, bz, c);
  }
  /** u and v in metres from the front left corner of the house; v below 0 is in front of it. */
  prop(type, u, y, v, { yaw = 0, ...opts } = {}) {
    const cx = this.x + 0.5 - this.rx * 0.5 - this.vx * 0.5, cz = this.z + 0.5 - this.rz * 0.5 - this.vz * 0.5;
    this.w.prop(type, cx + this.rx * u + this.vx * v, y, cz + this.rz * u + this.vz * v, { yaw: yaw + this.dir * Math.PI / 2, ...opts });
  }
  /** A mark in the same terms. Its yaw is that of a prop which faces whoever comes in from the street; turned: of one that looks into the house. up: metres above the street. */
  mark(name, u, v, data = {}, turned = false, up = 0) {
    const cx = this.x + 0.5 - this.rx * 0.5 - this.vx * 0.5, cz = this.z + 0.5 - this.rz * 0.5 - this.vz * 0.5;
    this.w.mark(name, cx + this.rx * u + this.vx * v, G + up, cz + this.rz * u + this.vz * v, { yaw: this.dir * Math.PI / 2 + (turned ? Math.PI : 0), ...data });
  }
  text(s, u, y, v, c, opts) { const [x, z] = this.at(u, v); return this.w.text(s, x, y, z, c, { dir: this.dir, ...opts }); }
}

/** Which columns of the city are taken, so that nothing is ever built into something else. */
export class Plan {
  /** houses: every house of the streets as { x, z, dir, width, depth, top, shop, away }, for whoever builds on the roofs. top is the y of the roof slab, feet stand on top + 1. */
  constructor(size) { this.n = size; this.used = new Uint8Array(size * size); this.houses = []; }
  each(x0, z0, x1, z1, fn) {
    for (let z = Math.max(0, Math.min(z0, z1)); z <= Math.min(this.n - 1, Math.max(z0, z1)); z++) for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(this.n - 1, Math.max(x0, x1)); x++) if (fn(x + z * this.n) === false) return false;
    return true;
  }
  take(x0, z0, x1, z1) { this.each(x0, z0, x1, z1, i => { this.used[i] = 1; }); }
  free(x0, z0, x1, z1) {
    if (Math.min(x0, x1) < 0 || Math.min(z0, z1) < 0 || Math.max(x0, x1) >= this.n || Math.max(z0, z1) >= this.n) return false;
    return this.each(x0, z0, x1, z1, i => (this.used[i] ? false : undefined));
  }
}

/** A window by chance: r from 0 to 1. Nearly half of them are lit. */
export const windowOf = r => (r < 0.46 ? 'window-warm' : r < 0.52 ? 'window-rose' : r < 0.59 ? 'window-cool' : 'window-dark');

export { SHAPE };
