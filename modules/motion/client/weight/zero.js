// Weightless: one drifts, and pushes off from whatever is near. No three.js and no page in here, the tests run it in Node. Owner: W03.3.
//
// Nothing is thrown away at the border. What one brings in goes on, what one has at the way out becomes a leap, a fall or a glide.
import { BODY } from '../../../../shared/constants.js';

const DRIFT = 7, HASTE = 11;             // metres per second squared with the arms alone, and in a hurry
const OWN = 8.5;                         // the arms do not get one faster than this
const CALM = 12;                         // above this speed the air brakes: MOVE.speeds.zero is not to be scratched
const SLOW = 0.22;                       // how fast a drift dies down, per second
const PUSH = 7.5;                        // metres per second of a push with both feet
const NEAR = 0.75;                       // metres to a surface the feet still reach
const AGAIN = 0.35;                      // seconds between two pushes
const BOUNCE = 0.45;                     // of the speed comes back from a wall
const FREE = { step: 0, snap: 0, edge: false, bounce: true };
const SIDES = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function zeroMode(app, motion) {
  const p = app.player, b = p.body, from = [0, 0, 0], quiet = { volume: 1, rate: 1 };
  const wall = { x: 0, y: 0, z: 0 };
  let pushed = -9;

  /** The way off the nearest surface around the body, added up over all that are near, in wall. False in the open. */
  function surface() {
    wall.x = wall.y = wall.z = 0;
    const half = b.width / 2 - 0.05, mid = b.y + b.height / 2;
    let any = false;
    for (const [x, y, z] of SIDES) {
      const far = NEAR + (y ? b.height / 2 - half : 0), k = p.space.cast(b.x, mid, b.z, half, x * far, y * far, z * far);
      if (k >= 1) continue;
      any = true;
      wall.x -= x; wall.y -= y; wall.z -= z;
    }
    return any;
  }

  /** Along the view. Whoever looks into the wall is pushed off it instead. */
  function pushOff() {
    const d = p.look(), into = d[0] * wall.x + d[1] * wall.y + d[2] * wall.z, n = Math.hypot(wall.x, wall.y, wall.z);
    let [x, y, z] = d;
    if (into < 0.15 * n && n > 0) {
      const k = (0.15 * n - into) / (n * n) * (into < 0 ? 1.6 : 1);
      x += wall.x * k; y += wall.y * k; z += wall.z * k;
    }
    const len = Math.hypot(x, y, z) || 1, along = (b.vx * x + b.vy * y + b.vz * z) / len, gain = Math.max(0, Math.min(PUSH, CALM - along)) / len;
    b.leaveGround();
    b.vx += x * gain; b.vy += y * gain; b.vz += z * gain;
    pushed = p.clock;
    from[0] = b.x - x / len * 0.5; from[1] = b.y + 0.4 - y / len * 0.5; from[2] = b.z - z / len * 0.5;
    app.audio.play('motion:push', quiet);
    app.fx.burst('motion:push', from, { dir: [-x, -y, -z] });
    motion.rumble(0.2, 0.3, 70);
  }

  return {
    enter() {
      if (b.height < BODY.height && p.space.fits(b.x, b.y + 0.002, b.z, b.width, BODY.height)) { b.height = BODY.height; p.crouching = false; }
      p.rising = false;
      if (b.grounded) { b.leaveGround(); b.vy = Math.max(b.vy, 1.1); }       // the floor lets go
      app.audio.play('motion:weightless', quiet);
    },

    step(_, input, dt) {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), { x: side, z: back } = input.move, ahead = -back;
      const up = (input.held('jump') && p.clock - pushed > 0.3 ? 1 : 0) - (input.held('crouch') ? 1 : 0), power = input.held('sprint') ? HASTE : DRIFT;
      if (input.pressed('jump') && p.clock - pushed > AGAIN && surface()) pushOff();

      // One floats where one looks. The arms add speed only up to OWN, what is faster came from elsewhere and stays.
      const level = Math.cos(p.pitch), rise = Math.sin(p.pitch);
      let x = c * side - s * ahead * level, y = rise * ahead + up, z = -s * side - c * ahead * level;
      const wish = Math.hypot(x, y, z);
      if (wish > 0.05) {
        if (wish > 1) { x /= wish; y /= wish; z /= wish; }
        const w = Math.min(1, wish), along = (b.vx * x + b.vy * y + b.vz * z) / w, gain = clamp(OWN - along, 0, power * dt);
        b.vx += x * gain; b.vy += y * gain; b.vz += z * gain;
      }
      b.vy -= (p.here.gravity < 1 ? p.here.gravity : 0) * dt;

      const speed = Math.hypot(b.vx, b.vy, b.vz), over = speed > CALM ? (CALM + (speed - CALM) * Math.exp(-1.3 * dt)) / speed : 1, k = Math.exp(-SLOW * dt) * over;
      b.vx *= k; b.vy *= k; b.vz *= k;
      const vx = b.vx, vy = b.vy, vz = b.vz;
      p.move(dt, FREE);
      p.lean = clamp(-side * 0.1, -0.1, 0.1);

      // Bumping into something turns one around softly.
      const into = vx * b.wallX + vz * b.wallZ;
      let hard = 0;
      if (b.wall && into < -0.4) { b.vx -= b.wallX * into * BOUNCE; b.vz -= b.wallZ * into * BOUNCE; hard = -into; }
      if ((b.grounded && vy < -0.3) || (b.ceiling && vy > 0.3)) { b.leaveGround(); b.vy = -vy * BOUNCE; hard = Math.max(hard, Math.abs(vy)); } else if (b.grounded) { b.leaveGround(); b.vy = Math.max(b.vy, 0.25); }
      if (hard > 3) { quiet.volume = Math.min(0.8, hard / 14); app.audio.play('motion:coin-bump', quiet); quiet.volume = 1; }
    },

    exit() { p.rising = false; },
  };
}
