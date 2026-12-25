// People who stay somewhere down in the city: a queue at Big Tam's, listeners around the suitcase band who clap when a tune ends, two over a board on a crate, one up
// a ladder at a lamp and one who holds it, and those who take the tram, the last of them running. All of it follows from the clock of the server. They come out of
// doors and go back into them, along the ways the server has found (VISITS); until those are known they are simply there.
import { THING } from './bodies.js';
import * as moves from './moves.js';
import { CARS, DECK, DRIVE, EPOCH, HOLD, TUNE_SECONDS, carAt, inWorld, since } from './neighbours.js';
import { along, yawTo } from './stage.js';
import { TRAM } from '../../shared/defs/life.js';

const { during, smooth } = moves;
const STROLL = 1.3, NEAR = 100;               // m/s; metres from the camera within which a scene is worked out at all
const TUNE = 'club:busker';                   // the suitcase band
const LISTEN = [[-0.86, 3.3], [-0.52, 3.9], [0.55, 3.7], [0.88, 3.2]], LONG = 190;       // where they stand around it (angle from its front, metres), and seconds they stay
const APPLAUSE = 5;                           // seconds
const TURN = 21, QUEUE = 3, EATS = 40;        // seconds for a bowl at Big Tam's, how many wait, and how long it lasts
const GAME = { deg: 7.5, r: 37.6, long: 300, move: 7.5 };      // the crate with the board: beside the way from the terrace to the first doors
const LAMP = { deg: 23, r: 34.4 };            // the globe lamp somebody mends, a few steps from where Odile Wick stands
const HEAR = ['hear.0', 'hear.1', 'hear.2', 'hear.3'], BOARD = ['board.0', 'board.1'], STOP = ['stop0', 'stop1', 'stop2', 'stop3'];        // parts and ways by name
const DASH = 3.7, WAIT = 14;                  // m/s of whoever is late; seconds the others are there before the car

export function createTown(scene) {
  const { folk, app, stage, chance } = scene, { pose } = stage, at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }, opts = { there: 1, dx: 0, dz: 0, part: '', seat: false, tip: 0, bank: 0, mute: false };
  let band = null, looked = 0;
  const seen = (x, z) => Math.hypot(x - stage.eye.x, z - stage.eye.z) < NEAR;
  const marks = new Map();
  const mark = name => { let m = marks.get(name); if (!m && (m = folk.mark(name))) marks.set(name, m); return m; };

  function show(id, look, x, y, z, yaw, part, { there = 1, dx = 0, dz = 0, seated = false, mute = false } = {}) {
    opts.there = there; opts.dx = dx; opts.dz = dz; opts.part = part; opts.seat = seated; opts.mute = mute;
    return stage.show(id, look, x, y, z, yaw, opts);
  }
  /**
   * On the way from a door to a place, s metres of it, and the last stretch from where the way ends to the place itself. back: the other way round.
   * Answers false when they have arrived (or, on the way back, are behind the door). len: metres of all of it.
   */
  function come(id, look, name, x, y, z, s, v, back = false) {
    const w = scene.visits?.[name];
    if (!w) return false;
    const end = w.p.at(-1), last = Math.hypot(x - end[0], z - end[2]), len = w.len + last, m = back ? len - s : s;
    if (m < 0 || m >= len) return false;
    let dx, dz, px, py, pz;
    if (m < w.len) { along(w, m, at); ({ dx, dz } = at); px = at.x; py = at.y; pz = at.z; } else { const k = (m - w.len) / (last || 1); dx = (x - end[0]) / (last || 1); dz = (z - end[2]) / (last || 1); px = end[0] + (x - end[0]) * k; py = end[1] + (y - end[1]) * k; pz = end[2] + (z - end[2]) * k; }
    if (!stage.sees(px, py, pz)) return true;
    if (back) { dx = -dx; dz = -dz; }
    moves.walk(pose, s, v, look.tall);
    show(id, look, px, py, pz, yawTo(0, 0, dx, dz), v > 2.2 ? 'hurry' : 'walks', { there: Math.min(1, m / 0.45), dx, dz });
    return true;
  }
  /** Seconds from the door to a place. */
  function wayTo(name, x, z, v = STROLL) { const w = scene.visits?.[name]; return w ? (w.len + Math.hypot(x - w.p.at(-1)[0], z - w.p.at(-1)[2])) / v : 0; }

  /** Somebody who takes a place for a while, and the next one after them: calls act(id, look, k, u) while they are there. */
  function shift(id, name, t, long, x, y, z, act, place, only = null) {
    const inn = wayTo(name, x, z), k0 = Math.floor(t / long);
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const start = k * long, end = start + long - (inn ? 6 : 0);
      if (t < start - inn || t >= end + inn) continue;
      const { id: who, look, own } = stage.cast(id, inn || !scene.visits ? k : 0, only, place);      // without a way nobody can come to relieve them. While the server still looks for the ways it is already the one who will be there: nobody changes their coat when they are found
      if (t < start) { if (start - t < inn) come(who, look, name, x, y, z, (t - start + inn) * STROLL, STROLL); } else if (t < end) act(who, look, own); else if (t - end < inn) come(who, look, name, x, y, z, (t - end) * STROLL, STROLL, true);
    }
  }

  // ── around the suitcase band ────────────────────────────────────────────
  function listeners(t, few) {
    if (t - looked > 3 || t < looked) { looked = t; band = app.props.all(TUNE).find(p => p.y > 30 && seen(p.x, p.z)) ?? null; }
    const long = TUNE_SECONDS[band?.data.tune];
    if (!long) return;
    const from = (band.data.at ?? EPOCH) / 1000, u = t - from, left = u - Math.floor(u / long) * long, ends = u > long ? during(left, 0.25, APPLAUSE, 0.4) : 0;
    LISTEN.forEach(([a, r], i) => {
      if (few && i % 2) return;
      const x = band.x + Math.sin(band.yaw + a) * r, z = band.z + Math.cos(band.yaw + a) * r, yaw = yawTo(x, z, band.x, band.z);
      shift(HEAR[i], 'busker', t + i * LONG / 4, LONG, x, band.y, z, (who, look, own) => {
        const beat = t * (1.7 + own * 0.1) * Math.PI;
        moves.stand(pose, t + own * 30);
        pose.nod += Math.sin(beat) * 0.07; pose.lean += Math.sin(beat * 0.5) * 0.02; pose.kneeR += Math.max(0, Math.sin(beat)) * 0.12; pose.head *= 0.4;
        if (own > 0.6) { pose.armL = 0.45; pose.armR = 0.45; pose.elbowL = pose.elbowR = 1.7; pose.outL = pose.outR = -0.45; }
        moves.clap(pose, t + own, ends * (own < 0.2 ? 0.7 : 1));
        show(who, look, x, band.y, z, yaw, 'busker');
      }, i, i === 1 ? 'child' : null);
    });
  }

  // ── at Big Tam's ────────────────────────────────────────────────────────
  function queue(t) {
    const m = mark('folk-noodle-cook');
    if (!m || !seen(m.x, m.z)) return;
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), X = (ahead, right) => m.x + s * ahead + c * right, Z = (ahead, right) => m.z + c * ahead - s * right, now = Math.floor(t / TURN), arrive = wayTo('queue', m.x, m.z) + 9, leave = wayTo('bowl', m.x, m.z) + 9;
    if (stage.distance(m.x, m.y, m.z) !== Infinity) stage.bodies.thing(THING.pot, X(0.45, -1.05), m.y, Z(0.45, -1.05), yawTo(X(1, 0), Z(1, 0), m.x, m.z) + Math.PI, '#ffffff');
    for (let n = now - 4; n <= now + QUEUE + 2; n++) {
      // Number n gets their bowl at the beginning of turn n + 1. Before that they stand in the queue, afterwards beside it, eating.
      const u = t - n * TURN;
      if (u < -(QUEUE - 1) * TURN - arrive || u > TURN + EATS + leave) continue;
      const { id: who, look } = stage.cast('noodles', n, null, n & 3), place = -Math.floor(u / TURN), first = -(QUEUE - 1) * TURN;
      const px = X(1.25, -0.95 - Math.max(0, place) * 0.98), pz = Z(1.25, -0.95 - Math.max(0, place) * 0.98), ex = X(n % 2 ? 1.1 : 2.35, n % 2 ? 3.7 : 2.0), ez = Z(n % 2 ? 1.1 : 2.35, n % 2 ? 3.7 : 2.0);      // so that nobody walks through the other one, coming or going
      if (u < first) {
        const lx = X(1.25, -0.95 - (QUEUE - 1) * 0.98), lz = Z(1.25, -0.95 - (QUEUE - 1) * 0.98), inn = wayTo('queue', lx, lz);
        if (first - u < inn) come(who, look, 'queue', lx, m.y, lz, (u - first + inn) * STROLL, STROLL);
      } else if (u < TURN) {
        const in1 = u - Math.floor(u / TURN) * TURN, up = place < QUEUE - 1 ? 1 - smooth(in1 / 0.9) : 0, bx = X(1.25, -0.95 - (place + up) * 0.98), bz = Z(1.25, -0.95 - (place + up) * 0.98);
        moves.stand(pose, t + n * 7);
        if (up > 0) moves.walk(pose, 1 - up, 0.9 * Math.sin(up * Math.PI));
        const served = place === 0 ? during(in1, TURN - 3, TURN + 3) : 0;
        pose.armL += served * 0.9; pose.elbowL += served * 0.4; pose.armR += served * 0.8; pose.elbowR += served * 0.4;
        show(who, look, bx, m.y, bz, place > 0 ? yawTo(X(0, -2), Z(0, -2), X(0, 0), Z(0, 0)) : yawTo(px, pz, m.x, m.z), 'queue');
      } else if (u < TURN + EATS) {
        const e = u - TURN, k = smooth(e / 2.6), x = px + (ex - px) * k, z = pz + (ez - pz) * k, round = Math.sin(k * Math.PI) * 0.3, walks = e < 2.6;
        if (walks) moves.walk(pose, k * 3.4, 1.2); else moves.stand(pose, t + n * 7);
        moves.eat(pose, walks ? 0 : t + n * 3);
        const him = show(who, look, x + s * round, m.y, z + c * round, walks ? yawTo(px, pz, ex, ez) : m.yaw + Math.PI + (n % 2 ? 0.7 : -0.2), 'eats');
        if (him) bowl(him, look);
      } else { const s1 = (u - TURN - EATS) * STROLL; come(who, look, 'bowl', ex, m.y, ez, s1, STROLL, true); }
    }
  }
  function bowl(him, look) { const c = Math.cos(him.yaw), s = Math.sin(him.yaw), out = 0.36 * look.wide, side = -0.05; stage.bodies.thing(THING.bowl, him.x + side * c - out * s, him.y + 1.06 * look.tall, him.z - side * s - out * c, him.yaw, '#ffffff', him.here); }

  // ── over a board ────────────────────────────────────────────────────────
  function board(t) {
    const glass = mark('glass');
    if (!glass) return;
    const a = GAME.deg * Math.PI / 180, x = glass.x + Math.cos(a) * GAME.r, z = glass.z + Math.sin(a) * GAME.r, yaw = -a;
    if (!seen(x, z)) return;
    if (stage.distance(x, glass.y, z) !== Infinity) stage.bodies.thing(THING.crate, x, glass.y, z, yaw, '#ffffff');
    const n = Math.floor(t / GAME.move), u = t - n * GAME.move;
    for (const i of [0, 1]) {
      const k = i ? 1 : -1, sx = x + Math.sin(yaw) * 0.86 * k, sz = z + Math.cos(yaw) * 0.86 * k, mine = n % 2 === i;
      shift(BOARD[i], 'game', t + i * GAME.long / 2, GAME.long, sx, glass.y, sz, (who, look) => {
        const joy = n % 7 === 0 ? during(u, 3.4, 6.4) : 0;
        moves.play(pose, t + i * 9, mine ? during(u, 1.8, 3.4, 0.5) : 0);
        pose.lean -= joy * (mine ? 0.42 : 0.1); pose.nod -= joy * (mine ? 0.75 : -0.15); if (mine) { pose.outR += joy * 2.2; pose.outL += joy * 2.2; pose.elbowR -= joy * 0.3; }
        show(who, look, sx, glass.y, sz, yaw + (i ? 0 : Math.PI), 'board', { seated: true });
      }, i);
    }
  }

  // ── at a lamp ───────────────────────────────────────────────────────────
  function ladder(t) {
    const glass = mark('glass');
    if (!glass) return;
    const a = LAMP.deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = glass.x + c * (LAMP.r + 0.98), z = glass.z + s * (LAMP.r + 0.98), yaw = yawTo(x, z, glass.x, glass.z);
    if (!seen(x, z)) return;
    const up = 2.06, back = 0.98 - up * 0.266 + 0.1;
    if (stage.distance(x, glass.y, z) !== Infinity) stage.bodies.thing(THING.ladder, x, glass.y, z, yaw, '#ffffff');
    moves.mend(pose, t);
    const rest = during(t % 19, 13, 17);
    pose.armR -= rest * 1.7; pose.nod += rest * 1.0; pose.head = rest * 0.9;
    const one = stage.cast('mends', 0, 'slim', 1), two = stage.cast('holds', 0, 'round', 3);          // always these two: nobody comes to relieve them, so nobody may change on the ladder
    show(one.id, one.look, glass.x + c * (LAMP.r + back + 0.16), glass.y + up, glass.z + s * (LAMP.r + back + 0.16), yaw, 'ladder', { mute: true });
    moves.steady(pose, t);
    show(two.id, two.look, glass.x + c * (LAMP.r + 1.62), glass.y, glass.z + s * (LAMP.r + 1.62), yaw, 'ladder');
  }

  // ── the tram ────────────────────────────────────────────────────────────
  const car = {}, spot = {}, crews = new Map();
  /** Who belongs to a car that leaves a stop in a certain second: [{ id, look } or null, ...], drawn once and not in every frame. */
  function crewOf(no, stop, left) {
    const key = no * 4 + stop;
    let c = crews.get(key);
    if (c?.left !== left) crews.set(key, c = { left, who: [0, 1, 2].map(i => { const id = `tram.${no}.${left}.${i}`; return chance(left, i, 'rides') < (i === 2 ? 0.75 : 0.6) ? { id, look: stage.look(id, null, null, i + 1) } : null; }) });
    return c.who;
  }
  /** Two who wait and one who runs, for every car at every stop: tau is the time since that car left, less than 0 before. */
  function boarding(t, ms) {
    const glass = mark('glass');
    if (!glass) return;
    for (let no = 0; no < CARS; no++) {
      const began = since(no, ms), round = 4 * (HOLD + DRIVE);
      carAt(no, ms, car);
      for (let stop = 0; stop < 4; stop++) {
        let tau = began - stop * (HOLD + DRIVE) - HOLD;
        tau -= Math.round(tau / round) * round;
        if (tau < -70 || tau > 70) continue;
        const crew = crewOf(no, stop, Math.round(t - tau));                  // the second in which it left names those who are in it
        for (let i = 0; i < 3; i++) if (crew[i]) rider(i, stop, no, tau, crew[i], glass);
      }
    }
  }
  function rider(i, stop, no, tau, { id, look }, glass) {
    const late = i === 2, name = STOP[stop], v = late ? DASH : STROLL;
    if (tau < -HOLD - WAIT - 10 - (scene.visits?.[name]?.len ?? 0) / v) return;
    const deg = (TRAM[stop].deg + (i === 0 ? -2.6 : i === 1 ? 2.4 : -0.2)) * Math.PI / 180, r = late ? 47.4 : 46.6, x = glass.x + Math.cos(deg) * r, z = glass.z + Math.sin(deg) * r, boards = late ? -2.1 : -6.4 + i * 0.9, there = late ? boards : -HOLD - WAIT - i * 5, y = glass.y - 0.5, inn = wayTo(name, x, z, v);
    const inside = { x: i === 1 ? 0.28 : -0.32, z: i === 0 ? -0.42 : i === 1 ? 0.1 : 0.5 }, steps = late ? 0.9 : 1.6, out = DRIVE + 1.2 + i * 0.7, next = (stop + 1) % 4, next1 = STOP[next];
    if (!inn || tau < there - inn) return;
    if (tau < there) { come(id, look, name, x, y, z, (tau - there + inn) * v, v); return; }
    if (tau < boards) {
      if (!stage.sees(x, y, z)) return;
      moves.stand(pose, tau + i * 9);
      const watch = during(tau, -HOLD - 7, -HOLD + 0.5);
      inWorld(car, 0, 0, 0, spot);
      moves.lookAt(pose, yawTo(0, 0, Math.cos(deg), Math.sin(deg)), spot.x - x, spot.z - z, watch);
      show(id, look, x, y, z, yawTo(0, 0, Math.cos(deg), Math.sin(deg)), 'stop');
      return;
    }
    if (tau < out) {
      inWorld(car, inside.x, DECK, inside.z, spot);
      const k = smooth((tau - boards) / steps);
      if (k < 1) {
        moves.walk(pose, k * 3 + i, late ? DASH : STROLL, look.tall);
        show(id, look, x + (spot.x - x) * k, y + (spot.y - y) * smooth(k * 1.5 - 0.35) + Math.sin(k * Math.PI) * (late ? 0.32 : 0.08), z + (spot.z - z) * k, yawTo(x, z, spot.x, spot.z), late ? 'hurry' : 'stop', { mute: true });
        return;
      }
      if (!stage.sees(spot.x, spot.y, spot.z)) return;
      moves.stand(pose, tau * 0.8 + i * 5);
      pose.armL = 2.5; pose.elbowL = 0.45; pose.outL = 0.05;                                // a strap to hold on to
      if (late) { const puffs = during(tau, -1, 5); pose.lean += puffs * 0.3; pose.armR += puffs * 0.35; pose.nod += puffs * (0.2 + Math.sin(tau * 7) * 0.08); }
      show(id, look, spot.x, spot.y, spot.z, car.yaw + (i === 0 ? 0.5 : i === 1 ? -1.4 : 1.5), 'tram', { seated: true });
      return;
    }
    const to = TRAM[next].deg * Math.PI / 180, tx = glass.x + Math.cos(to) * 46.4, tz = glass.z + Math.sin(to) * 46.4, off = tau - out;
    if (off < 1.6) {
      inWorld(car, inside.x, DECK, inside.z, spot);
      const k = off / 1.6;
      moves.walk(pose, k * 4, STROLL, look.tall);
      show(id, look, spot.x + (tx - spot.x) * k, spot.y + (y - spot.y) * smooth(k * 2), spot.z + (tz - spot.z) * k, yawTo(spot.x, spot.z, tx, tz), 'walks', { mute: true });
    } else come(id, look, next1, tx, y, tz, (off - 1.6) * STROLL, STROLL, true);
  }

  return {
    /** The world is left: another city may have its corners elsewhere. */
    clear() { marks.clear(); crews.clear(); band = null; looked = 0; },
    show(ms, level) {
      const t = ms / 1000;
      board(t);
      queue(t);
      listeners(t, level === 0);
      ladder(t);
      if (level > 0) boarding(t, ms);
    },
  };
}
