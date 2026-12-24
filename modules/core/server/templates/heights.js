// Two worlds about height: islands in the evening air, and a canyon with a river at its bottom.
import { SHAPE } from '../../../../shared/cells.js';
import { blocks, Ground, scatter, along, bigTree, ropeBridge, smooth, mix, clamp } from './lib.js';

// ── islands ───────────────────────────────────────────────────────────────
/** One floating island: a gentle top and a torn cone of rock below. Returns a function giving the height of its surface. */
function island(w, b, { x, y, z, r, deep = r * 1.1, soil = 'grass-dusk' }) {
  const { noise } = w, top = b(soil), slab = b(soil, SHAPE.SLAB), dirt = b('dirt'), stone = b('slate'), low = b('basalt'), R = Math.ceil(r * 1.3);
  const surface = (px, pz) => y + noise.fbm2(px / 16, pz / 16, 2) * 2.2 + smooth(r, 0, Math.hypot(px - x, pz - z)) * 2;
  for (let k = -R; k <= R; k++) for (let i = -R; i <= R; i++) {
    const px = x + i, pz = z + k, edge = r * (1 + noise.fbm2(px / 11 + x, pz / 11, 3) * 0.32), d = Math.hypot(i, k) / edge;
    if (d >= 1) continue;
    const h = surface(px, pz), full = Math.floor(h), spike = 0.7 + Math.abs(noise.noise2(px / 5, pz / 5)) * 0.9;
    const bottom = Math.floor(y - 2 - Math.pow(1 - d, 1.25) * deep * spike);
    for (let j = bottom; j < full; j++) w.set(px, j, pz, j === full - 1 ? top : j >= full - 4 ? dirt : j < y - deep * 0.55 ? low : stone);
    if (h - full >= 0.5) w.set(px, full, pz, slab);
  }
  return (px, pz) => Math.floor(surface(px, pz) * 2) / 2;
}

export const islands = {
  id: 'core:islands', title: 'High Islands', version: 1, size: [8, 5, 8],
  blurb: 'Islands hanging in the last light, tied together with rope bridges. Keep your jump held in the air and you glide.',
  env: {
    time: 18.75, zenith: '#1a1f52', horizon: '#ff9c78', ground: '#33284e', sun: '#ffbe92', fog: '#7a5374', fogDensity: 0.0034,
    ambient: 0.75, stars: 0.6, clouds: 0.5, wind: [0.9, 0.2],
  },
  rules: { voidY: -10 },
  generate(w) {
    const b = blocks(w), random = w.rng.fork('islands');
    const isles = [
      { x: 128, y: 78, z: 176, r: 21 }, { x: 118, y: 86, z: 116, r: 29, deep: 40 }, { x: 180, y: 94, z: 132, r: 17 }, { x: 64, y: 80, z: 142, r: 16 },
      { x: 166, y: 104, z: 78, r: 19, soil: 'grass' }, { x: 74, y: 99, z: 74, r: 18, soil: 'grass' }, { x: 214, y: 82, z: 184, r: 12 }, { x: 34, y: 92, z: 96, r: 10 }, { x: 122, y: 118, z: 44, r: 13, soil: 'grass' },
      { x: 212, y: 112, z: 92, r: 9, soil: 'grass' }, { x: 44, y: 70, z: 196, r: 9 },
    ];
    const feet = isles.map(i => island(w, b, i));
    for (let i = 0; i < 26; i++) {                                    // loose stones between the islands
      const a = random.range(0, 6.28), r = random.range(40, 112), x = 128 + Math.cos(a) * r, z = 122 + Math.sin(a) * r, y = random.range(58, 116);
      if (isles.every(q => Math.hypot(q.x - x, q.z - z) > q.r * 1.35 + 3)) w.sphere(x, y, z, random.range(0.8, 2.6), b('slate'));
    }
    const at = (i, x, z) => [x, feet[i](x, z), z];
    const deck = { low: b('plank-oak', SHAPE.SLAB), high: b('plank-oak', SHAPE.SLAB, 0, true) }, rope = { deck, rail: b('plank-walnut', SHAPE.PLATE), post: b('log-oak', SHAPE.POST), lamp: b('lamp-paper') };
    ropeBridge(w, at(0, 126, 159), at(1, 121, 142), { ...rope, sag: 1.4 });
    ropeBridge(w, at(1, 145, 122), at(2, 165, 130), { ...rope, sag: 2 });
    ropeBridge(w, at(1, 93, 124), at(3, 78, 137), { ...rope, sag: 1.4 });
    ropeBridge(w, at(2, 176, 117), at(4, 170, 95), { ...rope, sag: 2 });
    ropeBridge(w, at(1, 101, 95), at(5, 85, 85), { ...rope, sag: 1.6 });
    ropeBridge(w, at(4, 150, 71), at(8, 133, 50), { ...rope, sag: 2 });

    // the big island: an old blossom tree, a spring and a fall into the clouds
    const tree = { x: 112, z: 108 }, ty = Math.floor(feet[1](tree.x, tree.z));
    bigTree(w, random, tree.x, ty, tree.z, { trunk: b('log-cherry'), leaves: b('leaves-blossom'), height: 17, spread: 9 });
    const water = b('water');
    along([[126, 108], [131, 113], [136, 114], [146, 112]], 1.5, (x, z) => {
      if (w.top(x, z) < 70) return;
      const y = Math.floor(feet[1](x, z));
      w.set(x, y, z, 0); w.set(x, y - 1, z, water); w.set(x, y - 2, z, b('slate'));
    });
    let lip = 140;
    while (lip < 170 && w.top(lip, 112) > 70) lip++;
    for (let y = Math.floor(feet[1](lip - 1, 112)) - 1; y > 34; y--) for (const z of [111, 112]) if (y > 52 || (y + z) % 3) w.set(lip, y, z, water);
    for (let i = 0; i < 7; i++) w.sphere(lip + random.range(-7, 7), 33 + random.range(-2, 2), 112 + random.range(-7, 7), random.range(3, 5.5), b('cloud-dusk'));

    for (let i = 0; i < 9; i++) {                                      // banks of cloud far below
      const x = random.range(20, 236), z = random.range(20, 236), y = random.range(16, 40);
      for (let k = 0; k < 5; k++) w.cylinder(x + random.range(-14, 14), y, z + random.range(-8, 8), random.range(5, 10), 2, b('cloud-dusk'));
    }

    // a ring of stones on the highest island: a place to finish a climb
    const crown = isles[8];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, x = Math.round(crown.x + Math.cos(a) * 7), z = Math.round(crown.z + Math.sin(a) * 7), y = Math.floor(feet[8](x, z));
      w.box(x, y - 1, z, x, y + 3 + (i % 3), z, b('stone-brick'));
      w.set(x, y + 4 + (i % 3), z, b(i % 2 ? 'lamp-candle' : 'crystal-amber'));
    }
    w.prop('core:telescope', crown.x, feet[8](crown.x, crown.z), crown.z, { yaw: Math.PI });

    isles.forEach((q, i) => {
      if (i === 8) return;
      scatter({ size: [q.r * 2, 0, q.r * 2] }, random, Math.round(q.r * 5), 4.6, (u, v) => {
        const x = q.x - q.r + u, z = q.z - q.r + v;
        return Math.hypot(u - q.r, v - q.r) < q.r * 0.68 && Math.hypot(x - tree.x, z - tree.z) > 11 && Math.hypot(x - 128, z - 178) > 8 && !(i === 0 && z < 176 && Math.abs(x - 126) < 7)
          && !(i === 1 && (Math.abs(x - 121) < 6 && z > 118 || z > 104 && z < 128 && Math.abs(x - 120) > 5));
      }, (u, v) => {
        const x = q.x - q.r + u, z = q.z - q.r + v, y = feet[i](x, z), pick = random();
        const type = pick < 0.34 ? 'core:tree-birch' : pick < 0.5 ? 'core:tree-cherry' : pick < 0.86 ? 'core:bush-flower' : 'core:rock';
        const data = type === 'core:bush-flower' ? { color: random.pick(['#ffd27a', '#ff4f7b', '#f5ecdd']) } : undefined;
        w.prop(type, x, y, z, { yaw: random.range(0, 6.28), scale: random.range(0.65, 1.05), data });
      }, 1);
    });
    const sy = feet[0](128, 183);
    w.prop('core:lamp-globe', 122, feet[0](122, 166), 166); w.prop('core:lamp-globe', 131, feet[0](131, 166), 166);
    w.prop('core:bench', 137, feet[0](137, 172), 172, { yaw: -0.6 });
    w.spawn(128.5, sy + 0.5, 183, 0.14);
    w.mark('crown', crown.x, feet[8](crown.x, crown.z), crown.z);
    w.mark('tree', tree.x, ty, tree.z);
  },
};

// ── canyon ────────────────────────────────────────────────────────────────
export const canyon = {
  id: 'core:canyon', title: 'Red Canyon', version: 1, size: [8, 4, 8],
  blurb: 'Striped walls, a green river, a stone arch and a long way down.',
  env: {
    time: 17.2, zenith: '#2c5a9c', horizon: '#ffcf9a', ground: '#8a4a34', sun: '#ffdcae', sunPower: 1.2, fog: '#d9a07c', fogDensity: 0.003,
    ambient: 0.7, stars: 0, clouds: 0.25, wind: [0.5, 0.4],
  },
  generate(w) {
    const b = blocks(w), { noise } = w, random = w.rng.fork('canyon'), level = 17;
    const river = z => 128 + Math.sin(z / 38) * 30 + Math.sin(z / 17 + 2) * 7;
    const step = (v, size, sharp) => { const i = Math.floor(v / size), f = v / size - i; return (i + smooth(1 - sharp, 1, f)) * size; };
    const g = new Ground(w, (x, z) => {
      const d = Math.abs(x - river(z)) + noise.fbm2(x / 22, z / 22, 3) * 15;
      const wall = clamp((d - 11) / 60, 0, 1) * 76;
      const mesa = 16 + step(wall, 17, 0.34) + noise.fbm2(x / 30, z / 30, 2) * 2;
      return mix(12, Math.min(mesa, 86 + noise.fbm2(x / 50, z / 50, 2) * 8), smooth(5, 15, d));
    });
    const edgeAt = z => { let x = Math.round(river(z)); while (x > 12 && g.at(x, z) < 62) x--; return x; };
    const look = { x: edgeAt(190) - 4, z: 190 }, camp = { x: Math.round(river(120)) + 19, z: 120 };
    const ledge = Math.round(g.flatten(look.x, look.z, 6, 5)), flat = Math.round(g.flatten(camp.x, camp.z, 8, 8, 19));
    const strata = ['redrock', 'redrock', 'sandstone', 'redrock', 'clay', 'redrock', 'sandstone', 'redrock', 'redrock', 'limestone', 'clay', 'redrock'].map(n => b(n));
    const tops = { sand: [b('sand-red'), b('sand-red', SHAPE.SLAB)], grass: [b('grass-dry'), b('grass-dry', SHAPE.SLAB)], bank: [b('grass'), b('grass', SHAPE.SLAB)] };
    const [sx, , sz] = w.size, water = b('water'), mud = b('gravel');
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const h = g.at(x, z), full = Math.floor(h), bend = noise.fbm2(x / 60, z / 60, 2) * 5, slope = g.slope(x, z);
      for (let y = 0; y < full; y++) w.set(x, y, z, strata[Math.floor((y + bend) / 2.4 + 24) % strata.length]);
      const kind = h < level ? null : h < level + 6 ? tops.bank : slope < 0.8 ? (noise.fbm2(x / 20, z / 20 + 9, 2) > 0.05 ? tops.grass : tops.sand) : null;
      if (kind) { w.set(x, full - 1, z, kind[0]); if (h - full >= 0.5) w.set(x, full, z, kind[1]); }
      if (h < level) { w.set(x, full - 1, z, mud); for (let y = full; y < level; y++) w.set(x, y, z, water); }
    }

    // the arch across the river, thick at the feet and thin in the middle
    const az = 84, ax = river(az);
    for (let i = 0; i <= 90; i++) {
      const t = i / 90, x = ax - 38 + 76 * t, y = 24 + Math.sin(t * Math.PI) * 33;
      w.sphere(x, y, az + Math.sin(t * 6) * 1.5, 4.2 + Math.pow(Math.abs(t - 0.5) * 2, 2) * 5, strata[Math.floor(y / 2.4) % strata.length]);
    }
    for (let x = Math.floor(ax - 50); x < ax + 50; x++) for (let z = az - 12; z < az + 14; z++) for (let y = 24; y < 66; y++) {
      const c = w.get(x, y, z);
      if (c && y > g.at(x, z)) w.set(x, y, z, strata[Math.floor((y + 24 * 2.4) / 2.4) % strata.length]);
    }

    // a hanging bridge from rim to rim, a little upstream of the viewpoint
    const bz = 160, mid = river(bz), rim = dir => { let x = Math.round(mid); while (x > 4 && x < sx - 4 && g.at(x, bz) < 66) x += dir; return x + dir * 2; };
    const left = rim(-1), right = rim(1), ly = g.feet(left, bz), ry = g.feet(right, bz);
    ropeBridge(w, [left, ly, bz], [right, ry, bz], {
      deck: { low: b('plank-pine', SHAPE.SLAB), high: b('plank-pine', SHAPE.SLAB, 0, true) }, rail: b('plank-walnut', SHAPE.PLATE), post: b('log-pine', SHAPE.POST), lamp: b('lamp-paper'), sag: 5,
    });

    const cy = flat;
    w.prop('core:bench', camp.x - 2, cy, camp.z + 3, { yaw: Math.PI }); w.prop('core:crate', camp.x + 4, cy, camp.z - 2, { yaw: 0.4, data: { label: 'ROPE' } });
    w.prop('core:crate', camp.x + 5.2, cy, camp.z - 1.4, { yaw: -0.2, data: { label: 'LAMPS' } }); w.prop('core:barrel', camp.x + 4.4, cy, camp.z + 0.2);
    w.set(camp.x - 2, cy - 1, camp.z, b('ember-rock'));
    w.prop('core:telescope', look.x + 5, ledge, look.z - 4, { yaw: -0.8 });
    w.prop('core:bench', look.x - 3, ledge, look.z - 4, { yaw: Math.PI - 0.5, data: { color: '#6b4530' } });
    w.prop('core:lamp-globe', look.x - 5, ledge, look.z - 1);

    const spot = (x, z, steep = 0.5) => g.slope(x, z) < steep && Math.hypot(x - look.x, z - look.z) > 11 && Math.hypot(x - camp.x, z - camp.z) > 9 && Math.abs(z - bz) > 3;
    scatter(w, random, 700, 7, (x, z) => spot(x, z, 1.1) && g.at(x, z) > level + 0.5 && g.at(x, z) < level + 8, (x, z) => w.prop(random.chance(0.6) ? 'core:tree-birch' : 'core:bush', x, g.feet(x, z), z, { yaw: random.range(0, 6.28), scale: random.range(0.7, 1.1) }));
    scatter(w, random, 260, 11, (x, z) => spot(x, z) && g.at(x, z) > 30, (x, z) => {
      if (random.chance(0.5)) { w.prop('core:rock', x, g.feet(x, z) - 0.1, z, { yaw: random.range(0, 6.28), scale: random.range(0.7, 1.7), data: { color: '#a8664a' } }); return; }
      const y = Math.floor(g.at(x, z)), h = random.int(2, 4);
      w.box(x, y, z, x, y + h, z, b('cactus', SHAPE.CUBE));
      if (h > 2) { w.set(x + 1, y + 2, z, b('cactus')); w.set(x + 1, y + 3, z, b('cactus')); }
    });
    w.spawn(look.x + 2.5, ledge, look.z, Math.atan2(look.x - ax, look.z - az));
    w.mark('camp', camp.x, cy, camp.z);
    w.mark('arch', ax, 60, az);
  },
};
