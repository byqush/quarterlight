// The Model Room. A glazed studio that stands on a table top: the table top of the same room, eight times larger. The model on the
// table, the people in it and the giants outside the windows are drawn by the browser (client/stage/model-room.js).
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { MODEL } from '../../shared/props-stage.js';

const { SLAB, PANEL, PLATE } = SHAPE;
const [CX, F, CZ] = MODEL.floor;          // middle of the room, height of its floor
const A = 17, B = 46;                     // the walls stand in these cells, 28 metres of room between them
const TOP = MODEL.wall;                   // first layer above the walls

/** Where the piers stand: a wide window in the middle of each wall, because that is where somebody looks in. */
const isPier = u => u <= A || u >= B || Math.abs(u - 31.5) === 4.5 || Math.abs(u - 31.5) === 10.5;

function plate(w, b) {
  const half = 2.25 * MODEL.times, x0 = CX - half, x1 = CX + half - 1;
  w.box(x0, F - 1, x0, x1, F - 1, x1, b('plank-walnut'));
  for (let x = x0; x <= x1; x += 4) w.box(x, F - 1, x0, x, F - 1, x1, b('plank-ebony'));      // the joints of one very large table
  w.box(x0 + 1, F - 2, x0 + 1, x1 - 1, F - 2, x1 - 1, b('plank-walnut', SLAB, 0, true));
  w.box(CX - 6, 0, CZ - 6, CX + 5, F - 2, CZ + 5, b('plank-walnut'));
}

function room(w, b) {
  w.box(A, F - 1, A, B, F - 1, B, b('parquet'));
  for (let x = A + 1; x < B; x++) for (let z = A + 1; z < B; z++) {
    const d = Math.max(Math.abs(x + 0.5 - CX), Math.abs(z + 0.5 - CZ));
    if (d < 7) w.set(x, F - 1, z, b(d > 6 ? 'cloth-soot' : d > 5 ? 'cloth-ember' : 'cloth-navy'));
    else if (d > 13) w.set(x, F - 1, z, b('plank-ebony'));
  }
  // walls: panelling, then tall windows between slender piers, then a band that carries the glass roof
  const wall = b('plaster-teal'), low = b('plank-walnut'), pier = b('plaster-cream');
  for (const [a, c, along] of [[A, 0, 0], [A, 0, 1], [B, 2, 0], [B, 2, 1]]) {
    const put = (u, y, cell) => (along ? w.set(a, y, u, cell) : w.set(u, y, a, cell)), rot = along ? (c ? 3 : 1) : (c ? 2 : 0);
    for (let u = A; u <= B; u++) {
      const post = isPier(u);
      put(u, F, low);
      put(u, F + 1, low);
      for (let y = F + 2; y < TOP - 1; y++) put(u, y, post ? pier : b('glass', PANEL, (rot + 2) % 4));
      put(u, TOP - 1, wall);
      if (!post) put(u, F + 1, low);
    }
  }
  for (const x of [A, B]) for (const z of [A, B]) w.box(x, F, z, x, TOP - 1, z, wall);
  // the glass roof on iron beams
  for (let x = A; x <= B; x++) for (let z = A; z <= B; z++) w.set(x, TOP, z, isPier(x) || isPier(z) ? b('steel-dark', SLAB) : b('glass', PLATE));
}

function door(w, b) {                      // south, for those who want to see what stands on the table around the house
  w.box(CX + 5, F, B, CX + 7, F + 3, B, 0);
  w.box(CX + 4, F, B, CX + 4, F + 4, B, b('plank-red'));
  w.box(CX + 8, F, B, CX + 8, F + 4, B, b('plank-red'));
  w.box(CX + 4, F + 4, B, CX + 8, F + 4, B, b('plank-red'));
}

function furniture(w) {
  const wall = A + 1.3, far = B - 0.3, books = ['#96233f', '#2f6f8f', '#b8862d', '#2f7a5c'];
  for (let i = 0; i < 3; i++) w.prop('worlds:bookcase', A + 11.6 + i * 1.4, F, wall, { scale: 0.68, data: { color: books[i] } });
  for (let i = 0; i < 3; i++) w.prop('worlds:bookcase', B - 12.4 + i * 1.4, F, wall, { scale: 0.68, data: { color: books[3 - i] } });
  w.prop('core:clock', CX - 8.2, F, wall + 0.6, { scale: 0.9 });
  w.prop('core:lamp-globe', A + 2.4, F, A + 2.4, { yaw: 0.8 });
  w.prop('core:lamp-globe', B - 1.4, F, A + 2.4, { yaw: -0.8 });
  w.prop('core:lamp-globe', A + 2.4, F, B - 1.4, { yaw: 2.4 });
  w.prop('core:lamp-globe', B - 1.4, F, B - 1.4, { yaw: -2.4 });
  for (const [x, z, yaw, color] of [[A + 2.2, 28, 1.4, '#ff7a3d'], [A + 2.2, 30, 1.75, '#ff7a3d'], [B - 1.2, 33, -1.5, '#38d6c4'], [B - 1.2, 35.2, -1.7, '#38d6c4']]) w.prop('worlds:seat', x, F, z, { yaw, data: { color } });
  w.prop('core:table', A + 2.6, F, 26.3, { data: { color: '#f5ecdd' } });
  w.prop('worlds:reading-lamp', A + 2.6, F + 0.77, 26.3, { yaw: 1.5, data: { color: '#ff7a3d' } });
  w.prop('core:telescope', B - 2.4, F, 22.5, { yaw: -2.2 });
  w.prop('core:planter', A + 1.8, F, 38.5, { yaw: Math.PI / 2, data: { color: '#ff4f7b' } });
  w.prop('core:planter', B - 0.9, F, 27.5, { yaw: Math.PI / 2, data: { color: '#ff7a3d' } });
  w.prop('core:portal', CX - 6, F, far - 0.6, { yaw: Math.PI, scale: 0.98, data: { world: 'overglass', accent: '#38d6c4' } });
  w.prop('worlds:guest-book', CX - 2.6, F, far - 1.2, { yaw: Math.PI, data: { cover: '#2f7a5c' } });
}

export default {
  ...stageTemplate('worlds:model-room'),
  version: 2,
  size: [2, 1, 2],
  // Outside is no sky but another room at night, lit by one lamp very high above.
  env: {
    time: 12.4, zenith: '#1c1220', horizon: '#4a2a2a', ground: '#160e14', sun: '#ffcf95', sunPower: 0.75, ambient: 0.55,
    fog: '#3a2226', fogDensity: 0.0042, stars: 0, clouds: 0, weather: 'clear', wind: [0, 0], bloom: 1, ambience: '',
  },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -6, maxPlayers: 24 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    plate(w, b);
    room(w, b);
    door(w, b);
    w.prop('worlds:model-table', CX, F, CZ);
    furniture(w);
    w.spawn(CX - 2.6, F, CZ + 5.4, -0.42);                                          // beside the model, so that one's own head does not hide it
  },
};
