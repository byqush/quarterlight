// The Light Library. A round tower of books. Stairs lead to the first gallery; from there on each floor weighs less (LIBRARY in
// shared/props-stage.js) and the next gallery steps back, so the way up is a jump from the railing. At the top one jump crosses the dome.
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { LIBRARY } from '../../shared/props-stage.js';

const { SLAB } = SHAPE;
const C = 32, { r: R, floors, dome } = LIBRARY;
const TURN = Math.PI * 2;
const SPINES = ['cloth-rose', 'cloth-teal', 'cloth-ember', 'cloth-navy', 'cloth-moss', 'cloth-paper'];
const RUGS = ['carpet-theatre', 'velvet-red', 'velvet-plum', 'velvet-teal', 'velvet-ink'];

/** Calls fn(x, z, d, a) for every cell whose distance from the axis lies between two radii. */
function ring(from, to, fn) {
  for (let z = C - 19; z <= C + 19; z++) for (let x = C - 19; x <= C + 19; x++) {
    const d = Math.hypot(x - C, z - C);
    if (d >= from && d <= to) fn(x, z, d, Math.atan2(x - C, z - C));
  }
}

function tower(w, b) {
  const stone = b('sandstone'), ink = b('paint-ink');
  w.cylinder(C, 0, C, R + 3, dome, stone);
  w.cylinder(C, floors[0].y, C, R, dome, 0);
  // the dome: a night of dark plaster with ribs of brass, an eye open to the sky
  for (let y = dome; y < 62; y++) {
    const h = (y - dome) / 19, r = (R + 1) * Math.sqrt(Math.max(0, 1 - h * h));
    ring(Math.max(3, r - 0.6), r + 2.2, (x, z, d, a) => {
      const inner = d < r + 0.6, rib = Math.abs(Math.sin(a * 4)) < 0.6 / Math.max(d, 1);
      w.set(x, y, z, !inner ? stone : rib ? b('brass') : ink);
    });
  }
}

function floor(w, b, i) {
  const { y, hole } = floors[i], next = floors[i + 1]?.y ?? dome, wood = b(i % 2 ? 'plank-walnut' : 'plank-ebony');
  if (i === 0) {
    ring(0, R, (x, z, d) => w.set(x, y - 1, z, b(d < 3 ? 'marble-white' : d < 4 ? 'brass' : d < 8 ? 'marble-floor' : d < 9 ? 'brass' : 'parquet')));
  } else {
    ring(hole + 0.5, R, (x, z, d) => w.set(x, y - 1, z, d < hole + 1.5 ? b('brass') : d < hole + 3.4 ? b(RUGS[i]) : b('parquet')));
    ring(hole + 0.5, hole + 1.5, (x, z) => w.set(x, y - 2, z, b('plank-walnut', SLAB, 0, true)));
    // a row of small lamps under the edge shows from below how far the next gallery is
    for (let k = 0; k < 16; k++) { const a = k / 16 * TURN, x = Math.round(C + Math.sin(a) * (hole + 1)), z = Math.round(C + Math.cos(a) * (hole + 1)); w.set(x, y - 2, z, b('lamp-candle', SLAB, 0, true)); }
  }
  // the wall behind the shelves (client/stage/sets.js) has the colours of books too: that is what a miniature of this world shows
  ring(R + 0.01, R + 1, (x, z, d, a) => {
    const post = Math.abs(Math.sin(a * 8)) < 0.075;
    for (let k = y; k < next; k++) {
      const shelf = (k - y) % 3 === 2, high = k - y > 8;
      w.set(x, k, z, post ? wood : shelf || high ? b('plank-walnut') : b(SPINES[(x * 7 + z * 13 + k * 5 + i * 3) % 6]));
    }
  });
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * TURN, x = C + 0.5 + Math.sin(a) * (R - 0.78), z = C + 0.5 + Math.cos(a) * (R - 0.78);
    if (i === 0 && (k === 3 || k === 4 || k === 0)) continue;
    w.prop('core:lamp-wall', x, y + 2.6, z, { yaw: a + Math.PI });
  }
}

/** Twelve steps along the wall, from the hall to the first gallery. */
function stairs(w, b) {
  const y = floors[0].y, rise = floors[1].y - y, from = 0.62, to = 2.35;
  ring(R - 3, R + 0.4, (x, z, d, a) => {
    if (a < from || a > to) return;
    const h = Math.min(rise, (a - from) / (to - from) * (rise + 0.9)), half = Math.floor(h * 2) / 2, full = Math.floor(half);
    w.box(x, y + rise - 2, z, x, y + rise - 1, z, 0);
    if (full > 0) { w.box(x, y, z, x, y + full - 1, z, b('plank-walnut')); if (half === full) w.set(x, y + full - 1, z, b('marble-white')); }
    if (half > full) w.set(x, y + full, z, b('marble-white', SLAB));
  });
}

/** From the first gallery on: a heap of large books half way up, for those who do not trust the air yet. */
function heaps(w, b) {
  const y = floors[1].y;
  for (const a of [Math.PI, -Math.PI / 2, 0]) {
    const x = Math.round(C + Math.sin(a) * 7), z = Math.round(C + Math.cos(a) * 7);
    w.box(x, y, z, x, y, z, b('cloth-ember'));
    w.set(x, y + 1, z, b('cloth-teal'));
    w.set(x, y + 2, z, b('cloth-paper', SLAB));
  }
}

function hall(w, b) {
  const y = floors[0].y;
  for (const [a, r] of [[-1.05, 7.5], [-2.05, 7.5], [2.75, 8]]) {
    const x = C + 0.5 + Math.sin(a) * r, z = C + 0.5 + Math.cos(a) * r;
    w.prop('core:table', x, y, z, { scale: 1.25, data: { color: '#6f4f33' } });
    w.prop('worlds:reading-lamp', x, y + 0.965, z, { yaw: a + Math.PI, scale: 1.1 });
    for (const s of [-1, 1]) w.prop('worlds:seat', x + Math.cos(a) * 1.25 * s, y, z - Math.sin(a) * 1.25 * s, { yaw: a - s * Math.PI / 2, data: { color: '#2f7a5c' } });
  }
  w.prop('core:portal', C + 0.5, y, C + 0.5 + 13, { yaw: Math.PI, data: { world: 'overglass', accent: '#ffd27a' } });
  w.prop('worlds:guest-book', C - 3.4, y, C + 11.9, { yaw: Math.PI - 0.35, data: { cover: '#2f7a5c' } });
  // what one weighs up there, on the edge of each gallery, to be read from below
  floors.slice(1).forEach((f, i) => w.prop('core:neon', C + 0.5, f.y - 1.6, C + 1.02 - Math.ceil(f.hole + 0.5), { data: { text: `${Math.round(f.g / floors[0].g * 100)} %`, color: ['#ff7a3d', '#ffd27a', '#38d6c4', '#6aa8ff'][i], border: false } }));
}

export default {
  ...stageTemplate('worlds:light-library'),
  version: 1,
  size: [2, 2, 2],
  env: {
    time: 21.5, zenith: '#0a1030', horizon: '#3a2a55', ground: '#120e22', sun: '#9fb4ff', sunPower: 0.4, ambient: 0.5,
    fog: '#1d1630', fogDensity: 0.004, stars: 1, clouds: 0, weather: 'clear', wind: [0, 0], bloom: 1.05, ambience: '',
  },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -10, maxPlayers: 40 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    w.box(0, 0, 0, 63, 0, 63, b('grass-dusk'));
    tower(w, b);
    for (let i = 0; i < floors.length; i++) floor(w, b, i);
    stairs(w, b);
    heaps(w, b);
    hall(w, b);
    w.spawn(C + 0.5, floors[0].y, C + 0.5 + 6.5, 0);
  },
};
