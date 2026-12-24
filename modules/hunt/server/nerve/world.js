// The Shut Chute: the world. A landing at the foot of a chute, a walk of old enamel signs across a shaft, a round room with two ways on, a dark passage and a small hall.
// Everything is carved out of one block of stone, so no daylight gets in. Runs in the generator thread: pure and deterministic. Owner: W13.2. Not served to browsers.
import { PROP } from '../../shared/ids.js';
import { TAPE } from '../../shared/defs/common.js';
import { SITE, THING } from '../../shared/defs/nerve.js';

const EAST = Math.PI / 2, WEST = -Math.PI / 2, SOUTH = 0;       // where the front of a thing looks: +X, -X, +Z

export const shutChute = {
  id: 'hunt:shut-chute', title: 'The Shut Chute', version: 7, size: [3, 3, 4], hidden: true,
  blurb: 'Out of order. Has been since a Tuesday.',
  system: { slug: 'shut-chute', name: 'The Shut Chute', visibility: 'unlisted' },
  env: { time: 21, ambient: 0.42, sunPower: 0.2, stars: 0, clouds: 0, fog: '#0f0d18', fogDensity: 0.004, zenith: '#07070f', horizon: '#1a1220', ground: '#0d0a12', ambience: '', bloom: 1 },
  rules: { build: 'none', glide: false, fly: false, maxPlayers: 8, voidY: -8 },
  generate(w) {
    const b = palette(w);
    w.box(0, 0, 0, w.size[0] - 1, w.size[1] - 1, w.size[2] - 1, b.rock);
    shaft(w, b);
    landing(w, b);
    walk(w, b);
    roundRoom(w, b);
    wayOut(w, b);
    passage(w, b);
    hall(w, b);
    w.spawn(...SITE.spawn);
    w.mark('_hall', 48.5, SITE.upY, 19.5, { yaw: 0 });
  },
};

const palette = w => ({
  air: 0, rock: w.block('core:basalt'), soot: w.block('core:brick-soot'), ink: w.block('core:tile-ink'), iron: w.block('core:steel-dark'), rust: w.block('core:rust'), copper: w.block('core:copper-old'),
  tread: w.block('core:tread-brass'), net: w.block('hunt:net'), rungs: w.block('core:rungs'), night: w.block('core:terrazzo-night'), rose: w.block('core:terrazzo-rose'), wood: w.block('core:plank-walnut'),
  board: w.block('core:plank-walnut', 'panel', 3), belt: w.block('core:conveyor-fast'), vent: w.block('core:machine-vent'), ash: w.block('core:plate-ash'), brass: w.block('core:brass'),
  warm: w.block('core:lamp-warm'), old: w.block('core:lamp-paper'), roseLamp: w.block('core:lamp-rose'), sodium: w.block('core:lamp-sodium'), bulbs: w.block('core:bulbs-chase'), soft: w.block('core:velvet-red'),
  stairs: w.block('core:stone-brick-dark', 'stairs', 2), brick: w.block('core:stone-brick-dark'),
});

// ── the shaft and what is under the walk ──────────────────────────────────
function shaft(w, b) {
  const { x, z, r } = SITE.shaft, floor = 10, top = 84;
  w.cylinder(x, floor - 2, z, r + 2, top - floor + 4, b.soot);
  for (let y = floor + 6; y < top; y += 9) w.cylinder(x, y, z, r + 2, 1, b.iron);
  w.cylinder(x, floor, z, r, top - floor, 0);
  // ribs and old pipes give the eye something to measure the height by
  for (let i = 0; i < 16; i++) {
    const a = (i + 0.5) / 16 * Math.PI * 2, px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r);
    if (px < x - r + 3 || pz < z - r + 3) continue;                 // free walls where one lands and where one leaves
    w.box(px, floor, pz, px, top - 1, pz, i % 4 === 1 ? b.copper : b.iron);
    for (let y = i % 2 ? 27 : 36; y < top - 6; y += 18) w.set(px, y, pz, b.sodium);
  }
  w.cylinder(x, floor - 1, z, r, 1, b.vent);
  for (const [dx, dz] of [[-12, 6], [11, 8], [10, -11], [-9, -12], [0, 14]]) w.cylinder(x + dx, floor, z + dz, 1, 2, b.roseLamp);
  w.cylinder(x, SITE.netY - 1, z, r, 1, b.net);
  // mouths of other chutes, high up, shut for good
  for (const [a, y, lit] of [[0.35, 38, 1], [-0.45, 47, 0], [1.25, 52, 1], [-1.2, 58, 0], [0.05, 63, 1]]) {
    const mx = Math.round(x + Math.cos(a) * (r - 1)), mz = Math.round(z + Math.sin(a) * (r - 1));
    w.sphere(mx, y, mz, 2.6, b.copper, { hollow: 1 });
    w.sphere(mx, y, mz, 1.4, lit ? b.old : b.iron);
  }
}

// ── where one lands ───────────────────────────────────────────────────────
function landing(w, b) {
  const y = SITE.walkY;
  w.box(19, y - 2, 84, 27, y + 7, 96, b.wood);
  w.box(21, y, 86, 27, y + 4, 94, 0);
  w.box(21, y - 1, 86, 27, y - 1, 94, b.rose);
  w.box(28, SITE.netY - 1, 86, 30, y - 2, 94, b.brick);             // the ledge reaches into the shaft
  w.box(28, y - 1, 86, 30, y - 1, 94, b.tread);
  w.box(28, y, 84, 30, y + 6, 96, 0);
  w.box(30, SITE.netY, 87, 30, y - 1, 88, b.rungs);
  w.cylinder(23, y + 5, 90, 2, 14, 0);                              // the chute one has come down
  w.cylinder(23, y + 5, 90, 2, 14, b.copper, { hollow: 1 });
  w.box(22, y - 1, 89, 25, y - 1, 91, b.soft);
  w.set(21, y + 3, 87, b.warm); w.set(21, y + 3, 93, b.warm);
  w.box(30, y + 1, 92, 30, y + 1, 94, b.board);
  w.box(30, y, 92, 30, y, 92, w.block('core:iron', 'post')); w.set(30, y, 94, w.block('core:iron', 'post'));
  label(w, 'One foot, then the other one.', 30.86, y + 1.35, 93.5, WEST, 0.25);
}

function walk(w, b) {
  const y = SITE.walkY, { x0, x1, z0, z1 } = SITE.landing, { x, z, r } = SITE.shaft;
  w.box(x0, 10, z0, x1, y - 2, z1, b.brick);
  for (let h = 14; h < y - 2; h += 5) w.box(x0, h, z0, x1, h, z1, b.iron);
  w.box(x0, y - 1, z0, x1, y - 1, z1, b.tread);
  w.box(47, SITE.netY, z1, 49, y - 1, z1, b.rungs);
  w.box(x1, y + 1, 89, x1, y + 2, 91, b.board);                    // two boards high: whoever stands in front of it still sees the upper one
  w.prop('core:lamp-low', x1 + 0.5, y, z0 + 0.5);
  for (const pz of [89, 91]) w.set(x1, y, pz, w.block('core:iron', 'post'));
  label(w, 'I timed it. Walking is quicker.', x1 + 0.86, y + 2.5, 90.5, WEST, 0.25);
  label(w, 'Left, at the lost property.', x1 + 0.86, y + 2, 90.5, WEST, 0.3);
  w.prop('core:lamp-globe', x0 + 0.6, y, z1 + 0.4);
  // the ledge at the far end, and the steps up
  w.box(44, SITE.netY - 1, 68, 52, y - 2, 72, b.brick);
  w.box(44, y, 69, 52, y + 6, 72, 0);
  w.box(44, y - 1, 69, 52, y - 1, 72, b.tread);
  w.box(45, y - 1, 64, 51, y + 9, 68, b.soot);
  w.box(47, y, 65, 49, y + 7, 69, 0);
  for (let i = 0; i < 3; i++) { w.box(47, y - 1, 68 - i, 49, y + i - 1, 68 - i, b.brick); w.box(47, y + i, 68 - i, 49, y + i, 68 - i, b.stairs); }
  w.box(47, y + 2, 65, 49, y + 2, 65, b.night);
  w.prop('core:lamp-low', 45.5, y, 71.5); w.prop('core:lamp-low', 51.5, y, 71.5);
  w.prop(THING.clock, x + r + 0.98, y - 0.5, 90.5, { yaw: WEST, scale: 1.7 });
  w.prop(THING.clock, 48.5, y + 6.4, z - r + 0.02, { yaw: SOUTH, scale: 0.8 });
}

// ── two ways on ───────────────────────────────────────────────────────────
function roundRoom(w, b) {
  const { x, z, r } = SITE.round, y = SITE.upY;
  w.cylinder(x, y - 1, z, r + 1, 9, b.ink);
  w.cylinder(x, y, z, r, 7, 0);
  w.cylinder(x, y + 7, z, r - 2, 1, 0);
  w.cylinder(x, y - 1, z, r, 1, b.night);
  w.cylinder(x, y - 1, z, r - 1, 1, b.rose, { hollow: 1 });
  w.cylinder(x, y + 3, z, r + 1, 1, b.brass, { hollow: 1 });
  w.box(47, y, z + r, 49, y + 3, z + r + 1, 0);                      // from the steps
  // the arch: plain brick, nothing on it that shines
  w.box(44, y, 44, 52, y + 6, 46, b.soot);
  w.box(47, y, 44, 49, y + 3, 46, 0);
  w.set(47, y + 3, 46, w.block('core:brick-soot', 'stairs', 1, true)); w.set(49, y + 3, 46, w.block('core:brick-soot', 'stairs', 3, true));
  label(w, 'Lights come on when you do.', 48.5, y + 4.15, 47.02, SOUTH, 0.17);
}

function wayOut(w, b) {
  const y = SITE.upY, low = SITE.walkY, { x, z, r } = SITE.round;
  w.box(x - r - 14, low - 1, z - 3, x - r - 1, y + 5, z + 3, b.ink);
  w.box(x - r - 3, y, z - 1, x - r, y + 3, z + 1, 0);                // three steps, and then there is no fourth
  w.box(24, low, z - 1, x - r - 4, y + 4, z + 1, 0);
  w.box(22, low - 1, z - 3, 28, low + 5, 85, b.ink);
  w.box(24, low, z - 1, 26, low + 4, 83, 0);
  w.box(27, low, z - 1, 28, low + 4, z + 1, 0);                      // the corner, after the walls: the way back is open or it is no way
  w.box(27, low - 1, z - 1, x - r - 4, low - 1, z + 1, w.block('core:conveyor-fast', 0, 3));
  w.box(24, low, 84, 26, low + 2, 85, 0);
  w.box(24, low - 1, z - 1, 26, low - 1, 84, b.belt);
  for (let k = z + 4; k < 83; k += 6) for (const lx of [23, 27]) w.set(lx, low + 1, k, b.roseLamp);
  w.box(22, low + 3, 84, 28, low + 5, 84, b.wood);
  w.set(23, low + 3, 83, b.warm); w.set(27, low + 3, 83, b.warm);
  label(w, 'Told you so. Ida.', 25.5, low + 3.5, 83.98, Math.PI, 0.5);
  w.prop('core:lamp-low', 45.5, y, z + r - 1.5); w.prop('core:lamp-low', 51.5, y, z + r - 1.5); w.prop('core:lamp-low', 54.5, y, z - 4.5);
  w.prop(THING.exit, x - r + 0.02, y, z + 0.5, { yaw: EAST });
}

// ── the dark, and the hall behind it ──────────────────────────────────────
function passage(w, b) {
  const { x0, x1, to } = SITE.dark, y = SITE.upY;
  w.box(x0 - 1, y - 1, to, x1 + 1, y + 5, 45, b.soot);
  w.box(x0, y, to, x1, y + 3, 44, 0);
  w.box(x0 + 1, y + 4, to, x1 - 1, y + 4, 44, 0);
  w.box(47, y, 45, 49, y + 3, 45, 0);
  w.box(x0, y - 1, to, x1, y - 1, 46, b.night);
  for (let z = 43; z > to; z -= 4) { w.box(x0, y, z, x0, y + 3, z, b.wood); w.box(x1, y, z, x1, y + 3, z, b.wood); w.box(x0, y + 4, z, x1, y + 4, z, b.wood); }
}

function hall(w, b) {
  const { x, z, r, h } = SITE.hall, y = SITE.upY, s = SITE.shutter;
  w.cylinder(x, y - 1, z, r + 1, h + 1, b.ink);
  w.sphere(x, y + h, z, r + 1, b.ink, { half: true });
  w.cylinder(x, y, z, r, h, 0);
  w.sphere(x, y + h, z, r, 0, { half: true });
  w.cylinder(x, y - 1, z, r, 1, b.night);
  w.cylinder(x, y - 1, z, r - 2, 1, b.rose);
  w.box(46, y, z + r, 50, y + 3, z + r + 1, 0);
  w.box(41, y, z - r - 1, 55, y + 6, z - r + 1, b.wood);             // a flat wall behind the cabinet
  w.box(41, y + 6, z - r + 1, 55, y + 6, z - r + 1, b.brass);
  // behind the shutter
  w.box(s.x, y - 1, s.z0 - 1, s.x + 5, y + 6, s.z1 + 1, b.wood);
  w.box(s.x, y, s.z0, s.x + 4, y + 5, s.z1, 0);
  w.box(s.x, y - 1, s.z0, s.x + 4, y - 1, s.z1, b.rose);
  w.set(s.x + 4, y + 4, s.z0, b.warm); w.set(s.x + 4, y + 4, s.z1, b.warm);
  w.box(s.x, s.y0, s.z0, s.x, s.y1, s.z1, b.ash);
  w.prop(THING.meter, SITE.meter[0], SITE.meter[1], SITE.meter[2], { yaw: SITE.meter[3], scale: SITE.big });
}

function label(w, text, x, y, z, yaw, size) { w.prop(PROP.label, x, y, z, { yaw, data: { text, color: TAPE.ink, size } }); }
