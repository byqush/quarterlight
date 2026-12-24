// What the evening does to the own body: no weight from the Drop on, a soft way down, and a globe that is as round to the hands as to the eye.
// Zones and corrections are applied before the step of the player, so they count in the same step in every browser. Owner: W17.3.
import { MARK } from '../../shared/ids.js';
import { zoneOf } from '../../shared/drop.js';
import { GLOBE, ringBoxes } from '../../shared/defs/float.js';

const ZONE = 'club:air', CUSHION = 'club:cushion', RING = 'club:ring';
const LIFT = 2.4;                                        // metres per second the Drop gives everybody who stands: up to the ring without doing anything
const SKIN = 0.42;                                       // metres between the glass and the middle of a body
const BOUNCE = 0.35, PUSH = 7.5, FASTEST = 12, REACH = 0.75, AGAIN = 0.35;
const SOFT = 3.2, SOFT_FOR = 9;                          // drag for whoever is still high up when the weight is back, and for how long at most, seconds

export function createBodies(club, world) {
  const { app } = club, { player } = app, { colliders } = app.physics, air = world.marks?.[MARK.air]?.[0], body = player.body;
  const box = air && { c: [air.x, air.y + air.data.h / 2, air.z], h: [air.data.w / 2, air.data.h / 2, air.data.d / 2] };
  const out = [0, 0, 0], hum = { at: out, volume: 1, rate: 1 };
  let part = '', mode = '', cushion = 0, lift = false, pushed = 0;
  colliders.set(RING, ringBoxes());

  function pillow(on) {
    if (on === cushion > 0) return;
    if (on) { cushion = SOFT_FOR; colliders.zone(CUSHION, box, { drag: SOFT }); } else { cushion = 0; colliders.remove(CUSHION); }
  }
  function weigh(next) {
    if (next === part) return;
    const before = part, zone = zoneOf(next);
    part = next;
    if (zone) colliders.zone(ZONE, box, zone); else colliders.remove(ZONE);
    lift = next === 'float';                             // also for whoever comes in while the others are up already
    if (lift) pillow(false);
    if (before === 'landing' && !player.grounded) pillow(true);
  }

  /** Is this point in the corridor, where the glass has its opening? */
  const inTunnel = (x, y, z) => z > GLOBE.z && Math.abs(x - GLOBE.x) < GLOBE.tunnel.half + 0.1 && y < GLOBE.tunnel.top;

  /** Holds the end of the body at height `up` above the feet inside the sphere. Returns metres to the glass. */
  function hold(up) {
    const x = body.x - GLOBE.x, y = body.y + up - GLOBE.y, z = body.z - GLOBE.z, far = Math.hypot(x, y, z), room = GLOBE.r - SKIN - far;
    if (room > 0 || far < 1) return room;
    const nx = x / far, ny = y / far, nz = z / far, out = body.vx * nx + body.vy * ny + body.vz * nz;
    body.x += nx * room; body.z += nz * room;
    if (!body.grounded) body.y += ny * room;             // whoever stands on a balcony is only held back sideways
    if (out > 0) { const k = out * (body.grounded ? 1 : 1 + BOUNCE); body.vx -= nx * k; body.vy -= body.grounded ? 0 : ny * k; body.vz -= nz * k; }
    return 0;
  }

  /** Space near the glass: both feet against it and away, along the view as far as that leads inwards. */
  function pushOff() {
    const x = body.x - GLOBE.x, y = body.y + 0.9 - GLOBE.y, z = body.z - GLOBE.z, far = Math.hypot(x, y, z) || 1, d = player.look();
    const nx = -x / far, ny = -y / far, nz = -z / far, into = d[0] * nx + d[1] * ny + d[2] * nz, add = Math.max(0, 0.3 - into) * (into < 0 ? 1.5 : 1);
    const dx = d[0] + nx * add, dy = d[1] + ny * add, dz = d[2] + nz * add, l = Math.hypot(dx, dy, dz) || 1, along = (body.vx * dx + body.vy * dy + body.vz * dz) / l, gain = Math.max(0, Math.min(PUSH, FASTEST - along)) / l;
    body.vx += dx * gain; body.vy += dy * gain; body.vz += dz * gain;
    out[0] = GLOBE.x - nx * GLOBE.r; out[1] = GLOBE.y - ny * GLOBE.r; out[2] = GLOBE.z - nz * GLOBE.r;
    app.audio.play('club:float-glass', hum);
    pushed = AGAIN;
  }

  return {
    /** Before the player moves. now: the part of the evening at this moment. */
    step(next, dt) {
      if (!box || !player.alive) return;
      // Everybody gets the lift at the Drop; later only who starts from rest: put somewhere by the server, or up from a bench.
      if (player.mode === 'zero' && (lift || (mode !== 'zero' && Math.hypot(body.vx, body.vy, body.vz) < 1.5))) { lift = false; body.vy = Math.max(body.vy, LIFT); }
      mode = player.mode;
      weigh(next);
      if (cushion > 0 && ((cushion -= dt) <= 0 || player.grounded)) { cushion = Math.max(cushion, 0.001); pillow(false); }
      if (player.seat || player.mode === 'fly' || inTunnel(body.x, body.y, body.z)) return;
      const room = Math.min(hold(0.25), hold(body.height - 0.25));
      pushed -= dt;
      if (player.mode === 'zero' && room < REACH && pushed <= 0 && app.input.pressed('jump')) pushOff();
    },
    dispose() { colliders.remove(ZONE); colliders.remove(CUSHION); colliders.remove(RING); },
  };
}
