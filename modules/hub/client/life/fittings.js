// What stands and hangs in the rooms behind the shop windows and in the two foyers (server/city/rooms.js, halls.js): further kinds of hub:goods, drawn like those in goods.js.
// The origin of whatever hangs is its lowest point, because that is what somebody's hat meets first. m: the brushes of weld.js.
import { RING, RAIL_Y, liftAt } from '../../shared/tram.js';

const BRASS = '#d8a44c', WOOD = '#8a5a34', DARK = '#1d1a2b', CREAM = '#f3e6cc', IRON = '#3d4a58', TEAL = '#2f9c92', ROSE = '#e0527a', EMBER = '#f07a3c', BULB = '#ffd27a', SKY = '#5b92dc', INK = '#2a2744', LEAF = '#3f8a4c', RED = '#b8383a', PLUM = '#6a4a8a';
const HALF = Math.PI / 2, TURN = Math.PI * 2, RAD = Math.PI / 180, FLAT = [HALF, 0, 0];
const CORD = 2.7;                                          // metres; the longest way from a lamp to the ceiling. What is too much of it ends inside the house

const each = (n, fn) => { for (let i = 0; i < n; i++) fn(i, i / n * TURN); };
/** The cord of a hanging lamp and the brass cap it ends in. */
const cord = (m, y) => { m.b(0.018, CORD, 0.018, DARK, 0, y + CORD / 2, 0); m.c(0.035, 0.06, 0.09, BRASS, 0, y + 0.04, 0, null, 8); };

// ── records ──────────────────────────────────────────────────────────────
const SLEEVES = [[INK, BULB, 'sun'], [EMBER, CREAM, 'disc'], [TEAL, INK, 'bars'], [CREAM, RED, 'disc'], [PLUM, ROSE, 'sun'], [RED, BULB, 'bars'], [SKY, CREAM, 'peak'], [BULB, INK, 'peak'], [ROSE, INK, 'sun'], [LEAF, CREAM, 'bars'], [DARK, TEAL, 'disc']];
const PICTURES = {
  sun(m, x, y, z, c) { m.c(0.13, 0.13, 0.01, c, x, y + 0.04, z, FLAT, 14); m.b(0.34, 0.03, 0.01, c, x, y - 0.14, z); },
  disc(m, x, y, z, c) { m.o(0.12, 0.022, c, x, y, z); m.c(0.045, 0.045, 0.01, c, x, y, z, FLAT, 8); },
  bars(m, x, y, z, c) { for (let i = 0; i < 4; i++) m.b(0.045, 0.1 + ((i * 5) % 4) * 0.06, 0.01, c, x - 0.12 + i * 0.08, y, z); },
  peak(m, x, y, z, c) { for (const s of [-1, 1]) m.b(0.05, 0.27, 0.01, c, x + s * 0.075, y, z, [0, 0, s * 0.6]); },
};
/** Four by four sleeves on thin rails, 1.7 m wide and 2 m high. */
function sleeves(m, from) {
  for (let row = 0; row < 4; row++) {
    m.b(1.68, 0.03, 0.07, WOOD, 0, row * 0.5 + 0.03, 0.035);
    for (let k = 0; k < 4; k++) {
      const [back, ink, kind] = SLEEVES[(from + row * 4 + k * 3) % SLEEVES.length], x = -0.63 + k * 0.42, y = row * 0.5 + 0.25;
      m.b(0.38, 0.38, 0.02, back, x, y, 0.045);
      PICTURES[kind](m, x, y, 0.062, ink);
    }
  }
}

// ── the ring line on a table ─────────────────────────────────────────────
/** Metres on the table for one metre of the city, and how high its street lies above the origin. client/life/rooms.js sets the three cars on it by these. */
export const TABLE = { scale: 1 / 66, street: 0.1 };
const small = metres => metres * TABLE.scale;

function cityTable(m) {
  const y = TABLE.street, ring = small(RING), at = (deg, r) => [Math.cos(deg * RAD) * r, Math.sin(deg * RAD) * r];
  m.c(1.46, 1.4, 0.07, WOOD, 0, 0.035, 0, null, 36); m.o(1.45, 0.025, BRASS, 0, 0.07, 0, FLAT);
  m.c(1.4, 1.4, 0.03, '#4a4560', 0, y - 0.015, 0, null, 36);                                                  // the ground, with the four avenues on it
  for (const [w, d, x, z] of [[2.6, small(16), 0, 0], [small(16), 2.72, 0, 0]]) m.b(w, 0.006, d, '#2b2834', x, y, z);
  m.b(0.42, 0.01, small(12), '*#38d6c4', -1.17, y + 0.002, 0);                                               // the canal lies in the west
  m.c(small(44), small(44), 0.012, '#6d6580', 0, y + 0.003, 0, null, 32); m.c(small(30), small(30), 0.01, '*#3f8fa8', 0, y + 0.008, 0, null, 28);
  m.c(0.27, 0.27, 0.035, BRASS, 0, y + 0.31, 0, [0, 0, HALF], 28); m.c(0.2, 0.2, 0.042, '#f3c878', 0, y + 0.31, 0, [0, 0, HALF], 24); m.b(0.09, 0.05, 0.16, INK, 0, y + 0.03, 0);
  const rail = [];                                                                                           // one line all the way round, over the roofs in the west: pieces would look broken
  for (let deg = 0; deg <= 360; deg += 6) {
    const lift = small(liftAt(deg % 360)), [x, z] = at(deg, ring);
    rail.push([x, y + 0.008 + lift, z]);
    if (lift > 0.03 && deg % 12 === 0) m.b(0.012, lift, 0.012, IRON, x, y + lift / 2, z);
  }
  m.t(rail, 0.011, BRASS, 0, 0, 0, 96);
  let n = 0;
  for (let deg = 0; deg < 360; deg += 7.5) {                                                                 // the houses of the ring street, shoulder to shoulder, and none in the avenues
    const [x, z] = at(deg, small(71));
    if (Math.abs(x) < 0.2 || Math.abs(z) < 0.2 || (x > 0.8 && Math.abs(z) < 0.52)) continue;
    const h = 0.2 + ((n * 7) % 5) * 0.045, color = ['#a8574a', '#c98d4e', '#3f7f7a', '#8a6a9a', '#d3bd98', '#5a5f8a'][n % 6];
    m.b(0.2, h, 0.128, color, x, y + h / 2, z, [0, -deg * RAD, 0]);
    const [fx, fz] = at(deg, small(71) - 0.101);
    for (const row of [0.35, 0.68]) m.b(0.006, 0.03, 0.09, n % 3 === 1 ? '*#ff9a7a' : '*#ffcf8a', fx, y + h * row, fz, [0, -deg * RAD, 0]);
    n++;
  }
  m.b(0.18, 0.17, 0.86, '#8f8aa0', 1.2, y + 0.085, 0); m.b(0.02, 0.02, 0.86, '*#ffd27a', 1.115, y + 0.18, 0);  // the terrace, from which everybody sees it first
  for (const [x, z] of [[0.24, 1.18], [-0.24, 1.18], [0.24, -1.18], [-0.24, -1.18]]) { m.b(0.012, 0.07, 0.012, WOOD, x, y + 0.035, z); m.s(0.05, LEAF, x, y + 0.1, z); }
}

export const FITTINGS = {
  // ── lamps that hang ──
  'lamp-globe'(m) { m.s(0.24, '*#ffd9a0', 0, 0.24, 0); m.c(0.09, 0.12, 0.06, BRASS, 0, 0.48, 0); cord(m, 0.5); },
  'lamp-shade'(m) {
    m.l([[0.36, 0], [0.33, 0.07], [0.12, 0.27], [0.06, 0.32], [0.05, 0.3], [0.3, 0.05], [0.34, 0]], TEAL, 0, 0, 0, 18);
    m.c(0.29, 0.29, 0.02, '*#ffdca8', 0, 0.045, 0, null, 16); m.o(0.35, 0.014, BRASS, 0, 0.005, 0, FLAT); cord(m, 0.32);
  },
  'lamp-paper'(m) {
    m.l([[0.08, 0], [0.24, 0.09], [0.31, 0.24], [0.24, 0.39], [0.08, 0.48]], '*#ff9a6a', 0, 0, 0, 14);
    for (const [r, y] of [[0.245, 0.09], [0.315, 0.24], [0.245, 0.39]]) m.o(r, 0.008, '#8a3a2a', 0, y, 0, FLAT);
    cord(m, 0.48);
  },
  'lamp-star'(m) {
    m.s(0.13, '*#ffd27a', 0, 0.27, 0);
    each(6, (i, a) => m.c(0.005, 0.075, 0.2, '*#ffb45a', Math.cos(a) * 0.17, 0.27 + Math.sin(a) * 0.17, 0, [0, 0, a - HALF], 5));
    for (const s of [-1, 1]) m.c(0.005, 0.075, 0.2, '*#ffb45a', 0, 0.27, s * 0.17, [s * HALF, 0, 0], 5);
    cord(m, 0.5);
  },
  // ── counters ──
  till(m) {
    m.e(0.62, 0.2, 0.5, '#6b3f26', 0, 0.1, 0); m.b(0.5, 0.11, 0.02, '#4a2a1a', 0, 0.1, 0.255); m.s(0.025, BRASS, 0, 0.1, 0.275);
    m.e(0.54, 0.3, 0.32, BRASS, 0, 0.35, -0.06); m.b(0.5, 0.05, 0.3, '#b9832f', 0, 0.24, 0.1, [0.35, 0, 0]);
    each(12, i => m.c(0.024, 0.024, 0.03, i % 4 === 3 ? RED : CREAM, -0.18 + (i % 4) * 0.12, 0.29 + Math.floor(i / 4) * 0.06, 0.13 - Math.floor(i / 4) * 0.02, [0.9, 0, 0], 8));
    m.e(0.4, 0.17, 0.12, BRASS, 0, 0.58, -0.1); m.b(0.33, 0.1, 0.02, '*#ffe0a8', 0, 0.585, -0.035); m.b(0.14, 0.05, 0.022, RED, 0.03, 0.585, -0.03);
    m.t([[0.28, 0.36, 0], [0.36, 0.38, 0.03], [0.38, 0.5, 0.1]], 0.014, IRON); m.s(0.03, RED, 0.38, 0.52, 0.11);
  },
  /** Rolls of tickets on a rack, and a dish that asks for nothing. */
  tickets(m) {
    m.e(0.9, 0.05, 0.4, DARK, 0, 0.025, 0);
    [ROSE, TEAL, BULB].forEach((c, i) => { const x = -0.27 + i * 0.27; m.c(0.15, 0.15, 0.17, c, x, 0.25, -0.04, [0, 0, HALF], 16); m.c(0.05, 0.05, 0.18, CREAM, x, 0.25, -0.04, [0, 0, HALF], 10); m.b(0.16, 0.012, 0.22, c, x, 0.09, 0.14, [0.35, 0, 0]); });
    m.b(0.84, 0.03, 0.03, BRASS, 0, 0.25, -0.04);
  },
  // ── on the walls and on the floor ──
  'sleeves-a': m => sleeves(m, 0),
  'sleeves-b': m => sleeves(m, 5),
  /** Leans against the wall behind it. */
  ladder(m) {
    const high = 3.7, foot = 0.8, lean = -Math.atan2(foot - 0.06, high), long = Math.hypot(high, foot);
    for (const s of [-1, 1]) m.b(0.05, long, 0.07, WOOD, s * 0.24, high / 2, (foot + 0.06) / 2, [lean, 0, 0]);
    for (let i = 1; i < 12; i++) m.b(0.46, 0.03, 0.05, '#a8713f', 0, i * high / 12, foot + (0.06 - foot) * i / 12);
    m.b(0.7, 0.03, 0.03, BRASS, 0, high - 0.05, 0.05);
  },
  rug(m) { for (const [r, c, y] of [[1.25, '#7a2b3a', 0.006], [1.1, BULB, 0.009], [1.04, INK, 0.012], [0.66, '#a5453f', 0.015], [0.3, BULB, 0.018]]) m.c(r, r, 0.012, c, 0, y, 0, null, 28); },
  'city-table': cityTable,
  /** The sun on the wall that gave the cafe its name. The first one stands still over the terrace. */
  'second-sun'(m) {
    const y = 1.75;
    m.c(1.42, 1.42, 0.05, '*#e8713a', 0, y, 0.03, FLAT, 36); m.c(1.16, 1.16, 0.05, '*#ff9a4a', 0, y, 0.05, FLAT, 32); m.c(0.86, 0.86, 0.05, '*#ffd27a', 0, y, 0.07, FLAT, 28);
    m.o(1.47, 0.04, BRASS, 0, y, 0.05);
    each(20, (i, a) => m.b(i % 2 ? 0.2 : 0.34, 0.06, 0.04, i % 2 ? BRASS : '*#ffb45a', Math.cos(a) * (i % 2 ? 1.65 : 1.72), y + Math.sin(a) * (i % 2 ? 1.65 : 1.72), 0.04, [0, 0, a]));
  },
  /** One of the three frames before the door of The Float. Only the steel: the light in it beats, and client/life/rooms.js draws that. */
  'beat-frame'(m) {
    const { half, high } = FRAME;
    for (const s of [-1, 1]) { m.b(0.26, high, 0.3, '#262a3c', s * (half + 0.12), high / 2, 0); m.b(0.4, 0.12, 0.44, IRON, s * (half + 0.12), 0.06, 0); }
    m.b(half * 2 + 0.5, 0.26, 0.3, '#262a3c', 0, high + 0.12, 0);
  },
};
/** Inner half width and height of a beat-frame of scale 1. Three metres of way in on both sides of the middle, and a dancer's jump above. */
export const FRAME = { half: 3.3, high: 4.6 };
