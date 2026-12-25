// The people next door: some at the machines of The Tuppenny, some at the edge of the yard of The Chutes, some at the rail of The Breakers. Where each of them wants to be follows from
// the clock and from how many real players are there, so every screen comes to the same; the way there is walked by each browser. They hold nothing: whoever comes up to a machine has it
// at once, and the one who stood there steps aside and looks on. The more players come, the more of them go home. The server knows nothing about any of this.
// The places belong to other modules (arcade/server/hall/world.js, race/shared/site.js, arena/shared/plan.js); test/nextdoor.test.js goes and looks whether they are still free.
import { THING } from './bodies.js';
import * as moves from './moves.js';
import { along, measured, yawTo } from './stage.js';

const { during, smooth } = moves;
const STROLL = 1.35, HASTE = 1.9;             // m/s: to the next machine, and out of the way or home
const TAKES = 2.3, GIVES = 3.4, AFTER = 3;    // metres from a machine within which somebody wants it, beyond which they no longer do, and seconds until it is free again
const CALM_MS = 2500, GAP_MS = 3000;          // so long another number of players has to last before anybody goes or comes; after a longer gap (a page out of sight) all stand where they belong
const ROUND = 27, CHEER = 1.9, AGAIN = 6;     // seconds: one game with all its luck, both arms in the air, and until the next time
const TICKS = 150;                            // ms between two looks for what is worth looking at

/** A place as { key, x, y, z, yaw }. */
const spot = (key, x, y, z, yaw) => ({ key, x, y, z, yaw });
const NORTH = 0;
/** Everybody has a lane of their own, by the number in their id, so that two who leave together do not walk in one another: metres to the side. */
const lane = m => Number(m.id?.at(-1) ?? 0) * 0.25;

/**
 * The hall. mark: name -> { x, y, z, yaw }, all: type -> props. Answers { crew, home(m), way(from, to), machines } or null while the machines are not there yet.
 * Somebody of the crew: { id, place (looks.js), limit: with so many real players they are gone, role, part (words.js), and spot or machines; waited: on the other side of
 * the machine stands somebody already, so they go behind them }.
 */
export function hall(mark, all) {
  const props = [...all('arcade:cabinet'), ...all('arcade:double')], seat = all('arcade:settee').sort((a, b) => b.z - a.z)[0], machines = [];
  for (let i = 0; i < 16; i++) {
    const m = mark(`arcade-cabinet#${i}`), prop = m && props.find(p => Math.hypot(p.x - m.x, p.z - m.z) < 0.5);
    if (!prop) return null;
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw), X = (x, z) => m.x + x * c + z * s, Z = (x, z) => m.z - x * s + z * c, put = (key, x, z, yaw = m.yaw) => spot(`${key}${i}`, X(x, z), m.y, Z(x, z), yaw);
    machines.push({ id: prop.id, until: 0, held: false, cos: c, sin: s, stand: put('stand', 0, 0.93), aside: put('aside', -0.98, 1.4, m.yaw - 0.45), other: put('aside-other', 1.05, 1.25, m.yaw + 0.5), behind: put('aside-behind', 1.25, 2.15, m.yaw + 0.5), free: null, over: put('over', 0.6, 1.72, m.yaw + 0.25), left: put('over-left', -1.75, 1.95, m.yaw - 0.6), right: put('over-right', 1.6, 2.1, m.yaw + 0.55), next: put('next', 1.02, 0.86, m.yaw + 0.9), coin: [X(-0.3, 0.29), m.y + 1.055, Z(-0.3, 0.29), m.yaw + Math.PI] });
  }
  if (!seat) return null;
  // The two who are seen from the door take turns at the first machines on both sides, so the hall never looks closed.
  const west = i => machines[i * 2], east = i => machines[i * 2 + 1], one = { machines: [west(0), west(0), west(1)], long: 110, off: 40 }, two = { machines: [east(0), east(0), east(2)], long: 130, off: 90 };       // the second in the east is as wide as two: whoever stands behind it is hardly seen
  const aisle = (p, k) => (p.x < 48 ? 44.6 + k : 51.4 - k), y = machines[0].stand.y;
  return {
    machines,
    crew: [
      { id: 'hall.0', place: 1, limit: 9, role: 'play', part: 'hall-play', ...one },
      { id: 'hall.1', place: 2, limit: 7, role: 'sit', part: 'hall-bench', spot: spot('bench', seat.x, seat.y, seat.z + 0.82, Math.PI) },
      { id: 'hall.2', place: 3, limit: 5, waited: true, role: 'play', part: 'hall-play', ...two },
      { id: 'hall.3', place: 0, limit: 4, role: 'next', part: 'hall-wait', ...two, off: two.off - 1.5 },
      { id: 'hall.4', place: 2, limit: 3, role: 'over', part: 'hall-watch', only: 'child', ...one, off: one.off - 1 },
      { id: 'hall.5', place: 1, limit: 2, role: 'play', part: 'hall-play', machines: [west(4), west(6)], long: 170, off: 10 },
    ],
    home: m => (m.home ??= spot('home', m.id === 'hall.0' || m.id > 'hall.3' ? 46.9 : 49.1, y, 66.2, Math.PI)),
    /** Along the carpet, never through a machine or the round seat. */
    way(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) < 2.8 ? [[a.x, a.y, a.z], [b.x, b.y, b.z]] : [[a.x, a.y, a.z], [aisle(a, lane(a)), y, Math.min(a.z, 58)], [aisle(b, lane(a)), y, Math.min(b.z, 58)], [b.x, b.y, b.z]]; },
  };
}

/** The yard of The Chutes: two at the kerb a few steps from where people arrive, two at the barrier before the finish. They go home through the door of the tea shop. */
export function chutes() {
  const y = 12, shop = [203.7, y, 410];
  return {
    crew: [
      { id: 'chutes.0', place: 0, limit: 9, role: 'follow', part: 'chutes-kerb', spot: spot('kerb0', 247.7, y, 425.7, NORTH), turn: 0 },
      { id: 'chutes.1', place: 3, limit: 9, role: 'follow', part: 'chutes-kerb', spot: spot('kerb1', 248.9, y, 425.5, NORTH), turn: 1 },
      { id: 'chutes.2', place: 1, limit: 6, role: 'follow', part: 'chutes-rail', leans: true, spot: spot('rail0', 252.7, y, 373.5, NORTH), turn: 0 },
      { id: 'chutes.3', place: 2, limit: 6, role: 'follow', part: 'chutes-rail', leans: true, spot: spot('rail1', 253.9, y, 373.5, NORTH), turn: 1 },
    ],
    home: m => (m.home ??= spot('home', ...shop, Math.PI / 2)),
    way(a, b) { return a.z < 400 && b.z > 400 || b.z < 400 && a.z > 400 ? (p => (a.z < 400 ? p : p.reverse()))([[a.z < 400 ? a.x : b.x, y, 373.5], [244, y, 380 + lane(a) * 3], [226 + lane(a) * 3, y, 408], shop]) : [[a.x, a.y, a.z], [b.x, b.y, b.z]]; },
  };
}

/** The breaker yard: two at the rail of the Pit beside the lift, who look down, and one on the terrace where people arrive, clear of the wrecks. They go home through the door to the city. */
export function breakers() {
  const g = 32, t = 35, door = [78.8, t, 146], stairs = [[78, g, 124.6], [78, t, 132.4]];
  return {
    crew: [
      { id: 'pit.0', place: 3, limit: 9, role: 'edge', part: 'pit-edge', spot: spot('edge0', 75.1, g, 101.45, NORTH), turn: 0 },
      { id: 'pit.1', place: 1, limit: 9, role: 'edge', part: 'pit-edge', spot: spot('edge1', 76.4, g, 101.45, NORTH), turn: 1 },
      { id: 'pit.2', place: 1, limit: 6, role: 'edge', part: 'pit-terrace', spot: spot('terrace', 86.8, t, 136.1, 0.5), turn: -1 },
    ],
    home: m => (m.home ??= spot('home', ...door, Math.PI)),
    way(a, b) {
      const up = [[a.x, a.y, a.z]], on = stairs.map(([x, y, z]) => [x + lane(a) * 3, y, z]);
      if (Math.abs(a.y - b.y) > 1) up.push(...(a.y < b.y ? on : on.reverse())); else if (a.y > g + 1) up.push([86.4, t, 138]);
      return [...up, [b.x, b.y, b.z]];
    },
  };
}
const HOUSES = { tuppenny: hall, chutes, breakers };

/** Who of the crew is there with so many real players. */
export const staying = (crew, players) => crew.filter(m => players < m.limit);
/** At which machine somebody plays, t seconds. */
export const machineOf = (m, t) => m.machines[Math.floor((t + m.off) / m.long) % m.machines.length];

export function createNextDoor(scene) {
  const { folk, app, stage, walkers, chance } = scene, { pose } = stage, at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
  const opts = { there: 1, dx: 0, dz: 0, part: '', seat: false, tip: 0, bank: 0, mute: false }, luck = { u: 0, joy: 0, over: 0, won: false };
  let house = null, players = 0, other = 0, since = 0, last = 0, looked = 0, watched = null, foes = 0, fell = -99;

  /** Who is where, as soon as the world and its things are there. */
  function enter() {
    const world = app.store.get('world'), make = world?.system && !app.travel.busy ? HOUSES[world.slug] : null, made = make?.(folk.mark, type => app.props.all(type)) ?? null;
    if (!made) return;
    house = { ...made, slug: world.slug, crew: made.crew.map(m => ({ ...m, look: stage.look(m.id, m.only ?? null, null, m.place), own: chance(m.id, 'own'), key: '', x: 0, y: 0, z: 0, way: null, s: 0, from: '', gone: false, cheer: -99, gaze: 0, dip: 0 })) };
    players = other = app.players.all().length;
  }

  // ── room for real players ───────────────────────────────────────────────
  function count(ms) {
    const n = app.players.all().length;
    if (n !== other) { other = n; since = ms; } else if (n !== players && ms - since > CALM_MS) players = n;
  }
  const played = machine => Boolean(app.store.get('state')?.[`arcade.cab.${machine.id}`]);
  /** Somebody plays there, waits there or walks up to it: then it is theirs, and for a moment afterwards. */
  function wanted(machine, t) {
    let near = played(machine);
    for (let i = 0; i < walkers.length && !near; i++) {
      const w = walkers[i], dx = w.x - machine.stand.x, dz = w.z - machine.stand.z;
      near = Math.abs(w.y - machine.stand.y) < 2 && Math.hypot(dx, dz) < (machine.held ? GIVES : TAKES);
      if (near && t >= machine.until) machine.free = dx * machine.cos - dz * machine.sin < 0 ? machine.other : machine.aside;      // to the side they do not come from
    }
    if (near) machine.until = t + AFTER;
    machine.held = near;
    return t < machine.until;
  }
  function goalOf(m, t) {
    if (players >= m.limit) return house.home(m);
    if (!m.machines) return m.spot;
    const machine = machineOf(m, t), taken = m.role === 'play' ? wanted(machine, t) : t < machine.until, other = machine.free === machine.other;
    if (m.role === 'next') return machine.next;
    if (m.role === 'over') return !taken || !machine.free ? machine.over : other ? machine.right : machine.left;
    return !taken ? machine.stand : m.waited && other ? machine.behind : machine.free ?? machine.aside;
  }

  // ── what they do ────────────────────────────────────────────────────────
  /** The luck of a game at t seconds, the same for the one who plays and for whoever looks on. */
  function luckOf(own, t) {
    const all = t + own * 500, n = Math.floor(all / ROUND), u = all - n * ROUND, lucky = 5 + chance(n, own, 'joy') * 8;
    luck.u = u - lucky; luck.joy = during(u, lucky, lucky + 0.95, 0.12); luck.over = during(u, 20.5, 24.6, 0.3); luck.won = chance(n, own, 'won') < 0.4;
    return luck;
  }
  const hop = (u, long, high) => (folk.calm() ? 0 : Math.abs(Math.sin(u * Math.PI / long)) * high);
  const ACTS = {
    play(m, spot, t) {
      if (spot.key.startsWith('aside')) { moves.stand(pose, t + m.own * 40); moves.fold(pose); pose.nod = 0.14; pose.head = 0; return 0; }
      const { u, joy, over, won } = luckOf(m.own, t);
      moves.gamble(pose, t + m.own * 60);
      opts.bank = Math.sin(t * 0.8 + m.own * 9) * 0.045 * (1 - over);
      if (over && won) { moves.hurray(pose, t, over); return hop(t, 0.42, 0.12) * over; }
      if (over) { pose.armL *= 1 - over * 0.8; pose.armR *= 1 - over * 0.8; pose.elbowL *= 1 - over * 0.7; pose.elbowR *= 1 - over * 0.7; pose.nod += over * 0.35; pose.lean -= over * 0.06; return 0; }
      pose.armR += joy * 0.7; pose.elbowR += joy * 0.6; pose.nod -= joy * 0.25;                       // a fist, and both feet off the floor
      return hop(u, 0.48, 0.13) * joy;
    },
    over(m, spot, t) {
      const player = house.crew[0], { joy, over, won } = luckOf(player.own, t);
      moves.stand(pose, t + m.own * 40);
      pose.head = 0; pose.lean = 0.16 + Math.sin(t * 0.5) * 0.04; pose.nod = -0.12; pose.armR = pose.armL = 0.25; pose.elbowR = pose.elbowL = 1.25; pose.outR = pose.outL = -0.35;      // small, and on their toes to see more
      if (player.key.startsWith('stand')) moves.clap(pose, t, Math.max(joy, won ? over : 0));
      return 0;
    },
    next(m, spot, t) {
      moves.stand(pose, t + m.own * 40);
      const glance = during(t % 13, 8, 10.5);
      moves.fold(pose);
      pose.head = 0.15 - glance * 0.9; pose.nod = 0.12; pose.kneeL = Math.max(0, Math.sin(t * 5)) * 0.2 * during(t % 9, 1, 5); pose.hipL = pose.kneeL * 0.5;       // a foot that would like to be next
      return 0;
    },
    sit(m, spot, t) {
      moves.sit(pose, t + m.own * 40, 0.5);
      const claps = during(t % 41, 30, 33);
      pose.head = Math.sin(t * 0.23) * 0.8; pose.nod = 0.05; opts.seat = true;
      moves.clap(pose, t, claps * 0.8);
      return 0;
    },
    follow(m, spot, t) {
      if (m.leans) moves.lean(pose, t + m.own * 30); else moves.stand(pose, t + m.own * 30);
      if (!watched) { talk(m, t); return cheer(m, t); }
      moves.lookAt(pose, spot.yaw, watched.x - spot.x, watched.z - spot.z, 1);
      pose.nod = Math.max(-0.45, Math.min(0.3, (spot.y + 1.5 - watched.y) / 30));
      if (Math.min(Math.hypot(watched.x - 256, watched.z - 356), Math.hypot(watched.x - spot.x, watched.z - spot.z) * 2) < 24 && t - m.cheer > AGAIN) m.cheer = t + m.own * 0.6;
      return cheer(m, t);
    },
    edge(m, spot, t) {
      moves.lean(pose, t + m.own * 30);
      if (m.turn < 0) { const shows = during(t % 23, 4, 9); moves.point(pose, shows, 0.05, 0.3); return 0; }
      if (fell > m.cheer && t - m.cheer > AGAIN) m.cheer = fell + m.own * 0.6;
      if (watched) { moves.lookAt(pose, spot.yaw, watched.x - spot.x, watched.z - spot.z, 1); pose.nod = 0.42; pose.lean += 0.06; } else { talk(m, t); pose.nod += 0.24; }
      return cheer(m, t);
    },
  };
  /** Two beside each other: one tells, the other listens, and then the other way round. */
  function talk(m, t) {
    const w = Math.sin(t / 3.3 + (house.slug === 'chutes' ? 0 : 2)), mine = m.turn ? w < -0.15 : w > 0.15, k = Math.min(1, Math.abs(w) * 1.4);
    pose.head += ((m.turn ? 1 : -1) * (mine ? 0.8 : 0.5) - pose.head) * k;
    if (mine) { pose.armR += Math.max(0, Math.sin(t * 1.9)) * 0.5; pose.elbowR += 0.35 + Math.sin(t * 3.8) * 0.2; }
  }
  function cheer(m, t) {
    const u = t - m.cheer;
    if (u < 0 || u > CHEER) return 0;
    const k = during(u, 0, CHEER, 0.25);
    moves.hurray(pose, t + m.own * 5, k);
    return hop(u, 0.4 + m.own * 0.12, 0.09 + m.own * 0.06) * k;
  }

  /** A head takes its time from one cart to the next one, everybody's a little differently. */
  function gaze(m, dt) {
    const k = 1 - Math.exp(-dt * (4 + m.own * 4));
    m.gaze += (pose.head - m.gaze) * k; m.dip += (pose.nod - m.dip) * k;
    pose.head = m.gaze; pose.nod = m.dip;
  }

  /** The cart that drives fastest near the finish, or what moves down in the Pit. Looked for a few times a second. */
  function watch(t) {
    watched = null;
    if (house.slug === 'chutes') {
      let best = 0;
      for (const e of app.ents.all('race:cart')) { const v = Math.hypot(e.vx, e.vz), worth = v / (40 + Math.hypot(e.x - 256, e.z - 370)); if (v > 4 && worth > best) { best = worth; watched = e; } }
    } else if (house.slug === 'breakers') {
      const down = app.ents.all('arena:foe');
      let near = Infinity;
      for (const e of down) { const d = Math.hypot(e.x - 76, e.z - 101); if (e.y < 31 && d < near) { near = d; watched = e; } }
      watched ??= app.players.all().find(p => p.y < 30 && p.y > 0) ?? null;
      if (down.length < foes && app.players.all().some(p => p.y < 30 && p.y > 0 && p.mode !== 'down')) fell = t;        // when everybody has been carried out the machines go as well: nobody cheers at that
      foes = down.length;
    }
  }

  // ── from place to place ─────────────────────────────────────────────────
  function step(m, t, dt) {
    const goal = goalOf(m, t), home = goal.key === 'home';
    if (!m.key) { m.gaze = m.dip = 0; m.x = goal.x; m.y = goal.y; m.z = goal.z; m.way = null; m.gone = home; } else if (m.key !== goal.key) { m.way = measured(house.way(m, goal)); m.s = 0; m.from = m.gone ? 'home' : ''; m.gone = false; }
    m.key = goal.key;
    opts.there = 1; opts.dx = opts.dz = opts.bank = 0; opts.seat = false; opts.part = m.part;
    if (m.gone) return;
    if (m.way) {
      const { way } = m, v = home || goal.key.startsWith('aside') ? HASTE : STROLL;
      m.s += v * dt;
      if (m.s < way.len) {
        along(way, m.s, at);
        m.x = at.x; m.y = at.y; m.z = at.z;
        if (!stage.sees(m.x, m.y, m.z)) return;
        moves.walk(pose, m.s, v, m.look.tall);
        m.gaze = m.dip = 0;
        opts.dx = at.dx; opts.dz = at.dz; opts.there = Math.min(1, home ? (way.len - m.s) / 1.2 : 1, m.from ? m.s / 1.2 : 1);
        stage.show(m.id, m.look, m.x, m.y, m.z, yawTo(0, 0, at.dx, at.dz), opts);
        return;
      }
      m.way = null; m.x = goal.x; m.y = goal.y; m.z = goal.z;
      if (home) { m.gone = true; return; }
    }
    if (!stage.sees(m.x, m.y, m.z)) return;
    const up = ACTS[m.role](m, goal, t);
    if (m.turn !== undefined) gaze(m, dt);
    stage.show(m.id, m.look, m.x, m.y + up, m.z, goal.yaw, opts);
    if (m.role === 'next' && !played(machineOf(m, t))) stage.bodies.thing(THING.coin, ...machineOf(m, t).coin, '#ffffff', 1, 1, 0.3);
  }

  return {
    /** Everybody next door, for the server time ms; dt: seconds since the last picture. */
    show(ms, dt, level) {
      if (!house) enter();
      if (!house) return;
      const t = ms / 1000;
      if (ms - last > GAP_MS || ms < last) { for (const m of house.crew) m.key = ''; players = other = app.players.all().length; }
      last = ms;
      count(ms);
      if (ms - looked > TICKS || ms < looked) { looked = ms; watch(t); }
      for (const m of house.crew) if (level > 0 || m.limit > 3) step(m, t, dt);
    },
    clear() { house = watched = null; players = other = foes = 0; last = 0; fell = -99; },
    /** For tests: who is there, and where: [{ id, x, y, z, key, walks }]. */
    crew: () => (house?.crew ?? []).filter(m => m.key && !m.gone).map(m => ({ id: m.id, x: m.x, y: m.y, z: m.z, key: m.key, walks: Boolean(m.way) })),
  };
}
