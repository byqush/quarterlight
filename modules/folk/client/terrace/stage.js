// What everybody without a name has in common, whichever scene they belong to: they make room for whoever comes, look up and nod, are left out where the camera
// does not look, and one of them at a time can be spoken to. A scene says where somebody should be; this file says how that looks beside real people.
import { createBodies } from './bodies.js';
import { chance, lookOf } from './looks.js';
import { createPose, during, lookAt, mix, smooth, wave } from './moves.js';

const TAU = Math.PI * 2;
const SEEN = 95;                              // metres from the camera
const ROOM = 0.95, AHEAD = 2.6, PLACE = 0.72; // metres: kept beside whoever walks past, from where on they step aside, kept around somebody who stands
const NOTICE = 4.4, FORGET = 8, GLANCE = 2.6; // metres at which somebody is looked at, and at which they are new again; seconds a look lasts
const REACH = 2.7;                            // metres from which a stranger can be spoken to
const HAIL = 1.5, FULL_HANDS = 1.5;            // seconds a hand is up for whoever said hello; an elbow bent more than this holds something
const CHANGE = 0.35;                          // seconds from one way of holding oneself to the next
const WALL_MS = 120, LOST_MS = 8000;          // between two looks for a wall at the elbow; after this long out of sight a memory is dropped

export const yawTo = (ax, az, bx, bz) => Math.atan2(ax - bx, az - bz);
/** A way with the running length at every point. */
export function measured(p) {
  const l = [0];
  for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]));
  return { p, l, len: l.at(-1) };
}
/** Fills out with the place (x, y, z) and the direction (dx, dz) at s metres along a way. */
export function along({ p, l, len }, s, out) {
  const at = Math.max(0, Math.min(len, s));
  let i = 1;
  while (i < p.length - 1 && l[i] < at) i++;
  const a = p[i - 1], b = p[i], d = l[i] - l[i - 1] || 1, k = (at - l[i - 1]) / d;
  out.x = a[0] + (b[0] - a[0]) * k; out.y = a[1] + (b[1] - a[1]) * k; out.z = a[2] + (b[2] - a[2]) * k;
  out.dx = (b[0] - a[0]) / d; out.dz = (b[2] - a[2]) / d;
  return out;
}

/** How far somebody who walks along dx, dz steps to the side for somebody at rx, rz from them: metres to their right hand, negative to the left. Pure, for the tests. */
export function aside(rx, rz, dx, dz) {
  const before = rx * dx + rz * dz, beside = rx * -dz + rz * dx, d = Math.abs(before);
  if (d > AHEAD || Math.abs(beside) > ROOM) return 0;
  const k = 1 - Math.max(0, d - 0.6) / (AHEAD - 0.6), side = beside > 0.04 ? -1 : 1;            // whoever stands exactly in the way is passed on the right
  return (side * ROOM + beside) * k * k * (3 - 2 * k);
}

export function createStage({ app, walkers, ground }) {
  const bodies = createBodies(app), memories = new Map(), casts = new Map(), pose = createPose(), here = { x: 0, y: 0, z: 0, yaw: 0, here: 1, tip: 0, bank: 0 }, eye = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1 };
  let now = 0, step = 0, target = null, best = Infinity, cleaned = 0, spoken = null, spokenHere = false;

  function memory(id) {
    let m = memories.get(id);
    if (!m) memories.set(id, m = { id, ox: 0, oz: 0, wx: 0, wz: 0, care: 0, nod: -9, hail: -9, known: false, looked: 0, seen: 0, yaw: NaN, part: '', x: 0, y: 0, z: 0, look: null, does: '', since: -9, now: createPose(), was: createPose() });
    return m;
  }

  /** Nobody's arms are somewhere else from one picture to the next: whoever begins something else (does, a word) still has a little of what was before in the first moments of it. */
  function change(m, does, fresh) {
    if (m.does !== does || fresh) { m.since = fresh ? -9 : now / 1000; m.does = does; Object.assign(m.was, m.now); }
    const k = (now / 1000 - m.since) / CHANGE;
    if (k < 1) mix(pose, m.was, smooth(k));
    Object.assign(m.now, pose);
  }

  /** Where to, so that nobody walks through anybody: writes the wish into m.wx, m.wz. */
  function room(m, x, y, z, dx, dz, moves) {
    m.wx = m.wz = 0;
    let near = null, d = Infinity;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i], rx = w.x - x, rz = w.z - z;
      if (Math.abs(rx) > FORGET || Math.abs(rz) > FORGET || Math.abs(w.y - y) > 2) continue;
      const far = Math.hypot(rx, rz);
      if (far < d) { d = far; near = w; }
      if (moves) { const s = aside(rx, rz, dx, dz); m.wx += -dz * s; m.wz += dx * s; } else if (far < PLACE) { const k = (PLACE - far) / (far || 1); m.wx -= rx * k || PLACE; m.wz -= rz * k; }
    }
    if ((m.wx || m.wz) && now - m.looked > WALL_MS) { m.looked = now; m.wall = !(Math.abs(ground(x + m.wx, y, z + m.wz) - y) < 0.7); }
    if (m.wall && (m.wx || m.wz)) { m.wx *= -0.6; m.wz *= -0.6; }                             // a wall there: then the other side
    const k = 1 - Math.exp(-step * 5);
    m.ox += (m.wx - m.ox) * k; m.oz += (m.wz - m.oz) * k;
    if (near && d < NOTICE && !m.known) { m.known = true; m.nod = now / 1000; } else if (d > FORGET - 0.5) m.known = false;
    const care = near && d < NOTICE && (m === spoken || Math.abs(now / 1000 - m.nod) < GLANCE) ? 1 : 0;        // then they have their own things to do again
    m.care += (care - m.care) * (1 - Math.exp(-step * 4));
    return near;
  }

  return {
    pose, eye, bodies, look: (seed, only, beside, place) => lookOf(seed, bodies.paint, only, beside, place),
    /**
     * Number n of those who take turns in a part: { id, look, own }. Drawn once: this is asked in every frame for everybody. part: a word that is not put together anew
     * each time; own: a number from 0 to 1 that is theirs; place: which of the places beside each other they take, so that no two neighbours wear the same (looks.js).
     */
    cast(part, n, only = null, place = null, beside = null) {
      let list = casts.get(part);
      if (!list) casts.set(part, list = []);
      const at = n & 15;
      if (list[at]?.n !== n) { const id = `${part}.${n}`; list[at] = { n, id, look: lookOf(id, bodies.paint, only, beside, place), own: chance(id, 'own') }; }
      return list[at];
    },
    begin(dt, ms) {
      const m = app.engine.camera.matrixWorld.elements;
      eye.x = m[12]; eye.y = m[13]; eye.z = m[14]; eye.fx = -m[8]; eye.fy = -m[9]; eye.fz = -m[10];
      now = ms; step = dt; target = null; best = Infinity; spokenHere = false;
      bodies.begin();
    },
    end() {
      bodies.end();
      if (spoken && !spokenHere) spoken = null;
      if (now - cleaned > LOST_MS) { cleaned = now; for (const [id, m] of memories) if (now - m.seen > LOST_MS) memories.delete(id); }
    },
    /** Is it worth while to think about somebody there? A pose costs more than this question. */
    sees(x, y, z) { const d = this.distance(x, y, z); return d !== Infinity && bodies.free(d); },
    /** Metres from the camera, or Infinity where it does not look. */
    distance(x, y, z) {
      const dx = x - eye.x, dy = y + 0.9 - eye.y, dz = z - eye.z, d = Math.hypot(dx, dy, dz);
      return d > SEEN || d > 5 && dx * eye.fx + dy * eye.fy + dz * eye.fz < d * 0.28 ? Infinity : d;
    },
    /**
     * Somebody for this frame, in the pose the scene has written into stage.pose. id: the same for the same person; there: 0 to 1; dx, dz: where they walk to, 0 when they
     * stand; part: what they do, a word words.js knows lines for; seat: they do not move over but get up when somebody wants the place.
     */
    show(id, look, x, y, z, yaw, { there = 1, dx = 0, dz = 0, part = '', seat = false, tip = 0, bank = 0, mute = false } = {}) {
      if (there <= 0) return null;
      const d = this.distance(x, y, z);
      if (d === Infinity || !bodies.free(d)) return null;
      const m = memory(id), fresh = now - m.seen > 700;
      const moves = dx !== 0 || dz !== 0, near = pose.air ? null : room(m, x, y, z, dx, dz, moves && !seat);
      if (fresh) { m.ox = m.wx; m.oz = m.wz; m.yaw = yaw; m.fade = 1; }
      change(m, moves ? 'walks' : part, fresh);
      m.seen = now; m.look = look; m.part = part;
      if (seat) { m.fade += (m.wx || m.wz ? -step : step) / 0.5; m.fade = Math.max(0, Math.min(1, m.fade)); there = Math.min(there, m.fade); m.ox = m.oz = 0; }
      if (m === spoken && near && !moves && !seat) yaw = yawTo(x, z, near.x, near.z);
      let turn = yaw - m.yaw;
      turn -= Math.round(turn / TAU) * TAU;
      m.yaw += turn * (1 - Math.exp(-step * 7));
      here.x = m.x = x + m.ox; here.y = m.y = y; here.z = m.z = z + m.oz; here.yaw = m.yaw; here.here = there; here.tip = tip; here.bank = bank;
      if (near && m.care > 0.02) {
        lookAt(pose, m.yaw, near.x - here.x, near.z - here.z, m.care * 0.9);
        pose.nod += (-0.08 - pose.nod) * m.care * 0.6 + during(now / 1000, m.nod + 0.45, m.nod + 1.05, 0.25) * 0.42;       // looks up, and nods once
      }
      if (now / 1000 - m.hail < HAIL && !pose.air && pose.elbowR < FULL_HANDS) wave(pose, now / 1000, during(now / 1000, m.hail, m.hail + HAIL, 0.2));
      bodies.put(id, here, look, pose, d);
      if (m === spoken) spokenHere = true;
      if (!mute && there > 0.6 && part) {
        const p = app.player, ax = here.x - p.x, az = here.z - p.z, away = Math.hypot(ax, az);
        if (away < REACH && Math.abs(y - p.y) < 1.6) {
          const l = p.look(), facing = (ax * l[0] + az * l[2]) / (away * Math.hypot(l[0], l[2]) || 1), cost = away - facing * 2.4;
          if (facing > 0.55 && cost < best) { best = cost; target = m; }
        }
      }
      return here;
    },
    /** Whoever stands best to be spoken to, or null: { id, part, look, x, y, z }. */
    target: () => target,
    /** Remembers who speaks, so that their words can follow them; null when they have gone. */
    speak(m) { spoken = m; spokenHere = true; m.known = true; m.care = 1; m.nod = m.hail = now / 1000; },      // a face and a hand at once
    speaker: () => spoken,
    /** For tests: everybody in the picture just now. */
    drawn: () => [...memories.values()].filter(m => m.seen === now).map(m => ({ id: m.id, coat: m.look.coat, x: m.x, y: m.y, z: m.z })),
    clear() { memories.clear(); casts.clear(); spoken = target = null; bodies.begin(); bodies.end(); },
  };
}
