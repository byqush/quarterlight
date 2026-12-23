// The Picture House. South: the stalls of an old cinema, in colour. North: the film, a street built of flats and paint.
// Between them is a wall with a hole the size of a screen. That the film has no colour is done by the browser (client/stage/sets.js).
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { PICTURE, stallsAt } from '../../shared/props-stage.js';

const { SLAB, STAIRS, SLOPE, PANEL, PLATE } = SHAPE;
const { x0, x1, y0, y1 } = PICTURE.screen;
const L = 13, R = 50;                     // side walls of the auditorium
const CEIL = 19;

function auditorium(w, b) {
  const wall = b('velvet-plum'), dark = b('paint-ink'), carpet = b('carpet-theatre'), brass = b('brass'), wood = b('plank-walnut');
  w.box(L - 1, 0, 32, R + 1, CEIL + 2, 63, dark);
  w.box(L + 1, 4, 33, R - 1, CEIL, 61, 0);
  for (let z = 33; z <= 61; z++) {
    const feet = stallsAt(z), full = Math.floor(feet);
    for (let x = L + 1; x < R; x++) {
      const aisle = Math.abs(x + 0.5 - 32) < 2 || x < L + 3 || x > R - 3, skin = aisle || z > 52 ? carpet : b('carpet-night');
      w.box(x, 1, z, x, full - 1, z, skin);
      if (feet > full) w.set(x, full, z, b(aisle || z > 52 ? 'carpet-theatre' : 'carpet-night', SLAB));
    }
    // panelling: walnut below, velvet above, a brass line between them
    for (const x of [L, R]) {
      w.box(x, 1, z, x, full + 1, z, wood);
      w.set(x, full + 2, z, brass);
      w.box(x, full + 3, z, x, CEIL, z, wall);
    }
  }
  for (const z of [37, 43, 49, 55]) {                                              // pilasters, and a lamp on every second one
    for (const [x, rot] of [[L + 1, 1], [R - 1, 3]]) {
      w.box(x, 4, z, x, CEIL - 1, z, b('velvet-gold', PANEL, rot));
      w.box(x, CEIL, z, x, CEIL, z, brass);
    }
  }
  for (const z of [40, 46, 52]) {
    const y = stallsAt(z) + 3.1;
    w.prop('core:lamp-wall', L + 1, y, z + 0.5, { yaw: Math.PI / 2 });
    w.prop('core:lamp-wall', R, y, z + 0.5, { yaw: -Math.PI / 2 });
  }
  // the ceiling steps down towards the picture, like the inside of a shell
  for (const [z, y] of [[33, CEIL - 3], [35, CEIL - 2], [38, CEIL - 1]]) w.box(L + 1, y, z, R - 1, CEIL, z + (z === 38 ? 3 : 2), dark);
  for (const z of [36, 38, 42]) for (let x = L + 3; x < R - 1; x += 3) w.set(x, z === 36 ? CEIL - 3 : z === 38 ? CEIL - 2 : CEIL - 1, z, b('bulbs', PLATE, 0, true));
  for (let i = 0; i < 26; i++) w.set(w.rng.int(L + 3, R - 3), CEIL, w.rng.int(43, 60), b('lamp-candle', PLATE, 0, true));       // a sky of small lamps
}

function proscenium(w, b) {
  const gold = b('velvet-gold'), red = b('velvet-red'), stage = b('parquet');
  w.box(L + 1, 4, 33, R - 1, CEIL, 33, red);
  for (let x = L + 1; x < R; x += 2) w.box(x, 4, 34, x, CEIL - 3, 34, red);        // the folds of the curtain
  w.box(x0 - 2, y0, 33, x1 + 1, y1 + 2, 34, 0);
  w.box(x0 - 2, 5, 33, x1 + 1, y1 + 2, 33, b('brass'));
  w.box(x0 - 1, 5, 33, x1, y1 + 1, 33, b('bulbs'));
  w.box(x0, y0, 32, x1 - 1, y1 - 1, 33, 0);                                        // the hole
  w.box(x0 - 2, y1 + 3, 34, x1 + 1, y1 + 3, 34, gold);
  // the apron and three wide steps in the middle, so that nobody asks how to get up there
  w.box(L + 1, 4, 33, R - 1, 4, 35, stage);
  for (let x = L + 1; x < R; x++) w.set(x, 4, 35, b('plank-walnut'));
  for (let x = 28; x <= 35; x++) { w.set(x, 4, 36, b('carpet-theatre', SLAB)); }
  for (let x = L + 3; x < R - 2; x += 3) if (x < 27 || x > 36) w.set(x, 5, 35, b('lamp-candle', PLATE));
}

function booth(w, b) {
  const [bx, by] = PICTURE.booth;
  w.box(bx - 3, by - 2, 61, bx + 2, by + 1, 62, b('paint-ink'));
  w.box(bx - 1, by - 1, 61, bx, by, 61, 0);
  w.set(bx - 1, by - 1, 62, b('lamp-cool')); w.set(bx, by - 1, 62, b('lamp-cool'));
  w.box(L + 1, 8, 61, R - 1, 13, 61, b('velvet-plum'));
  w.box(bx - 3, 8, 61, bx + 2, 13, 61, b('velvet-ink'));
  for (const x of [bx - 4, bx + 3]) w.box(x, 8, 61, x, 13, 61, b('brass'));
}

/** Everything in here is painted in real colours. Only the browser knows that it is a film. */
function film(w, b) {
  const back = b('paint-soot'), ink = b('paint-ink');
  w.box(5, 0, 0, 58, 28, 31, ink);
  w.box(7, 5, 2, 56, 26, 31, 0);
  w.box(5, 4, 0, 58, 4, 31, b('paving-dark'));
  w.box(25, 4, 2, 38, 4, 31, b('asphalt'));
  for (const x of [24, 39]) w.box(x, 4, 2, x, 4, 31, b('kerb'));
  for (let z = 6; z < 31; z += 4) w.box(31, 4, z, 32, 4, z + 1, b('road-white'));
  // backdrop: a painted night. The moon and the stars hang in front of it on threads, see client/stage/sets.js
  w.box(7, 5, 1, 56, 26, 1, back);
  // far roofs, cut from board
  for (let x = 7, i = 0; x < 57; i++) { const wide = 4 + (i * 7) % 4, h = 5 + (i * 5) % 5; w.box(x, 5, 2, Math.min(56, x + wide - 1), 5 + h, 2, b(i % 2 ? 'paint-dusk' : 'paint-slate')); for (let k = 0; k < 3; k++) w.set(x + 1 + (k * 3) % (wide - 1), 6 + (k * 5 + i) % (h - 1), 3, b('window-warm', PANEL)); x += wide; }

  house(w, b, { side: 0, z: 5, deep: 8, high: 9, skin: 'plaster-ochre', roof: 'roof-clay' });
  house(w, b, { side: 0, z: 14, deep: 7, high: 12, skin: 'brick-red', roof: 'roof-slate' });
  house(w, b, { side: 0, z: 22, deep: 8, high: 8, skin: 'plaster-rose', roof: 'roof-plum' });
  house(w, b, { side: 1, z: 5, deep: 9, high: 11, skin: 'brick-ink', roof: 'roof-teal' });
  house(w, b, { side: 1, z: 15, deep: 6, high: 7, skin: 'plaster-teal', roof: 'roof-clay' });
  house(w, b, { side: 1, z: 22, deep: 8, high: 13, skin: 'brick-cream', roof: 'roof-slate' });

  for (const [x, z, yaw] of [[23.4, 10.5, Math.PI / 2], [40.6, 17.5, -Math.PI / 2], [23.4, 25.5, Math.PI / 2]]) w.prop('core:lamp-street', x, 5, z, { yaw });
  w.prop('core:tree-plane', 41.5, 5, 25.5, { scale: 0.85 });
  w.prop('core:tree-plane', 22, 5, 18, { scale: 0.75, yaw: 1.4 });
  w.prop('core:table', 41.2, 5, 21, { data: { color: '#ff4f7b' } });
  w.prop('core:chair', 40.4, 5, 21, { yaw: Math.PI / 2, data: { color: '#ff7a3d' } });
  w.prop('core:chair', 42, 5, 21, { yaw: -Math.PI / 2, data: { color: '#38d6c4' } });
  w.prop('core:bench', 22.3, 5, 14.5, { yaw: Math.PI / 2, data: { color: '#ff7a3d' } });
  w.prop('core:barrel', 41.6, 5, 13, { data: { color: '#ff4f7b' } });
  w.prop('core:crate', 41.4, 5, 11.8, { yaw: 0.3, data: { label: 'PROPS' } });
  // behind the flats one sees that they are only flats: braces, and a chair for whoever waits for the next scene
  w.prop('worlds:seat', 9.5, 5, 28, { yaw: 2.4, data: { color: '#ff4f7b' } });
}

/** Six metres of front, one block thick, with nothing behind it but the braces that hold it up. side 0 stands left of the street. */
function house(w, b, { side, z, deep, high, skin, roof }) {
  const x = side ? 44 : 19, into = side ? 1 : -1, face = side ? 3 : 1, front = side ? x - 1 : x + 1, top = 5 + high;
  w.box(x, 5, z, x, top, z + deep - 1, b(skin));
  w.box(x, 5, z, x, 5, z + deep - 1, b('stone-smooth'));
  w.box(front, top, z, front, top, z + deep - 1, b('plaster-cream', SLAB, 0, true));
  w.box(x, top + 1, z, x, top + 1, z + deep - 1, b(roof, SLOPE, side ? 1 : 3));
  for (let y = 7, floor = 0; y < top - 1; y += 3, floor++) {
    for (let k = z + 1; k < z + deep - 1; k += 2) {
      if (floor === 0 && k === z + 1) continue;
      const lit = (k * 7 + y * 3 + side) % 5 < 3;
      w.box(x, y, k, x, y + (floor ? 1 : 0), k, b(lit ? 'window-warm' : 'window-dark'));
      if (floor) w.set(front, y - 1, k, b('plaster-cream', PLATE));
    }
  }
  w.box(x, 5, z + 1, x, 6, z + 1, b('plank-walnut'));                              // a door that does not open
  w.set(front, 5, z + 1, b('stone-smooth', PLATE));
  for (const k of [z + 1, z + deep - 2]) for (let i = 1; i <= 4; i++) w.set(x + into * i, 5 + 4 - i, k, b('plank-pine', STAIRS, side ? 3 : 1));
}

export default {
  ...stageTemplate('worlds:picture-house'),
  version: 1,
  size: [2, 1, 2],
  env: {
    time: 23, zenith: '#05060f', horizon: '#120d1f', ground: '#07060c', sun: '#8f9fd0', sunPower: 0.15, ambient: 0.34,
    fog: '#0b0812', fogDensity: 0.004, stars: 0, clouds: 0, weather: 'clear', wind: [0, 0], bloom: 1.2, ambience: '',
  },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -10, maxPlayers: 40 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    film(w, b);
    auditorium(w, b);
    proscenium(w, b);
    booth(w, b);
    for (let row = 0; row < 7; row++) {
      const z = PICTURE.stalls.front + row * 2 + 1, y = stallsAt(z), bend = 0.02;
      for (let i = 0; i < 12; i++) for (const side of [-1, 1]) {
        const x = 32 + side * (2.6 + i);
        if (x < L + 3.4 || x > R - 2.4) continue;
        w.prop('worlds:seat', x, y, z, { yaw: Math.PI + side * i * bend });
      }
    }
    w.prop('core:portal', 32, 8, 60.2, { yaw: Math.PI, data: { world: 'overglass', accent: '#ff4f7b' } });
    w.prop('worlds:guest-book', 36.4, 8, 58.6, { yaw: Math.PI, data: { cover: '#96233f' } });
    w.spawn(32, 8, 55, 0);
  },
};
