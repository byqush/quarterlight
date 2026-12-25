// An Answer: the world that comes out of the last cabinet. An island in the last quarter of dusk, empty because it is waiting: her coin on the rim with the sun
// behind its open pane, both names in lights below it, a bench for two in front of it, her last tape beside the bench, and the first few blocks laid out like
// tools before work. All of it are blocks and things like any others: whoever answered may take every one away. Owner: W13.5. Not served to browsers.
import { SHAPE } from '../../../../shared/cells.js';
import { GREAT, THING } from '../../shared/defs/traces.js';

const SIZE = [6, 2, 6], FLOOR = 24;                    // the topmost block one stands on
const X = 100.5, Z = 96.5;                             // where one arrives
const TIME = 18.6, YAW = 1.1142;                       // at that hour the sun stands exactly where somebody with this yaw looks
const R = 42, UNDER = 17;                              // radius of the island, and how deep it is in its middle
const BENCH = 15, COIN = 34;                           // steps from the arrival: the bench, the coin

/** A place seen from the arrival: s metres ahead, towards the sun, and t metres to the right. */
export const ahead = (s, t = 0) => [X - Math.sin(YAW) * s + Math.cos(YAW) * t, Z - Math.cos(YAW) * s - Math.sin(YAW) * t];
/** The same number for the same cell, on every server. */
const dice = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); };

/** Land that hangs in the dusk: wide on top, and drawn together below like a drop. */
function island(w, [mx, mz], top, r0, deep, [grass, soil, rock]) {
  for (let d = 0; d <= deep; d++) {
    const t = d / deep, r = r0 * Math.sqrt(1 - t) * (1 - t * 0.25), rag = r0 / 42;
    for (let z = Math.floor(mz - r - 2); z <= mz + r + 2; z++) {
      for (let x = Math.floor(mx - r - 2); x <= mx + r + 2; x++) {
        const a = Math.atan2(z - mz, x - mx), ragged = (Math.sin(a * 7 + d) * 1.1 + Math.sin(a * 13 - d * 0.7) * 0.7) * rag;
        if (Math.hypot(x - mx, z - mz) <= r + ragged) w.set(x, top - d, z, d === 0 ? grass : d < Math.max(2, deep / 5) ? soil : rock);
      }
    }
  }
}

export const answer = {
  id: 'hunt:answer', title: 'An Answer', version: 4, size: SIZE, hidden: true,
  blurb: 'Somebody was asked what they would build. This is where it begins.',
  env: { time: TIME, clouds: 0.45, fogDensity: 0.0026, stars: 0.9, ambient: 0.62 }, rules: { build: 'owner' },
  generate(w) {
    const b = (id, ...more) => w.block(`core:${id}`, ...more), land = [b('grass-dusk'), b('dirt'), b('slate')], pave = b('paving-dark'), brass = b('brass'), lamp = b('lamp-warm');
    const middle = ahead(-5), at = (s, t) => ahead(s, t).map(Math.floor);
    const disc = ([mx, mz], r, c) => { for (let z = Math.floor(mz - r); z <= mz + r; z++) for (let x = Math.floor(mx - r); x <= mx + r; x++) if (Math.hypot(x + 0.5 - mx, z + 0.5 - mz) <= r) w.set(x, FLOOR, z, typeof c === 'function' ? c(x, z) : c); };

    island(w, middle, FLOOR, R, UNDER, land);
    grow(w, b, middle);
    // the way: trodden, from the arrival past the bench to her coin
    for (let s = 0; s <= COIN - 3; s += 0.4) disc(ahead(s, Math.sin(s * 0.35) * 0.35), 1.35, b('path'));
    disc(ahead(BENCH), 4.6, brass); disc(ahead(BENCH), 3.7, pave);
    // the arrival: the window of the coin, laid into the ground in brass
    disc([X, Z], 5.6, brass); disc([X, Z], 4.6, (x, z) => (x === Math.floor(X) || z === Math.floor(Z) ? brass : pave));
    // a lamp at every twelfth of the rim, as on the coin
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; w.set(Math.floor(middle[0] + Math.cos(a) * (R - 3)), FLOOR, Math.floor(middle[1] + Math.sin(a) * (R - 3)), lamp); }

    tools(w, b);
    tree(w, b, at(20, -9.5));
    islets(w, b, land);

    const put = (type, s, t, yaw = YAW, more = {}) => { const [x, z] = ahead(s, t); w.prop(type, x, FLOOR + 1, z, { yaw, ...more }); };
    put(THING.asked, 8.5, -3.6, YAW - 0.35);
    put(THING.stone, 15.4, -7.4, YAW + 0.5);
    put('core:bench', BENCH, 0, YAW + Math.PI, { data: { color: '#2f6f6d' } });
    put(THING.tape, BENCH + 0.1, 1.75, YAW + 0.3);
    put(THING.coin, COIN, -0.225 * GREAT.r);                // the open pane lies that far to the right of its middle
    put(THING.names, COIN - 1.5, 0);
    put('core:lamp-low', 6, 2.6);                                              // beside the way; the marquee of the world keeps its distance from it, and so from the coin
    w.spawn(X, FLOOR + 1, Z, YAW);
    const [qx, qz] = ahead(6.4, -2.8);
    w.mark('question', qx, FLOOR + 1, qz, { yaw: YAW });
  },
};

/** Grass in tufts, and flowers where somebody will sit. Near the arrival nothing: there the marquee of the world finds its place. */
function grow(w, b, [mx, mz]) {
  const tuft = b('grass-tuft'), tall = b('grass-tall'), blue = b('asters'), purple = b('lavender'), [bx, bz] = ahead(BENCH + 6, 0);
  for (let z = Math.floor(mz - R); z <= mz + R; z++) for (let x = Math.floor(mx - R); x <= mx + R; x++) {
    const from = Math.hypot(x + 0.5 - mx, z + 0.5 - mz), k = dice(x, z), near = Math.hypot(x - bx, z - bz), patch = Math.sin(x * 0.31) + Math.sin(z * 0.27 + 1) + Math.sin((x + z) * 0.17);
    if (from > R - 3 || Math.hypot(x - X, z - Z) < 16) continue;
    const s = (X - x) * Math.sin(YAW) + (Z - z) * Math.cos(YAW), t = (x - X) * Math.cos(YAW) - (z - Z) * Math.sin(YAW);
    if (s > 0 && Math.abs(t) < 2.6 || near < 13 && near > 4 && s < BENCH + 4.5 && Math.abs(t) < 6) continue;       // the way, and the place around the bench
    if (near < 17 && patch > 0.7 && k < 0.34) w.set(x, FLOOR + 1, z, k < 0.17 ? blue : purple);
    else if (patch > 0.2 && k < 0.16) w.set(x, FLOOR + 1, z, k < 0.05 ? tall : tuft);
  }
}

/** The first blocks, on a few boards beside the way, each with a word of hers. */
function tools(w, b) {
  const row = [
    ['brick-red', 0, 'HOLDS THINGS UP'], ['plank-oak', 0, 'FORGIVES MISTAKES'], ['glass', 0, 'LETS THE EVENING IN'], ['stone-brick', SHAPE.STAIRS, 'GOES BOTH WAYS'], ['lamp-warm', 0, 'SAYS SOMEBODY IS HOME'],
  ], x0 = 85, z = 99;
  w.box(x0 - 1, FLOOR, z - 1, x0 + row.length * 2 - 1, FLOOR, z + 1, b('deck'));
  row.forEach(([id, shape, text], i) => {
    const x = x0 + i * 2;
    w.set(x, FLOOR + 1, z, b(id, shape, 2));
    w.prop(THING.stake, x + 0.5, FLOOR + 1, z - 0.55, { yaw: Math.PI, data: { text } });
  });
}

/** One tree, so that the wind has something to do. */
function tree(w, b, [x, z]) {
  const log = b('log-walnut'), leaf = b('leaves-blossom'), y = FLOOR + 1;
  w.box(x, y, z, x, y + 5, z, log); w.set(x + 1, y + 4, z, log); w.set(x, y + 3, z - 1, log);
  for (const [dx, dy, dz, r] of [[0, 6.5, 0, 2.7], [2, 5, 0.6, 1.9], [-0.6, 5, -2, 2], [-1.4, 5.6, 1.4, 1.8]]) {
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) {
      const X1 = Math.round(x + dx + i), Y1 = Math.round(y + dy + j), Z1 = Math.round(z + dz + k);
      if (Math.hypot(i, j * 1.25, k) <= r - dice(X1 + Y1 * 7, Z1) * 0.5 && !w.get(X1, Y1, Z1)) w.set(X1, Y1, Z1, leaf);
    }
  }
}

/** Far out, other small islands. On each of them somebody has a lamp on. */
function islets(w, b, land) {
  const wall = b('brick-soot'), roof = b('roof-plum'), lit = b('window-warm'), lamp = b('lamp-warm'), post = b('log-walnut'), leaf = b('leaves-pine');
  for (const [s, t, y, r, what] of [[72, -27, 21, 6, 'house'], [88, -12, 27, 5, 'lamp'], [78, 17, 18, 7, 'house'], [70, 36, 26, 4.5, 'tree'], [92, 30, 22, 6, 'house'], [60, -44, 27, 4, 'lamp']]) {
    const [x, z] = ahead(s, t).map(Math.round);
    island(w, [x, z], y, r, Math.round(r * 1.3), land);
    if (what === 'house') {
      w.box(x - 1, y + 1, z - 1, x + 2, y + 3, z + 1, wall); w.box(x - 2, y + 4, z - 2, x + 3, y + 4, z + 2, roof); w.box(x - 1, y + 5, z - 1, x + 2, y + 5, z + 1, roof); w.set(x + 2, y + 6, z, wall);
      w.set(x + 2, y + 2, z, lit); w.set(x, y + 2, z + 1, lit); w.set(x + 1, y + 2, z - 1, lit);
      for (let i = 0; i < 3; i++) w.set(x - 3, y + 1 + i, z + 2, i ? leaf : post);
    } else {
      w.box(x, y + 1, z, x, y + 3, z, post);
      if (what === 'lamp') w.set(x, y + 4, z, lamp); else { for (const [h, k] of [[2, 2], [3, 2], [4, 1], [5, 1], [6, 0]]) w.cylinder(x, y + h, z, k, 1, leaf); w.set(x + 3, y + 1, z + 1, lamp); }
    }
  }
}
