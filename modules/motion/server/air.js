// Gliding as the server believes it, updrafts and boost rings. Owner: W03.1.
//
// A wing has no engine. So every flight has an account: height + v²/2g, all the height somebody could still reach. It may only shrink, and a wing in
// the air always shrinks it a little. Wind, rings, fresh ground and everything the server itself does to a player open a new account.
import { MSG, RINGS } from '../shared/ids.js';
import { PUSH, hoopOf, wingOf } from '../shared/defs/air.js';
import { MOVE } from '../../../shared/physics.js';

const SHARE = 0.5;               // part of the smallest honest loss that is asked for
const SLACK = [0.9, 1.3];        // metres the account may be overdrawn: always, and for a wing at full speed
const AFTER_WIND = 2200;         // ms the wind still counts after somebody has left it: that long it takes to die down around a wing
const AFTER_RING = 2600;
const LIE = 1.3, SLIP = 3;       // the speed somebody reports against the way he really made: factor and metres
const FALLS = 0.15;              // bodies fall a little harder than gravity says (player-modes.js), so a long fall gains this part of its height
const AGAIN = 1400;              // ms until the same ring counts again for the same player
const SPEED = 12;                // a rise above what the check allows is announced with a speed everybody has in the air anyway
const HIGHEST = 900;             // metres, enough for the strongest wind on a moon
const STILL = 1500, SINKS = 1;   // ms in which a body in the air without a wing has to lose this many metres

export function air(k, motion) {
  const hoop = {}, wing = {};

  /** The memory of one player in one room. */
  function memory(p) {
    const m = (p.data.motion ??= { mode: '', since: 0, bad: 0, x: p.x, y: p.y, z: p.z, denied: new Map() });
    if (m.air) return m.air;
    const a = m.air = { open: false, touched: false, most: 0, low: p.y, helped: 0, said: 0, made: 0, x: p.x, y: p.y, z: p.z, leftY: 0, leftV: 0, fast: 0, fastAt: 0, told: 0, stillY: 0, stillAt: 0, rings: new Map() };
    return a;
  }
  /** What this file itself announces to the kernel is no help from elsewhere. */
  let own = false;
  function allow(p, speed, ms) { own = true; try { p.allowSpeed(speed, ms); } finally { own = false; } }
  k.bus.on('player:pushed', ({ room, player, how, ms }) => {
    const a = player.data.motion?.air;
    if (!a || own) return;
    a.helped = Math.max(a.helped, room.now + ms);
    if (how === 'teleport') a.open = false;
  });

  const touches = (room, p) => !room.space.fits(p.x, p.y - 1.25, p.z, 1.4, 2.95) || room.inLiquid(p.x, p.y, p.z);
  const reach = (p, g) => p.y + (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz) / (2 * g);

  /** Wind gives height to everybody, with a wing or without. */
  function blown(room, p, a, now, q = room.zoneAt(p.x, p.y + 0.9, p.z)) {
    if (q.y > 0) rise(room, p, a, now);
    if (q.x !== 0 || q.y !== 0 || q.z !== 0) a.helped = Math.max(a.helped, now + AFTER_WIND);
  }

  /** What a wing loses at least, metres per second, and how far off the account may be. */
  function terms(room, g) { wingOf(g, room.world.rules.speed, wing); wing.slack = SLACK[0] + SLACK[1] * wing.sink; return wing; }

  /** Without a wing one can steer in the air, and gets up to the speed of a sprint for nothing. Height it is worth, when somebody really did. */
  function legs(room, p, a) {
    const v = Math.min(Math.hypot(p.vx, p.vz), MOVE.speeds.walk * room.world.rules.speed);
    return Math.max(0, v * v - a.leftV * a.leftV) / (2 * a.g);
  }

  /** Keeps the account of somebody in the air. True while it is in order. */
  function account(room, p, a, now, dt) {
    const q = room.zoneAt(p.x, p.y + 0.9, p.z), g = Math.max(1, q.gravity ?? room.world.rules.gravity);
    blown(room, p, a, now, q);
    if (g !== a.g) { a.g = g; a.open = false; }                    // the same speed is worth another height now
    const { sink, slack } = terms(room, g), h = reach(p, g);
    if (!a.open || now < a.helped) { a.open = true; a.touched = false; a.most = h + slack; a.low = Math.min(a.low, p.y); return true; }
    a.most = Math.min(a.most - sink * SHARE * dt, h + slack);
    if (h <= a.most) return true;
    if (room.footing(p).push > 0) { a.open = false; return true; }  // blocks that blow
    return false;
  }

  /** Is the speed somebody reports the speed the body really has? Otherwise the account could be filled with words. */
  function honest(a, p, dt) {
    const keep = Math.exp(-dt);
    a.made = a.made * keep + Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
    a.said = a.said * keep + Math.hypot(p.vx, p.vy, p.vz) * dt;
    return a.said < a.made * LIE + SLIP;
  }

  /** The check of the kernel lets a wind carry somebody 60 m. Ours may be higher, or stand on top of each other. */
  function rise(room, p, a, now) {
    if (now < a.told) return;
    const g = Math.max(1, room.world.rules.gravity);
    let need = 0;
    for (const u of motion.props(room, 'motion:updraft')) if (Math.abs(u.x - p.x) < 5 * u.scale && Math.abs(u.z - p.z) < 5 * u.scale && p.y >= u.y - 2) {
      const up = Math.max(0, PUSH * u.data.power - g), v = Math.min(up / 0.9, Math.sqrt(2 * up * u.data.height));       // a body without a wing leaves the wind like a cork
      need = Math.max(need, u.y + u.data.height - a.low + v * v / (2 * g) + 12);
    }
    a.told = now + 1000;
    if (need > 55) allow(p, SPEED, Math.min(need, HIGHEST) / SPEED * 1000);
  }

  motion.claim('glide', (room, p, m, now, dt) => {
    const a = memory(p);
    if (!motion.may(p, 'glide')) return false;
    if (m.since === now) { a.said = a.made = 0; if (!a.open || a.touched) { a.open = false; a.low = p.y; } else a.most += Math.max(0, a.leftY - p.y) * FALLS + legs(room, p, a); }
    const fine = account(room, p, a, now, dt);
    return honest(a, p, dt) && fine;
  });

  /** Folding the wing keeps the speed. The check of the kernel forgets it within 1.5 s, but in the air it melts more slowly than that. */
  function handOver(room, p, a, now) {
    const left = a.fast - MOVE.airFade * (now - a.fastAt) / 1000;
    if (left <= MOVE.speeds.air * room.world.rules.speed) { a.fast = 0; return; }
    if (now >= a.told) { a.told = now + 1050; allow(p, left + 1, 400); }
  }

  /** Whoever folds the wing while it climbs flies on upwards like a stone. For the kernel that would be a jump far too high, unless it knows before. */
  function mayFold(room, p, a, dt, now) {
    const up = Math.min(p.vy, (p.y - a.y) / dt * 1.5 + 2);
    a.told = now + 300;
    allow(p, SPEED, (p.y - a.low + up * up / (2 * (a.g ?? room.world.rules.gravity)) + 6) / SPEED * 1000);
  }

  /** What is allowed for the speed also silences the kernel's look for people who hang in the air. So whoever has folded a wing has to come down. */
  motion.claim('air', (room, p, m, now) => {
    const a = p.data.motion?.air;
    if (!a?.open || a.touched) return true;
    if (m.since === now || p.y < a.stillY - SINKS || p.y > a.stillY + 0.4 || now < a.helped) { a.stillY = p.y; a.stillAt = now; return true; }     // how high, the kernel counts
    if (now - a.stillAt < STILL) return true;
    const q = room.zoneAt(p.x, p.y + 0.9, p.z);
    return (q.gravity ?? room.world.rules.gravity) < 6 || q.y > 0 || touches(room, p);
  });

  function tick(room, dt, now) {
    const windy = motion.props(room, 'motion:updraft').length > 0;
    for (const p of room.players.values()) {
      let a = p.data.motion?.air;
      if (!a) {
        if (!windy || p.mode === 'seat' || room.zoneAt(p.x, p.y + 0.9, p.z).y <= 0) continue;
        a = memory(p);                                              // on foot into a tall wind
      }
      if (p.mode === 'glide') flying(room, p, a, dt, now); else afoot(room, p, a, dt, now, windy);
      a.x = p.x; a.y = p.y; a.z = p.z;
    }
  }

  function flying(room, p, a, dt, now) {
    a.leftY = p.y; a.leftV = Math.hypot(p.vx, p.vz); a.fastAt = now; a.low = Math.min(a.low, p.y);
    if (p.vy > 2 && now >= a.told && now >= a.helped) mayFold(room, p, a, dt, now);
    if (p.x !== a.x || p.z !== a.z) a.fast = Math.min(MOVE.speeds.glide * room.world.rules.speed + RINGS.extra, a.leftV);
  }

  /** Without a wing. The account stays open until the feet or the hands touch something: folding the wing for a moment is no fresh start. */
  function afoot(room, p, a, dt, now, windy) {
    if ((p.mode !== 'air' && p.mode !== 'walk') || touches(room, p)) { a.touched = true; a.fast = 0; a.low = p.y; }
    if (windy) blown(room, p, a, now);
    if (!a.open || a.touched) return;
    const { sink, slack } = terms(room, a.g ??= room.world.rules.gravity);
    // Helped without a wing is helped as well. A stone pays nothing for its way, but whoever stays at one height is none.
    if (now < a.helped) { a.most = reach(p, a.g) + slack; a.leftY = p.y; a.leftV = Math.hypot(p.vx, p.vz); }
    else { a.leftY = Math.max(a.leftY, p.y); if (Math.abs(p.y - a.y) < 2 * dt) a.most -= sink * SHARE * dt; }
    if (a.fast > 0) handOver(room, p, a, now);
  }
  k.bus.on('room:open', ({ room }) => { room.onTick((dt, now) => tick(room, dt, now)); });

  // ── rings ───────────────────────────────────────────────────────────────
  motion.handle('motion:ring', {});                                  // only things with a handler or a field are kept in motion.props
  k.net.on(MSG.ring, { schema: { id: 'string:1..40' }, rate: [12, 4], room: true }, ({ room, player: p, user }, { id }) => {
    const ring = motion.props(room, 'motion:ring').find(r => r.id === id);
    if (!ring || !p || p.mode === 'seat' || p.mode === 'down') return;
    const a = memory(p), { now } = room, v = Math.hypot(p.vx, p.vy, p.vz);
    hoopOf(ring, hoop);
    if (Math.hypot(p.x - hoop.x, p.y + 0.9 - hoop.y, p.z - hoop.z) > RINGS.near + hoop.r + v * 0.12) return;
    if (now - (a.rings.get(id) ?? -1e9) < AGAIN) return;
    if (a.rings.size > 40) a.rings.clear();
    a.rings.set(id, now);
    // As fast as somebody really was, not as he says: the limit of the way he moves is the most he can bring along.
    const speed = Math.min(v, (MOVE.speeds[p.mode] ?? MOVE.speeds.air) * Math.max(1, room.world.rules.speed) + RINGS.extra) + RINGS.extra;
    p.allowSpeed(speed + 1, RINGS.ms);
    a.helped = Math.max(a.helped, now + AFTER_RING);
    if (p.mode !== 'glide') { a.open = true; a.touched = false; a.g = undefined; a.low = p.y; a.leftY = p.y; a.leftV = v; a.fast = speed; a.fastAt = now; a.told = now + RINGS.ms; }
    room.send(MSG.ring, { id, user: user.id }, { except: user.id, near: [ring.x, ring.y, ring.z, 160] });
  });
}
