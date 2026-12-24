// Sliding as the server believes it: a slide lives on the speed one brings and on the way down, and on level ground it runs out. Owner: L03.
// The kernel allows 17 m/s in this mode, because a long slope gives that. Without this, whoever only says "slide" would run twice as fast as a sprint for ever.
import { BODY } from '../../../shared/constants.js';
import { MOVE } from '../../../shared/physics.js';

const PUSH = 11.5;                       // m/s a slide out of a run starts with, see client/kernel/player-modes.js
const DRAG = 4.6, SLOPE = 3.2;           // friction, and how much of it a way down takes off
const GAIN = 0.55;                       // the part of the height that becomes speed
const AGAIN = 360;                       // ms: a slide sooner after the last one than any body can is the same slide
const SPARE = 1.5;                       // m/s that are never counted against anybody
const SMOOTH = 0.25;                     // reports come in bursts: the speed is the average of about four ticks

export function foot(k, motion) {
  motion.claim('slide', (room, p, m, now, dt) => {
    const rules = room.world.rules, top = MOVE.speeds.slide * rules.speed;
    let s = m.slide;
    if (!s || s.room !== room) s = m.slide = { room, at: -1e9, since: -1, v: 0, pace: 0, x: p.x, y: p.y, z: p.z };
    if (s.since !== m.since) {
      // Two slides in a row are one, or a change of mode would be a new push every time.
      const again = now - s.at < AGAIN, brought = Math.hypot(p.vx, p.vz);
      s.v = again ? s.v : brought > PUSH * rules.speed + 1 ? top : PUSH * rules.speed;
      if (!again) s.pace = 0;
      s.since = m.since; s.at = now;
      s.x = p.x; s.y = p.y; s.z = p.z;
      return true;
    }
    const drop = s.y - p.y, slip = room.voxels.info.slip[room.voxels.get(p.x, p.y - 0.1, p.z) & 1023];
    s.pace += (Math.hypot(p.x - s.x, p.z - s.z) / dt - s.pace) * SMOOTH;
    s.v = Math.sqrt(Math.max(0, s.v * s.v + 2 * rules.gravity * GAIN * drop)) - (DRAG - (drop > 0.002 ? SLOPE : 0)) * (1 - 0.9 * slip) * dt;
    s.v = Math.max(0, Math.min(top, s.v));
    s.at = now; s.x = p.x; s.y = p.y; s.z = p.z;
    return s.pace <= Math.max(BODY.sprint * rules.speed, s.v) + SPARE + room.carrySpeed(p) + room.footing(p).push;
  });
}
