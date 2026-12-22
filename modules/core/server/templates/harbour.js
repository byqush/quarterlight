// A small quay town at night. You arrive on the pier, with the lit row of houses across the water.
import { SHAPE } from '../../../../shared/cells.js';
import { blocks, Ground, scatter, along, gable, smooth, mix } from './lib.js';

const LEVEL = 20;               // free cells below this hold water
const QUAY = 23;                // the street along the water
const SHORE = 108;              // z of the quay wall
const WALLS = ['plaster-cream', 'plaster-ochre', 'plaster-rose', 'plaster-teal', 'brick-red', 'plank-white', 'plank-teal', 'brick-white', 'plaster-grey'];
const ROOFS = ['roof-clay', 'roof-slate', 'roof-plum', 'roof-clay'];

/** A narrow town house whose front looks along +Z. The ground floor is open to walk into. */
function house(w, b, random, { x, z, width, depth, y, floors, wall, roof, shop }) {
  const x1 = x + width - 1, z0 = z - depth + 1, top = y + 4 + (floors - 1) * 3, face = b(wall), trim = b(wall.startsWith('plank') ? 'paint-paper' : 'plank-white');
  w.box(x, y - 4, z0, x1, y - 1, z, b('stone-brick-dark'));
  w.hollow(x, y - 1, z0, x1, top, z, face, 0);
  w.box(x + 1, y - 1, z0 + 1, x1 - 1, y - 1, z - 1, b('plank-oak'));
  for (let f = 1; f < floors; f++) {
    const fy = y + 1 + f * 3;
    w.box(x + 1, fy - 1, z0 + 1, x1 - 1, fy - 1, z - 1, b('plank-oak'));
    w.box(x, fy - 1, z, x1, fy - 1, z, trim);
    for (let i = x + 1 + (width % 2); i < x1; i += 2) {
      const lit = random();
      for (const wz of [z, z0]) w.set(i, fy + 1, wz, b(lit < 0.55 ? 'window-warm' : lit < 0.62 ? 'window-cool' : 'window-dark'));
    }
  }
  const door = x + (random.chance(0.5) ? 1 : width - 3), wide = shop ? [x + 1, x1 - 1] : [x + 2, x1 - 2];
  for (let i = wide[0]; i <= wide[1]; i++) if (i < door || i > door + 1) w.box(i, y + (shop ? 1 : 1), z, i, y + 2, z, shop ? b('glass') : b('window-warm'));
  w.box(door, y, z, door + 1, y + 2, z, 0);
  w.set(x + (width >> 1), y + 3, z0 + (depth >> 1), b('lamp-warm', SHAPE.SLAB, 0, true));
  if (random.chance(0.55)) gable(w, b, x, top, z0, x1, z, roof, face, false);
  else gable(w, b, x, top, z0, x1, z, roof, face, true);
  const cx = x + random.int(1, width - 2);
  w.box(cx, top, z0 + 1, cx, top + Math.min(width, depth) / 2 + 2, z0 + 1, b('brick-soot'));
  return { door: door + 1, x, x1, y, z, top };
}

/** A fishing boat along x or z, floating at the water line. */
function boat(w, b, x, z, along, length, paint) {
  const put = (u, y, v, c) => (along === 'x' ? w.set(x + u, y, z + v, c) : w.set(x + v, y, z + u, c)), hull = b(paint), deck = b('plank-oak');
  for (let u = 0; u < length; u++) {
    const half = u < 3 ? u * 0.7 : u > length - 2 ? 1.5 : 2.2;
    for (let v = -3; v <= 3; v++) {
      if (Math.abs(v) > half) continue;
      put(u, LEVEL - 2, v, hull);
      put(u, LEVEL - 1, v, Math.abs(v) + 1 > half || u === 0 || u === length - 1 ? hull : deck);
      if (Math.abs(v) + 1 > half || u === 0 || u === length - 1) put(u, LEVEL, v, b('paint-paper', SHAPE.SLAB));
    }
  }
  const c = Math.round(length * 0.62);
  for (let u = c; u < c + 3; u++) for (let v = -1; v <= 1; v++) { put(u, LEVEL, v, b('plank-white')); put(u, LEVEL + 1, v, b('window-warm')); put(u, LEVEL + 2, v, b(paint, SHAPE.SLAB)); }
  for (let y = LEVEL; y < LEVEL + 8; y++) put(c - 2, y, 0, b('log-pine', SHAPE.POST));
  put(c - 2, LEVEL + 8, 0, b('lamp-sodium', SHAPE.SLAB));
}

function lighthouse(w, b, x, z, y) {
  for (let j = 0; j < 26; j++) w.cylinder(x, y + j, z, 4.6 - j * 0.075, 1, b(Math.floor(j / 5) % 2 ? 'paint-brick' : 'paint-paper'), { hollow: 1.4 });
  w.box(x - 1, y, z - 6, x, y + 2, z - 3, 0);
  for (let j = 0; j < 52; j++) {                                        // a winding stair inside
    const a = j * 0.42, sx = Math.round(x + Math.cos(a) * 1.7), sz = Math.round(z + Math.sin(a) * 1.7);
    w.set(sx, y + Math.floor(j / 2), sz, b('plank-walnut', SHAPE.SLAB, 0, j % 2 === 1));
  }
  w.cylinder(x, y + 26, z, 5, 1, b('tread'), { hollow: 3.4 });
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; w.set(Math.round(x + Math.cos(a) * 5), y + 27, Math.round(z + Math.sin(a) * 5), b('iron', SHAPE.POST)); }
  w.cylinder(x, y + 27, z, 2.6, 4, b('glass'), { hollow: 1 });
  w.cylinder(x, y + 28, z, 1, 2, b('lamp-warm'));
  w.cylinder(x, y + 31, z, 3.2, 1, b('paint-brick'));
  w.cylinder(x, y + 32, z, 2, 1, b('paint-brick'));
  w.set(x, y + 33, z, b('brass', SHAPE.POST));
}

export const harbour = {
  id: 'core:harbour', title: 'Night Harbour', version: 1, size: [7, 3, 7],
  blurb: 'Lit windows, wet cobbles, a row of boats and a lighthouse that never sleeps.',
  env: {
    time: 20.6, zenith: '#070b22', horizon: '#3b3560', ground: '#131528', sun: '#9fb4ff', fog: '#1c2140', fogDensity: 0.005,
    ambient: 0.6, stars: 1, clouds: 0.35, weather: 'rain', wind: [0.4, 0.2],
  },
  generate(w) {
    const b = blocks(w), { noise } = w, random = w.rng.fork('harbour'), [sx, , sz] = w.size;
    const g = new Ground(w, (x, z) => {
      const back = QUAY + smooth(92, 30, z) * 24 + noise.fbm2(x / 34, z / 34, 3) * 5 * smooth(84, 60, z);
      const sea = 9 + noise.fbm2(x / 26, z / 26, 2) * 3;
      const coast = SHORE + (smooth(30, 4, x) + smooth(sx - 30, sx - 4, x)) * 46 + noise.noise2(x / 14, 3) * 3 * (smooth(34, 14, x) + smooth(sx - 34, sx - 14, x));
      return mix(sea, back, smooth(coast + 5, coast - 1, z));
    });
    const grass = { top: b('grass-dusk'), slab: b('grass-dusk', SHAPE.SLAB), under: b('dirt'), base: b('stone') };
    const bank = { top: b('gravel'), slab: b('gravel', SHAPE.SLAB), under: b('gravel'), base: b('stone') };
    g.build((x, z, h) => (h < LEVEL + 1.5 ? bank : grass), { water: { level: LEVEL, cell: b('water') } });

    // quay, street and steps down to the water
    w.box(26, 6, 92, sx - 27, QUAY - 2, SHORE, b('stone-brick-dark'));
    w.box(26, QUAY - 1, 92, sx - 27, QUAY - 1, SHORE, b('cobble-dark'));
    w.box(26, QUAY, 92, sx - 27, QUAY + 12, SHORE, 0);
    w.box(26, QUAY - 1, SHORE - 1, sx - 27, QUAY - 1, SHORE, b('kerb'));
    for (let x = 30; x < sx - 30; x += 6) w.set(x, QUAY, SHORE, b('iron', SHAPE.POST));
    for (const s of [92, 150]) for (let i = 0; i < 5; i++) { w.box(s, QUAY - 1 - i, SHORE - 3 + i, s + 3, QUAY - 1, SHORE - 3 + i, 0); w.box(s, QUAY - 1 - i, SHORE - 3 + i, s + 3, QUAY - 1 - i, SHORE - 3 + i, b('kerb', SHAPE.STAIRS, 2)); }

    // three rows of houses, each higher up the hill; the lanes between them climb with the ground
    const shops = ['NIGHT FERRY', 'CHIPS', 'ROPE & LAMPS', 'THE SNUG', 'TEA', 'BAIT', 'RADIO REPAIR'], tints = ['#ff4f7b', '#ffd27a', '#38d6c4', '#ff7a3d'];
    let n = 0;
    for (const [row, z, y] of [[0, 91, QUAY], [1, 72, QUAY + 5], [2, 54, QUAY + 11]]) {
      w.box(30, y - 6, z - 12, sx - 31, y - 2, z + 5, b('stone'));
      w.box(30, y - 1, z - 12, sx - 31, y - 1, z + 5, b(row ? 'cobble' : 'cobble-dark'));
      w.box(30, y, z - 12, sx - 31, y + 26, z + 5, 0);
      let x = 32 + row * 3;
      while (x < sx - 44) {
        const width = random.int(7, 10), shop = row === 0 && n % 2 === 0;
        const h = house(w, b, random, { x, z, width, depth: random.int(9, 11), y, floors: random.int(2, row ? 3 : 4), wall: random.pick(WALLS), roof: random.pick(ROOFS), shop });
        if (shop && shops.length) {
          const color = tints[n % 4];
          w.prop('core:neon', h.x + width / 2, y + 4.05, z + 1, { data: { text: shops.shift(), color }, scale: Math.min(1, width / 9) });
          for (let i = h.x; i <= h.x1; i++) w.set(i, y + 3, z + 1, b(n % 4 ? 'awning-ink' : 'awning-red', SHAPE.SLAB));
        } else w.prop('core:lamp-wall', h.door + (h.door < h.x + width / 2 ? 1.6 : -2.6), y + 2, z + 1);
        x += width;
        n++;
        if (n % 3 === 0) {                                              // a lane with steps up to the next row
          if (row < 2) { const up = row ? 6 : 5; for (let i = 0; i < up; i++) w.box(x, y + i, z - 13 + up - 1 - i, x + 3, y + i, z - 13 + up - 1 - i, b('cobble', SHAPE.STAIRS, 2)); for (let i = 0; i < up; i++) w.box(x, y + i + 1, z - 13 + up - 1 - i, x + 3, y + i + 6, z - 13 + up - 1 - i, 0); }
          x += 4;
        }
      }
    }

    // the pier with its lighthouse
    const pier = (x0, z0, x1, z1) => { w.box(x0, 5, z0, x1, QUAY - 2, z1, b('stone-brick-dark')); w.box(x0, QUAY - 1, z0, x1, QUAY - 1, z1, b('flagstone')); };
    pier(44, SHORE, 51, 176); pier(44, 169, 100, 176); w.cylinder(104, 5, 172, 10, QUAY - 6, b('stone-brick-dark')); w.cylinder(104, QUAY - 1, 172, 10, 1, b('flagstone'));
    w.box(44, QUAY, SHORE + 1, 44, QUAY, 176, b('stone-brick', SHAPE.SLAB)); w.box(44, QUAY, 176, 97, QUAY, 176, b('stone-brick', SHAPE.SLAB));
    lighthouse(w, b, 104, 172, QUAY);
    for (let z = 116; z < 170; z += 14) w.prop('core:lamp-street', 45.4, QUAY, z, { yaw: Math.PI / 2 });
    for (let x = 60; x < 96; x += 14) w.prop('core:lamp-street', x, QUAY, 175, { yaw: Math.PI });
    w.prop('core:bench', 57, QUAY, 174.6, { yaw: Math.PI });
    w.prop('core:telescope', 66, QUAY, 170.6, { yaw: -0.4 });
    for (let x = 38; x < sx - 36; x += 13) w.prop('core:lamp-street', x, QUAY, SHORE - 1.6, { yaw: Math.PI });
    for (const [x, z, l] of [[70, 103, 'FISH'], [71.2, 103.4, 'ICE'], [70.4, 104.6, 'NETS'], [136, 104, 'ROPE'], [137.2, 104, 'LAMPS']]) w.prop('core:crate', x, QUAY, z, { yaw: x % 1, data: { label: l } });
    for (const [x, z] of [[73, 104], [134.4, 104.2], [118, 94.8], [119, 94.7]]) w.prop('core:barrel', x, QUAY, z);
    for (const x of [84, 112, 142, 168]) w.prop('core:bench', x, QUAY, SHORE - 3, { yaw: 0 });
    w.prop('core:notice-board', 60, QUAY, 104, { yaw: 0.3, data: { title: 'TIDES', text: 'Low at six, high at noon, low again when nobody is looking.\nNight ferry leaves when it is full.' } });

    // wooden jetties and the boats that belong to them
    for (const x of [78, 112, 146]) {
      w.box(x, LEVEL, SHORE + 1, x + 2, LEVEL, SHORE + 24, b('deck', SHAPE.SLAB));
      for (let z = SHORE + 3; z < SHORE + 25; z += 5) for (const p of [x - 1, x + 3]) w.box(p, 6, z, p, LEVEL + 1, z, b('log-oak', SHAPE.POST));
      for (let i = 0; i < 3; i++) { w.box(x, LEVEL + i, SHORE - 2 + 2 - i, x + 2, QUAY + 1, SHORE - i, 0); w.box(x, LEVEL + i, SHORE - i, x + 2, LEVEL + i, SHORE - i, b('kerb', SHAPE.STAIRS, 2)); }
      w.prop('core:lamp-low', x + 1.5, LEVEL + 0.5, SHORE + 23.4);
    }
    boat(w, b, 84, SHORE + 8, 'z', 13, 'plank-teal'); boat(w, b, 107, SHORE + 10, 'z', 11, 'plank-red'); boat(w, b, 152, SHORE + 7, 'z', 14, 'plank-walnut'); boat(w, b, 118, 146, 'x', 15, 'plank-red');

    along([[40, 88], [52, 60], [78, 36], [112, 26], [150, 34]], 1.2, (x, z) => { if (z < 41 || x < 30) { const y = Math.floor(g.at(x, z)); w.set(x, y - 1, z, b('gravel')); w.set(x, y, z, 0); } });
    scatter(w, random, 420, 6, (x, z) => g.at(x, z) > LEVEL + 3 && (z < 40 || x < 24 || x > sx - 25) && g.slope(x, z) < 1.2, (x, z) => {
      w.prop(random.chance(0.6) ? 'core:tree-pine' : 'core:tree-plane', x, g.feet(x, z) - 0.1, z, { yaw: random.range(0, 6.28), scale: random.range(0.8, 1.2) });
    });
    w.spawn(54, QUAY, 172, -0.62);
    w.mark('lighthouse', 104, QUAY, 172);
    w.mark('quay', 112, QUAY, 100);
  },
};
