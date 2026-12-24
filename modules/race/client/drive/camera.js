// The eye behind the cart. It rides on the road like the cart does, looks a little more where one slides to than where the nose points, draws back and widens with
// speed, and keeps out of walls. With "Calm camera" it stays level: it stands inside of a loop and watches the cart go round. Owner: W14.1.
import { DRIVE } from '../../shared/defs/drive.js';
import { axesOf } from '../../shared/ribbon.js';

const BACK = 5.1, HIGH = 2.35, AHEAD = 6.5, OVER = 1.15;       // metres behind the cart, above it, and where the eye rests: before it and above it
const FAR = 1.3, WIDE = 13, SHOVE = 5;                         // what speed adds: metres, degrees, and degrees while something pushes
const CALM = { back: 6.8, high: 2.3, tilt: 0.2 };              // radians the horizon may lean with the road; 0.35 would be 20 degrees
const LENS = 0.24;                                             // half the box around the lens
const REST = 0.8;                                              // seconds after which a look aside goes back
const LIFTS = [0, 1.1, 2.2];                                   // metres the eye may rise to look over what stands behind the cart

const ease = (k, dt) => 1 - Math.exp(-k * dt);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function createChase(race, drive) {
  const { app } = race, { THREE } = app.engine, { cart, drawn } = drive, V = () => new THREE.Vector3();
  const dir = V(), up = V(), flat = V(), f = V(), u = V(), goal = V(), arm = V(), at = V(), look = V(), side = V(), WORLD = new THREE.Vector3(0, 1, 0), ax = {};
  let fresh = true, back = BACK, wide = 0, free = 1, lift = 0, shake = 0, dip = 0, dipSpeed = 0, aside = 0, tall = 0, idle = 0, clock = 0, tight = 0;

  /** Mouse, right stick or thumb look around; a moment later the eye comes back to the road. */
  function lookAside(dt) {
    const { look: turn } = app.input;
    if (turn.x || turn.y) { aside = clamp(aside - turn.x, -2.8, 2.8); tall = clamp(tall + turn.y * 0.6, -0.25, 0.7); idle = 0; } else idle += dt;
    if (idle > REST && Math.abs(cart.speed) > 2) { const k = ease(3.2, dt); aside -= aside * k; tall -= tall * k; }
  }

  function update(cam, dt) {
    const calm = race.calm(), base = app.settings.get('camera.fov') ?? 72;
    clock += dt;
    axesOf(drawn.q, ax);
    f.set(ax.tx, ax.ty, ax.tz); u.set(ax.ux, ax.uy, ax.uz);
    const speed = Math.hypot(cart.vx, cart.vy, cart.vz), pace = Math.min(1, speed / DRIVE.boost);
    lookAside(dt);

    // ── where to look
    goal.copy(f);
    if (cart.speed > 4 && !cart.spun) goal.multiplyScalar(0.42).add(look.set(cart.vx, cart.vy, cart.vz).multiplyScalar(0.58 / speed)).normalize();
    if (fresh) { dir.copy(goal); up.copy(u); flat.set(f.x, 0, f.z).normalize(); }
    dir.lerp(goal, ease(cart.on === 'air' ? 4 : 9, dt)).normalize();
    up.lerp(u, ease(calm ? 5 : 8, dt));
    if (up.lengthSq() < 1e-4) up.copy(u);                                            // it came down exactly on its head
    up.normalize();

    // ── how far away
    const push = !calm && cart.boost > 0 ? 1 : 0;
    wide += ((calm ? 0 : WIDE * pace * pace + SHOVE * push) - wide) * ease(push ? 7 : 3, dt);
    back += ((calm ? CALM.back : BACK + FAR * pace + 0.45 * push) - back) * ease(4, dt);
    if (calm) stayLevel(dt); else arm.copy(dir).multiplyScalar(-back).addScaledVector(up, HIGH);
    if (aside || tall) { arm.applyAxisAngle(calm ? WORLD : up, aside); arm.addScaledVector(calm ? WORLD : up, tall * 3.2); }

    // ── out of the walls
    app.physics.colliders.seek(app.net.now());
    const space = app.physics._space, hx = up.x * 1.3, hy = up.y * 1.3, hz = up.z * 1.3, dx = arm.x - hx, dy = arm.y - hy, dz = arm.z - hz;
    // One feeler with some room around it says whether anything is in the way at all. Only then the eye tries whether it sees more from higher up.
    const clear = space.voxels ? space.cast(drawn.x + hx, drawn.y + hy, drawn.z + hz, tight > 0 ? LENS * 2.2 : LENS * 1.7, dx, dy, dz) : 1;
    tight = clear < 1 ? 0.7 : Math.max(0, tight - dt);
    let rise = 0, open = 1;
    if (tight > 0) {
      const raise = cart.on === 'world' ? LIFTS.length : 1;
      open = 0;
      for (let i = 0; i < raise; i++) {
        const l = LIFTS[i], reach = way(space, hx, hy, hz, dx, dy, dz, l);
        if (reach > open + (i ? 0.14 : 0)) { open = reach; rise = l; }
        if (open > 0.98) break;
      }
    }
    lift = fresh ? rise : lift + (rise - lift) * ease(5, dt);
    if (tight > 0 && Math.abs(rise - lift) > 0.05) open = way(space, hx, hy, hz, dx, dy, dz, lift);        // on its way up it has to stay out of the wall as well
    free = open < free || fresh ? Math.max(0.12, open) : Math.min(open, free + dt * 1.6);
    if (free < 1 || lift > 0.01) arm.set(hx + dx * free, hy + (dy + lift) * free, hz + dz * free);

    // ── blows and landings
    dipSpeed += (-dip * 160 - dipSpeed * 19) * Math.min(dt, 0.03); dip = clamp(dip + dipSpeed * Math.min(dt, 0.03), -0.5, 0.2);
    shake = Math.max(0, shake - dt * (1.2 + shake * 3));
    at.set(drawn.x + arm.x, drawn.y + arm.y, drawn.z + arm.z);
    const eye = calm ? steady() : up;
    look.set(drawn.x, drawn.y, drawn.z).addScaledVector(calm ? flat : dir, aside ? AHEAD * Math.max(0, Math.cos(aside)) : calm ? 3.5 : AHEAD).addScaledVector(calm ? WORLD : up, OVER);
    if (!calm) {
      at.addScaledVector(up, dip);
      const jolt = shake * 0.16 + (push ? 0.012 : 0);
      if (jolt > 0.001) {
        side.crossVectors(dir, up);
        const a = (Math.sin(clock * 71) + Math.sin(clock * 113 + 1)) * 0.5 * jolt, b = (Math.sin(clock * 83 + 2) + Math.sin(clock * 127)) * 0.5 * jolt;
        at.addScaledVector(side, a).addScaledVector(up, b); look.addScaledVector(side, -a * 0.7).addScaledVector(up, b * 0.5);
      }
    }
    cam.position.copy(at);
    cam.up.copy(eye);
    cam.lookAt(look);
    cam.fov = clamp(base + wide, 20, 118);
    fresh = false;
  }

  /** How much of the way from the head to the eye is free when the eye stands so much higher, 0 .. 1. */
  const way = (space, hx, hy, hz, dx, dy, dz, higher) => space.cast(drawn.x + hx, drawn.y + hy, drawn.z + hz, LENS, dx, dy + higher, dz);

  /** The calm eye keeps the way it looked before the road stood up, and stands on the inner side of the loop. */
  function stayLevel(dt) {
    if (ax.uy > 0.35 && Math.abs(ax.ty) < 0.8) {
      goal.set(dir.x, 0, dir.z).normalize();
      flat.lerp(goal, ease(5, dt));
      flat.y = 0;
      if (flat.lengthSq() < 0.01) flat.copy(goal);
      flat.normalize();
    }
    arm.copy(flat).multiplyScalar(-back).addScaledVector(up, CALM.high);
  }
  /** Upright, but for a hint of the bank. */
  const steadyUp = V();
  function steady() {
    const a = Math.acos(clamp(up.y, -1, 1));
    if (up.y < 0.4 || a < 1e-3) return steadyUp.lerp(WORLD, 0.1).normalize();
    return steadyUp.copy(WORLD).lerp(up, Math.min(1, CALM.tilt * 0.6 / a)).normalize();
  }

  return {
    update,
    /** The next picture starts afresh: the cart was put somewhere else. */
    cut() { fresh = true; aside = tall = 0; dip = dipSpeed = shake = 0; },
    /** hard: metres per second. */
    jolt(hard) { shake = Math.min(1, Math.max(shake, hard / 18)); },
    land(hard) { dipSpeed -= Math.min(7, hard * 0.42); if (hard > 9) shake = Math.max(shake, Math.min(0.6, hard / 30)); },
  };
}
