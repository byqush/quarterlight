// Things that fly. The path is a formula (shotAt in shared/shapes.js), so browsers draw it without another message until it arrives. Owner: W15.2, signatures frozen.
//
//   shots.fire(bout, { kind, from: [x, y, z], dir: [x, y, z] or vel: [x, y, z], amount, push, name, blow, seen, power, on }, by) -> shot
//     by      Target or Fighter who fired, or null with `side`. kind: a key of KINDS. vel wins over dir, which is stretched to the speed of the kind
//     seen    ms in the past the targets were drawn for whoever aimed (people only)
//     on      { hit(target, result, shot), end(at, shot) }
//   shots.landing() -> the shot whose blow is landing in this moment, or null: a shield asks, because a shot is turned back and not its owner
// A shot that meets a shield in the last moment flies back to whoever fired it, and from then on belongs to the one who holds the shield.
import { NEAR, RES, TELL } from '../shared/ids.js';
import { KINDS, gapTo, shotAt } from '../shared/shapes.js';

const STEP = 0.5;                         // metres between two looks along the way
const MOST = 160;                         // in one room
const BACK = 1.5;                         // a shot that was turned back counts so much more
const THIN = 0.08;                        // half the width of what has to pass between a burst and a body

export function create(arena) {
  const { k } = arena, rooms = new Map(), a = [0, 0, 0], b = [0, 0, 0], d = [0, 0, 0];
  let landing = null;

  function fire(bout, { kind, from, dir, vel, amount = 10, push = 3, name, blow = kind, seen = 0, power = 1, side, on = {} }, by = null) {
    name ??= by?.name; side ??= by?.side;
    const def = KINDS[kind], list = rooms.get(bout.room), l = dir ? Math.hypot(...dir) || 1 : 1;
    if (!def || !list || list.length >= MOST) return null;
    const [dx, dy, dz] = vel ?? dir.map(v => v / l * def.speed * power);
    const s = { id: k.uid('f'), kind, x: from[0], y: from[1], z: from[2], dx, dy, dz, at: bout.room.now, by: by?.id ?? null, side };
    const e = { s, bout, by, def, amount, push, name, blow, seen: Math.min(seen, 400), on, t: s.at };
    list.push(e);
    bout.room.send(TELL.shot, s, { near: [s.x, s.y, s.z, NEAR] });
    return s;
  }

  /** Back to where it came from. */
  function turnBack(e, t, at) {
    const { by, s } = e, speed = Math.hypot(s.dx, s.dy, s.dz) || 1;
    let dir = [-s.dx, -s.dy, -s.dz];
    if (by && by.state === 'up') { const [x, , z] = by.eye(); dir = [x - at[0], by.y + by.h * 0.55 - at[1], z - at[2]]; }
    const l = Math.hypot(...dir) || 1;
    // It starts in front of the shield, so that it does not meet the one who holds it
    fire(e.bout, { kind: s.kind, from: at.map((v, i) => v + dir[i] / l * 0.3), vel: dir.map(v => v / l * speed), amount: e.amount * BACK, push: e.push * BACK, blow: e.blow }, t);
  }

  function strike(e, t, at) {
    const l = Math.hypot(e.s.dx, e.s.dz) || 1, { splash } = e.def;
    let dx = e.s.dx / l, dz = e.s.dz / l, k1 = 1;
    if (splash) { dx = t.x - at[0]; dz = t.z - at[2]; const far = Math.hypot(dx, dz) || 1; dx /= far; dz /= far; k1 = Math.max(0.45, 1 - far / splash * 0.55); }
    landing = e;
    let r;
    try {
      r = arena.fight.hurt(t, e.amount * k1, { by: e.by, kind: e.blow, name: e.name, push: e.push ? [dx * e.push, splash ? 4 : 1.5, dz * e.push] : null, from: [at[0] - dx * 2, at[1], at[2] - dz * 2], at: [...at] });
    } finally { landing = null; }
    e.on.hit?.(t, r, e.s);
    if (r.res === RES.parry && !splash) turnBack(e, t, at);
  }
  /** Is there anything solid between a burst and a body? */
  function open(room, [x, y, z], t) {
    const ty = Math.min(Math.max(y, t.y + 0.4), t.y + t.h - 0.1);
    return room.space.cast(x, Math.max(y, t.y + 0.2), z, THIN, t.x - x, ty - Math.max(y, t.y + 0.2), t.z - z) > 1 - (t.r + 0.4) / Math.max(Math.hypot(t.x - x, t.z - z), t.r + 0.4);
  }
  function end(e, at, hit) {
    const { splash } = e.def, { room } = e.bout;
    room.send(TELL.burst, { id: e.s.id, at: at.map(v => Math.round(v * 100) / 100), hit: hit?.id ?? null, by: e.s.by }, { near: [...at, NEAR] });
    if (splash) for (const set of [e.bout.members.values(), e.bout.foes]) for (const t of [...set]) {
      if (t.state === 'up' && t.side !== e.s.side && (t === hit || (gapTo(at[0], at[1], at[2], t.x, t.y, t.z, t.r, t.h) <= splash && open(room, at, t)))) strike(e, t, at);
    } else if (hit) strike(e, hit, at);
    e.on.end?.(at, e.s);
  }

  /** Moves one shot to `now`. True when it is over. */
  function fly(e, now) {
    const { s, bout, def } = e, { room } = bout;
    if (bout.closed) return true;
    shotAt(s, e.t, a); shotAt(s, now, b);
    e.t = now;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (len > 0) {
      for (let i = 0; i < 3; i++) d[i] = (b[i] - a[i]) / len;
      const wall = room.voxels.raycast(a, d, len), box = room.colliders.ray(a, d, len), stop = Math.min(wall?.t ?? Infinity, box?.t ?? Infinity);
      for (let far = 0; far <= Math.min(len, stop); far += STEP) {
        const x = a[0] + d[0] * far, y = a[1] + d[1] * far, z = a[2] + d[2] * far;
        for (const set of [bout.foes, bout.members.values()]) for (const t of set) {
          if (t.state !== 'up' || t.side === s.side) continue;
          const p = e.seen ? t.at(e.seen) : t;
          if (gapTo(x, y, z, p.x, p.y, p.z, t.r, t.h) <= def.r) { end(e, [x, y, z], t); return true; }
        }
      }
      if (stop <= len) { const back = Math.max(0, stop - 0.1); end(e, [a[0] + d[0] * back, a[1] + d[1] * back, a[2] + d[2] * back], null); return true; }
    }
    if (now - s.at < def.life) return false;
    end(e, [...b], null);
    return true;
  }

  k.bus.on('room:open', ({ room }) => {
    const list = [];
    rooms.set(room, list);
    // What is fired while the others fly (turned back by a shield) waits behind them for the next tick
    room.onTick((dt, now) => { for (let i = list.length - 1; i >= 0; i--) { const e = list[i]; if (fly(e, now)) list.splice(list.indexOf(e), 1); } });
  });
  k.bus.on('room:close', ({ room }) => rooms.delete(room));
  return { api: { fire, landing: () => landing } };
}
