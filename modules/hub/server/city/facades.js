// The ring street: narrow houses shoulder to shoulder, each with its own width, height, material, shop, sign and roof.
import { Frame, SHAPE } from './frame.js';
import { C, FRONT, G } from './ground.js';

const STYLES = [
  { wall: 'brick-red', trim: 'limestone', cornice: 'brass' }, { wall: 'brick-soot', trim: 'brick-ochre', cornice: 'copper-old' }, { wall: 'brick-teal', trim: 'limestone', cornice: 'brass' },
  { wall: 'plaster-ochre', trim: 'plank-white', cornice: 'kerb' }, { wall: 'brick-ink', trim: 'chrome', cornice: 'chrome' }, { wall: 'plaster-dusk', trim: 'brick-rose', cornice: 'brass' },
  { wall: 'brick-cream', trim: 'brick-teal', cornice: 'copper-old' }, { wall: 'brick-brown', trim: 'limestone', cornice: 'kerb' }, { wall: 'plaster-rose', trim: 'plank-white', cornice: 'brass' },
  { wall: 'brick-rose', trim: 'brick-ink', cornice: 'chrome' }, { wall: 'concrete-warm', trim: 'tile-teal', cornice: 'kerb' },
];
const SHOPS = [
  ['TUBES & VALVES', '#ff7a3d'], ['NOODLES', '#ff4f7b'], ['SECOND SUN CAFE', '#ffd27a'], ['RECORDS', '#38d6c4'], ['HATS', '#6aa8ff'], ['LAUNDRY', '#38d6c4'], ['PHOTOS IN 1 HOUR', '#ff4f7b'], ['KEYS CUT', '#ffd27a'],
  ['SPARE PARTS', '#ff7a3d'], ['BAKERY', '#ffd27a'], ['MODEL TRAINS', '#38d6c4'], ['BOOKS', '#6aa8ff'], ['BARBER', '#ff4f7b'], ['TEA & TOAST', '#ffd27a'], ['LAMPS', '#ff7a3d'], ['FLOWERS', '#ff4f7b'],
  ['PINBALL', '#38d6c4'], ['UMBRELLAS', '#6aa8ff'], ['CLOCKS', '#ffd27a'], ['MAPS', '#38d6c4'], ['SOUP', '#ff7a3d'], ['BUTTONS', '#ff4f7b'],
];
const TALL_SIGNS = [['HOTEL', 'neon-rose'], ['RADIO', 'neon-teal'], ['CINEMA', 'neon-bulb'], ['DINER', 'neon-ember'], ['BOWL', 'neon-sky'], ['PLAY', 'neon-rose']];
const LANE = 13;                                        // distance of the houses on an avenue from its axis
const AWNINGS = ['awning-red', 'awning-teal', 'awning-ink'];

const windowOf = r => (r < 0.46 ? 'window-warm' : r < 0.52 ? 'window-rose' : r < 0.59 ? 'window-cool' : 'window-dark');

/** Shop window, door, awning, name and a lit room behind the glass. */
function shop(f, random, width, depth, style, name, color) {
  const door = random.chance(0.5) ? 1 : width - 3, back = Math.min(depth - 2, 7), goods = ['crate', 'plank-walnut', 'velvet-teal', 'copper', 'plank-red', 'brass'];
  f.box(1, G, 1, width - 2, G + 3, back, 0);
  f.box(1, G - 1, 1, width - 2, G - 1, back, f.cell(random.pick(['floor-diner', 'parquet', 'terrazzo', 'tile-teal'])));
  f.box(1, G, back, width - 2, G + 3, back, f.cell(random.pick(['plaster-cream', 'plank-teal', 'plaster-rose', 'velvet-plum'])));
  for (let u = 2; u < width - 2; u += 3) { f.set(u, G + 4, 3, f.cell('lamp-warm', SHAPE.SLAB)); f.box(u, G, back - 1, u + 1, G + random.int(0, 2), back - 1, f.cell(random.pick(goods))); }
  f.box(1, G, 0, width - 2, G, 0, f.cell(style.trim));
  f.box(1, G + 1, 0, width - 2, G + 3, 0, f.cell('glass'));
  f.box(door, G, 0, door + 1, G + 2, 0, 0);
  f.box(door, G + 3, 0, door + 1, G + 3, 0, f.cell('glass-amber'));
  f.box(0, G + 4, 0, width - 1, G + 5, 0, f.cell(style.trim));
  const cloth = random.pick(AWNINGS), lone = random.chance(0.35);
  if (!lone) f.box(1, G + 4, -1, width - 2, G + 4, -1, f.cell(cloth, SHAPE.SLOPE, 2));
  if (!lone) f.box(1, G + 3, -2, width - 2, G + 3, -2, f.cell(cloth, SHAPE.SLOPE, 2));
  if (name) f.prop(random.chance(0.6) ? 'core:neon' : 'core:marquee', width / 2, G + 4.95, -0.02, { scale: Math.min(1.5, (width - 1.4) / 3.5), data: random.chance(0.5) ? { text: name, color } : { text: name, color, frame: color, back: '#ffe2b0' } });
}

/** A plain entrance for houses without a shop. */
function entrance(f, random, width, style) {
  const door = Math.floor(width / 2) - 1;
  f.box(0, G, 0, width - 1, G, 0, f.cell('granite'));
  f.box(0, G + 4, 0, width - 1, G + 4, 0, f.cell(style.trim));
  f.box(door, G, 0, door + 1, G + 2, 0, f.cell('plank-red'));
  f.box(door, G + 3, 0, door + 1, G + 3, 0, f.cell('window-warm'));
  for (let u = 1; u < width - 1; u += 2) if (u < door - 1 || u > door + 2) f.box(u, G + 1, 0, u, G + 2, 0, f.cell(windowOf(random())));
  f.prop('core:lamp-wall', door - 0.6, G + 2.4, 0); f.prop('core:lamp-wall', door + 2.6, G + 2.4, 0);
}

function roof(f, random, width, depth, top, style) {
  f.box(0, top, 0, width - 1, top, depth - 1, f.cell('concrete-dark'));
  f.box(0, top + 1, 0, width - 1, top + 1, 0, f.cell(style.wall));
  f.box(0, top + 1, 0, 0, top + 1, depth - 1, f.cell(style.wall)); f.box(width - 1, top + 1, 0, width - 1, top + 1, depth - 1, f.cell(style.wall));
  f.box(0, top, -1, width - 1, top, -1, f.cell(style.cornice, SHAPE.SLAB, 0, true));
  f.box(0, top + 2, 0, width - 1, top + 2, 0, f.cell(style.cornice, SHAPE.SLAB));
  const pick = random();
  if (pick < 0.34) {                                                      // water tank on legs
    const u = random.int(3, width - 4), v = depth - 5, [x, z] = f.at(u, v);
    for (const [i, k] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.box(u + i, top + 1, v + k, u + i, top + 3, v + k, f.cell('iron', SHAPE.POST));
    f.w.cylinder(x, top + 4, z, 1.9, 3, f.cell('plank-walnut'));
    f.w.cylinder(x, top + 7, z, 1.3, 1, f.cell('copper-old', SHAPE.SLAB));
  } else if (pick < 0.64) {
    f.box(2, top + 1, depth - 6, 4, top + 2, depth - 4, f.cell('vent')); f.box(6, top + 1, depth - 4, 7, top + 1, depth - 3, f.cell('corrugated'));
    f.box(width - 3, top + 1, depth - 3, width - 3, top + 6, depth - 3, f.cell('iron', SHAPE.POST));
  } else {
    f.box(width - 5, top + 1, depth - 6, width - 3, top + 3, depth - 4, f.cell(style.wall)); f.box(width - 5, top + 4, depth - 6, width - 3, top + 4, depth - 4, f.cell(style.cornice, SHAPE.SLAB));
    f.set(width - 4, top + 2, depth - 7, f.cell('lamp-sodium', SHAPE.PANEL, 2));
  }
}

function upper(f, random, width, y, floors, style) {
  const kind = random.int(0, 3), bay = width > 9 && random.chance(0.45);
  for (let i = 0; i < floors; i++) {
    const fy = y + i * 3;
    for (let u = 1; u < width - 1; u++) {
      const open = kind === 0 ? u % 2 === 1 : kind === 1 ? u % 3 !== 0 : kind === 2 ? u % 4 < 2 : u % 5 !== 0;
      if (!open) continue;
      f.box(u, fy + 1, 0, u, fy + (kind === 2 ? 1 : 2), 0, f.cell(windowOf(random())));
      if (kind === 0) f.set(u, fy, -1, f.cell(style.trim, SHAPE.PLATE, 0, true));
    }
    if (kind !== 1 && i < floors - 1) f.box(0, fy + 3, 0, width - 1, fy + 3, 0, f.cell(style.trim));
  }
  if (bay) {                                                              // an oriel over two or more floors
    const u = (width >> 1) - 2, h = Math.min(floors, 3) * 3 - 1;
    f.box(u, y, -1, u + 3, y + h, -1, f.cell(style.wall));
    for (let i = 0; i < h; i += 3) f.box(u + 1, y + i + 1, -1, u + 2, y + i + 2, -1, f.cell('window-warm'));
    f.box(u, y + h + 1, -1, u + 3, y + h + 1, -1, f.cell(style.cornice, SHAPE.SLAB));
    f.box(u, y - 1, -1, u + 3, y - 1, -1, f.cell(style.cornice, SHAPE.SLAB, 0, true));
  }
}

/** Letters one below the other on a lit board that sticks out of the wall. */
function tallSign(f, u, top, [word, neon]) {
  const h = word.length * 8 + 1, y0 = top - h;
  if (y0 < G + 7) return;
  f.box(u, y0, -1, u + 6, top - 1, -1, f.cell('paint-ink'));
  [...word].forEach((ch, i) => {
    const wide = f.text(ch, 0, -40, 0, 0).width;                           // drawn below the world, only to learn its width
    f.text(ch, u + ((7 - wide) >> 1), top - 8 * (i + 1), -2, f.cell(neon));
  });
  f.box(u, top, -2, u + 6, top, -1, f.cell('bulbs-chase'));
}

/** A shop on an avenue: the light is on behind the blinds, the door is locked for the night. */
function closedShop(f, random, width, style, sign) {
  const door = random.chance(0.5) ? 1 : width - 3, pane = random.pick(['window-warm', 'window-rose', 'window-warm', 'shutter']), cloth = random.pick(AWNINGS);
  f.box(0, G, 0, width - 1, G, 0, f.cell(style.trim));
  f.box(1, G + 1, 0, width - 2, G + 3, 0, f.cell(pane));
  f.box(door, G, 0, door + 1, G + 2, 0, f.cell(random.pick(['plank-red', 'plank-teal', 'plank-walnut'])));
  f.box(0, G + 4, 0, width - 1, G + 5, 0, f.cell(style.trim));
  f.box(1, G + 4, -1, width - 2, G + 4, -1, f.cell(cloth, SHAPE.SLOPE, 2)); f.box(1, G + 3, -2, width - 2, G + 3, -2, f.cell(cloth, SHAPE.SLOPE, 2));
  if (sign) f.prop('core:neon', width / 2, G + 4.95, -0.02, { scale: Math.min(1.5, (width - 1.4) / 3.5), data: { text: sign[0], color: sign[1], border: false } });
}

function house(w, random, x, z, dir, width, depth, state) {
  const f = new Frame(w, x, z, dir), style = STYLES[(state.n * 5 + random.int(0, 2)) % STYLES.length], floors = random.pick([2, 3, 3, 4, 4, 5, 6]) + (state.n % 5 === 0 ? 2 : 0);
  const top = G + 6 + floors * 3, open = state.n % 4 !== 3;
  f.box(0, G, 0, width - 1, top, depth - 1, f.cell(style.wall));
  if (open && state.away) closedShop(f, random, width, style, state.n % 3 === 0 ? SHOPS[state.shop++ % SHOPS.length] : null);
  else if (open) { const s = SHOPS[state.shop++ % SHOPS.length]; shop(f, random, width, depth, style, s[0], s[1]); } else entrance(f, random, width, style);
  upper(f, random, width, G + 6, floors, style);
  for (let i = 0; i < floors; i++) for (let v = 3; v < depth - 1; v += 4) for (const u of [0, width - 1]) f.box(u, G + 7 + i * 3, v, u, G + 8 + i * 3, v, f.cell(windowOf(random() + 0.2)));
  roof(f, random, width, depth, top, style);
  if (floors >= (state.away ? 4 : 6) && width >= 9) { tallSign(f, random.chance(0.5) ? 0 : width - 7, top - 1, TALL_SIGNS[state.sign++ % TALL_SIGNS.length]); }
  state.n++;
}

/** Fills whatever part of the ring is still free, front by front, following the circle in steps. */
export function ringStreet(w, plan, random) {
  const state = { n: 0, shop: 0, sign: 0, away: false };
  for (const dir of [1, 0, 2, 3]) for (const side of [-1, 1]) {
    let t = 13;                                                          // distance from the axis: the avenue and its pavements stay open
    while (t < FRONT * 0.74) {
      let done = false;
      for (let width = random.int(8, 13); width >= 7 && !done; width--) {
        const front = Math.ceil(Math.sqrt(Math.max(0, FRONT * FRONT - t * t))), depth = random.int(13, 17), lo = side > 0 ? 192 + t : 191 - t - width + 1, hi = lo + width - 1;
        const near = dir === 0 || dir === 1 ? 191 - front : 192 + front, far = dir === 0 || dir === 1 ? near - depth + 1 : near + depth - 1;
        const [x0, x1, z0, z1] = dir % 2 ? [near, far, lo, hi] : [lo, hi, near, far];
        if (!plan.free(x0, z0, x1, z1)) continue;
        const u = [[lo, near], [near, hi], [hi, near], [near, lo]][dir];              // front left corner as the passer-by sees it
        house(w, random, u[0], u[1], dir, width, depth, state);
        plan.take(x0, z0, x1, z1);
        t += width;
        done = true;
      }
      if (!done) t += 3;
    }
  }
  return state;
}

/** Houses on both sides of the west, north and south avenue; the east one belongs to the terrace. */
export function avenues(w, plan, random, state) {
  state.away = true;
  for (const [dir, side, sign] of [[2, 1, -1], [0, -1, -1], [1, -1, 1], [3, 1, 1], [1, -1, -1], [3, 1, -1]]) {
    const near = side > 0 ? 192 + LANE : 191 - LANE;
    for (let s = 62; s < 146;) {
      let width = random.int(8, 13);
      const depth = random.int(12, 16), far = near + side * (depth - 1);
      for (; width >= 7; width--) {
        const a = sign > 0 ? 192 + s : 191 - s, b = a + sign * (width - 1), lo = Math.min(a, b), hi = Math.max(a, b);
        const area = dir % 2 ? [near, lo, far, hi] : [lo, near, hi, far];
        if (!plan.free(...area)) continue;
        const corner = [[lo, near], [near, hi], [hi, near], [near, lo]][dir];
        house(w, random, corner[0], corner[1], dir, width, depth, state);
        plan.take(...area);
        break;
      }
      s += width >= 7 ? width : 2;
    }
  }
}

/** Lamps, trees, benches and small things around the promenade and along the ring street. */
export function furniture(w, random) {
  const spot = (deg, r) => { const a = deg * Math.PI / 180; return [C + 0.5 + Math.cos(a) * r, C + 0.5 + Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a))]; };
  const prop = (type, deg, r, { turn = 0, ...opts } = {}) => { const [x, z, yaw] = spot(deg, r); w.prop(type, x, G, z, { yaw: yaw + turn, ...opts }); };
  const off = deg => Math.min(...[0, 90, 180, 270, 360].map(a => Math.abs(a - deg)));
  for (let i = 0; i < 24; i++) {
    const deg = i * 15 + 7.5;
    prop('core:lamp-globe', deg, 34.4);
    if (off(deg) > 8) prop('core:lamp-street', deg, 58.6, { turn: 0 });
    if (off(deg) > 10) prop('core:tree-plane', deg + 6, 60, { turn: random() * 6, scale: random.range(0.8, 1.05) });
  }
  for (let i = 0; i < 12; i++) {
    const deg = i * 30;
    prop('core:bench', deg + 4, 33.6, { turn: 0, data: { color: i % 2 ? '#a5532f' : '#2f6f6d' } });
    prop('core:planter', deg - 4.5, 33.4, { data: { color: ['#ffd27a', '#ff4f7b', '#f5ecdd'][i % 3] } });
    if (off(deg) > 5) prop('core:tree-cherry', deg, 39.5, { turn: i, scale: 0.85 });
  }
  for (let s = 66; s < 176; s += 18) for (const [ax, az] of [[-1, 0], [0, 1], [0, -1]]) for (const side of [-1, 1]) {
    const lamp = side * 8.2, tree = side * 9.4, x = C + 0.5 + ax * s, z = C + 0.5 + az * s;
    w.prop('core:lamp-street', x + az * lamp, G, z + ax * lamp, { yaw: ax ? (side > 0 ? 0 : Math.PI) * -ax + (ax < 0 ? 0 : Math.PI) : (az * side > 0 ? -1 : 1) * Math.PI / 2 });
    w.prop('core:tree-plane', x + ax * 9 + az * tree, G, z + az * 9 + ax * tree, { yaw: random() * 6, scale: random.range(0.75, 0.95) });
  }
  for (const [deg, r, turn, text, color] of [[22, 61.6, 0, 'COLD FIZZ', '#38d6c4'], [113, 61.6, 0, 'HOT BROTH', '#ff7a3d'], [202, 61.4, 0, 'STARFRUIT', '#ffd27a'], [292, 61.6, 0, 'COLD FIZZ', '#ff4f7b']]) prop('core:vending', deg, r, { turn, data: { text, color } });
  for (const deg of [82, 172, 262, 352]) prop('core:clock', deg, 43.2);
  prop('core:notice-board', 9, 42.6, { data: { title: 'NEW HERE?', text: 'Every lit door is somebody\'s world. Walk in.\nEvery dark one is waiting for yours.\nContinuing is always free.' } });
  prop('core:notice-board', 189, 42.6, { data: { title: 'PLEASE', text: 'Do not lean on the coin.\nIt has stood for years and nobody knows why.' } });
}
