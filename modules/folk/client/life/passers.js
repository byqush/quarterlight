// Passers-by: people of the city without a name, on their way from door to door. No plate, so nobody takes them for a player, and no grey, so nobody takes them
// for a Collector. Where they walk follows from the clock of the server; how they look and make room is in terrace/. In a world of one's own a brass plate makes a
// street. The scenes in which people stay somewhere are terrace/plays.js and terrace/town.js, those in the hall and the yards next door terrace/nextdoor.js, what a
// stranger says is terrace/words.js.
import { PROP } from '../../shared/ids.js';
import { VISITS, WAYS } from '../../shared/defs/life.js';
import { THING } from '../terrace/bodies.js';
import { ACCENTS } from '../terrace/looks.js';
import * as moves from '../terrace/moves.js';
import { createNextDoor } from '../terrace/nextdoor.js';
import { createPlays } from '../terrace/plays.js';
import { along, createStage, measured, yawTo } from '../terrace/stage.js';
import { createTown } from '../terrace/town.js';
import { createWords } from '../terrace/words.js';

const SEEN = 95;                              // metres from the camera
const EACH_WAY = 3;                           // parties on every way; drawn are the nearest
const CROWD = [5, 9, 15, 20];                 // parties in the streets, by quality
const CALM = 0.6;                             // the share of them for whoever wants less movement
const COMPANY = 60, FOR_EACH = 0.7;           // metres within which other players count, and how many parties fewer there are for each of them
const REST = 3500;                            // ms behind a door
const INSIDE = 1.25;                          // metres they go on behind the leaf of a door, where the wall hides them
const HAND = [0.27, 0.99, -0.31];             // where a hand holds the stick of an umbrella

/** Who is on the way: a party of one or two, drawn from a number. */
export function partyOf(chance, id, turn) {
  const k = chance(id, turn, 'party'), pace = 1.05 + chance(id, turn, 'pace') * 0.4;
  if (k < 0.2) return { kind: 'pair', size: 2, pace: 1.0 + chance(id, turn, 'pace') * 0.2 };
  if (k < 0.29) return { kind: 'family', size: 2, pace: 1.0 };
  if (k < 0.4) return { kind: 'hurry', size: 1, pace: 2.7 };
  if (k < 0.49) return { kind: 'cart', size: 1, pace: 0.85 };
  if (k < 0.58) return { kind: 'umbrella', size: 1, pace };
  return { kind: 'one', size: 1, pace };
}

export function createPassers(life) {
  const { folk, app, homes, ground, chance, every, walkers, far, level, now } = life, stage = createStage(life), scene = { ...life, stage, visits: null };
  const plays = createPlays(scene), town = createTown(scene), nextDoor = createNextDoor(scene), words = createWords(scene);
  let source = null, visits = null, city = [], people = [], turn = 0;

  const party = (id, way, i, n) => ({ id: `${id}.${i}`, way, offset: i / n + chance(i, id) * 0.25, side: (chance(id, i, 3) - 0.5) * 1.1, pace: 1.05 + chance(id, i) * 0.35, d: 0, at: { x: 0, y: 0, z: 0, here: 0 } });

  // ── streets that builders put down ──────────────────────────────────────
  const plates = homes(PROP.passers, prop => ({ id: prop.id, x: prop.x, y: prop.y, z: prop.z, yaw: prop.yaw, count: prop.data.count, length: prop.data.length, people: null, seen: 0 }));
  /** Out from the plate, along the ground, until it ends or a wall stands there. */
  function pave(s) {
    const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw), p = [[s.x, s.y, s.z]];
    let h = ground(s.x, s.y, s.z);
    if (h !== h) h = s.y;
    p[0][1] = h;
    for (let d = 1; d <= s.length; d++) {
      const x = s.x + dx * d, z = s.z + dz * d, next = ground(x, h, z);
      if (!(Math.abs(next - h) <= 1.05) || app.physics.ray([x - dx, Math.max(h, next) + 1.2, z - dz], [dx, 0, dz], 1, { props: false })) break;
      p.push([x, h = next, z]);
    }
    const key = JSON.stringify(p);
    if (key === s.key) return;
    s.key = key;
    const way = measured(p);
    s.people = p.length < 5 ? [] : Array.from({ length: s.count }, (_, i) => ({ ...party(s.id, way, i, s.count), alone: true }));
  }

  /** A way whose two ends lie behind the doors. */
  function indoors(p) {
    const on = (a, b) => { const d = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1; return [a[0] + (a[0] - b[0]) / d * INSIDE, a[1], a[2] + (a[2] - b[2]) / d * INSIDE]; };
    const doors = source?.doors ?? [], through = (end, next) => {
      const door = doors.find(d => Math.hypot(d[0] - end[0], d[2] - end[2]) < 1.7);
      return door ? [door[0] - Math.sin(door[3]) * INSIDE, end[1], door[2] - Math.cos(door[3]) * INSIDE] : on(end, next);
    };
    return [through(p[0], p[1]), ...p, through(p.at(-1), p.at(-2))];
  }

  const gather = every(900, () => {
    turn++;
    const state = folk.inCity() ? app.store.get('state') : null, ways = state?.[WAYS] ?? null;
    if (ways !== source) {
      source = ways;
      const paths = (ways?.ways ?? []).map(w => measured(indoors(w.p)));
      city = [];
      for (let i = 0; i < EACH_WAY; i++) paths.forEach((w, j) => city.push(party(`way${j}`, w, i, EACH_WAY)));
    }
    if ((state?.[VISITS] ?? null) !== visits) { visits = state?.[VISITS] ?? null; scene.visits = Object.fromEntries(Object.entries(visits ?? {}).map(([name, p]) => [name, measured(indoors(p).slice(0, -1))])); }
    let company = 0;
    for (const w of walkers) if (!w.me && far(w.x, w.y, w.z) < COMPANY) company++;
    const share = folk.calm() ? CALM : 1;
    // Everybody walks by the clock, drawn or not, so each screen may show the ones that are nearest to it.
    for (const p of city) p.d = Math.min(...p.way.p.map(q => far(q[0], q[1], q[2])));
    city.sort((a, b) => a.d - b.d);
    const next = city.slice(0, Math.max(3, Math.round(CROWD[level()] * share - company * FOR_EACH)));
    for (const { own: s } of plates().values()) {
      if (far(s.x, s.y, s.z) > SEEN + s.length) continue;
      if (!s.people || turn - s.seen >= 5) { s.seen = turn; pave(s); }                 // somebody may have built something in the way
      next.push(...s.people.slice(0, level() === 0 ? 1 : Math.max(1, Math.round(s.count * share))));
    }
    people = next.slice(0, 40);
  });

  // ── one party ───────────────────────────────────────────────────────────
  const at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }, plain = { kind: 'one', size: 1, pace: 1.2 }, opts = { there: 1, dx: 0, dz: 0, part: 'walks' };
  /** Who is on this way in turn number no, with their looks: drawn when they set out. */
  function partyIn(p, no) {
    if (p.no !== no) {
      p.no = no;
      p.who = p.alone ? plain : partyOf(chance, p.id, no);
      p.looks = Array.from({ length: p.who.size }, (_, i) => stage.look(`${p.id}.${no}.${i}`, p.who.kind === 'family' && i ? 'child' : null, i ? `${p.id}.${no}.0` : null));
    }
    return p.who;
  }
  /** Out of one door, along, in at the other, and after a while somebody else comes back. */
  function walk(p, t) {
    const longest = p.way.len / 0.85 * 1000 + REST, k = t / longest + p.offset, no = Math.floor(k), who = partyIn(p, no), back = no % 2 !== 0;
    const s = (k - no) * longest / 1000 * (p.alone ? p.pace : who.pace), { len } = p.way, { pose } = stage;
    p.at.here = 0;
    if (s >= len) return;
    along(p.way, back ? len - s : s, at);
    const dx = back ? -at.dx : at.dx, dz = back ? -at.dz : at.dz, edge = Math.min(s, len - s), open = Math.min(1, Math.max(0, edge - INSIDE) / 3), there = Math.min(1, edge / 0.45);
    p.at.x = at.x; p.at.y = at.y; p.at.z = at.z; p.at.here = there;
    if (!stage.sees(at.x, at.y, at.z)) return;
    const talk = who.size > 1 ? Math.sin(t / 2100 + p.offset * 9) : 0;
    for (let i = 0; i < who.size; i++) {
      const look = p.looks[i], side = (p.side + (who.size > 1 ? (i ? 0.42 : -0.42) : 0)) * open;
      const x = at.x - dz * side, z = at.z + dx * side, yaw = yawTo(0, 0, dx, dz);
      moves.walk(pose, s + i * 0.37, who.pace, look.tall);
      if (who.size > 1) { const mine = i ? talk < 0 : talk > 0; pose.head = (i ? 1 : -1) * (mine ? 0.75 : 0.35) * Math.min(1, Math.abs(talk) * 2) * open; if (mine) { pose.armL += 0.5 * Math.abs(Math.sin(t / 330)); pose.elbowL += 0.7; } }
      if (who.kind === 'cart') moves.push(pose);
      if (who.kind === 'umbrella') moves.shelter(pose);
      opts.there = there; opts.dx = dx; opts.dz = dz; opts.part = who.kind === 'cart' ? 'cart' : who.kind === 'hurry' ? 'hurry' : 'walks';
      const him = stage.show(`${p.id}.${i}`, look, x, at.y, z, yaw, opts);
      if (!him || i) continue;
      const c = Math.cos(him.yaw), n = Math.sin(him.yaw);
      if (who.kind === 'cart') stage.bodies.thing(THING.cart, him.x - n * 1.32, him.y, him.z - c * 1.32, him.yaw, ACCENTS[Math.floor(chance(p.id, no, 'cart') * 4)], there);
      if (who.kind === 'umbrella') stage.bodies.thing(THING.umbrella, him.x + (HAND[0] * c + HAND[2] * n) * look.wide, him.y + HAND[1] * look.tall, him.z + (-HAND[0] * n + HAND[2] * c) * look.wide, him.yaw, look.accent, there, 1, -0.1);
    }
  }

  app.props.model(PROP.passers, { build: kit => plate(kit) });
  app.engine._later?.(stage.bodies.warm());

  return {
    update(dt) {
      gather(dt);
      const t = now();
      stage.begin(dt, t);
      if (folk.inCity()) { plays.show(t, level()); town.show(t, level()); } else nextDoor.show(t, dt, level());
      for (const p of people) if (far(p.way.p[0][0], p.way.p[0][1], p.way.p[0][2]) < SEEN + p.way.len) walk(p, t);      // far away nobody sees who walks there: only the clock goes on
      words.update(dt);
      stage.end();
    },
    leave() { source = visits = null; scene.visits = null; city = []; people = []; stage.clear(); town.clear(); nextDoor.clear(); words.clear(); },
    count: () => stage.bodies.count(),
    where: () => ({ passers: people.map(p => ({ x: p.at.x, y: p.at.y, z: p.at.z, here: p.at.here, mood: 'walks' })), nextDoor: nextDoor.crew(), drawn: stage.drawn() }),
    stage, words, nextDoor,
  };
}

/** What a builder sees: a brass plate in the ground with two soles that point the way. The front looks along +Z. */
function plate(kit) {
  const brass = kit.mat({ color: '#c99a45', rough: 0.35, metal: 0.8 }), dark = kit.mat({ color: '#2a2536', rough: 0.7 });
  const sole = (x, z) => [kit.cyl(0.055, 0.055, 0.01, dark, [x, 0.031, z + 0.07]), kit.cyl(0.04, 0.04, 0.01, dark, [x, 0.031, z - 0.075])];
  return kit.group(kit.cyl(0.36, 0.38, 0.028, brass, [0, 0.014, 0]), ...sole(-0.1, -0.08), ...sole(0.1, 0.1));
}
