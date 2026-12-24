// Other people in the tram. They are drawn a moment in the past, the car is drawn now: without help a friend would hang three quarters of a metre behind the bench.
// So whoever rides is drawn at the same spot of the car at this moment, and whoever sits is put exactly onto a bench.
//
// Their reports are older than their time says, by an amount that nobody knows. At six metres a second that is up to a metre towards the back of the car. So a report tells
// exactly how far left or right somebody is, but along the car only a stretch in which they must be; in there their own steps decide.
import { FLAGS, ORDER } from '../../../../shared/constants.js';
import { CARS, DECK, HALF, ROOF, SEATS, WIDE, inCar, inWorld, pose } from '../../shared/tram.js';

const DELAY = 120;                       // ms other people are drawn late, while nobody knows better
const FOLLOW = 6, BLEND = 8;             // per second: how fast reports are followed, how fast somebody gets on or off
const JUMP = 1.2;                        // metres of difference that are taken at once
const LATE = 0.3, USUAL = 0.1;           // seconds a report may be older than it says, and is on average
const LOW = 1.1;                         // metres somebody may seem to be under the floor while the car climbs

export function passengers(app, poses) {
  const people = new Map(), then = {}, feet = {}, out = {}, old = {};

  const fresh = p => ({ p, car: -1, seat: -1, x: 0, y: 0, z: 0, weight: 0, ox: 0, oy: 0, oz: 0, turn: 0 });
  function sync() {
    const all = app.players.all();
    for (const id of people.keys()) if (!all.some(p => p.id === id && !p.me)) people.delete(id);
    for (const p of all) if (!p.me && people.get(p.id)?.p !== p) people.set(p.id, fresh(p));
  }
  sync();

  /** The car somebody was in at that moment; feet is then where. */
  function find(p, t) {
    if (Math.abs(Math.hypot(p.x - 192, p.z - 192) - 51) > 5) return -1;
    for (let i = 0; i < CARS; i++) {
      pose(i, t, then);
      if (Math.abs(p.x - then.x) > 6 || Math.abs(p.z - then.z) > 6) continue;
      inCar(then, p.x, p.y, p.z, feet);
      if (Math.abs(feet.x) < WIDE && feet.z > -HALF && feet.z < HALF + LATE * 5 && feet.y > DECK - (then.y > 39.6 ? LOW : 0.12) && feet.y < ROOF) return i;
    }
    return -1;
  }
  function nearest(x, z) {
    let best = 0, least = Infinity;
    for (let i = 0; i < SEATS.length; i++) { const d = Math.hypot(SEATS[i].x - x, SEATS[i].z - z); if (d < least) { least = d; best = i; } }
    return best;
  }

  function before(r) { const { p } = r; if (r.ox || r.oy || r.oz) { p.x -= r.ox; p.y -= r.oy; p.z -= r.oz; } }
  function follow(r, dt, now) {
    const { p } = r, t = now - (app.players._behind?.(p) || DELAY), sits = p.mode === 'seat', stands = sits || (p.flags & FLAGS.GROUND) !== 0, car = p.distance < 120 && (stands || r.car >= 0) ? find(p, t) : -1;
    if (car < 0) {
      r.car = r.seat = -1;
      if (!r.weight) return;
      r.weight = Math.max(0, r.weight - BLEND * dt);
      const k = r.weight ? Math.exp(-BLEND * dt) : 0;
      r.ox *= k; r.oy *= k; r.oz *= k; r.turn *= k;
    } else {
      const q = poses[car], turned = q.yaw - then.yaw;
      if (!sits) r.seat = -1;
      pose(car, now - 100, old);
      const speed = Math.hypot(q.x - old.x, q.z - old.z) * 10, k = 1 - Math.exp(-FOLLOW * dt), c = Math.cos(q.yaw), s = Math.sin(q.yaw);
      if (r.car !== car || Math.abs(feet.x - r.x) > JUMP || Math.abs(feet.z - r.z) > JUMP + speed * LATE) { r.car = car; r.x = feet.x; r.y = Math.max(DECK, feet.y); r.z = feet.z - speed * USUAL; }
      if (sits) {
        if (r.seat < 0) r.seat = nearest(feet.x, r.z);
        const seat = SEATS[r.seat];
        r.x += (seat.x - r.x) * k; r.y += (seat.y - r.y) * k; r.z += (seat.z - r.z) * k;
      } else {
        const share = p.flags & FLAGS.GROUND ? 0 : 10, vx = p.vx - (q.x - old.x) * share, vz = p.vz - (q.z - old.z) * share;      // in the air the speed of the car is part of their own
        r.x += (vx * c - vz * s) * dt; r.z += (vx * s + vz * c) * dt;
        const front = feet.z - speed * LATE, along = r.z < front ? front : r.z > feet.z ? feet.z : r.z, high = p.flags & FLAGS.GROUND ? DECK : Math.max(DECK, feet.y);
        r.x += (feet.x - r.x) * k; r.y += (high - r.y) * k * 2; r.z += (along - r.z) * k;
      }
      r.weight = Math.min(1, r.weight + BLEND * dt);
      inWorld(q, r.x, r.y, r.z, out);
      r.ox = (out.x - p.x) * r.weight; r.oy = (out.y - p.y) * r.weight; r.oz = (out.z - p.z) * r.weight;
      r.turn = turned * r.weight;
    }
    p.x += r.ox; p.y += r.oy; p.z += r.oz;
    const o = p.avatar.object;
    o.position.set(p.x, p.y, p.z);
    o.rotation.y = p.yaw + r.turn;
  }

  let dt = 0, now = 0;
  const step = r => follow(r, dt, now);
  const offs = [
    app.bus.on('player:join', sync), app.bus.on('player:leave', sync),
    // The kernel measures its own corrections against p.x, so what is added here is taken away again before it looks.
    app.engine.onUpdate(() => { if (people.size) people.forEach(before); }, ORDER.ENTITIES - 1),
    app.engine.onUpdate(d => { if (!people.size) return; dt = d; now = app.net.now(); people.forEach(step); }, ORDER.ENTITIES + 1),
  ];
  return {
    /** Does somebody sit there? */
    sits(car, seat) { for (const r of people.values()) if (r.car === car && r.seat === seat) return true; return false; },
    /** Where somebody is in a car, or null: for tests and for whoever draws names. */
    of(id) { const r = people.get(id); return r && r.car >= 0 ? { car: r.car, seat: r.seat, x: r.x, z: r.z } : null; },
    off() { for (const off of offs) off?.(); people.forEach(before); people.clear(); },
  };
}
