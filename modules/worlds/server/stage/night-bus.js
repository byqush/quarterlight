// The Night Bus. Only the bus is here: floor, walls, glass, seats. The city that goes past exists in the browser alone (client/stage/night-bus.js).
import { SHAPE } from '../../../../shared/cells.js';
import { stageTemplate } from '../../shared/stage.js';
import { BUS } from '../../shared/props-stage.js';

const { PANEL, PLATE } = SHAPE;
const { x0, x1, y, top, z0, z1 } = BUS;

function shell(w, b) {
  w.box(x0, y - 1, z0, x1 - 1, y - 1, z1 - 1, b('steel-dark'));
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) w.set(x, y - 1, z, b(x === 32 ? 'terrazzo-night' : 'paint-dusk'));
  // The walls are thin panels at the border of the cells next to the bus: [cell, rotation] of left, right.
  for (const [x, rot] of [[x0 - 1, 3], [x1, 1]]) for (let z = z0; z < z1; z++) {
    w.set(x, y - 1, z, b('plate-red'));
    w.set(x, y, z, b('plate-red', PANEL, rot));
    w.set(x, y + 1, z, b('glass', PANEL, rot));
    w.set(x, y + 2, z, b('plate-cream', PANEL, rot));
    w.set(x, top, z, b('plate-cream'));
  }
  for (const [z, rot, front] of [[z0 - 1, 2, true], [z1, 0, false]]) for (let x = x0; x < x1; x++) {
    w.set(x, y - 1, z, b('plate-red'));
    w.set(x, y, z, b('plate-red', PANEL, rot));
    w.set(x, y + 1, z, b(front ? 'glass' : 'plate-cream', PANEL, rot));
    w.set(x, y + 2, z, b('plate-cream', PANEL, rot));
    w.set(x, top, z, b('plate-cream'));
  }
  for (const x of [x0 - 1, x1]) for (const z of [z0 - 1, z1]) w.box(x, y - 1, z, x, top, z, b('plate-red'));
  // The ceiling is dark enamel: a light one would be the brightest thing in the picture, and the city outside is what people came for.
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) w.set(x, top, z, b('plate-teal', PLATE));
  // One row of tired tubes, far apart: it is darker in here than outside, so that one looks out.
  for (let z = z0 + 5; z < z1; z += 8) w.set(32, top, z, b('lamp-old', PLATE));
}

export default {
  ...stageTemplate('worlds:night-bus'),
  version: 3,
  size: [2, 1, 2],
  env: {
    time: 0.5, zenith: '#070a1c', horizon: '#241b3a', ground: '#0a0a16', sun: '#8ea2dc', sunPower: 0.2, ambient: 0.3,
    fog: '#1a1530', fogDensity: 0.013, stars: 0, clouds: 0, weather: 'clear', wind: [0, 0], bloom: 1.15, music: 'music:memory', ambience: 'bed:rain',
  },
  rules: { gravity: 24, build: 'none', fly: false, glide: false, voidY: -10, maxPlayers: 30 },

  generate(w) {
    const b = (name, ...how) => w.block(`core:${name}`, ...how);
    shell(w, b);
    const colors = ['#2f7a78', '#8f2138'];
    let row = 0;
    for (let z = z0 + 4.4; z < z1 - 4; z += 1.55, row++) {
      for (const x of [x0 + 0.42, x0 + 1.2, x1 - 1.2, x1 - 0.42]) {
        if (x > 33 && z > z1 - 7.5) continue;                                      // room to stand, on the side of the door
        w.prop('worlds:seat', x, y, z, { yaw: Math.PI, data: { color: colors[row % 2] } });
      }
    }
    w.prop('core:portal', 32.5, y, z1 - 0.5, { yaw: Math.PI, scale: 0.54, data: { world: 'overglass', accent: '#ffd27a' } });
    w.prop('worlds:guest-book', x1 - 0.45, y, z1 - 0.9, { yaw: -Math.PI * 0.6, scale: 0.7, data: { cover: '#2f7a78' } });
    w.spawn(32.5, y, z1 - 4.2, 0);
  },
};
