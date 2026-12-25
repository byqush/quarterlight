// Desire Lines. An empty white country with five things worth walking to and no path to any of them. What grows where people
// walk is kept and drawn by server/stage.js; the ground is made of exactly the numbers of linesFeet, which both sides know.
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { LINES, linesFeet } from '../../shared/props-stage.js';

const { SLAB } = SHAPE;

function ground(w, b) {
  const white = b(LINES.ground[0]), half = b(LINES.ground[0], SLAB), under = b('chalk'), [px, pz, r] = LINES.pond;
  for (let z = 0; z < LINES.size; z++) for (let x = 0; x < LINES.size; x++) {
    const feet = linesFeet(x, z), full = Math.floor(feet), wet = Math.hypot(x - px, z - pz);
    w.box(x, 0, z, x, full - 2, z, under);
    w.set(x, full - 1, z, white);
    if (feet > full) w.set(x, full, z, half);
    if (wet > r + 0.9) continue;
    // the pond: a rim of pale stone, two blocks of water, one flat stone in the middle
    w.box(x, full - 1, z, x, full, z, 0);
    if (wet > r) { w.set(x, 5, z, b('marble-white')); continue; }
    w.box(x, 3, z, x, 5, z, b('water'));
    w.box(x, 0, z, x, 2, z, b('tile-teal'));
    if (wet < 1.3) w.box(x, 3, z, x, 5, z, b('marble-white'));
  }
}

export default {
  ...stageTemplate('worlds:desire-lines'),
  version: 2,
  size: [3, 1, 3],
  env: {
    time: 7.1, zenith: '#8fa9e0', horizon: '#ffd9bd', ground: '#c4cbf0', sun: '#ffdcc6', sunPower: 1.7, ambient: 0.5,      // a low warm sun from the side, and blue in the shade
    fog: '#e9dce2', fogDensity: 0.008, stars: 0, clouds: 0.25, weather: 'clear', wind: [0.5, 0.15], bloom: 0.5, ambience: 'bed:wind',
  },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -10, maxPlayers: 40 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how), at = (type, x, z, opts) => w.prop(type, x, linesFeet(Math.floor(x), Math.floor(z)), z, opts);
    ground(w, b);
    const [hx, hz] = LINES.hill;
    at('core:tree-cherry', hx + 0.5, hz + 0.5, { scale: 1.7 });
    at('core:bench', hx + 3.6, hz + 2.6, { yaw: 0.35, data: { color: '#e0443a' } });

    // The first thing to walk to: red, and near enough to be seen from the gate.
    at('core:tree-plane', 53.5, 55.5, { scale: 0.8, yaw: 1 });
    at('core:bench', 51.2, 56.8, { yaw: 0.25, data: { color: '#e0443a' } });

    at('core:lamp-street', 17.5, 22.5, { yaw: 0.6 });                              // left: a lamp that nobody switched off
    at('core:chair', 15.4, 22.8, { yaw: 0.9, data: { color: '#38d6c4' } });
    at('core:table', 14.4, 21.6, { data: { color: '#f5ecdd' } });

    at('core:telescope', 85.5, 19.5, { yaw: 0.5 });                                // right, on its own hill
    at('core:flag', 83.5, 21.5, { data: { color: '#ff7a3d' } });

    const [px, pz] = LINES.pond;
    w.prop('core:lamp-low', px + 0.5, 6, pz + 0.5);
    at('core:bench', px - 8.6, pz + 1.5, { yaw: Math.PI / 2, data: { color: '#2f6f8f' } });
    at('core:rock', 26.5, 57.5, { scale: 1.6, yaw: 0.8, data: { color: '#d8d3de' } });
    at('core:rock', 28.6, 58.4, { scale: 0.9, yaw: 2, data: { color: '#cfc9d8' } });
    for (const [x, z, s] of [[8.5, 70.5, 1.1], [11.5, 74.5, 0.85], [89.5, 74.5, 1.05], [60.5, 9.5, 1], [35.5, 8.5, 1.2]]) at('core:tree-birch', x, z, { scale: s, yaw: x });

    const [dx, dz] = LINES.door;
    at('core:portal', dx, dz, { yaw: Math.PI, data: { world: 'overglass', accent: '#ff4f7b' } });
    at('worlds:guest-book', dx + 4.2, dz - 1.2, { yaw: Math.PI + 0.35, data: { cover: '#ff7a3d' } });
    w.spawn(dx, linesFeet(dx, 80), 80, 0);
  },
};
