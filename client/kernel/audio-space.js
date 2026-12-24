// What the place does to a sound. Rays through the voxels tell how large, how open and how hard the room around the listener is, and what
// stands between the ear and a source. The first steers one shared reverb behind the effects, the second dulls a voice behind a wall.
//
// The reverb is three rooms of fixed length side by side; only what is sent into them glides. So a hall keeps ringing while one walks out of it,
// a change never clicks, and a room nobody sends anything into costs the sound card nothing.
import { SOUNDS } from '../../shared/voxel.js';
import { roomBuffer } from './audio-kit.js';

const RAYS = 14, REACH = 48;        // rays of one look around, and metres after which it counts as open
const BUDGET = 8;                   // rays per frame for what stands in the way of sounds
const KEEP = 2;                     // of those the loops leave for sounds that start in this very frame
const SIDE = 0.8;                   // metres between the straight line and the two beside it
const THICKEST = 8;
const ROOMS = [                     // seconds of tail, brightness, how long after the sound itself the room answers
  { seconds: 0.45, tone: 5200, after: 0.004 }, { seconds: 1.3, tone: 3900, after: 0.014 }, { seconds: 3, tone: 2700, after: 0.03 },
];
const SHORT = ROOMS[0].seconds, LONG = ROOMS[2].seconds, WETTEST = 0.4;
const HEARD = 0.65;                 // of a tail: what comes after this is 48 dB down and would cost a third of the work
const OPEN_HZ = 20000, WATER_HZ = 520;
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

// Per kind of surface: the share of a sound a wall of it swallows, and how much one full cell of it holds back (1 = a cell of stone).
const SOAK = { stone: 0.1, wood: 0.24, metal: 0.09, glass: 0.1, soft: 0.62, grass: 0.55, sand: 0.5, snow: 0.75, water: 0.12, neon: 0.1 };
const HOLD = { stone: 1, wood: 0.85, metal: 1.1, glass: 0.4, soft: 0.9, grass: 1, sand: 1, snow: 0.8, water: 0.6, neon: 0.6 };
const LEAVES = { soak: 0.8, hold: 0.2 };
const FILL = [1, 0.5, 0.75, 0.5, 0.15, 0.8, 0.4, 0.4];       // how much of its cell a shape closes, in the order of SHAPE

/** One almost straight up, one down, three rings of four. The rings turn a little with every look, so that no gap stays unseen. */
const LEVELS = [[1.38, 1], [-Math.PI / 2, 1], [0.05, 4], [0.68, 4], [-0.6, 4]];
const TILT = new Float64Array(RAYS), TURN = new Float64Array(RAYS);
{ let i = 0; for (const [tilt, n] of LEVELS) for (let k = 0; k < n; k++, i++) { TILT[i] = tilt; TURN[i] = (k + tilt) * Math.PI * 2 / n; } }

/** What `wall` (cells of stone, from shade()) leaves of the level and of the highest frequency of a sound. */
export const through = wall => 1 / (1 + 0.35 * wall);
export const dulled = (hz, wall) => (wall > 0.01 ? Math.max(220, hz * Math.exp(-1.15 * wall)) : hz);

/** The answer of a room, without the end that nobody hears. */
function answer(ctx, { seconds, tone }) {
  const whole = roomBuffer(ctx, seconds, tone), n = Math.floor(whole.length * HEARD), fade = Math.floor(n * 0.1), out = ctx.createBuffer(2, n, whole.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = out.getChannelData(c);
    d.set(whole.getChannelData(c).subarray(0, n));
    for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
  }
  return out;
}

export function createSpace(app) {
  const dist = new Float32Array(RAYS).fill(-1), soaked = new Float32Array(RAYS).fill(1);
  const room = { size: REACH, open: 1, soak: 1, seconds: SHORT, wet: 0, under: false };
  let known = null, hold = null, soak = null;                 // tables by block number, for the block info they were made from
  let ray = 0, turn = 0, fresh = true, left = BUDGET, hit = 0;
  let ctx = null, sends = null, tint = null, veil = null, sunk = false;
  const sent = [0, 0, 0];

  function learn(info) {
    known = info; hold = new Float32Array(1024); soak = new Float32Array(1024);
    for (let n = 1; n < 1024; n++) {
      const def = info.defs[n], kind = SOUNDS[info.sound[n]];
      if (!def || !(info.solid[n] || info.liquid[n])) continue;
      const leaves = def.pattern === 'leaves' && kind === 'grass', wet = info.liquid[n] === 1;
      hold[n] = leaves ? LEAVES.hold : wet ? HOLD.water : HOLD[kind];
      soak[n] = leaves ? LEAVES.soak : wet ? SOAK.water : SOAK[kind];
    }
  }
  /** The world, with its tables ready, or null when there is nothing to listen to. */
  function place() {
    const w = app.voxels?.world ?? null;
    if (w && w.info !== known) learn(w.info);
    return w;
  }

  // ── rays ────────────────────────────────────────────────────────────────
  /**
   * Walks the cells from a point along a unit direction. sum = false: metres to the first thing that throws sound back, -1 for none, and its
   * number in `hit`. sum = true: how many cells of stone lie between the two ends. `ends` leaves out the cells in which the ear and the source are.
   */
  function walk(w, ox, oy, oz, dx, dy, dz, far, sum, ends) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz), t = 0, total = 0;
    const ix = dx > 0 ? 1 : -1, iy = dy > 0 ? 1 : -1, iz = dz > 0 ? 1 : -1;
    const ex = dx === 0 ? Infinity : Math.abs(1 / dx), ey = dy === 0 ? Infinity : Math.abs(1 / dy), ez = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tx = dx === 0 ? Infinity : (x + (dx > 0 ? 1 : 0) - ox) / dx, ty = dy === 0 ? Infinity : (y + (dy > 0 ? 1 : 0) - oy) / dy, tz = dz === 0 ? Infinity : (z + (dz > 0 ? 1 : 0) - oz) / dz;
    let first = true;
    while (t <= far) {
      const next = tx < ty ? (tx < tz ? tx : tz) : (ty < tz ? ty : tz);
      if (!(first && (ends || !sum)) && !(ends && next >= far)) {
        const cell = w.get(x, y, z);
        if (cell !== 0) {
          const n = cell & 1023, much = hold[n] * FILL[(cell >> 10) & 7];
          if (sum) { total += much * ((next < far ? next : far) - t); if (total >= THICKEST) return THICKEST; } else if (hold[n] > 0 && FILL[(cell >> 10) & 7] >= 0.4) { hit = n; return t; }
        }
      }
      first = false;
      t = next;
      if (tx <= ty && tx <= tz) { tx += ex; x += ix; } else if (ty <= tz) { ty += ey; y += iy; } else { tz += ez; z += iz; }
    }
    return sum ? total : -1;
  }

  // ── what stands in the way ──────────────────────────────────────────────
  /** Cells of stone between two points, 0 = nothing. Looks past both sides as well, for sound comes round a corner and past a post. */
  function shade(ax, ay, az, bx, by, bz) {
    const w = left > 0 ? place() : null;
    if (!w) return 0;
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!(d > 1.2)) return 0;                                 // also when a place is not a number
    const ux = dx / d, uy = dy / d, uz = dz / d;
    left--;
    const straight = walk(w, ax, ay, az, ux, uy, uz, d, true, true);
    if (straight < 0.05 || left < 2) return straight;
    left -= 2;
    const flat = Math.sqrt(ux * ux + uz * uz), sx = flat > 0.05 ? -uz / flat * SIDE : SIDE, sz = flat > 0.05 ? ux / flat * SIDE : 0;
    const a = 2 ** -straight, b = 2 ** -walk(w, ax + sx, ay, az + sz, ux, uy, uz, d, true, false), c = 2 ** -walk(w, ax - sx, ay, az - sz, ux, uy, uz, d, true, false);
    return -Math.log2(0.4 * Math.max(a, b, c) + 0.2 * (a + b + c));      // the easiest way in counts most
  }

  // ── the room ────────────────────────────────────────────────────────────
  function look(w, x, y, z) {
    const flat = Math.cos(TILT[ray]), yaw = TURN[ray] + turn;
    const t = walk(w, x, y, z, flat * Math.sin(yaw), Math.sin(TILT[ray]), flat * Math.cos(yaw), REACH, false, false);
    dist[ray] = t; soaked[ray] = t < 0 ? 1 : soak[hit];
    if (++ray < RAYS) return;
    ray = 0; turn += 2.4;
    judge();
  }
  /** After Sabine: a room rings the longer the larger it is, and the less its walls and its openings swallow. A little less than bare walls would. */
  function judge() {
    let open = 0, size = 0, swallowed = 0;
    for (let i = 0; i < RAYS; i++) { swallowed += soaked[i]; if (dist[i] < 0) open++; else size += dist[i]; }
    size = open < RAYS ? size / (RAYS - open) : REACH;
    swallowed /= RAYS; open /= RAYS;
    const seconds = clamp(0.04 * size / swallowed, SHORT * 0.6, LONG), closed = clamp((0.52 - open) / 0.5) * (dist[0] < 0 ? 0.35 : 1);     // the ground alone is no room, and neither are walls without a roof
    const wet = WETTEST * closed ** 1.6 * clamp(1.25 - swallowed * 1.6, 0.05), k = fresh ? 1 : 0.4;
    room.size += (size - room.size) * k; room.open += (open - room.open) * k; room.soak += (swallowed - room.soak) * k;
    room.seconds += (seconds - room.seconds) * k; room.wet += (wet - room.wet) * k;
    fresh = false;
    steer(false);
  }
  /** Shares the sound out between the two rooms next to the wanted length. */
  function steer(now) {
    if (!sends) return;
    const wet = room.under ? 0 : room.wet, at = clamp(Math.log(Math.max(room.seconds, SHORT) / SHORT) / Math.log(LONG / SHORT)) * 2, most = app.engine.quality?.level === 0 ? 1 : 2;       // a weak computer does without the longest
    for (let i = 0; i < 3; i++) {
      const v = wet * Math.cos(Math.min(1, Math.abs(Math.min(at, most) - i)) * Math.PI / 2), goal = v < 0.004 ? 0 : v;
      if (now) sends[i].gain.value = goal;
      else if (Math.abs(goal - sent[i]) > 0.006 || (goal === 0 && sent[i] !== 0)) sends[i].gain.setTargetAtTime(goal, ctx.currentTime, 0.18); else continue;
      sent[i] = goal;
    }
    const hz = 1600 + 9000 * clamp(1 - room.soak * 2.2);
    if (now) tint.frequency.value = hz; else tint.frequency.setTargetAtTime(hz, ctx.currentTime, 0.3);
  }
  function sink(under) {
    room.under = under;
    if (!veil || sunk === under) return;
    sunk = under;
    veil.frequency.setTargetAtTime(under ? WATER_HZ : OPEN_HZ, ctx.currentTime, under ? 0.05 : 0.09);
    steer(false);
  }
  /** Nothing known any more: another world, or none. */
  function forget() {
    dist.fill(-1); soaked.fill(1); ray = 0; fresh = true;
    room.size = REACH; room.open = room.soak = 1; room.wet = 0; room.seconds = SHORT;
    sink(false); steer(false);
  }

  /** Looks around from a point, so many rays further. */
  function probe(x, y, z, rays = 1) {
    const w = place();
    if (!w || !Number.isFinite(x + y + z)) { if (!fresh || room.under) forget(); return; }
    const cell = w.get(x, y, z) & 1023;
    sink(cell !== 0 && w.info.liquid[cell] === 1);
    while (rays-- > 0) look(w, x, y, z);
  }

  return {
    room, probe, shade, forget,
    /** Once per frame, before anything asks for shade(). */
    tick(dt = 0) {
      left = BUDGET;
      if (!ctx) return;
      const m = app.engine.camera?.matrixWorld.elements;
      if (m) probe(m[12], m[13], m[14], dt > 0.03 ? 2 : 1);
    },
    /** Rays that loops may still use in this frame. */
    spare: () => left - KEEP,
    /**
     * Hangs the reverb between two nodes; `deep` is the filter that closes under water. The rooms are made one per idle moment.
     * Until they are ready everything is simply dry.
     */
    async open(context, from, to, deep, idle = () => Promise.resolve()) {
      ctx = context; veil = deep;
      const inlet = ctx.createBiquadFilter(), made = [];
      inlet.type = 'lowpass'; inlet.Q.value = 0.4;
      for (const r of ROOMS) {
        await idle();
        const send = ctx.createGain(), wait = ctx.createDelay(0.1), hall = ctx.createConvolver();
        send.gain.value = 0; wait.delayTime.value = r.after;
        hall.buffer = answer(ctx, r);
        inlet.connect(send).connect(wait).connect(hall).connect(to);
        made.push(send);
      }
      tint = inlet; sends = made;
      from.connect(inlet);
      steer(true);
    },
  };
}
