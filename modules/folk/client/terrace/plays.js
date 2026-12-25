// The people on the terrace where everybody arrives: two at the railing, one who shows a child something down in the city, somebody on a bench, somebody who comes up
// one stair and goes down the other, and one who climbs the railing, opens a wing and is gone over the roofs. The moment of the jump is a word of the server
// (server/terrace/cues.js), because it wants to be seen by whoever has just arrived; all the rest follows from the clock. All places are metres from the mark "lookout".
import { CUE, FULL } from '../../shared/defs/life.js';
import { THING, WEAR } from './bodies.js';
import { ACCENTS } from './looks.js';
import * as moves from './moves.js';
import { along, measured, yawTo } from './stage.js';

const { during, smooth } = moves;
const STROLL = 1.3;
const DOWN = 16;                              // the terrace lies that far above the street
// The stairs: the foot, and where they reach the terrace. One comes up in the north and goes down in the south.
const NORTH = [[-5.5, -DOWN, -26.5], [-2.6, -DOWN, -26.5], [13.2, 0, -26.5], [14.4, 0, -20]], SOUTH = [[13.4, 0, 14], [13.4, 0, 25.5], [-2.6, -DOWN, 25.5], [-5.5, -DOWN, 25.5]];
const RAIL = -2.05;                           // where somebody stands who leans on the railing
const PAIR = [-2.35, -1.6], SHOWN = [2.85, 2.1];        // places along the railing: two who lean, one grown and one small
const JUMP = -0.2;                            // the place in the middle where one climbs over
const SHIFT = 205, LEAVES = 9;                // seconds that people stay at the railing, and how long before the next they go
const CLIMB = 1.0, READY = 1.5, AWAY = 13.5;  // seconds: up onto the railing, standing there, and in the air until nobody can make them out
const NEXT = 8, EAGER = 2.1;                  // seconds after a jump until the next one starts up the stairs, and how fast (server/terrace/cues.js waits for that)
const LEAN = ['lean.0', 'lean.1'], SHOW = ['show.0', 'show.1'], REST = ['rest'], CROSSING = ['cross.0', 'cross.1'];       // the parts, as stage.cast knows them
const RUN = 3.7;                              // m/s of a child

export function createPlays({ folk, app, stage, chance }) {
  const at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }, opts = { there: 1, dx: 0, dz: 0, part: '', seat: false, tip: 0, bank: 0, mute: false }, { pose } = stage, ways = new Map(), up = moves.createPose();
  let home = null, seat = null;

  /** A way over the terrace, made once: points as metres from the mark. */
  function way(name, points) {
    let w = ways.get(name);
    if (!w) ways.set(name, w = measured(points().map(([x, y, z]) => [home.x + x, home.y + y, home.z + z])));
    return w;
  }
  const upTo = (z, x = RAIL) => () => [...NORTH, ...(z < 0 ? [[2.2, 0, z - 1.9], [x, 0, z]] : [[5, 0, -7], [5.4, 0, 2.5], [1.2, 0, z + 0.2], [x, 0, z]])];
  const downFrom = (z, x = RAIL) => () => [[x, 0, z], ...(z < 0 ? [[-0.6, 0, z - 2.2], [6.4, 0, -6.6], [10, 0, -1]] : [[1.2, 0, z + 0.4], [4.6, 0, 7.4]]), [9, 0, 10.4], ...SOUTH];

  function show(id, look, x, y, z, yaw, { there = 1, dx = 0, dz = 0, part = '', seated = false, tip = 0, bank = 0, mute = false } = {}) {
    opts.there = there; opts.dx = dx; opts.dz = dz; opts.part = part; opts.seat = seated; opts.tip = tip; opts.bank = bank; opts.mute = mute;
    return stage.show(id, look, x, y, z, yaw, opts);
  }
  /** How much of somebody is there: they thin out at the foot of the stairs, where a way comes from or goes to, not at the railing. */
  const thin = (w, s) => Math.min(1, w.p[0][1] < home.y - 1 ? s : 1, w.p.at(-1)[1] < home.y - 1 ? w.len - s : 1);
  /** Somebody who is s metres along a way: where they are drawn, or null. side: metres to the right of it, beyond: metres further along the railing. */
  function go(id, look, w, s, v, side = 0, part = 'terrace', beyond = 0) {
    if (s < 0 || s >= w.len) return null;
    along(w, s, at);
    const wide = side * Math.min(1, Math.min(s, w.len - s) / 2);
    moves.walk(pose, s, v, look.tall);
    return show(id, look, at.x - at.dz * wide, at.y, at.z + at.dx * wide + beyond, yawTo(0, 0, at.dx, at.dz), { there: thin(w, s), dx: at.dx, dz: at.dz, part });
  }

  /** Since when it has been full here (more than 0), or free (less than 0), for people who go at the first or at the second degree of a crowd. */
  function fullSince(degree) { const at = app.store.get('state')?.[FULL]?.[degree] ?? 0; if (at > 0) lastFull[degree] = at; return at; }
  const lastFull = [0, 0];                    // whoever was on their way out when it got free again walks on: without this they were gone from one picture to the next
  /**
   * One place and the people who take turns at it. act(who, look, i, k, u, t, own, left) shows them while they are there, u seconds since they came and left until they go; apart: metres from the place of the first to the one of the second. The next come up while the last still stand there, and when it gets
   * full of real people they go. Everything is worked out from the moment t (seconds), so it does not matter when somebody begins to look.
   */
  function turns(t, { names, places, every, offset, degree, up, down, party, act, apart = 0, v = STROLL }) {
    const now = t + offset, k0 = Math.floor(now / every), full = fullSince(degree) / 1000 + (fullSince(degree) ? Math.sign(fullSince(degree)) * offset : 0);
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const start = k * every, inn = up.len / v;
      let end = start + every - LEAVES;
      if (full > 0) { if (full <= start - inn) continue; if (full < end) end = Math.max(full, start); }
      if (full < 0 && start - inn < -full) { const left = lastFull[degree] / 1000 + offset; if (!lastFull[degree] || left <= start - inn) continue; end = Math.min(end, Math.max(left, start)); }
      if (now < start - inn || now > end + down.len / v + 1) continue;
      for (let i = 0; i < party.length; i++) {
        const { id: who, look, own } = stage.cast(names[i], k, party[i], places[i]), late = i * 0.75 / v;                // the second comes and goes a step behind the first
        if (now < start + late) go(who, look, up, (now - start + inn - late) * v, v, i ? 0.35 : -0.35, 'terrace', i * apart * smooth(1 - (start + late - now) * v / 2.2));
        else if (now > end + late) go(who, look, down, (now - end - late) * v, v, i ? 0.35 : -0.35, 'terrace', i * apart * smooth(1 - (now - end - late) * v / 2.2));
        else act(who, look, i, k, now - start, t, own, end - now);
      }
    }
  }

  // ── at the railing ──────────────────────────────────────────────────────
  /** Two who lean on it. One talks, the other listens, and then the other way round. */
  function leaning(who, look, i, k, u, t, mind) {
    const own = mind * 40, talk = Math.sin(u / 3.1 + k), mine = i ? talk < -0.15 : talk > 0.15, z = home.z + PAIR[i], came = smooth(u * 1.4);
    moves.lean(pose, t + own);
    const towards = i ? 1 : -1;                                                          // the other one: to the left is more
    pose.head += (towards * (mine ? 0.8 : 0.45) - pose.head) * Math.min(1, Math.abs(talk) * 1.4) * came;
    if (mine) { pose.nod += Math.sin(t * 5.2 + own) * 0.05; if (i) { pose.armR += Math.max(0, Math.sin(t * 1.9)) * 0.45; pose.elbowR += Math.sin(t * 3.8) * 0.2; } }
    const far = during((u + own) % 37, 6, 10);
    if (!i && far > 0) moves.point(pose, far, 0.16, 0.18);
    show(who, look, home.x + RAIL + (1 - came) * 0.2, home.y, z, Math.PI / 2 + (i ? 0.12 : -0.12), { part: 'railing' });
  }
  /** One shows, the other is small and hops. Every quarter of a minute there is something else down there. */
  function showing(who, look, i, k, u, t) {
    const n = Math.floor(u / 14), v = u - n * 14, aim = chance('aim', k, n) * 0.9 - 0.5, up = during(v, 1.2, 7.2), z = home.z + SHOWN[i];
    moves.stand(pose, t + i * 11);
    if (i) {
      const hop = folk.calm() ? 0 : during(v, 2, 5.5) * Math.abs(Math.sin(v * 4.4));
      pose.nod = 0.1; pose.armR = 0.95; pose.armL = 1.0; pose.elbowR = pose.elbowL = 0.9; pose.lean = 0.12; pose.head = aim * -0.6 + during(v, 8, 11) * -1.0;
      show(who, look, home.x + RAIL + 0.05, home.y + hop * 0.17, z, Math.PI / 2, { part: 'child' });
      return;
    }
    moves.point(pose, up, 0.2 + chance('low', k, n) * 0.2, aim * 0.5);
    const tells = during(v, 8, 12.5);
    pose.head += (0.95 - pose.head) * tells; pose.nod += 0.3 * tells;
    show(who, look, home.x + RAIL + 0.15, home.y, z, Math.PI / 2 - aim * 0.4 * up, { part: 'shows' });
  }

  /** Round the end of the bench to the place before it. */
  const before = () => { const s = Math.sin(seat.yaw), c = Math.cos(seat.yaw), x = seat.x - home.x + s * 0.85, z = seat.z - home.z + c * 0.85; return [[x + c * 2, 0, z - s * 2], [x + c * 0.5, 0, z - s * 0.5]]; };
  /** On the bench beside the planter, for as long as nobody wants to sit there. */
  function resting(who, look, i, k, u, t, own, left) {
    const c = Math.cos(seat.yaw), s = Math.sin(seat.yaw), sits = smooth(Math.min(u, left) / 0.8), x = 0.5 + 0.05 * sits, z = 0.85 - 0.71 * sits;       // backwards onto it, and up again
    moves.stand(up, t + own * 50); moves.sit(pose, t + own * 50, 0.44); moves.mix(pose, up, sits);
    show(who, look, seat.x + x * c + z * s, home.y, seat.z - x * s + z * c, seat.yaw + Math.PI, { part: 'bench', seated: sits === 1 });
  }

  // ── over the railing ────────────────────────────────────────────────────
  /** Metres from the railing that somebody has flown after f seconds: forward, up, to the side. The warm air of the city lifts them, so that one sees them against the sky. */
  function flight(f, bend, out) {
    out.fx = 7.6 * f * (0.5 + 0.5 * smooth(f / 1.6)); out.fy = 1.05 - 0.6 * smooth(f / 0.7) + 17.5 * Math.sin(Math.min(1, Math.max(0, f - 0.4) / 9) * Math.PI / 2); out.fz = -2.5 * smooth(f / 2.5) + (bend > 0 ? 28 : -13) * smooth((f - 1.5) / 9);
    return out;
  }
  /** The wing of somebody who has their feet on something: rolled up on their back, and from there over the shoulders. open: 0 to 1. */
  function wingOf(him, tall, stripe, open, tip = 0) {
    const back = 0.14 - open * 0.12;
    stage.bodies.thing(THING.wing, him.x + Math.sin(him.yaw) * back, him.y + (1.04 + open * 0.2) * tall, him.z + Math.cos(him.yaw) * back, him.yaw, stripe, him.here, 0.11 + 0.89 * open, (1 - open) * Math.PI / 2 + tip);
  }
  const air = { fx: 0, fy: 0, fz: 0 }, soon = { fx: 0, fy: 0, fz: 0 };
  function jumper(n, seconds, from, t) {
    const { id, look, own } = stage.cast('wing', n, null, 3), up = way('wing up', () => [...NORTH, [2.4, 0, -2.9], [-1.2, 0, -1.1], [RAIL + 0.25, 0, JUMP]]), came = from + NEXT + up.len / EAGER, z = home.z + JUMP, x = home.x + RAIL, bend = own < 0.5 ? -1 : 1, stripe = ACCENTS[Math.floor(own * 16) % 4];
    if (seconds > AWAY && !folk.calm()) return;
    look.wear &= ~(WEAR.pack | WEAR.satchel);                                             // there the wing sits
    if (from > 0 && t < came) {
      const him = t > from + NEXT ? go(id, look, up, (t - from - NEXT) * EAGER, EAGER) : null;
      if (him) wingOf(him, look.tall, stripe, 0);
      return;
    }
    const yaw = Math.PI / 2, there = Math.min(1, (AWAY - seconds) / 1.5);
    if (seconds < 0) {                                                                   // waits, pulls at the straps, looks at the wind
      moves.stand(pose, t + n);
      const pulls = during(t % 11, 2, 6), looks = during(t % 11, 7, 10);
      pose.armR += pulls * 0.55; pose.armL += pulls * 0.55; pose.elbowR += pulls * (1.5 + Math.sin(t * 6) * 0.12); pose.elbowL += pulls * (1.5 + Math.sin(t * 6) * 0.12); pose.outR -= pulls * 0.3; pose.outL -= pulls * 0.3; pose.nod += pulls * 0.3 - looks * 0.35;
      const him = show(id, look, x + 0.25, home.y, z, yaw, { part: 'wing' });
      if (him) wingOf(him, look.tall, stripe, 0);
      return;
    }
    if (folk.calm()) {                                                                   // for whoever wants less movement they change their mind, and take the stairs
      const him = go(id, look, way('wing down', downFrom(JUMP, RAIL + 0.25)), seconds * EAGER, EAGER);
      if (him) wingOf(him, look.tall, stripe, 0);
      return;
    }
    if (seconds < CLIMB + READY) {
      const k = smooth(seconds / CLIMB), s = seconds - CLIMB, spread = smooth(s / 0.5);
      moves.stand(pose, t);
      pose.head = 0; pose.hipR += Math.sin(k * Math.PI) * 1.5; pose.kneeR += Math.sin(k * Math.PI) * 1.7; pose.armR = pose.armL = Math.sin(k * Math.PI) * 1.2; pose.lean = Math.sin(k * Math.PI) * 0.35; pose.air = seconds > 0.3;
      if (s > 0) { pose.outR = pose.outL = 0.1 + spread * (1.35 + Math.sin(t * 7) * 0.06); pose.nod = -0.12; pose.kneeR = pose.kneeL = during(s, READY - 0.45, READY + 1, 0.3) * 0.75; pose.hipR = pose.hipL = pose.kneeR * 0.6; pose.low = pose.kneeR * 0.16; pose.lean = pose.kneeR * 0.3; }
      const him = show(id, look, x - 0.62 * k + 0.25 * (1 - k), home.y + 1.05 * smooth(k * 1.15), z, yaw, { part: 'wing', mute: true });
      if (him) wingOf(him, look.tall, stripe, smooth(s / 0.7));
      return;
    }
    const f = seconds - CLIMB - READY;
    flight(f, bend, air); flight(f + 0.1, bend, soon);
    const hx = -(soon.fx - air.fx), hz = soon.fz - air.fz, fly = smooth(f / 0.7), heading = yawTo(0, 0, hx, hz), bank = -bend * 0.4 * during(f, 1.2, 6.5, 1.6);
    moves.glide(pose, t);
    const px = x - 0.62 - air.fx, py = home.y + air.fy, pz = z + air.fz;
    show(id, look, px, py, pz, heading, { there, tip: -0.75 * fly, bank, mute: true });
    // The wing hangs over the shoulders. The body is tipped about its feet, so they lie behind and a little above them.
    const back = Math.sin(0.75 * fly) * 1.15, high = Math.cos(0.75 * fly) * 1.24;
    stage.bodies.thing(THING.wing, px - Math.sin(heading) * back, py + high, pz - Math.cos(heading) * back, heading, stripe, there, 1, -0.08 * fly, bank);
  }

  /** Somebody small who has seen it from the street, runs up, waves after them and runs on. */
  function chaser(n, t, jump) {
    if (folk.calm()) return;
    const u = t - jump, stop = 2.6, { id, look } = stage.cast('runs', n, 'child', 1), v = RUN, up = way('run up', () => [[8.2, -5, -26.5], ...NORTH.slice(2), [4, 0, -8.2], [0.4, 0, -4.4], [-0.95, 0, -2.6], [-1.75, 0, -0.45]]), down = way('run down', () => [[-1.75, 0, -0.45], [-1.0, 0, 0.9], [-0.4, 0, 3.9], [2.2, 0, 8.4], [9, 0, 10.8], ...SOUTH]), at1 = up.len / v;
    if (u < 0 || u > at1 + stop + down.len / v) return;
    let him = null;
    if (u < at1 || u > at1 + stop) {
      const w = u < at1 ? up : down, s = u < at1 ? u * v : (u - at1 - stop) * v;
      along(w, s, at);
      moves.walk(pose, s, v, look.tall);
      pose.armR = 1.5; pose.elbowR = 0.5;
      him = show(id, look, at.x, at.y, at.z, yawTo(0, 0, at.dx, at.dz), { there: thin(w, s), dx: at.dx, dz: at.dz, part: 'child' });
    } else {
      moves.stand(pose, t);
      const s = u - at1;
      moves.wave(pose, t, during(s, 0.1, stop));
      show(id, look, home.x - 1.75, home.y + Math.abs(Math.sin(s * 7)) * 0.14, home.z - 0.45, Math.PI / 2, { part: 'child' });
      return;
    }
    if (him) { const c = Math.cos(him.yaw), q = Math.sin(him.yaw); stage.bodies.thing(THING.kite, him.x + 0.2 * c - 0.42 * q, him.y + 0.72, him.z - 0.2 * q - 0.42 * c, him.yaw, '#ffffff', 1, 1, 0.15, t * -14); }
  }

  // ── from stair to stair ─────────────────────────────────────────────────
  const CROSS = 46;
  function crossing(t) {
    const w = way('across', () => [...NORTH, [11.4, 0, -7], [11, 0, 3], [12.4, 0, 11], ...SOUTH]);
    const full = fullSince(1) / 1000;
    for (let k = Math.floor(t / CROSS) - 2; k <= Math.floor(t / CROSS); k++) {
      const start = k * CROSS + chance(k, 'late') * 14, two = chance(k, 'two') < 0.35, v = two ? 1.15 : 1.2 + chance(k, 'v') * 0.35, s = (t - start) * v;
      if (full > 0 ? full < start : full < 0 && start < -full && start > lastFull[1] / 1000) continue;          // whoever stayed at home while it was full does not appear in the middle of the terrace either
      for (let i = 0; i < (two ? 2 : 1); i++) {
        const { id, look } = stage.cast(CROSSING[i], k, null, null, i ? stage.cast(CROSSING[0], k).id : null), back = k % 2 !== 0;
        if (s < 0 || s >= w.len) continue;
        if (!back) { go(id, look, w, s, v, two ? (i ? 0.42 : -0.42) : 0, 'terrace'); continue; }
        along(w, w.len - s, at);
        moves.walk(pose, s, v, look.tall);
        const side = two ? (i ? 0.42 : -0.42) : 0;
        show(id, look, at.x + at.dz * side, at.y, at.z - at.dx * side, yawTo(0, 0, -at.dx, -at.dz), { there: thin(w, s), dx: -at.dx, dz: -at.dz, part: 'terrace' });
      }
    }
  }

  return {
    /** Everybody on the terrace, for the server time ms. */
    show(ms, level) {
      const mark = folk.mark('lookout');
      if (!mark) { home = null; return; }
      if (!home || home.x !== mark.x || home.z !== mark.z || home.y !== mark.y) { home = mark; ways.clear(); seat = null; }
      const t = ms / 1000, cue = app.store.get('state')?.[CUE] ?? null;
      if (stage.distance(home.x, home.y, home.z) === Infinity && Math.hypot(home.x - stage.eye.x, home.y - stage.eye.y, home.z - stage.eye.z) > 36) {
        if (cue && !folk.calm() && t > cue.at / 1000 && t < cue.at / 1000 + AWAY) jumper(cue.n, t - cue.at / 1000, 0, t);       // whoever stands below may see them pass overhead
        return;
      }
      turns(t, { every: SHIFT, offset: 31, degree: 1, up: way('lean up', upTo(PAIR[0])), down: way('lean down', downFrom(PAIR[0])), party: [null, null], act: leaning, apart: PAIR[1] - PAIR[0], names: LEAN, places: [2, 1] });             // the orange coat (place 0) is for somebody small: on this ground it is too much on the two in the middle
      turns(t, { every: SHIFT, offset: 31 + SHIFT / 2, degree: 0, up: way('show up', upTo(SHOWN[0])), down: way('show down', downFrom(SHOWN[0])), party: [null, 'child'], act: showing, apart: SHOWN[1] - SHOWN[0], names: SHOW, places: [3, 0] });
      if (cue) {
        jumper(cue.n, t - cue.at / 1000, cue.from / 1000, t);
        if (t > cue.at / 1000 + NEXT) jumper(cue.n + 1, -1, cue.at / 1000, t);
        chaser(cue.n, t, cue.at / 1000);
      } else jumper(0, -1, 0, t);
      if (level === 0) return;
      crossing(t);
      seat ??= app.props.all('core:bench').find(p => Math.abs(p.y - home.y) < 0.5 && p.z < home.z && Math.hypot(p.x - home.x, p.z - home.z) < 20) ?? null;
      if (seat) turns(t, { every: SHIFT * 1.4, offset: 77, degree: 0, up: way('rest up', () => [...NORTH, [6, 0, -9.5], ...before()]), down: way('rest down', () => [...before().reverse(), [6, 0, -9.5], [11, 0, 2], ...SOUTH]), party: [null], act: resting, names: REST, places: [2] });
    },
  };
}
