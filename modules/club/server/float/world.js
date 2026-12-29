// The Float: one enormous globe with a dance floor in its middle. Owner: W17.3. Raise `version` after every change that is meant to last.
//
// Everything that looks round, the glass, the edges of the balconies, the ring and the lit floor, is drawn smoothly by the browser (client/float).
// The blocks here are what one stands on, what throws light, and what those smooth parts are laid over.
import { MARK } from '../../shared/ids.js';
import { GLOBE, around, glassAt, inwards } from '../../shared/defs/float.js';

const { x: X, z: Z, floor: FLOOR, tunnel: TUNNEL } = GLOBE;
const BENCHES = [118, 134, 150, 210, 226, 242];       // degrees
const DOWNLIGHTS = 15;                                // degrees between two lamps under a balcony

/** Is an angle inside one of the arcs? Both in degrees, arcs may start below zero. */
const inside = (deg, arcs) => arcs.some(([a, b]) => (deg >= a && deg <= b) || (deg - 360 >= a && deg - 360 <= b));

/** Calls fn(x, z, r, deg) for every column of the globe up to a radius. */
function columns(far, fn) {
  for (let z = Math.floor(Z - far); z < Z + far; z++) {
    for (let x = Math.floor(X - far); x < X + far; x++) {
      const dx = x + 0.5 - X, dz = z + 0.5 - Z, r = Math.hypot(dx, dz);
      if (r <= far) fn(x, z, r, (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360);
    }
  }
}

function hall(w, b) {
  const night = b('club:floor-night'), rim = b('core:neon-teal'), stone = b('core:terrazzo-night'), chrome = b('club:smoke-chrome');
  columns(GLOBE.r, (x, z, r) => {
    w.set(x, FLOOR - 1, z, r < GLOBE.disc ? night : r < GLOBE.rim ? rim : r < GLOBE.rim + 1 ? chrome : stone);
    w.set(x, FLOOR - 2, z, stone);                                     // nobody sees it, but no light falls through
  });
}

function balconies(w, b) {
  const slab = b('core:velvet-ink'), rail = b('club:quilt-night'), lamps = [b('club:glow-rose'), b('club:glow-teal'), b('club:glow-teal')];
  GLOBE.balconies.forEach(({ y, r: from, arcs }, i) => {
    const far = glassAt(y - 0.5) + 0.8;
    columns(far, (x, z, r, deg) => {
      if (r < from || !inside(deg, arcs)) return;
      w.set(x, y - 1, z, slab);
      if (r < from + 1) w.set(x, y, z, rail);
    });
    for (let deg = DOWNLIGHTS / 2; deg < 360; deg += DOWNLIGHTS) {
      if (!inside(deg, arcs)) continue;
      const [x, z] = around(deg, from + 1.9);
      w.set(x, y - 1, z, lamps[i]);
    }
  });
  const { y, r: from, to } = GLOBE.crown, warm = b('core:lamp-warm');
  columns(to, (x, z, r) => { if (r >= from) w.set(x, y - 1, z, slab); });
  for (let deg = 22.5; deg < 360; deg += 45) { const [x, z] = around(deg, (from + to) / 2); w.set(x, y - 1, z, warm); }
}

/** Two curved stairs in half steps, solid down to the floor, from the hall to the first balcony. */
function stairs(w, b) {
  const { r: from, to, low, high } = GLOBE.stairs, up = GLOBE.balconies[0].y - FLOOR, full = b('club:quilt-night'), half = b('club:quilt-night', 'slab'), light = b('club:step-light');
  columns(to, (x, z, r, deg) => {
    const side = Math.min(deg, 360 - deg);
    if (r < from || side > low || side < high - 12) return;
    const k = Math.min(1, (low - side) / (low - high)), h = Math.max(0.5, Math.round(k * up * 2) / 2), whole = Math.floor(h);
    for (let y = 0; y < whole; y++) w.set(x, FLOOR + y, z, full);
    if (h > whole) w.set(x, FLOOR + whole, z, half);
    if (r < from + 1 && whole > 1 && Math.floor(side / 5.5) !== Math.floor((side + 2.2) / 5.5)) w.set(x, FLOOR + whole - 2, z, light);
  });
}

/** The way in: dark and soft, so that the hall is large when it comes. */
function corridor(w, b) {
  const { half, from, to, top } = TUNNEL, velvet = b('club:quilt-night'), rose = b('club:quilt-rose'), light = b('club:step-light'), carpet = b('core:carpet-theatre'), dark = b('club:stage');
  const x0 = X - half - 1, x1 = X + half;
  w.box(x0, FLOOR - 1, from, x1, top, to, 0);                          // whatever of the hall stands in the way
  w.box(x0, FLOOR - 1, from, x1, FLOOR - 1, to, dark);
  w.box(X - 1, FLOOR - 1, from + 1, X, FLOOR - 1, to, carpet);
  w.box(x0, top, from, x1, top, to, velvet);
  for (const x of [x0, x1]) {
    w.box(x, FLOOR, from, x, top, to, velvet);
    for (let z = from + 3; z < to; z += 5) { w.box(x, FLOOR + 1, z, x, top - 1, z, rose); w.set(x, FLOOR, z, light); }
  }
  w.box(x0, FLOOR, to, x1, top, to, velvet);
}

export const float = {
  id: 'club:float', title: 'The Float', version: 5, size: [4, 4, 4], hidden: true,
  blurb: 'A dance floor under a dome of glass. Every two minutes gravity lets go.',
  system: { slug: 'float', name: 'The Float' },
  env: { time: 22, stars: 1.4, clouds: 0, wind: [0, 0], fogDensity: 0.0012, fog: '#0d1020', ambient: 0.42, sunPower: 0, bloom: 1, music: 'club:float' },
  rules: { build: 'none', glide: false, maxPlayers: 40 },

  generate(w) {
    const b = (id, ...more) => w.block(id, ...more), { deck } = GLOBE;
    hall(w, b);
    balconies(w, b);
    stairs(w, b);
    corridor(w, b);

    // the stage of the tape machine
    w.box(X - 6, FLOOR, 40, X + 5, FLOOR, 45, b('club:stage'));
    w.box(X - 6, FLOOR, 46, X + 5, FLOOR, 46, b('club:stage', 'slab'));
    w.prop('club:deck', deck.x, deck.y, deck.z);

    for (let i = 0; i < 8; i++) {                                      // under the ring, between two bulbs and never in front of the letters, and on the cables it hangs on
      const deg = (i + 0.5) * 45, { ring, crown } = GLOBE, way = 0.44, r = ring.r + ((crown.r + crown.to) / 2 - ring.r) * way, y = ring.y + ring.h / 2 + (crown.y - 1 - ring.y - ring.h / 2) * way;
      const [sx, sz] = around(deg, ring.r), [px, pz] = around(deg, r);
      w.prop('club:float-spot', sx, ring.y - ring.h / 2 - 0.36, sz, { yaw: inwards(deg) }); w.prop('club:float-pendant', px, y, pz);
    }
    for (const deg of BENCHES) { const [x, z] = around(deg, 28.6); w.prop('core:bench', x, FLOOR, z, { yaw: inwards(deg), data: { color: '#7a2440' } }); }
    const label = (text, x, y, z, yaw, scale = 1) => w.prop('club:label', x, y, z, { yaw, scale, data: { text } }), east = X + TUNNEL.half - 0.02, west = X - TUNNEL.half + 0.02;
    label('MIND THE STEP. LATER, MIND THE LACK OF ONE.', west, FLOOR + 1.9, 105.5, Math.PI / 2);
    label('COATS KEEP THEIR OWN WEIGHT. HOLD ON TO YOURS.', east, FLOOR + 1.9, 100.5, -Math.PI / 2);
    for (const side of [1, -1]) { const [x, z] = around(side * 104.5, 24.6); label('BALCONY. ALSO USEFUL FROM BELOW.', x, FLOOR + 0.12, z, inwards(side * 104.5) + side * Math.PI / 2, 0.8); }
    label('YOU FOUND THE CEILING. WELL DONE.', X, GLOBE.crown.y - 0.62, Z + GLOBE.crown.to + 0.1, 0, 1.2);

    w.prop('core:portal', X, FLOOR, 112.6, { yaw: Math.PI, data: { world: 'overglass', accent: '#38d6c4' } });
    w.spawn(X, FLOOR, 107.5, 0);
    w.mark(MARK.floor, X, FLOOR, Z, { r: GLOBE.disc });
    w.mark(MARK.air, X, FLOOR - 1, Z, { w: 72, h: 58, d: 108 });       // the corridor too: whoever has just come in floats with the others
    w.mark(MARK.deck, deck.x, deck.y, deck.z);
    w.mark(MARK.lanes, 43, FLOOR, Z, { yaw: Math.PI / 2 }); w.mark(MARK.lanes, 85, FLOOR, Z, { yaw: -Math.PI / 2 });
    w.mark(MARK.exit, X, FLOOR, 112.6);
  },
};
