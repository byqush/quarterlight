// Blueprints everybody has from the start, drawn by code: { id, title, group, about, clip() -> packed clip }.
// One block is a metre and a person is 1.8 m tall: doors are three high, ceilings four, and the front always looks towards +Z.
// Block numbers never change (docs/CONTRACT.md), so they may be written down here; this file runs where no registry is at hand.
import { SHAPE, makeCell } from '../../../shared/cells.js';
import { emptyClip, packClip } from './clip.js';

const { SLAB, STAIRS, SLOPE, POST, PANEL, PLATE, CORNER } = SHAPE;
const N = {
  dirt: 2, grass: 3, moss: 8, ivy: 474, hedge: 39, spring: 31, blossom: 32, gold: 34, mushroom: 43, crystal: 62, water: 460, rungs: 473,
  cobble: 100, brick: 103, brickDark: 104, smooth: 105, red: 106, brown: 107, cream: 108, soot: 109, white: 110, teal: 111, ink: 112, ochre: 114, lime: 21,
  marble: 115, marbleBlack: 116, marbleGreen: 118, flag: 120, concrete: 122, roofClay: 125, roofSlate: 126, roofTeal: 127, roofPlum: 128,
  oak: 150, pine: 152, walnut: 153, cherry: 154, ebony: 155, logOak: 156, logWalnut: 159, parquet: 163, shingle: 165, deck: 167, plankWhite: 168, plankTeal: 169, plankRed: 170,
  steel: 180, steelDark: 181, iron: 183, copper: 184, copperOld: 185, brass: 186, treadBrass: 192, plateRed: 193, plateTeal: 194, plateCream: 195,
  terrazzo: 217, terrazzoRose: 218, terrazzoTeal: 219, terrazzoNight: 220, tileTeal: 222, tileInk: 223, floorDiner: 227, plasterCream: 229, plasterRose: 231, plasterDusk: 234,
  grateBrass: 242, winWarm: 245, winRose: 246, winCool: 247, glass: 270, glassAmber: 274, glassTeal: 276, glassFrost: 279, glassRibbed: 280, paper: 324, inkEnamel: 330, brickPaint: 312, paperPaint: 300,
  neonRose: 360, neonRed: 361, neonEmber: 362, neonAmber: 363, neonBulb: 364, neonTeal: 369, neonSky: 371, neonViolet: 373, sodium: 380, lampWarm: 381, lampPaper: 383, bulbs: 385, bulbsChase: 386, bulbsTeal: 388, candle: 389,
  screenAmber: 401, velvetRed: 430, velvetInk: 433, velvetGold: 434, awningRed: 442, awningTeal: 443, awningInk: 444, carpet: 447,
};
const c = (name, shape = 0, rot = 0, flip = false) => makeCell(N[name], shape, rot, flip);
const HALF = Math.PI / 2, FRONT = 0, BACK = Math.PI, RIGHT = HALF, LEFT = -HALF;      // yaw of a thing that looks that way

/** A sheet of paper of a certain size. What lies outside of it is not drawn. */
class Sheet {
  constructor(w, h, d) { this.clip = emptyClip([w, h, d]); this.w = w; this.h = h; this.d = d; }
  set(x, y, z, cell) { if (x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d) this.clip.cells[x + this.w * (z + this.d * y)] = cell; }
  box(x0, y0, z0, x1, y1, z1, cell) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, cell); }
  /** Four walls without floor and ceiling. */
  walls(x0, y0, z0, x1, y1, z1, cell) { for (const z of [z0, z1]) this.box(x0, y0, z, x1, y1, z, cell); for (const x of [x0, x1]) this.box(x, y0, z0, x, y1, z1, cell); }
  /** A round layer. inner: radius of the hole in it. */
  disc(cx, y, cz, r, cell, inner = -1) {
    for (let z = Math.floor(cz - r); z <= cz + r; z++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const q = (x - cx) ** 2 + (z - cz) ** 2; if (q <= r * r + 0.01 && (inner < 0 || q > inner * inner + 0.01)) this.set(x, y, z, cell); }
  }
  tube(cx, y0, y1, cz, r, cell, inner = r - 1) { for (let y = y0; y <= y1; y++) this.disc(cx, y, cz, r, cell, inner); }
  /** A gable roof with its ridge along x. gable: [x of the end walls], filled up with `wall`. */
  roofX(x0, x1, z0, z1, y, name, gable = [], wall = 0) {
    for (let i = 0; z0 + i <= z1 - i; i++) {
      const a = z0 + i, b = z1 - i;
      if (a === b) { this.box(x0, y + i, a, x1, y + i, a, c(name, SLAB)); break; }
      this.box(x0, y + i, a, x1, y + i, a, c(name, SLOPE, 0)); this.box(x0, y + i, b, x1, y + i, b, c(name, SLOPE, 2));
      for (const x of gable) this.box(x, y + i, a + 1, x, y + i, b - 1, wall);
    }
  }
  /** The same with its ridge along z. */
  roofZ(x0, x1, z0, z1, y, name, gable = [], wall = 0) {
    for (let i = 0; x0 + i <= x1 - i; i++) {
      const a = x0 + i, b = x1 - i;
      if (a === b) { this.box(a, y + i, z0, a, y + i, z1, c(name, SLAB)); break; }
      this.box(a, y + i, z0, a, y + i, z1, c(name, SLOPE, 1)); this.box(b, y + i, z0, b, y + i, z1, c(name, SLOPE, 3));
      for (const z of gable) this.box(a + 1, y + i, z, b - 1, y + i, z, wall);
    }
  }
  /** A pyramid roof on a square. */
  spire(x0, x1, z0, z1, y, name) {
    for (let i = 0; x0 + i <= x1 - i && z0 + i <= z1 - i; i++) {
      const a = x0 + i, b = x1 - i, e = z0 + i, f = z1 - i;
      if (a === b || e === f) { this.box(a, y + i, e, b, y + i, f, c(name, SLAB)); break; }
      this.box(a, y + i, e, b, y + i, f, c(name));
      this.box(a, y + i, e, b, y + i, e, c(name, SLOPE, 0)); this.box(a, y + i, f, b, y + i, f, c(name, SLOPE, 2));
      this.box(a, y + i, e + 1, a, y + i, f - 1, c(name, SLOPE, 1)); this.box(b, y + i, e + 1, b, y + i, f - 1, c(name, SLOPE, 3));
      for (const [x, z] of [[a, e], [b, e], [a, f], [b, f]]) this.set(x, y + i, z, c(name, SLAB));
    }
  }
  thing(type, x, y, z, yaw = 0, data = {}) { this.clip.props.push({ type: `core:${type}`, x, y, z, yaw, scale: 1, data }); }
}

// ── gates ─────────────────────────────────────────────────────────────────

function lanternGate(s) {
  for (const x of [1, 9]) {
    s.box(x - 1, 0, 0, x + 1, 0, 2, c('brickDark')); s.box(x, 1, 1, x, 6, 1, c('plankRed'));
    for (const [dx, dz, rot] of [[0, 1, 2], [0, -1, 0], [1, 0, 3], [-1, 0, 1]]) s.set(x + dx, 1, 1 + dz, c('brickDark', SLOPE, rot));
    s.set(x, 5, 0, c('plankRed', STAIRS, 0, true)); s.set(x, 5, 2, c('plankRed', STAIRS, 2, true));
  }
  s.box(0, 6, 1, 10, 6, 1, c('logWalnut'));
  s.box(2, 4, 1, 8, 4, 1, c('plankRed')); s.box(3, 5, 1, 7, 5, 1, c('bulbs')); s.set(2, 5, 1, c('walnut')); s.set(8, 5, 1, c('walnut'));
  s.box(0, 7, 0, 10, 7, 0, c('roofTeal', SLOPE, 0)); s.box(0, 7, 1, 10, 7, 1, c('roofTeal')); s.box(0, 7, 2, 10, 7, 2, c('roofTeal', SLOPE, 2)); s.box(0, 8, 1, 10, 8, 1, c('roofTeal', SLAB));
  for (const x of [0, 10]) s.set(x, 8, 1, c('roofTeal', SLOPE, x ? 1 : 3));
  for (const x of [3, 7]) s.set(x, 3, 1, c('lampPaper'));
}

function moonGate(s) {
  const cx = 6, cy = 4;
  s.box(0, 0, 1, 12, 8, 1, c('teal')); s.box(0, 0, 0, 12, 0, 2, c('brickDark')); s.box(0, 1, 1, 12, 1, 1, c('brickDark'));
  for (let y = 0; y <= 8; y++) for (let x = 0; x <= 12; x++) {
    const q = Math.hypot(x - cx, y - cy);
    if (q <= 3.6) s.box(x, y, 0, x, y, 2, 0); else if (q <= 4.55) { s.set(x, y, 1, c('neonTeal')); for (const z of [0, 2]) s.set(x, y, z, c('lime')); }
  }
  s.box(4, 0, 0, 8, 0, 2, c('flag', SLAB));
  for (const x of [0, 12]) { s.box(x, 0, 0, x, 8, 2, c('brickDark')); s.set(x, 5, 2, c('candle')); s.set(x, 5, 0, c('candle')); }
  s.box(0, 9, 0, 12, 9, 0, c('roofSlate', SLOPE, 0)); s.box(0, 9, 1, 12, 9, 1, c('roofSlate')); s.box(0, 9, 2, 12, 9, 2, c('roofSlate', SLOPE, 2)); s.box(0, 10, 1, 12, 10, 1, c('roofSlate', SLAB));
  for (const x of [1, 2, 10]) for (let y = 8; y > 5 - (x % 3); y--) s.set(x, y, 2, c('ivy', PANEL, 0));
}

function bulbArch(s) {
  const cx = 6;
  for (const x of [0, 11]) { s.box(x, 0, 0, x + 1, 0, 2, c('marbleBlack')); s.box(x, 1, 0, x + 1, 5, 2, c('plateRed')); s.box(x, 3, 0, x + 1, 3, 2, c('brass')); }
  for (let y = 5; y <= 11; y++) for (let x = 0; x <= 12; x++) {
    const q = Math.hypot(x - cx, y - 4.6);
    if (q <= 6.5 && q > 5.4) s.box(x, y, 0, x, y, 2, c('plateRed')); else if (q <= 5.4 && q > 4.4) { s.box(x, y, 0, x, y, 2, c('bulbsChase')); s.set(x, y, 1, c('plateRed')); }
  }
  for (const y of [1, 2, 4]) for (const x of [1, 11]) { s.set(x, y, 0, c('bulbs')); s.set(x, y, 2, c('bulbs')); }
  s.thing('marquee', 6.5, 6.3, 3, FRONT, { text: 'COME ON IN', color: '#0d1020', back: '#ffd27a', frame: '#ff4f7b' });
}

// ── houses ────────────────────────────────────────────────────────────────

function cottage(s) {
  s.box(1, 0, 1, 11, 0, 8, c('cobble')); s.box(2, 0, 2, 10, 0, 7, c('oak'));
  s.walls(1, 1, 1, 11, 4, 8, c('plasterCream'));
  for (const x of [1, 4, 8, 11]) for (const z of [1, 8]) s.box(x, 1, z, x, 4, z, c('logOak'));
  for (const x of [1, 11]) s.box(x, 1, 4, x, 4, 5, c('winWarm')), s.box(x, 1, 4, x, 1, 5, c('plasterCream')), s.box(x, 4, 4, x, 4, 5, c('plasterCream'));
  for (const x of [2, 3, 9, 10]) s.box(x, 2, 8, x, 3, 8, c('winWarm'));
  for (const x of [3, 6, 9]) s.box(x, 2, 1, x, 3, 1, c('winWarm'));
  s.box(5, 1, 8, 7, 4, 8, c('plankTeal')); s.box(6, 1, 8, 6, 2, 8, 0); s.set(6, 3, 8, c('glassAmber'));
  s.roofX(0, 12, 0, 9, 5, 'roofClay', [1, 11], c('pine'));
  for (const x of [1, 11]) s.box(x, 6, 4, x, 7, 5, c('winWarm'));
  s.box(2, 5, 2, 10, 5, 7, c('walnut')); s.set(6, 5, 5, c('lampWarm'));
  s.box(9, 5, 2, 9, 10, 2, c('brown')); s.set(9, 11, 2, c('roofClay', PLATE));
  s.box(5, 0, 9, 7, 0, 9, c('cobble', STAIRS, 2));
  for (const x of [2, 3, 9, 10]) { s.set(x, 1, 9, c('walnut', SLAB, 0, true)); }
  s.thing('bush-flower', 2.9, 0, 9.6, FRONT, { color: '#ff7a3d' }); s.thing('bush-flower', 10.1, 0, 9.6, FRONT, { color: '#ffd27a' });
  s.thing('lamp-wall', 5.5, 3, 9, FRONT); s.thing('table', 3.6, 1, 3.8); s.thing('chair', 3.6, 1, 2.8, FRONT, { color: '#ff7a3d' }); s.thing('chair', 4.7, 1, 3.8, LEFT, { color: '#ff7a3d' }); s.thing('barrel', 9.4, 1, 6.6);
}

function townHouse(s) {
  s.walls(0, 0, 0, 8, 12, 8, c('red')); s.box(1, 0, 1, 7, 0, 7, c('parquet')); s.walls(0, 0, 0, 8, 0, 8, c('soot'));
  for (const y of [4, 8, 12]) { s.box(1, y, 1, 7, y, 7, c('oak')); s.box(0, y, 8, 8, y, 8, c('lime')); s.box(0, y, 9, 8, y, 9, c('lime', SLAB, 0, true)); }
  for (const y of [5, 9]) {
    for (const x of [1, 4, 7]) { s.box(x, y, 8, x, y + 1, 8, c((x + y) % 4 === 0 ? 'winRose' : 'winWarm')); s.set(x, y + 2, 8, c('lime')); }
    for (const x of [2, 6]) s.box(x, y, 0, x, y + 1, 0, c('winWarm'));
    for (const x of [0, 8]) { s.box(x, y, 3, x, y + 1, 3, c('winWarm')); s.box(x, y, 6, x, y + 1, 6, c(x ? 'winCool' : 'winWarm')); }
  }
  s.box(1, 1, 8, 4, 2, 8, c('glassAmber')); s.box(1, 3, 8, 7, 3, 8, c('plankTeal')); s.box(0, 1, 8, 0, 3, 8, c('plankTeal')); s.box(5, 1, 8, 5, 3, 8, c('plankTeal')); s.box(7, 1, 8, 8, 3, 8, c('plankTeal')); s.box(6, 1, 8, 6, 2, 8, 0); s.set(6, 3, 8, c('glassAmber'));
  s.set(6, 0, 9, c('lime', STAIRS, 2));
  // the stepped gable that hides the roof
  [[0, 8], [1, 7], [1, 7], [2, 6], [3, 5]].forEach(([a, b], i) => { s.box(a, 13 + i, 8, b, 13 + i, 8, c('red')); });
  for (const [x, y] of [[0, 14], [8, 14], [1, 16], [7, 16], [2, 17], [6, 17], [3, 18], [5, 18], [4, 18]]) s.set(x, y, 8, c('lime', SLAB));
  s.box(4, 13, 8, 4, 14, 8, c('winWarm')); s.set(4, 16, 8, c('lampWarm'));
  s.roofZ(0, 8, 0, 7, 13, 'roofSlate', [0], c('red'));
  s.box(7, 13, 2, 7, 17, 2, c('soot')); s.set(7, 18, 2, c('roofClay', PLATE));
  for (const y of [3, 7, 11]) s.set(4, y, 4, c('lampWarm'));
  s.box(1, 1, 1, 1, 11, 1, c('rungs', PANEL, 0)); for (const y of [4, 8]) s.set(1, y, 1, c('rungs', PANEL, 0));
  s.box(1, 1, 7, 3, 1, 7, c('walnut')); s.thing('lamp-wall', 5.5, 2.2, 9, FRONT); s.thing('neon', 2.9, 3.05, 9, FRONT, { text: 'BOOKS', color: '#38d6c4', border: false });
  s.thing('bench', 5.5, 5, 2, FRONT, { color: '#2f6f73' }); s.thing('table', 4.5, 9, 3);
}

function cafe(s) {
  s.box(0, 0, 0, 12, 0, 8, c('soot')); s.box(1, 0, 1, 11, 0, 7, c('floorDiner'));
  s.walls(0, 1, 0, 12, 4, 8, c('tileTeal'));
  s.box(1, 2, 8, 4, 3, 8, c('glassAmber')); s.box(8, 2, 8, 11, 3, 8, c('glassAmber')); s.box(12, 2, 2, 12, 3, 6, c('glassAmber')); s.box(0, 2, 2, 0, 3, 3, c('winWarm')); s.box(0, 2, 5, 0, 3, 6, c('winWarm'));
  s.box(5, 1, 8, 7, 4, 8, c('plateCream')); s.box(6, 1, 8, 6, 2, 8, 0); s.set(6, 3, 8, c('glassAmber'));
  s.box(0, 5, 0, 12, 5, 8, c('plateCream')); s.box(1, 5, 1, 11, 5, 7, c('concrete')); s.box(0, 5, 8, 12, 5, 8, c('plateRed')); s.box(12, 5, 0, 12, 5, 8, c('plateRed'));
  for (const [x0, z0, x1, z1] of [[0, 9, 12, 9]]) s.box(x0, 5, z0, x1, 5, z1, c('neonRose', PLATE));
  s.walls(0, 6, 0, 12, 6, 8, c('plateCream', SLAB));
  for (const x of [3, 9]) s.set(x, 4, 4, c('lampWarm')); s.box(1, 4, 1, 11, 4, 7, c('plasterCream', PLATE, 0, true)); for (const x of [3, 9]) for (const z of [3, 6]) s.set(x, 4, z, c('lampWarm', PLATE, 0, true));
  s.box(2, 1, 2, 9, 1, 2, c('plateRed')); s.box(2, 2, 2, 9, 2, 2, c('marble', PLATE)); s.box(2, 2, 1, 6, 3, 1, 0); s.box(3, 3, 0, 9, 3, 0, c('bulbs'));
  s.set(6, 0, 9, c('soot', STAIRS, 2));
  s.thing('awning', 2.9, 3.6, 9, FRONT, { color: '#ff4f7b', color2: '#f5ecdd' }); s.thing('awning', 10.1, 3.6, 9, FRONT, { color: '#ff4f7b', color2: '#f5ecdd' });
  s.thing('neon', 6.5, 5.9, 8.5, FRONT, { text: 'COFFEE', color: '#ff7a3d', border: true });
  s.thing('table', 10, 0, 10.4); s.thing('chair', 9, 0, 10.4, RIGHT); s.thing('chair', 11, 0, 10.4, LEFT); s.thing('table', 2.6, 0, 10.4); s.thing('chair', 1.6, 0, 10.4, RIGHT);
  s.thing('table', 9.5, 1, 5.5); s.thing('chair', 8.5, 1, 5.5, RIGHT); s.thing('chair', 10.5, 1, 5.5, LEFT);
}

function glasshouse(s) {
  s.walls(0, 0, 0, 8, 0, 12, c('white')); s.box(1, 0, 1, 7, 0, 11, c('flag', PLATE));
  s.walls(0, 1, 0, 8, 3, 12, c('glassFrost'));
  for (const z of [0, 4, 8, 12]) for (const x of [0, 8]) s.box(x, 1, z, x, 3, z, c('copperOld'));
  s.walls(0, 4, 0, 8, 4, 12, c('copperOld'));
  s.roofZ(0, 8, 0, 12, 5, 'glass', [0, 12], c('glassFrost'));
  for (const z of [0, 4, 8, 12]) for (let i = 0; i < 4; i++) { s.set(i, 5 + i, z, c('copperOld', SLOPE, 1)); s.set(8 - i, 5 + i, z, c('copperOld', SLOPE, 3)); }
  s.box(4, 9, 0, 4, 9, 12, c('copperOld', SLAB));
  s.box(4, 1, 12, 4, 2, 12, 0); s.set(4, 0, 12, c('flag', PLATE)); for (const x of [3, 5]) s.box(x, 1, 12, x, 3, 12, c('copperOld')); s.set(4, 3, 12, c('glassTeal'));
  for (const x of [1, 7]) { s.box(x, 0, 1, x, 0, 11, c('white')); s.box(x, 0, 2, x, 0, 10, c('dirt')); }
  const plants = ['blossom', 'spring', 'mushroom', 'gold', 'blossom', 'spring', 'mushroom', 'blossom', 'gold'];
  plants.forEach((p, i) => { s.set(1, 1, 2 + i, c(p, i % 3 === 1 ? 0 : SLAB)); s.set(7, 1, 10 - i, c(p, i % 3 === 1 ? 0 : SLAB)); if (i % 3 === 1) { s.set(1, 2, 2 + i, c(p, SLAB)); s.set(7, 2, 10 - i, c(p, SLAB)); } });
  for (const z of [3, 6, 9]) { s.set(4, 8, z, c('copperOld', POST)); s.set(4, 7, z, c('candle')); }
  s.thing('planter', 4.5, 0.13, 1.9, FRONT, { color: '#ff4f7b' });
}

// ── towers ────────────────────────────────────────────────────────────────

function lighthouse(s) {
  const m = 6, radius = y => (y < 6 ? 4.4 : y < 12 ? 3.7 : 3.2);
  s.disc(m, 0, m, 6.2, c('cobble')); s.disc(m, 1, m, 5.3, c('brickDark')); s.disc(m, 1, m, 4, c('flag'));
  for (let y = 2; y <= 16; y++) { const r = radius(y); s.disc(m, y, m, r, c(Math.floor((y - 2) / 3) % 2 ? 'brickPaint' : 'paperPaint'), r - 1.3); }
  for (const [y, r] of [[5, 4], [11, 3]]) s.disc(m, y, m, r, c('oak'));
  for (const [x, y, z] of [[6, 8, 9], [6, 14, 9], [9, 7, 6], [3, 13, 6], [9, 14, 6], [6, 9, 3], [3, 7, 6]]) s.box(x, y, z, x, y + 1, z, c('winWarm'));
  s.disc(m, 17, m, 5.3, c('iron')); s.disc(m, 17, m, 4.2, c('copper')); s.disc(m, 18, m, 5.3, c('grateBrass', SLAB), 4.5);
  s.tube(m, 18, 20, m, 3, c('glass'), 2.1); s.box(6, 18, 6, 6, 20, 6, c('neonBulb')); for (const [x, z] of [[5, 6], [7, 6], [6, 5], [6, 7]]) s.set(x, 19, z, c('neonBulb'));
  for (const [x, z] of [[4, 4], [8, 4], [4, 8], [8, 8]]) s.box(x, 18, z, x, 20, z, c('iron'));
  s.disc(m, 21, m, 4.2, c('roofTeal')); s.disc(m, 22, m, 3.2, c('roofTeal')); s.disc(m, 23, m, 2.2, c('roofTeal')); s.disc(m, 24, m, 1, c('roofTeal')); s.set(6, 25, 6, c('brass')); s.set(6, 26, 6, c('brass', POST));
  s.box(6, 1, 9, 6, 3, 12, 0); s.set(6, 1, 9, c('flag')); s.set(6, 1, 10, c('flag')); s.set(6, 1, 11, c('cobble', STAIRS, 2)); s.set(6, 0, 12, c('cobble', STAIRS, 2)); s.set(6, 4, 10, c('sodium')); s.box(5, 2, 10, 5, 4, 10, c('brickPaint')); s.box(7, 2, 10, 7, 4, 10, c('brickPaint')); s.box(6, 2, 10, 6, 3, 10, 0);
  // a ladder in the middle of the back wall, through every floor and out onto the gallery
  s.box(6, 2, 4, 6, 17, 4, c('rungs', PANEL, 0)); s.box(6, 2, 3, 6, 17, 3, c('brickDark')); for (const y of [4, 10, 16]) s.set(7, y, 5, c('candle'));
}

function waterTower(s) {
  const m = 5;
  for (const [x, z] of [[2, 2], [8, 2], [2, 8], [8, 8]]) { s.box(x, 0, z, x, 0, z, c('concrete')); s.box(x, 1, z, x, 8, z, c('steelDark')); }
  for (const y of [4, 8]) { s.walls(2, y, 2, 8, y, 8, c('iron')); }
  for (const z of [2, 8]) for (let i = 0; i < 3; i++) { s.set(3 + i, 1 + i, z, c('iron', SLOPE, 1)); s.set(7 - i, 1 + i, z, c('iron', SLOPE, 3)); s.set(3 + i, 5 + i, z, c('iron', SLOPE, 1)); s.set(7 - i, 5 + i, z, c('iron', SLOPE, 3)); }
  s.disc(m, 9, m, 5, c('deck')); s.disc(m, 9, m, 5, c('steelDark'), 4.2);
  for (let y = 10; y <= 15; y++) s.disc(m, y, m, 4.2, c(y === 10 || y === 15 ? 'iron' : 'shingle'), 3.2);
  s.disc(m, 10, m, 3.2, c('water')); for (let y = 11; y <= 14; y++) s.disc(m, y, m, 3.2, c('water'));
  s.disc(m, 13, m, 4.2, c('neonTeal'), 3.2);
  s.disc(m, 16, m, 5, c('roofPlum')); s.disc(m, 17, m, 3.7, c('roofPlum')); s.disc(m, 18, m, 2.3, c('roofPlum')); s.disc(m, 19, m, 1, c('roofPlum')); s.set(5, 20, 5, c('neonRed'));
  s.box(5, 0, 8, 5, 9, 8, c('rungs', PANEL, 2)); s.set(5, 9, 9, 0); s.set(5, 9, 10, c('deck'));
  s.set(5, 7, 5, c('sodium')); s.set(5, 8, 5, c('iron')); s.box(3, 8, 5, 7, 8, 5, c('iron'));
}

// ── ways ──────────────────────────────────────────────────────────────────

function bridge(s) {
  const top = [0, 1, 2, 2, 2, 3, 3, 3, 3, 3, 3], open = [3, 3, 3, 2, 1, 0];      // height of the way, height of the arch from its middle outwards
  for (let x = 0; x <= 22; x++) {
    const left = x <= 11, k = Math.min(x, 22 - x), t = top[Math.min(k, 10)], climbs = k === 0 || t > top[k - 1], up = left ? 1 : 3, dx = Math.abs(x - 11), room = open[dx] ?? -1;
    for (let y = Math.max(0, room); y <= t; y++) s.box(x, y, 0, x, y, 6, c('brick'));
    s.box(x, t, 1, x, t, 5, climbs ? c('flag', SLOPE, up) : c('flag'));
    for (const z of [0, 6]) {
      if (climbs) { s.set(x, t, z, c('brick')); s.set(x, t + 1, z, c('lime', SLOPE, up)); } else s.set(x, t + 1, z, c('lime', SLAB));
      if (room >= 0 && room < 3) s.set(x, room, z, c('lime', SLOPE, left ? 3 : 1, true)); else if (room === 3) s.set(x, 3, z, c('lime'));
    }
    if (room >= 0 && room < 3) s.box(x, room, 1, x, room, 5, c('brick', SLOPE, left ? 3 : 1, true));
  }
  for (const x of [3, 9, 13, 19]) for (const z of [0, 6]) { const y = top[Math.min(x, 22 - x, 10)] + 1; s.set(x, y, z, c('brickDark')); s.set(x, y + 1, z, c('iron', POST)); s.set(x, y + 2, z, c('sodium')); s.set(x, y + 3, z, c('iron', PLATE)); }
}

function grandStairs(s) {
  for (let i = 0; i < 7; i++) {
    const z = 13 - i - (i > 3 ? 2 : 0);
    s.box(1, 0, z, 11, i, z, c('marble')); s.box(1, i, z, 11, i, z, c('marble', STAIRS, 2)); s.box(5, i, z, 7, i, z, c('carpet', STAIRS, 2)); s.box(4, i, z, 4, i, z, c('brass', STAIRS, 2)); s.box(8, i, z, 8, i, z, c('brass', STAIRS, 2));
    for (const x of [0, 12]) { s.box(x, 0, z, x, i + 1, z, c('marbleGreen')); s.set(x, i + 2, z, c('brass', SLAB)); }
  }
  const flat = (y, z0, z1) => { s.box(1, 0, z0, 11, y, z1, c('marble')); s.box(5, y, z0, 7, y, z1, c('carpet')); for (const x of [4, 8]) s.box(x, y, z0, x, y, z1, c('brass')); for (const x of [0, 12]) { s.box(x, 0, z0, x, y + 1, z1, c('marbleGreen')); s.box(x, y + 2, z0, x, y + 2, z1, c('brass', SLAB)); } };
  flat(3, 8, 9); flat(6, 0, 4);
  s.box(3, 0, 0, 9, 4, 4, 0); s.box(3, 0, 0, 9, 0, 4, c('terrazzoNight', PLATE)); s.walls(2, 0, 0, 10, 4, 5, c('marble')); s.box(3, 0, 0, 9, 4, 0, 0); s.box(3, 5, 0, 9, 5, 0, c('bulbs')); s.box(4, 4, 2, 8, 4, 2, c('lampWarm', PLATE, 0, true));
  for (const [x, y, z] of [[0, 2, 13], [12, 2, 13], [0, 5, 9], [12, 5, 9], [0, 8, 4], [12, 8, 4]]) { s.box(x, y, z, x, y, z, c('marbleGreen')); s.set(x, y + 1, z, c('lampWarm')); s.set(x, y + 2, z, c('brass', PLATE)); }
  s.box(1, 7, 0, 11, 7, 0, c('grateBrass', PANEL, 0));
}

// ── stages and pavilions ──────────────────────────────────────────────────

function bandstand(s) {
  const m = 6;
  s.disc(m, 0, m, 6.3, c('lime')); s.disc(m, 0, m, 5.3, c('terrazzoRose')); s.disc(m, 0, m, 2, c('brass')); s.disc(m, 0, m, 1.1, c('terrazzoNight'));
  const posts = [[6, 1], [6, 11], [1, 6], [11, 6], [2, 3], [3, 2], [10, 3], [9, 2], [2, 9], [3, 10], [10, 9], [9, 10]];
  for (const [x, z] of posts) { s.box(x, 1, z, x, 4, z, c('plateCream', POST)); s.set(x, 1, z, c('plateCream')); s.set(x, 4, z, c('brass')); }
  for (const [x, z] of [[6, 11]]) s.box(x, 1, z, x, 4, z, 0);
  s.disc(m, 5, m, 5.4, c('bulbs'), 4.3); s.disc(m, 5, m, 6.3, c('copperOld', SLAB, 0, true), 5.4);
  s.disc(m, 6, m, 6.3, c('copperOld')); s.disc(m, 6, m, 4.6, 0); s.disc(m, 7, m, 5.1, c('copperOld'), 3.2); s.disc(m, 8, m, 3.7, c('copperOld'), 1.5); s.disc(m, 9, m, 2.1, c('copperOld')); s.set(6, 10, 6, c('brass')); s.set(6, 11, 6, c('neonBulb'));
  s.set(6, 8, 6, c('brass', POST)); s.set(6, 7, 6, c('lampWarm')); for (const [x, z] of [[5, 6], [7, 6], [6, 5], [6, 7]]) s.set(x, 7, z, c('candle'));
  s.box(5, 0, 12, 7, 0, 12, c('lime', STAIRS, 2));
}

function openStage(s) {
  s.box(0, 0, 0, 18, 0, 8, c('ebony')); s.box(1, 0, 1, 17, 0, 8, c('deck')); s.box(1, 0, 9, 17, 0, 9, c('plateRed')); s.box(2, 0, 9, 16, 0, 9, c('bulbsChase'));
  s.box(0, 1, 0, 18, 7, 0, c('ink')); s.box(1, 1, 1, 17, 7, 1, c('velvetInk'));
  for (const x of [0, 18]) s.box(x, 1, 0, x, 8, 7, c('ink'));
  for (let x = 1; x <= 17; x++) { const long = Math.abs(x - 9); if (long > 5) s.box(x, 1, 6 - (x % 2), x, 7, 6 - (x % 2), c('velvetRed')); else s.box(x, 7 - (long > 3 ? 1 : 0), 6 - (x % 2), x, 7, 6 - (x % 2), c('velvetRed')); }
  for (const x of [1, 17]) s.box(x, 1, 7, x, 8, 7, c('bulbs'));
  s.box(0, 8, 0, 18, 8, 7, c('steelDark')); s.box(1, 8, 7, 17, 8, 7, c('bulbs')); s.box(0, 9, 7, 18, 10, 7, c('plateRed')); s.box(0, 11, 7, 18, 11, 7, c('neonAmber', SLAB)); s.box(3, 11, 7, 15, 11, 7, c('plateRed')); s.box(3, 12, 7, 15, 12, 7, c('neonAmber', SLAB));
  for (const [x, lamp] of [[4, 'neonRose'], [7, 'neonViolet'], [11, 'neonSky'], [14, 'neonRose']]) s.set(x, 7, 3, c(lamp));
  s.box(8, 0, 10, 10, 0, 10, c('deck', STAIRS, 2)); s.box(8, 0, 9, 10, 0, 9, c('deck'));
  s.thing('marquee', 9.5, 9.25, 8, FRONT, { text: 'TONIGHT: YOU', color: '#0d1020', back: '#ffd27a', frame: '#ff7a3d' });
}

function fountain(s) {
  const m = 7;
  s.disc(m, 0, m, 7.2, c('flag')); s.disc(m, 0, m, 6, c('terrazzoTeal')); s.disc(m, 1, m, 6, c('marble'), 4.7); s.disc(m, 0, m, 4.7, c('tileInk')); s.disc(m, 1, m, 4.7, c('water'));
  for (const [x, z] of [[7, 3], [7, 11], [3, 7], [11, 7], [4, 4], [10, 4], [4, 10], [10, 10]]) s.set(x, 0, z, c('neonTeal'));
  s.disc(m, 1, m, 1.5, c('marble')); s.box(7, 2, 7, 7, 3, 7, c('marble')); s.disc(m, 4, m, 3.1, c('marble', SLAB, 0, true), 2.3); s.disc(m, 4, m, 2.3, c('marble', SLAB, 0, true)); s.disc(m, 5, m, 3.1, c('marble', SLAB), 2.3); s.disc(m, 5, m, 2.3, c('water', SLAB));
  s.set(7, 5, 7, c('marble')); s.set(7, 6, 7, c('crystal')); s.set(7, 7, 7, c('crystal', POST));
  for (const [x, z] of [[7, 3], [7, 11], [3, 7], [11, 7]]) s.box(x, 2, z, x, 4, z, c('water', POST));
  for (const [x, z] of [[1, 7], [13, 7], [7, 1], [7, 13]]) { s.set(x, 2, z, c('brass', PLATE)); }
  for (const [x, z] of [[3, 3], [11, 3], [3, 11], [11, 11]]) { s.set(x, 2, z, c('candle')); s.set(x, 3, z, c('brass', PLATE)); }
}

// ── at the kerb ───────────────────────────────────────────────────────────

function kiosk(s) {
  const m = 3;
  s.disc(m, 0, m, 3.2, c('terrazzoNight'));
  for (let y = 1; y <= 4; y++) s.disc(m, y, m, 2.3, c(y === 1 ? 'plankTeal' : 'glassAmber'), 1.5);
  for (const [x, z] of [[1, 2], [1, 4], [5, 2], [5, 4], [2, 1], [4, 1], [2, 5], [4, 5]]) s.box(x, 1, z, x, 4, z, c('plankTeal'));
  s.box(2, 2, 5, 4, 3, 5, 0); s.box(2, 1, 5, 4, 1, 5, c('plankTeal')); s.box(2, 2, 5, 4, 2, 5, c('brass', PLATE)); s.box(2, 4, 5, 4, 4, 5, c('bulbs'));
  s.box(3, 1, 1, 3, 2, 1, 0); s.set(3, 3, 1, c('glassAmber')); s.set(3, 4, 3, c('lampWarm')); s.set(1, 1, 3, c('screenAmber')); s.set(5, 1, 3, c('screenAmber'));
  s.disc(m, 5, m, 3.7, c('awningTeal')); s.box(1, 5, 6, 5, 5, 6, c('awningTeal', SLOPE, 2)); s.box(1, 5, 0, 5, 5, 0, c('awningTeal', SLOPE, 0)); s.box(0, 5, 1, 0, 5, 5, c('awningTeal', SLOPE, 1)); s.box(6, 5, 1, 6, 5, 5, c('awningTeal', SLOPE, 3));
  s.disc(m, 6, m, 2.3, c('brass')); s.disc(m, 7, m, 1.1, c('neonBulb')); s.set(3, 8, 3, c('brass', POST));
}

function shelter(s) {
  s.box(0, 0, 0, 8, 0, 3, c('terrazzoNight', SLAB)); s.box(0, 0, 3, 8, 0, 3, c('brass', SLAB));
  for (const x of [0, 4, 8]) s.box(x, 1, 0, x, 3, 0, c('steelDark')); for (const x of [1, 2, 3, 5, 6, 7]) s.box(x, 1, 0, x, 3, 0, c('glassRibbed', PANEL, 0));
  s.box(0, 1, 1, 0, 3, 1, c('glassRibbed', PANEL, 1)); s.box(8, 1, 1, 8, 3, 2, c('screenAmber')); s.box(8, 0, 1, 8, 0, 2, c('steelDark'));
  s.box(0, 4, 0, 8, 4, 3, c('inkEnamel')); s.box(0, 4, 3, 8, 4, 3, c('neonAmber', SLAB)); s.box(0, 4, 1, 0, 4, 2, c('neonAmber', SLAB)); s.box(8, 4, 1, 8, 4, 2, c('neonAmber', SLAB)); s.box(1, 4, 1, 7, 4, 2, c('lampWarm', PLATE, 0, true)); s.box(0, 5, 0, 8, 5, 3, c('inkEnamel', PLATE));
  s.set(0, 1, 3, c('steelDark', POST)); s.box(0, 1, 3, 0, 3, 3, c('steelDark', POST));
  s.thing('bench', 2.3, 0.5, 1, FRONT, { color: '#a5532f' }); s.thing('bench', 5.4, 0.5, 1, FRONT, { color: '#a5532f' });
}

/** name, title, group, words, size, drawing */
const LIST = [
  ['gate', 'Lantern gate', 'Gates', 'Two red posts, a tiled roof and paper lanterns to walk under.', [11, 9, 3], lanternGate],
  ['moon-gate', 'Moon gate', 'Gates', 'A round doorway with a ring of light in a wall of teal brick.', [13, 11, 3], moonGate],
  ['bulb-arch', 'Bulb arch', 'Gates', 'The way into a fair. Change the words on the sign.', [13, 12, 4], bulbArch],
  ['cottage', 'Cottage', 'Houses', 'Timber, plaster and a clay roof. Somebody left the light on.', [13, 12, 10], cottage],
  ['town-house', 'Town house', 'Houses', 'Three floors over a bookshop, with a stepped gable. A ladder goes up inside.', [9, 19, 10], townHouse],
  ['cafe', 'Corner café', 'Houses', 'Big panes, a red counter and two tables on the pavement.', [13, 8, 12], cafe],
  ['glasshouse', 'Glasshouse', 'Houses', 'Copper ribs over beds that glow at night.', [9, 10, 13], glasshouse],
  ['lighthouse', 'Lighthouse', 'Towers', 'Climb the ladder inside to the gallery and see who is coming.', [13, 27, 13], lighthouse],
  ['water-tower', 'Water tower', 'Towers', 'Full to the brim, with a ring of neon that the whole district knows.', [11, 21, 11], waterTower],
  ['bridge', 'Humpback bridge', 'Ways', 'Stone, seven metres wide, with room for a boat below.', [23, 8, 7], bridge],
  ['grand-stairs', 'Grand stairs', 'Ways', 'Seven metres up on a red carpet, with a small hall behind.', [13, 11, 14], grandStairs],
  ['bandstand', 'Bandstand', 'Stages', 'A round floor under a copper roof, for four players or two dancers.', [13, 12, 13], bandstand],
  ['open-stage', 'Open stage', 'Stages', 'Curtains, footlights and a sign with your name on it, if you like.', [19, 13, 11], openStage],
  ['fountain', 'Fountain', 'Street', 'Four jets into a lit basin, with a rim that is just right for sitting.', [15, 8, 15], fountain],
  ['kiosk', 'Kiosk', 'Street', 'News, tickets, sweets. Step in from behind.', [7, 9, 7], kiosk],
  ['shelter', 'Tram shelter', 'Street', 'Two benches out of the rain and a board that knows the time.', [9, 6, 4], shelter],
];

export const STARTERS = LIST.map(([name, title, group, about, size, drawing]) => {
  let packed = null;                     // drawn when it is first asked for, and only once
  return {
    id: `build:${name}`, title, group, about, size,
    clip() {
      if (!packed) { const s = new Sheet(...size); drawing(s); packed = packClip(s.clip); }
      return packed;
    },
  };
});
