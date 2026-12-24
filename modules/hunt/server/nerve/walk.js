// The walk over the shaft, and the way each person has come. The browser moves its own body, so everything here is judged from what the server believes. Owner: W13.2.
import { PLATE_THICK, PLATES, SHAKE, SITE, STATE, plateAt, plateBox } from '../../shared/defs/nerve.js';

const FAST = 6.4;                        // m/s: walking is 5.2, sprinting 8.6
const FAR = 7.4;                         // the same, measured over the last 600 ms: what a browser says about its own speed is not enough
const LONG = 600;                        // ms
const JUMP = 3;                          // ticks in the air that make a landing
const HALF = 1.5, ABOVE = 0.45;
const NOT_ON_FOOT = new Set(['fly', 'glide', 'hook']);

const box = (x0, x1, z0, z1, y, h = 5) => p => p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1 && p.y >= y - 0.6 && p.y < y + h;
const disc = (c, r, y, h) => p => Math.hypot(p.x - c.x - 0.5, p.z - c.z - 0.5) <= r && p.y >= y - 0.6 && p.y < y + h;
const { landing: l, round, hall, dark } = SITE;
/** One after the other, and only in this order. */
const WAY = [
  box(20.5, 31.5, 85.5, 95, SITE.walkY),
  box(l.x0 - 0.3, l.x1 + 1.3, l.z0 - 0.3, l.z1 + 1.3, SITE.walkY),
  box(43.5, 53.5, 68.5, 73.2, SITE.walkY),
  disc(round, round.r + 0.4, SITE.upY, 6),
  box(dark.x0, dark.x1 + 1, 35, 42, SITE.upY),
  box(dark.x0, dark.x1 + 1, 24, 31, SITE.upY),
];
export const inHall = disc(hall, hall.r + 0.4, SITE.upY, 8);

/** onFall(player): somebody went down with a plate. */
export function createWalk(room, { onFall }) {
  const shaken = {}, gone = new Set(), way = new Map(), air = new Map();      // plate -> ms, plates without a body, user -> places passed, user -> ticks in the air
  const id = i => `hunt.plate:${i}`;
  PLATES.forEach((p, i) => room.colliders.set(id(i), [plateBox(p)], { kind: 'hunt.plate' }));

  function plateUnder(p) {
    if (p.y < SITE.walkY - PLATE_THICK - 0.1 || p.y > SITE.walkY + ABOVE) return -1;
    return PLATES.findIndex(q => Math.abs(p.x - q.x) <= HALF && Math.abs(p.z - q.z) <= HALF);
  }
  function hurries(p, landed) {
    if (landed || p.mode === 'slide') return true;
    if (Math.hypot(p.vx, p.vz) > FAST) return true;
    const was = p.at(LONG);
    return Math.hypot(p.x - was.x, p.z - was.z) / (LONG / 1000) > FAR;
  }

  /** The plates of this row somebody is running towards. All of them go: whoever falls into a small gap grabs the next edge and pulls themselves up. */
  function ahead(p, i) {
    const out = [], towards = (a, b) => ((b.x - a.x) * p.vx + (b.z - a.z) * p.vz) / Math.hypot(b.x - a.x, b.z - a.z) > FAST;
    for (const d of [1, -1]) for (let n = i + d; PLATES[n] && towards(PLATES[n - d], PLATES[n]); n += d) out.push(n);
    return out;
  }

  function step(now) {
    let news = false;
    for (const p of room.players.values()) {
      const up = p.mode === 'air' ? (air.get(p.id) ?? 0) + 1 : 0, landed = up === 0 && (air.get(p.id) ?? 0) >= JUMP;
      air.set(p.id, up);
      const done = way.get(p.id) ?? 0;
      if (done < WAY.length && !NOT_ON_FOOT.has(p.mode) && WAY[done](p)) way.set(p.id, done + 1);
      if (up || p.mode === 'fly') continue;
      const i = plateUnder(p);
      if (i < 0 || plateAt(shaken[i], now) !== 0 || !hurries(p, landed)) continue;
      shaken[i] = now; news = true;
      for (const n of ahead(p, i)) if (plateAt(shaken[n], now) === 0) shaken[n] = now;      // they hang on the same chains
      onFall(p);
    }
    for (let i = 0; i < PLATES.length; i++) {
      const away = plateAt(shaken[i], now) === 2;
      if (away === gone.has(i)) continue;
      if (away) { gone.add(i); room.colliders.remove(id(i)); } else { gone.delete(i); room.colliders.set(id(i), [plateBox(PLATES[i])], { kind: 'hunt.plate' }); }
    }
    if (news) {
      for (const i of Object.keys(shaken)) if (now - shaken[i] > SHAKE.rattle + SHAKE.gone) delete shaken[i];
      room.state.set(STATE.walk, { ...shaken });
    }
  }
  return {
    step,
    /** Has this person come all the way from the foot of the chute on their own feet? */
    came: userId => way.get(userId) === WAY.length,
    passed: userId => way.get(userId) ?? 0,
  };
}
