// Dunes at the end of the day, and an amusement arcade that the sand has half taken back.
import { SHAPE } from '../../../../shared/cells.js';
import { blocks, Ground, scatter, along, green, smooth, mix } from './lib.js';

const FLOOR = 24;                                                   // the arcade floor
const HALL = { x0: 104, x1: 155, z0: 78, z1: 113 };                 // its walls; the front looks along +Z

export const desert = {
  id: 'core:desert', title: 'Dune Arcade', version: 2, size: [8, 3, 8],
  blurb: 'Long dunes, a red sky and a ruined arcade with a few screens still glowing.',
  env: {
    time: 18.35, zenith: '#2a2a62', horizon: '#ff9a58', ground: '#6b4038', sun: '#ffbf80', sunPower: 1.15, fog: '#c07a58', fogDensity: 0.0036,
    ambient: 0.7, stars: 0.3, clouds: 0.15, wind: [1.1, 0.3],
  },
  generate(w) {
    const b = blocks(w), { noise } = w, random = w.rng.fork('desert');
    /** Dunes: long waves with a soft windward side and a steep lee. */
    const dune = (x, z) => {
      const u = (x * 0.92 + z * 0.38) / 46 + noise.fbm2(x / 90, z / 90, 2) * 1.1, f = u - Math.floor(u), crest = f < 0.72 ? smooth(0, 0.72, f) : 1 - smooth(0.72, 1, f);
      return 20 + crest * (12 + noise.noise2(x / 70 + 5, z / 70) * 7) + noise.fbm2(x / 18, z / 18, 2) * 1.2;
    };
    const g = new Ground(w, (x, z) => {
      const dx = Math.max(HALL.x0 - 4 - x, 0, x - HALL.x1 - 4), dz = Math.max(HALL.z0 - 4 - z, 0, z - HALL.z1 - 20), d = Math.hypot(dx, dz);
      const calm = mix(FLOOR, dune(x, z), smooth(0, 38, d));
      return x < 128 && z < 104 ? Math.max(calm, mix(FLOOR + 9 - (x - 96) * 0.28 + noise.noise2(x / 9, z / 9), calm, smooth(0, 30, Math.max(0, 96 - x)))) : calm;   // one drift has broken in from the west
    });
    const start = { x: 146, z: 176 }, sy = Math.round(g.flatten(start.x, start.z, 5, 14, 33));
    const sand = { top: b('sand'), slab: b('sand', SHAPE.SLAB), under: b('sand'), base: b('sandstone') }, red = { top: b('sand-red'), slab: b('sand-red', SHAPE.SLAB), under: b('sand'), base: b('sandstone') };
    g.build((x, z) => (noise.fbm2(x / 40 + 11, z / 40, 2) > 0.3 ? red : sand), { depth: 6 });

    arcade(w, b, random, g);

    // the old road leads from the viewpoint to the door and disappears under the sand on its way
    along([[start.x, start.z], [140, 158], [132, 142], [130, 126], [130, 114]], 2.6, (x, z) => {
      if (noise.fbm2(x / 9, z / 9, 2) > 0.16) return;
      const y = Math.floor(g.at(x, z));
      w.set(x, y - 1, z, b('asphalt-old'));
      w.set(x, y, z, 0);
    });
    for (const [x, z, on] of [[150, 166, 1], [134, 154, 0], [136, 136, 1], [124, 126, 0]]) {
      if (on) w.prop('core:lamp-street', x, g.feet(x, z), z, { yaw: 2.2 });
      else w.line([x, g.at(x, z), z], [x + 2, g.at(x, z) + 5, z + 1], 0, b('rust', SHAPE.POST));
    }
    for (let i = 0; i < 9; i++) {                                    // ribs of something long gone, on the way to the horizon
      const x = 40 + i * 5, z = 188 - i * 3, y = Math.floor(g.at(x, z)), h = 5 + Math.round(Math.sin(i / 8 * Math.PI) * 5);
      w.line([x, y - 2, z - 6], [x, y + h, z - 3], 0.4, b('limestone')); w.line([x, y - 2, z + 6], [x, y + h, z + 3], 0.4, b('limestone'));
    }
    const away = (x, z) => (x < HALL.x0 - 8 || x > HALL.x1 + 8 || z < HALL.z0 - 8 || z > HALL.z1 + 24) && Math.hypot(x - start.x, z - start.z) > 10 && !(z > 110 && z < start.z && Math.abs(x - 134) < 20) && g.slope(x, z) < 0.6;
    scatter(w, random, 220, 13, away, (x, z) => {
      const y = Math.floor(g.at(x, z)), pick = random();
      if (pick < 0.4) { const h = random.int(2, 5); w.box(x, y, z, x, y + h - 1, z, b('cactus')); if (h > 3) { w.box(x + 1, y + 2, z, x + 1, y + 3, z, b('cactus')); w.set(x - 1, y + 1, z, b('cactus')); } } else if (pick < 0.8) w.prop('core:rock', x, g.feet(x, z) - 0.2, z, { yaw: random.range(0, 6.28), scale: random.range(0.6, 1.7), data: { color: '#b98a62' } });
      else w.prop('core:bush', x, g.feet(x, z), z, { yaw: random.range(0, 6.28), scale: random.range(0.5, 0.8) });
    });
    green(w, g, b, { soil: ['sand', 'sand-red'], grass: ['shrub-dead', 'shrub-dead', 'grass-tall-dry'], thick: 0.035, ok: away });
    w.prop('core:telescope', start.x + 4, sy, start.z - 3, { yaw: 0.2 });
    w.prop('core:bench', start.x - 4, sy, start.z - 1, { yaw: Math.PI + 0.3, data: { color: '#8b6239' } });
    w.spawn(start.x + 0.5, sy, start.z + 1, 0.22);
    w.mark('arcade', 130, FLOOR, 100);
  },
};

function arcade(w, b, random, g) {
  const { x0, x1, z0, z1 } = HALL, wall = b('brick-soot'), top = FLOOR + 11, buried = (x, y, z) => y < g.at(x, z);
  const keep = (x, y, z, c) => { if (!buried(x, y, z)) w.set(x, y, z, c); };
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!buried(x, FLOOR, z)) w.set(x, FLOOR - 1, z, b(random.chance(0.16) ? 'sand' : 'carpet-arcade'));
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    if (!edge) continue;
    // the walls are broken: higher near the corners and the front, eaten away in between
    const u = (x - x0) / (x1 - x0), v = (z - z0) / (z1 - z0), h = z === z1 ? 11 : 4 + Math.round(7 * Math.abs(Math.sin(u * 7 + v * 5 + 0.6)) + random() * 2);
    for (let y = FLOOR; y < FLOOR + h; y++) keep(x, y, z, y % 4 === 3 ? b('brick-brown') : wall);
  }
  // front: doors, light box, letters with gaps
  const mid = (x0 + x1) >> 1;
  w.box(mid - 5, FLOOR, z1, mid + 6, FLOOR + 4, z1, 0);
  for (const x of [mid - 6, mid - 1, mid + 2, mid + 7]) w.box(x, FLOOR, z1 + 1, x, FLOOR + 5, z1 + 1, b('plate-red'));
  for (const [a, c] of [[x0 + 3, x0 + 9], [x1 - 9, x1 - 3]]) for (let x = a; x <= c; x++) for (let y = FLOOR + 1; y < FLOOR + 5; y++) keep(x, y, z1, random.chance(0.45) ? 0 : b('glass-smoke'));
  const letters = 'AMUSEMENTS', width = w.text(letters, 0, -20, 0, 0).width, dead = new Set([3, 7]);      // below the world: only measured
  const s0 = mid - (width >> 1) - 2, s1 = s0 + width + 3;
  w.box(s0, FLOOR + 6, z1 + 1, s1, FLOOR + 6, z1 + 3, b('plate-red'));
  w.box(s0, FLOOR + 7, z1 + 1, s1, FLOOR + 16, z1 + 1, b('paint-ink'));
  w.box(s0, FLOOR + 17, z1 + 1, s1, FLOOR + 17, z1 + 2, b('plate-red'));
  for (let x = s0 + 1; x < s1; x += 2) if (random.chance(0.6)) w.set(x, FLOOR + 6, z1 + 4, b('lamp-warm', SHAPE.SLAB));
  let at = s0 + 2;
  for (let i = 0; i < letters.length; i++) {
    const s = w.text(letters[i], at, FLOOR + (i === 7 ? 7 : 8), z1 + 2, b(dead.has(i) ? 'rust' : i % 2 ? 'neon-ember' : 'neon-bulb'));
    at += s.width + 1;
  }
  // pillars, what is left of the roof, a row of cabinets, two of them still on
  for (let x = x0 + 9; x < x1; x += 11) for (const z of [z0 + 9, z0 + 24]) {
    for (let y = FLOOR; y < top; y++) keep(x, y, z, b('brass'));
    for (let i = -4; i <= 4; i++) if (random.chance(0.75)) w.set(x + i, top, z, b('steel-dark'));
  }
  for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 26; x < x1; x++) if (Math.sin(x * 0.5) + Math.cos(z * 0.4) + (x - x0) / 30 > 1.7) w.set(x, top, z, b('corrugated-rust'));
  const screens = ['screen-amber', 'screen-off', 'screen-rose', 'screen-static', 'screen-off', 'screen-green', 'screen-sky', 'screen-off'];
  for (let i = 0; i < 11; i++) for (const [z, face] of [[z0 + 5, 0], [z0 + 17, 2], [z0 + 18, 0]]) {
    const x = x0 + 6 + i * 4, s = face ? -1 : 1;
    if (buried(x, FLOOR + 1, z) || random.chance(0.22)) continue;
    w.box(x, FLOOR, z, x + 1, FLOOR + 2, z, b(['enamel-teal', 'enamel-ink', 'enamel-brick', 'enamel-plum'][i % 4]));
    w.box(x, FLOOR + 1, z, x + 1, FLOOR + 1, z, b(screens[(i * 3 + z) % 8]));
    w.box(x, FLOOR, z + s, x + 1, FLOOR, z + s, b('machine-panel', SHAPE.SLAB));
  }
  for (const [x, z] of [[x1 - 5, z1 - 6], [mid + 3, z1 - 8]]) w.prop('core:vending', x, FLOOR, z, { yaw: Math.PI, data: { text: 'WARM FIZZ', color: '#b05e38' } });
  w.prop('core:neon', x1 - 12, FLOOR + 4, z0 + 1, { data: { text: 'PLAY ON', color: '#38d6c4' }, scale: 1.4 });
  w.prop('core:chair', mid - 8, FLOOR, z0 + 12, { yaw: 1.2 }); w.prop('core:table', mid - 6.6, FLOOR, z0 + 12.4); w.prop('core:crate', x1 - 4, FLOOR, z0 + 4, { yaw: 0.4, data: { label: 'TOKENS' } });
  w.prop('core:notice-board', mid + 12, FLOOR, z1 + 7, { yaw: 0.2, data: { title: 'CLOSED', text: 'Closed until further notice.\n\nSomebody has written underneath: open whenever you like.' } });
}
