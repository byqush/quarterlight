// Two landscapes to settle in: a warm meadow around a pond, and a cold valley under white peaks.
import { SHAPE } from '../../../../shared/cells.js';
import { blocks, Ground, scatter, along, bigTree, gable, green, smooth, mix } from './lib.js';

// ── meadow ────────────────────────────────────────────────────────────────
export const meadow = {
  id: 'core:meadow', title: 'Meadow', version: 2, size: [8, 3, 8],
  blurb: 'Rolling hills, one old tree, a pond with a jetty and all the room you need.',
  env: {
    time: 17.7, zenith: '#33508f', horizon: '#ffc68a', ground: '#4b4a3c', sun: '#ffdca6', sunPower: 1.1, fog: '#c9a68e', fogDensity: 0.0032,
    ambient: 0.75, stars: 0.05, clouds: 0.4, wind: [0.8, 0.3],
  },
  generate(w) {
    const b = blocks(w), { noise } = w, [sx, , sz] = w.size, level = 21, pond = { x: 122, z: 112 }, home = { x: 142, z: 176 };
    const g = new Ground(w, (x, z) => {
      const rim = smooth(70, 128, Math.hypot(x - sx / 2, z - sz / 2));
      const hills = 27 + noise.fbm2(x / 85, z / 85, 3) * 11 + noise.fbm2(x / 24, z / 24, 2) * 1.6 + rim * (9 + noise.fbm2(x / 60 + 9, z / 60, 2) * 12);
      const d = Math.hypot((x - pond.x) / 1.35, z - pond.z) + noise.noise2(x / 13, z / 13) * 5;
      // whatever the seed, the ground falls away between the hill and the pond, so that everybody arrives with the view
      const ahead = home.z - z, aside = Math.abs(x - mix(home.x, pond.x, ahead / (home.z - pond.z)));
      const cap = ahead > 0 && ahead < 90 ? mix(30, 22.5, smooth(0, 42, ahead)) + smooth(16, 42, aside) * 30 : 99;
      return mix(15.5, Math.min(hills, cap), smooth(12, 44, d));
    });
    const hill = Math.round(g.flatten(home.x, home.z, 8, 18, 31));
    const lawn = g.flatten(86, 150, 4, 12);
    const m = {
      grass: { top: b('grass'), slab: b('grass', SHAPE.SLAB), under: b('dirt'), base: b('stone') },
      dry: { top: b('grass-dry'), slab: b('grass-dry', SHAPE.SLAB), under: b('dirt'), base: b('stone') },
      shore: { top: b('sand'), slab: b('sand', SHAPE.SLAB), under: b('sand'), base: b('stone') },
      bed: { top: b('mud'), slab: 0, under: b('dirt'), base: b('stone') },
    };
    g.build((x, z, h) => (h < level - 1.5 ? m.bed : h < level + 1 ? m.shore : noise.fbm2(x / 30 + 40, z / 30, 2) > 0.24 ? m.dry : m.grass), { water: { level, cell: b('water') } });

    // the path from the hill to the jetty and on around the pond
    const path = [[home.x, home.z], [148, 160], [140, 146], [126, 140], [106, 142], [92, 148], [78, 158], [64, 176], [46, 190], [30, 206]];
    along(path, 1.4, (x, z) => {
      const y = Math.floor(g.at(x, z));
      if (y > level) { w.set(x, y - 1, z, b('gravel')); if (g.at(x, z) - y >= 0.5) w.set(x, y, z, b('gravel', SHAPE.SLAB)); }
    });

    const deck = b('deck', SHAPE.SLAB), pile = b('log-oak', SHAPE.POST);
    for (let z = 140; z > 113; z--) {
      if (g.at(122, z) >= level + 1.5) continue;
      w.box(121, level + 1, z, 123, level + 1, z, deck);
      if (z % 5 === 0) for (const x of [121, 123]) w.box(x, Math.floor(g.at(x, z)), z, x, level, z, pile);
    }
    w.box(119, level + 1, 112, 125, level + 1, 116, deck);
    for (const [x, z] of [[119, 112], [125, 112], [119, 116], [125, 116]]) w.box(x, Math.floor(g.at(x, z)), z, x, level, z, pile);
    w.prop('core:bench', 122.5, level + 1.5, 113, { yaw: Math.PI });
    w.prop('core:lamp-low', 119.6, level + 1.5, 116.4);
    w.prop('core:lamp-low', 125.4, level + 1.5, 116.4);

    const random = w.rng.fork('meadow');
    bigTree(w, random, 86, Math.floor(lawn), 150, { trunk: b('log-oak'), leaves: b('leaves'), height: 15, spread: 7 });
    w.prop('core:bench', 91.5, g.feet(91, 154), 154, { yaw: 0.9, data: { color: '#8b3b34' } });

    const open = (x, z, r) => g.at(x, z) > level + 1.5 && g.slope(x, z) < 0.8 && Math.hypot(x - home.x, z - home.z) > r && Math.hypot(x - 86, z - 150) > 13 && !nearPath(path, x, z, 4);
    const wood = (x, z) => noise.fbm2(x / 38 + 3, z / 38 + 7, 2) + smooth(60, 120, Math.hypot(x - 128, z - 128)) * 0.35;
    const inView = (x, z) => Math.abs(x - 134) < 26 && z > 100 && z < 176;        // keep the view from the hill to the pond open
    scatter(w, random, 900, 6.5, (x, z) => open(x, z, 14) && !inView(x, z) && wood(x, z) > 0.18, (x, z) => {
      const type = random.chance(0.62) ? 'core:tree-plane' : random.chance(0.6) ? 'core:tree-birch' : 'core:tree-cherry';
      w.prop(type, x, g.feet(x, z), z, { yaw: random.range(0, 6.28), scale: random.range(0.85, 1.35) });
    });
    scatter(w, random, 420, 5, (x, z) => open(x, z, 9), (x, z) => {
      const flower = random.chance(0.5);
      w.prop(flower ? 'core:bush-flower' : 'core:bush', x, g.feet(x, z), z, {
        yaw: random.range(0, 6.28), scale: random.range(0.6, 1.1), data: flower ? { color: random.pick(['#ff4f7b', '#ffd27a', '#f5ecdd', '#6aa8ff']) } : undefined,
      });
    });
    scatter(w, random, 60, 16, (x, z) => open(x, z, 12), (x, z) => w.prop('core:rock', x, g.feet(x, z) - 0.15, z, { yaw: random.range(0, 6.28), scale: random.range(0.7, 1.6), data: { color: '#85807c' } }));

    w.prop('core:lamp-globe', home.x - 5, hill, home.z - 3);
    w.prop('core:flag', home.x + 6, hill, home.z + 1);
    for (let i = 0; i < 4; i++) w.prop('core:fence', home.x + 6 - i * 2, hill, home.z - 7);
    green(w, g, b, {
      soil: ['grass', 'grass-dry'], grass: ['grass-tuft', 'grass-tuft', 'grass-tall'], flowers: ['daisies', 'poppies', 'daisies'], thick: 0.5,
      ok: (x, z) => Math.hypot(x - home.x, z - home.z) > 6 && g.slope(x, z) < 0.9,
    });
    w.spawn(home.x + 0.5, hill + 0.5, home.z + 2, 0.32);
    w.mark('pond', pond.x, level, pond.z);
    w.mark('tree', 86, lawn, 150);
  },
};

function nearPath(points, x, z, r) {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], dx = points[i + 1][0] - ax, dz = points[i + 1][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return true;
  }
  return false;
}

// ── snow ──────────────────────────────────────────────────────────────────
export const snow = {
  id: 'core:snow', title: 'First Snow', version: 1, size: [8, 4, 8],
  blurb: 'White peaks, dark pines, a frozen lake and one cabin with the lamps on.',
  env: {
    time: 18.3, zenith: '#1c2c5e', horizon: '#e6a3a6', ground: '#4c5470', sun: '#ffc6b0', fog: '#8d90b4', fogDensity: 0.0042,
    ambient: 0.8, stars: 0.35, clouds: 0.3, weather: 'snow', wind: [0.3, 0.2],
  },
  generate(w) {
    const b = blocks(w), { noise } = w, lake = { x: 128, z: 118 }, level = 24, cabin = { x: 152, z: 158 };
    const g = new Ground(w, (x, z) => {
      const d = Math.hypot((x - 128) / 1.1, z - 134), wall = smooth(46, 118, d + noise.fbm2(x / 40, z / 40, 2) * 16);
      const peaks = noise.ridge2(x / 88 + 3.3, z / 88 + 1.7, 4) ** 2 * 86 + noise.fbm2(x / 14, z / 14, 2) * 3;
      const floor = 28 + noise.fbm2(x / 46, z / 46, 3) * 5;
      const out = mix(floor, 27 + peaks, wall), lakeD = Math.hypot((x - lake.x) / 1.4, z - lake.z) + noise.noise2(x / 12, z / 12) * 4;
      return mix(20, out, smooth(14, 30, lakeD));
    });
    const yard = Math.round(g.flatten(cabin.x, cabin.z, 11, 12, 30)), spawn = { x: 134, z: 178 };
    const start = Math.round(g.flatten(spawn.x, spawn.z, 4, 10, 32));
    const m = {
      snow: { top: b('snow'), slab: b('snow', SHAPE.SLAB), under: b('snow-old'), base: b('slate') },
      rock: { top: b('slate'), slab: b('slate', SHAPE.SLAB), under: b('slate'), base: b('slate') },
      crag: { top: b('basalt'), slab: 0, under: b('slate'), base: b('slate') },
    };
    g.build((x, z, h, slope) => {
      const n = noise.noise2(x / 7, z / 7) * 0.35;
      return slope + n > 1.75 ? m.crag : slope + n > 1.25 ? m.rock : m.snow;
    }, { water: { level, cell: b('ice') } });

    const random = w.rng.fork('snow');
    // the cabin
    const x0 = cabin.x - 5, x1 = cabin.x + 5, z0 = cabin.z - 4, z1 = cabin.z + 4, y = yard;
    w.box(x0 - 1, y - 2, z0 - 1, x1 + 1, y - 1, z1 + 1, b('stone-brick-dark'));
    w.hollow(x0, y - 1, z0, x1, y + 4, z1, b('log-pine'), 0);
    w.box(x0 + 1, y - 1, z0 + 1, x1 - 1, y - 1, z1 - 1, b('plank-pine'));
    w.box(x0 + 1, y + 4, z0 + 1, x1 - 1, y + 4, z1 - 1, 0);
    gable(w, b, x0, y + 4, z0, x1, z1, 'roof-slate', b('plank-pine'));
    for (const [px, pz] of [[cabin.x - 3, z0], [cabin.x + 3, z0], [cabin.x - 3, z1], [cabin.x + 3, z1]]) w.box(px, y + 1, pz, px, y + 2, pz, b('window-warm'));
    for (const pz of [cabin.z - 1, cabin.z, cabin.z + 1]) w.box(x1, y + 1, pz, x1, y + 2, pz, b('window-warm'));
    w.box(x0, y, cabin.z - 1, x0, y + 2, cabin.z, 0);                     // the door looks at the lake side path
    w.box(x0 - 3, y - 1, cabin.z - 3, x0 - 1, y - 1, cabin.z + 2, b('deck'));
    w.box(cabin.x + 3, y, z1 - 1, cabin.x + 4, y + 10, z1 - 1, b('stone-brick'));
    w.set(cabin.x + 3, y, z1 - 2, b('ember-rock'));
    w.set(cabin.x, y + 4, cabin.z, b('lamp-warm'));
    w.box(x0 + 1, y + 4, cabin.z, x1 - 1, y + 4, cabin.z, b('log-pine', SHAPE.POST));
    w.set(cabin.x, y + 4, cabin.z, b('lamp-warm'));
    w.prop('core:lamp-wall', x0, y + 2, cabin.z + 2.5, { yaw: -Math.PI / 2 });
    w.prop('core:table', cabin.x + 0.5, y, cabin.z - 1.5); w.prop('core:chair', cabin.x - 0.6, y, cabin.z - 1.5, { yaw: Math.PI / 2 }); w.prop('core:chair', cabin.x + 1.6, y, cabin.z - 1.5, { yaw: -Math.PI / 2 });
    w.prop('core:bench', x0 - 1.6, y, cabin.z - 2, { yaw: -Math.PI / 2 });
    w.prop('core:barrel', x0 - 1.5, y, cabin.z + 3.6); w.prop('core:crate', x0 - 2.7, y, cabin.z + 3.9, { yaw: 0.3, data: { label: 'FIREWOOD' } });

    const path = [[spawn.x, spawn.z], [138, 168], [140, 160], [cabin.x - 8, cabin.z], [140, 148], [134, 138]];
    along(path, 1.2, (x, z) => { const h = Math.floor(g.at(x, z)); if (h > level && w.get(x, h - 1, z)) { w.set(x, h - 1, z, b('gravel')); if (w.get(x, h, z) === m.snow.slab) w.set(x, h, z, 0); } });
    for (const [x, z] of [[136, 172], [142, 163], [137, 150], [131, 139]]) w.prop('core:lamp-street', x, g.feet(x, z), z, { yaw: Math.PI / 2 });

    const clear = (x, z) => g.at(x, z) > level + 1.5 && g.slope(x, z) < 1.1 && g.at(x, z) < 74 && Math.hypot(x - cabin.x, z - cabin.z) > 14 && Math.hypot(x - spawn.x, z - spawn.z) > 8
      && !nearPath(path, x, z, 4) && !(Math.abs(x - 131) < 12 && z > 130 && z < 180);
    scatter(w, random, 1500, 5.2, (x, z) => clear(x, z) && noise.fbm2(x / 34, z / 34 + 5, 2) > -0.12, (x, z) => {
      w.prop('core:tree-pine', x, g.feet(x, z) - 0.2, z, { yaw: random.range(0, 6.28), scale: random.range(0.75, 1.5), data: { snow: random.chance(0.7) } });
    });
    scatter(w, random, 60, 14, (x, z) => clear(x, z), (x, z) => w.prop('core:rock', x, g.feet(x, z) - 0.2, z, { yaw: random.range(0, 6.28), scale: random.range(0.8, 1.9), data: { color: '#5c6374' } }));

    w.spawn(spawn.x + 0.5, start, spawn.z, 0.12);
    w.mark('cabin', cabin.x, y, cabin.z);
    w.mark('lake', lake.x, level, lake.z);
  },
};
