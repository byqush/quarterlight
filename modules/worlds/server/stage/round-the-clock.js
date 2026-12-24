// Once Round the Clock. The square is the face of a clock and whoever walks on it is the hand. The face itself is laid by the browser
// (client/stage/sets.js). Colours of the sky stay at their default here on purpose: only then do they follow the hour (client/kernel/engine-env.js).
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { CLOCK, hourAt } from '../../shared/props-stage.js';

const { SLAB, PLATE, POST } = SHAPE;
const C = 32, G = CLOCK.y;                // middle cell of the square, height of the ground
const TURN = Math.PI * 2;

/** Direction of an hour on the ground: twelve is towards -Z. */
const way = h => [Math.sin(h / 12 * TURN), -Math.cos(h / 12 * TURN)];

function ground(w, b) {
  const stones = [b('paving'), b('paving'), b('stone-smooth')];
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot(x - C, z - C), town = x > C || z > C + 5, paved = d <= 22.5 || (town && Math.max(Math.abs(x - C), Math.abs(z - C)) <= 23);
    const rise = town || d < 26 ? 0 : Math.min(3, Math.floor((d - 26) / 3.5));
    w.box(x, 0, z, x, G - 2 + rise, z, b('dirt'));
    w.set(x, G - 1 + rise, z, d < 15 ? b('terrazzo') : paved ? stones[(x * 3 + z * 5) % 3] : b('grass'));
  }
}

/** How many of ten windows are lit at a place on the dial: none until three, then more from house to house, all of them after eight. */
const litAt = h => Math.max(0, Math.min(10, Math.round((h - 3) * 2.1)));

/** A house in a row. Its front runs along x or z; out says to which side the square lies. */
function house(w, b, { at: [x0, z0], along, out, len, high, skin, trim, roof, door, sign, color }) {
  const mid = along === 'x' ? [x0 + len / 2, z0] : [x0, z0 + len / 2], share = litAt(hourAt(mid[0] + 0.5, mid[1] + 0.5));
  const pane = n => (n * 7 % 10 < share ? 'window-warm' : 'window-dark');
  const put = (u, v, y, c) => (along === 'x' ? w.set(x0 + u, G + y, z0 - out * v, c) : w.set(x0 - out * v, G + y, z0 + u, c));
  const deep = 6, top = high * 4, gate = 1 + (len * 3) % (len - 4);
  for (let u = 0; u < len; u++) for (let v = 0; v < deep; v++) {
    const edge = v === 0 || v === deep - 1 || u === 0 || u === len - 1;
    put(u, v, -1, b('stone-smooth'));
    if (edge) for (let y = 0; y <= top; y++) put(u, v, y, b(y === 0 ? 'stone-smooth' : y === 3 || y === top ? trim : skin));
    put(u, v, top + 1, b(edge ? trim : roof, edge ? SLAB : 0));
    if (!edge && v > 1 && v < deep - 2 && u > 1 && u < len - 2) put(u, v, top + 2, b(roof));
    else if (!edge) put(u, v, top + 2, b(roof, SLAB));
  }
  for (let u = 1; u < len - 1; u++) {
    const gateway = u === gate || u === gate + 1;
    put(u, 0, 0, b(gateway ? door : 'stone-smooth'));
    const shop = share > 1 ? 'window-warm' : 'window-dark';                          // the shops are the first to put the light on
    put(u, 0, 1, b(gateway ? door : shop));
    put(u, 0, 2, b(shop));
    for (let f = 1; f < high; f++) {
      if (u % 3 === 0) continue;
      const cell = pane(Math.floor(u / 3) * 3 + f * 4 + len);
      for (const y of [1, 2]) put(u, 0, f * 4 + y, b(cell));
      put(u, -1, f * 4, b(trim, PLATE));
    }
  }
  for (let u = 0; u < len; u++) put(u, -1, top, b(trim, SLAB, 0, true));
  if (!sign) return;
  const yaw = along === 'x' ? (out > 0 ? 0 : Math.PI) : out * Math.PI / 2, face = 0.5 + 0.5 * out;
  const place = (type, u, y, data) => (along === 'x' ? w.prop(type, x0 + u, G + y, z0 + face, { yaw, data }) : w.prop(type, x0 + face, G + y, z0 + u, { yaw, data }));
  place('core:neon', len / 2, 3.05, { text: sign, color, border: true });
  place('core:awning', gate < len / 2 ? len - 2.2 : 2.2, 2.35, { color, color2: '#f5ecdd' });
}

const TOWN = [
  { at: [52, 13], along: 'z', out: -1, len: 9, high: 3, skin: 'brick-red', trim: 'plaster-cream', roof: 'roof-slate', door: 'plank-teal', sign: 'BREAD', color: '#ff7a3d' },
  { at: [54, 22], along: 'z', out: -1, len: 11, high: 4, skin: 'plaster-ochre', trim: 'plaster-cream', roof: 'roof-clay', door: 'plank-red' },
  { at: [54, 33], along: 'z', out: -1, len: 10, high: 3, skin: 'brick-cream', trim: 'plaster-rose', roof: 'roof-plum', door: 'plank-walnut', sign: 'SHOES', color: '#38d6c4' },
  { at: [52, 43], along: 'z', out: -1, len: 9, high: 3, skin: 'plaster-teal', trim: 'plaster-cream', roof: 'roof-slate', door: 'plank-walnut' },
  { at: [44, 52], along: 'x', out: -1, len: 8, high: 4, skin: 'brick-ink', trim: 'plaster-dusk', roof: 'roof-teal', door: 'plank-red', sign: 'POST', color: '#ffd27a' },
  { at: [37, 54], along: 'x', out: -1, len: 7, high: 3, skin: 'plaster-rose', trim: 'plaster-cream', roof: 'roof-clay', door: 'plank-teal' },
  { at: [21, 54], along: 'x', out: -1, len: 7, high: 3, skin: 'plaster-teal', trim: 'plaster-cream', roof: 'roof-plum', door: 'plank-red' },
  { at: [12, 52], along: 'x', out: -1, len: 9, high: 4, skin: 'brick-red', trim: 'plaster-rose', roof: 'roof-slate', door: 'plank-walnut', sign: 'RECORDS', color: '#ff4f7b' },
  { at: [11, 40], along: 'z', out: 1, len: 11, high: 3, skin: 'plaster-ochre', trim: 'plaster-cream', roof: 'roof-clay', door: 'plank-teal' },
];

export default {
  ...stageTemplate('worlds:round-the-clock'),
  version: 2,
  size: [2, 1, 2],
  env: { time: 18, sunPower: 1, ambient: 0.6, fogDensity: 0.003, stars: 1, clouds: 0.3, weather: 'clear', wind: [0.6, 0.2], bloom: 1, ambience: '' },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -10, maxPlayers: 30 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    ground(w, b);
    for (const how of TOWN) house(w, b, how);

    // between half past eight and one the square is open: a balustrade, trees, and the place where the sun goes down
    for (let a = 8.55; a <= 13.05; a += 0.045) {
      const [dx, dz] = way(a), x = Math.round(C + dx * 21), z = Math.round(C + dz * 21), pillar = Math.round(a / 0.045) % 11 === 0;
      w.set(x, G, z, b('marble-white', pillar ? 0 : POST));
      w.set(x, G + 1, z, b('marble-white', SLAB));
    }
    for (const [h, r, type, scale] of [[9.1, 25, 'plane', 1.1], [9.8, 26.5, 'cherry', 1.2], [10.6, 24.6, 'plane', 1], [11.3, 27, 'birch', 1.2], [12.65, 26, 'cherry', 1.2]]) {
      const [dx, dz] = way(h), x = C + 0.5 + dx * r, z = C + 0.5 + dz * r;
      w.prop(`core:tree-${type}`, x, w.top(x, z), z, { yaw: h, scale });
    }

    w.prop('core:fountain', CLOCK.x, G, CLOCK.z);
    for (let h = 0; h < 12; h++) {
      const [dx, dz] = way(h + 0.5), [mx, mz] = way(h), yaw = Math.atan2(-dx, -dz);
      if (h % 2 === 0 && h > 2 && h < 10) w.prop('core:lamp-globe', C + 0.5 + dx * 17.4, G, C + 0.5 + dz * 17.4, { yaw });
      else if (h % 2) w.prop('core:bench', C + 0.5 + dx * 18.2, G, C + 0.5 + dz * 18.2, { yaw });
      if (h % 3 && h !== 11 && h !== 1) w.prop('core:planter', C + 0.5 + mx * 18.4, G, C + 0.5 + mz * 18.4, { yaw: Math.atan2(-mx, -mz), data: { color: h % 2 ? '#ff4f7b' : '#ff7a3d' } });
    }
    w.prop('core:clock', C + 0.5, G, C + 0.5 - 18, { scale: 2 });                  // twelve o'clock, large enough to be read from the six
    // six o'clock: the door home behind you, and the book
    w.box(C - 4, G, 54, C + 4, G + 6, 55, b('hedge'));
    w.box(C - 4, G + 7, 54, C + 4, G + 7, 55, b('leaves-blossom', SLAB));
    w.prop('core:portal', C + 0.5, G, 53, { yaw: Math.PI, data: { world: 'overglass', accent: '#ffd27a' } });
    w.prop('worlds:guest-book', C + 4.4, G, 51.6, { yaw: Math.PI + 0.35, data: { cover: '#2f6f8f' } });
    w.spawn(C + 0.5, G, C + 0.5 + 14.6, 0);
  },
};
