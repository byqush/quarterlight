// Passers-by: dark coats on far pavements, one drawing for all of them. No names, no faces, no words, and gone behind a door before one could mistake
// them for a player. In the city they walk from door to door along the ways the server has found; a brass plate makes a street of its own. Owner: W19.4.
import { PROP } from '../../shared/ids.js';
import { WAYS } from '../../shared/defs/life.js';

const TAU = Math.PI * 2;
const MOST = 32, SEEN = 95;                   // in the picture, and metres from the camera
const EACH_WAY = 3;                           // that many on every way; drawn are the nearest
const CROWD = [0, 10, 18, 24], CALM = 0.5;     // in a city, by quality
const SHY = 9, GONE = 3.4, BACK = 15;         // metres: from here on they look for a door, from here on nobody is there any more, and how far one must be before they return
const NEAR_PLATE = [5.5, 7];                    // the same two for the street of a builder: whoever has just put it down wants to see somebody
const TO_DOOR = 15;                           // metres to a door they still make for
const HURRY = 1.7, THIN_S = 0.7;              // how much faster they go then, and seconds in which one of them fades
const REST = 3500;                            // ms behind a door
const COATS = ['#4a4260', '#5a4560', '#40505f', '#66484f', '#465a57', '#6e5548', '#504b6b'];

// aPose: x phase of the steps, y how long they are, z which things this one has: 1 hat, 2 bag, 4 long coat.   Parts: 0 body, 1 2 legs, 3 4 arms, 5 brim, 6 bag, 7 skirt of the coat
const MOVE = /* glsl */`
  float step1 = sin(aPose.x) * aPose.y, has = aPose.z;
  float hat = mod(has, 2.0), bag = mod(floor(has / 2.0), 2.0), wide = floor(has / 4.0);
  if (part > 0.5 && part < 2.5) {
    float s = part < 1.5 ? step1 : -step1;
    transformed.yz = turned(transformed.yz - vec2(0.86, 0.0), s * 0.62) + vec2(0.86, 0.0);
    objectNormal.yz = turned(objectNormal.yz, s * 0.62);
  } else if (part > 2.5 && part < 4.5 || part > 5.5 && part < 6.5) {
    float s = part < 3.5 ? -step1 : step1;
    if (part > 5.5) s *= 0.55;
    transformed.yz = turned(transformed.yz - vec2(1.36, 0.0), s * 0.5) + vec2(1.36, 0.0);
    if (part > 5.5) transformed *= bag;
  } else if (part > 4.5 && part < 5.5) transformed = mix(vec3(0.0, 1.6, 0.0), transformed, hat);
  else if (part > 6.5) { transformed.xz *= 0.82 + wide * 0.26; transformed.y = mix(max(transformed.y, 0.62), transformed.y, wide); transformed.z += step1 * 0.05 * (0.9 - transformed.y); }
  transformed.y += abs(cos(aPose.x)) * 0.03 * aPose.y;
  transformed.x += cos(aPose.x) * 0.018 * aPose.y;`;

function figure(THREE) {
  const coat = '#ffffff', dark = '#8b8594', deep = '#6a6476';
  const limb = (r0, r1, l, at, color, part, rot) => ({ g: new THREE.CylinderGeometry(r0, r1, l, 6), at, color, part, rot });
  return [
    limb(0.075, 0.058, 0.84, [0.085, 0.45, 0], deep, 1), limb(0.075, 0.058, 0.84, [-0.085, 0.45, 0], deep, 2),
    ...[[0.085, 1], [-0.085, 2]].map(([x, part]) => ({ g: new THREE.BoxGeometry(0.095, 0.07, 0.24), at: [x, 0.036, -0.045], color: deep, part })),
    { g: new THREE.CylinderGeometry(0.17, 0.2, 0.62, 9), at: [0, 1.16, 0], size: [1.12, 1, 0.78], color: coat },
    { g: new THREE.SphereGeometry(0.185, 9, 5, 0, TAU, 0, Math.PI / 2), at: [0, 1.44, 0], size: [1.14, 0.55, 0.78], color: coat },
    { g: new THREE.CylinderGeometry(0.19, 0.27, 0.5, 9), at: [0, 0.66, 0], size: [1.08, 1, 0.86], color: coat, part: 7 },
    { g: new THREE.CylinderGeometry(0.09, 0.13, 0.11, 8), at: [0, 1.53, 0.01], color: dark },
    { g: new THREE.SphereGeometry(0.108, 9, 7), at: [0, 1.655, -0.005], size: [0.9, 1.12, 0.98], color: dark },
    { g: new THREE.CylinderGeometry(0.105, 0.118, 0.11, 9), at: [0, 1.765, 0], color: deep, part: 5 }, { g: new THREE.CylinderGeometry(0.19, 0.195, 0.018, 11), at: [0, 1.715, -0.005], color: deep, part: 5 },
    limb(0.058, 0.045, 0.6, [0.235, 1.1, 0], coat, 3, [0, 0, 0.09]), limb(0.058, 0.045, 0.6, [-0.235, 1.1, 0], coat, 4, [0, 0, -0.09]),
    { g: new THREE.BoxGeometry(0.09, 0.2, 0.3), at: [-0.285, 0.64, 0], color: dark, part: 6 },
  ];
}

const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** A way with the running length at every point. */
function measured(p) {
  const l = [0];
  for (let i = 1; i < p.length; i++) l.push(l[i - 1] + flat(p[i - 1], p[i]));
  return { p, l, len: l.at(-1) };
}
/** Fills out with the place and the direction at s metres along a way. */
function along({ p, l, len }, s, out) {
  const at = Math.max(0, Math.min(len, s));
  let i = 1;
  while (i < p.length - 1 && l[i] < at) i++;
  const a = p[i - 1], b = p[i], d = l[i] - l[i - 1] || 1, k = (at - l[i - 1]) / d;
  out.x = a[0] + (b[0] - a[0]) * k; out.y = a[1] + (b[1] - a[1]) * k; out.z = a[2] + (b[2] - a[2]) * k;
  out.dx = (b[0] - a[0]) / d; out.dz = (b[2] - a[2]) / d;
  return out;
}

export function createPassers({ folk, app, herd, homes, ground, chance, every, walkers, far, level, now }) {
  const crowd = herd({ name: 'passers', most: MOST, parts: figure, move: MOVE, rough: 0.92 });
  let source = null, city = [], doors = [], people = [], turn = 0;

  const person = (id, way, i, n, [shy, back] = [SHY, BACK]) => ({
    id, way, shy, back, speed: 1.05 + chance(id, i) * 0.5, offset: i / n + chance(i, id) * 0.25, side: (chance(id, i, 3) - 0.5) * 1.3, coat: COATS[Math.floor(chance(id, i, 5) * COATS.length)],
    has: Math.floor(chance(id, i, 9) * 8), tall: 0.93 + chance(id, i, 13) * 0.15, x: 0, y: 0, z: 0, yaw: 0, here: 0, phase: chance(i) * TAU, mood: 'walks', door: null, fresh: true, aside: 0,
  });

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
    if (p.length < 5) { s.people = []; return; }
    const way = measured(p);
    s.people = Array.from({ length: s.count }, (_, i) => person(s.id, way, i, s.count, NEAR_PLATE));
  }

  const gather = every(900, () => {
    turn++;
    const state = folk.inCity() ? app.store.get('state')?.[WAYS] ?? null : null;
    if (state !== source) {
      source = state;
      doors = state?.doors ?? [];
      const ways = (state?.ways ?? []).map(w => measured(w.p)), each = EACH_WAY;
      city = [];
      for (let i = 0; i < each; i++) ways.forEach((w, j) => city.push(person(`way${j}`, w, i, each)));
    }
    const share = folk.calm() ? CALM : 1;
    // Everybody walks by the clock, drawn or not, so each screen may show the ones that are nearest to it.
    for (const p of city) p.d = Math.min(...p.way.p.map(q => far(q[0], q[1], q[2])));
    city.sort((a, b) => a.d - b.d);
    const drawn = Math.round(CROWD[level()] * share), next = city.slice(0, drawn);
    for (let i = drawn; i < city.length; i++) { const p = city[i]; p.fresh = true; p.here = 0; p.mood = 'walks'; }
    for (const { own: s } of plates().values()) {
      if (far(s.x, s.y, s.z) > SEEN + s.length) continue;
      if (!s.people || turn - s.seen >= 5) { s.seen = turn; pave(s); }                 // somebody may have built something in the way
      next.push(...s.people.slice(0, level() === 0 ? 0 : Math.max(1, Math.round(s.count * share))));
    }
    people = next.slice(0, 80);
  });

  // ── one of them ─────────────────────────────────────────────────────────
  const at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
  /** Where the clock wants this one: out of one door, along, in at the other, and after a while back. */
  function byClock(p, t) {
    const { len } = p.way, there = len / p.speed * 1000, round = (there + REST) * 2, k = (t + p.offset * round) % round, back = k > there + REST, ms = back ? k - there - REST : k;
    const s = Math.min(len, ms / 1000 * p.speed), edge = Math.min(s, len - s);
    along(p.way, back ? len - s : s, at);
    if (back) { at.dx = -at.dx; at.dz = -at.dz; }
    at.x += -at.dz * p.side * Math.min(1, edge / 3); at.z += at.dx * p.side * Math.min(1, edge / 3);
    return ms < there ? Math.min(1, edge / 0.9) : 0;
  }
  function nearestDoor(p) {
    let best = null, least = TO_DOOR;
    for (const d of doors) { const m = Math.hypot(d[0] - p.x, d[2] - p.z); if (m < least) { least = m; best = d; } }
    return best;
  }

  function walk(p, dt, t) {
    const wants = byClock(p, t);
    let who = null, near = Infinity;
    for (const w of walkers) { const d = Math.hypot(w.x - (p.mood === 'walks' ? at.x : p.x), w.z - (p.mood === 'walks' ? at.z : p.z), w.y - at.y); if (d < near) { near = d; who = w; } }
    const eye = far(p.x, p.y + 1, p.z);
    if (p.mood === 'gone') { if (near > p.back && far(at.x, at.y, at.z) > p.back) { p.mood = 'walks'; p.fresh = true; p.here = 0; } return; }
    let x, y, z, goal = 1, pace = 1;
    if (p.mood === 'walks') {
      ({ x, y, z } = at); goal = wants;
      if (near < p.shy && !p.fresh) { p.mood = 'leaves'; p.door = nearestDoor(p); p.sx = p.x; p.sz = p.z; }
      else if (near < p.back && p.fresh) return;                                        // nobody appears out of nothing beside somebody
    }
    if (p.mood === 'leaves') {
      pace = HURRY;
      let dx, dz;
      if (p.door) { dx = p.door[0] - p.x; dz = p.door[2] - p.z; } else { dx = p.x - who.x; dz = p.z - who.z; }
      const d = Math.hypot(dx, dz) || 1, go = Math.min(d, p.speed * HURRY * dt);
      // a step to the side for whoever is in the way
      const wx = who ? p.x - who.x : 0, wz = who ? p.z - who.z : 0, wd = Math.hypot(wx, wz) || 1, lean = wd < 6 ? (6 - wd) / 6 : 0;
      x = p.x + dx / d * go + wx / wd * lean * dt * 1.4; z = p.z + dz / d * go + wz / wd * lean * dt * 1.4; y = p.y;
      const gone = Math.hypot(x - p.sx, z - p.sz);
      goal = near < GONE + 1.2 || eye < GONE || (p.door ? d < 0.9 : gone > 2.2) ? 0 : 1;
      if (goal === 0 && p.here <= 0) { p.mood = 'gone'; return; }
    }
    if (near < GONE || eye < GONE) goal = 0;
    const quick = near < GONE + 0.6 ? 3 : 1;
    p.here += Math.max(-dt * quick / THIN_S, Math.min(dt / THIN_S, goal - p.here));
    if (p.fresh) { p.x = x; p.y = y; p.z = z; p.yaw = Math.atan2(-at.dx, -at.dz); p.fresh = false; }
    const vx = x - p.x, vz = z - p.z, v = dt > 0 ? Math.hypot(vx, vz) / dt : 0;
    p.x = x; p.y += (y - p.y) * Math.min(1, dt * 12); p.z = z;
    if (v > 0.05) { let a = Math.atan2(-vx, -vz) - p.yaw; a -= Math.round(a / TAU) * TAU; p.yaw += a * (1 - Math.exp(-dt * 6)); }
    p.phase = (p.phase + v * dt * 4.1) % (TAU * 40);
    crowd.put(p.x, p.y, p.z, p.yaw, 1, p.phase, Math.min(1, v / 1.1) * (pace > 1 ? 1.15 : 1), p.has, p.here, p.coat, p.tall);
  }

  app.props.model(PROP.passers, { build: kit => plate(kit) });

  return {
    update(dt) {
      gather(dt);
      crowd.begin();
      if (dt > 0 && people.length) {
        const t = now();
        for (const p of people) {
          // Far away nobody sees who walks there: only the clock goes on.
          if (far(p.way.p[0][0], p.way.p[0][1], p.way.p[0][2]) > SEEN + p.way.len) { p.fresh = true; p.here = 0; p.mood = 'walks'; continue; }
          walk(p, dt, t);
        }
      }
      crowd.end();
    },
    leave() { source = null; city = []; doors = []; people = []; },
    count: () => ({ passers: crowd.count }),
    where: () => ({ passers: people.map(p => ({ x: p.x, y: p.y, z: p.z, here: p.here, mood: p.mood })) }),
  };
}

/** What a builder sees: a brass plate in the ground with two soles that point the way. The front looks along +Z. */
function plate(kit) {
  const brass = kit.mat({ color: '#c99a45', rough: 0.35, metal: 0.8 }), dark = kit.mat({ color: '#2a2536', rough: 0.7 });
  const sole = (x, z) => [kit.cyl(0.055, 0.055, 0.01, dark, [x, 0.031, z + 0.07]), kit.cyl(0.04, 0.04, 0.01, dark, [x, 0.031, z - 0.075])];
  return kit.group(kit.cyl(0.36, 0.38, 0.028, brass, [0, 0.014, 0]), ...sole(-0.1, -0.08), ...sole(0.1, 0.1));
}
