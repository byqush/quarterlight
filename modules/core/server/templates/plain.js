// The two quiet ones: an open floor under a soft sky, and a single lit platform in the dark.
import { SHAPE } from '../../../../shared/cells.js';
import { blocks } from './lib.js';

export const studio = {
  id: 'core:studio', title: 'Studio', version: 1, size: [4, 2, 4],
  blurb: 'A calm floor, still water and a long horizon. Nothing in your way.',
  env: {
    time: 18.1, zenith: '#5b5f94', horizon: '#ffc9a0', ground: '#7a6a72', sun: '#ffd9b0', fog: '#e0b3a0', fogDensity: 0.006,
    ambient: 0.62, stars: 0.15, clouds: 0.2, wind: [0.2, 0.1],
  },
  generate(w) {
    const b = blocks(w), [sx, , sz] = w.size, y = 8;
    w.box(0, 0, 0, sx - 1, y - 3, sz - 1, b('slate'));
    w.box(0, y - 2, 0, sx - 1, y - 2, sz - 1, b('water'));
    w.box(13, y - 2, 13, sx - 14, y - 2, sz - 14, b('stone-smooth'));
    w.box(12, y - 1, 12, sx - 13, y - 1, sz - 13, b('kerb'));
    w.box(13, y - 1, 13, sx - 14, y - 1, sz - 14, b('concrete'));
    for (const [r, cell] of [[9, 'brass'], [8, 'terrazzo-night']]) w.cylinder(sx / 2 - 0.5, y - 1, sz / 2 - 0.5, r, 1, b(cell));
    // steps into the water on every side, so the edge is a place to sit and not a wall
    for (let i = 56; i < 72; i++) {
      for (const [x, z, rot] of [[i, 11, 0], [i, sz - 12, 2], [11, i, 1], [sx - 12, i, 3]]) w.set(x, y - 2, z, b('kerb', SHAPE.STAIRS, rot));
    }
    for (const [x, z] of [[16, 16], [sx - 16, 16], [16, sz - 16], [sx - 16, sz - 16]]) w.prop('core:lamp-globe', x, y, z);
    for (let i = 32; i <= 96; i += 16) for (const [x, z] of [[i, 14], [i, sz - 14], [14, i], [sx - 14, i]]) w.prop('core:lamp-low', x, y, z);
    w.prop('core:spawn-pad', sx / 2, y, sz / 2);
    w.prop('core:bench', 64, y, 82, { yaw: Math.PI });
    w.prop('core:notice-board', 71, y, 56, { yaw: -0.5, data: { title: 'WHAT WOULD YOU BUILD?', text: 'The floor is yours, edge to edge.\nPut one block down. The second one is easier.' } });
    w.spawn(sx / 2, y + 0.12, sz / 2, 0);
    w.mark('centre', sx / 2, y, sz / 2);
  },
};

export const lastLamp = {
  id: 'core:void', title: 'One Lamp', version: 1, size: [4, 3, 4],
  blurb: 'A single lit platform in the dark. Everything else is up to you.',
  env: {
    time: 0.5, zenith: '#02030a', horizon: '#0b0d1e', ground: '#030409', sun: '#7f93d8', sunPower: 0.35, fog: '#04050d', fogDensity: 0.006,
    ambient: 0.22, stars: 1.6, clouds: 0, wind: [0, 0],
  },
  generate(w) {
    const b = blocks(w), [sx, , sz] = w.size, y = 40, c = sx / 2 - 0.5;
    for (let k = 0; k < 9; k++) w.cylinder(c, y - 2 - k, c, 8.5 - k, 1, b(k % 3 === 2 ? 'steel-dark' : 'basalt'));
    w.set(c, y - 11, c, b('machine-core'));
    w.cylinder(c, y - 1, c, 10, 1, b('brass'));
    w.cylinder(c, y - 1, c, 9, 1, b('terrazzo-night'));
    w.cylinder(c, y - 1, c, 5, 1, b('brass'));
    w.cylinder(c, y - 1, c, 4, 1, b('terrazzo-night'));
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      w.set(Math.round(c + Math.cos(a) * 9.6), y - 2, Math.round(c + Math.sin(a) * 9.6), b('lamp-warm', SHAPE.SLAB, 0, true));
    }
    w.prop('core:lamp-street', sx / 2 - 4, y, sz / 2 - 5, { yaw: 0.6 });
    w.prop('core:bench', sx / 2 - 5.2, y, sz / 2 - 2.6, { yaw: 0.9 });
    w.prop('core:telescope', sx / 2 + 6, y, sz / 2 - 5, { yaw: -0.7 });
    w.spawn(sx / 2 + 1, y, sz / 2 + 6, 0.12);
    w.mark('centre', sx / 2, y, sz / 2);
  },
};
