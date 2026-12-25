// The eye that leaves the body: it flies with the movement keys, turns by dragging the picture, and stays near its owner and out of the walls.
import { ORDER } from '../../../../shared/constants.js';
import { cellBoxes } from '../../../../shared/cells.js';

export const LEASH = 40;                     // metres the eye may leave the body
export const LENS = { min: 12, max: 100 };   // field of view in degrees, from top to bottom
const SPEED = 4.5, FAST = 13;                // metres per second
const ROOM = 0.24;                           // half the width of the box around the lens: more than the near plane needs
const TURN = 0.0024;                         // radians per pixel at a field of view of 72 degrees
const STILL = 5;                             // pixels a mouse may tremble and it was still a click
const TAP = { ms: 260, px: 10 };             // a finger that comes and goes like this has tapped
const JUMP = 1.5;                            // metres in one frame that no platform goes: somebody has moved us
const PATIENCE = 3;                          // seconds a body may take to find the ground under its feet
const HEART = 1.3;                           // metres above the feet from where the leash is measured
const SKIN = 0.5;                            // metres from the middle line of a body to where a lens is outside of it

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Hands on the picture itself, not on what lies over it. turn(dx, dy) in pixels while dragging, tap(x, y) for a click, wheel(notches).
 * The kernel would take the mouse or build something with the same click, so it does not hear of it. touch: fingers turn as well; without it
 * they stay with the kernel's stick and only a short tap is noticed here, on the side of the stick too.
 */
export function handsOn(canvas, { turn, tap = null, wheel = null, touch = false }) {
  let finger = null, x = 0, y = 0, far = 0, spun = 0;
  const mine = e => e.pointerType !== 'touch' || touch, stop = e => e.stopPropagation();
  const taps = new Map();                                            // finger -> where and when it came down
  const on = {
    pointerdown(e) {
      if (!touch && tap && e.pointerType === 'touch') { taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); return; }
      if (!mine(e) || finger !== null || e.button > 2) return;
      if (document.activeElement !== document.body) document.activeElement?.blur?.();
      finger = e.pointerId; x = e.clientX; y = e.clientY; far = 0;
      try { canvas.setPointerCapture(finger); } catch { /* the finger is gone already */ }
    },
    pointermove(e) {
      if (e.pointerId !== finger) return;
      const dx = e.clientX - x, dy = e.clientY - y;
      x = e.clientX; y = e.clientY;
      const was = far;
      far += Math.hypot(dx, dy);
      if (was > STILL) turn(dx, dy);
    },
    pointerup(e) {
      const short = taps.get(e.pointerId);
      if (short) {
        taps.delete(e.pointerId);
        if (performance.now() - short.t < TAP.ms && Math.hypot(e.clientX - short.x, e.clientY - short.y) < TAP.px) tap(e.clientX, e.clientY);
        return;
      }
      if (e.pointerId !== finger) return;
      finger = null;
      if (far <= STILL && e.button === 0) tap?.(e.clientX, e.clientY);
    },
    pointercancel(e) { taps.delete(e.pointerId); if (e.pointerId === finger) finger = null; },
    wheel(e) {
      if (!wheel) return;
      e.preventDefault(); e.stopPropagation();
      spun += e.deltaY * (e.deltaMode === 0 ? 1 : 33);
      const notches = Math.trunc(spun / 50);
      if (notches) { spun -= notches * 50; wheel(clamp(notches, -3, 3)); }
    },
    mousedown: stop, mouseup: stop,
  };
  for (const [type, fn] of Object.entries(on)) canvas.addEventListener(type, fn, { passive: false });
  return () => { for (const [type, fn] of Object.entries(on)) canvas.removeEventListener(type, fn); };
}

/** Is the box around the lens free of solid blocks? Exact for slabs, stairs and slopes. */
export function free(world, x, y, z, room = ROOM) {
  if (!world) return true;
  const { solid } = world.info;
  for (let cy = Math.floor(y - room); cy <= Math.floor(y + room); cy++) for (let cz = Math.floor(z - room); cz <= Math.floor(z + room); cz++) for (let cx = Math.floor(x - room); cx <= Math.floor(x + room); cx++) {
    const cell = world.get(cx, cy, cz);
    if (cell === 0 || !solid[cell & 1023]) continue;
    for (const b of cellBoxes(cell)) {
      if (x + room > cx + b[0] && x - room < cx + b[3] && y + room > cy + b[1] && y - room < cy + b[4] && z + room > cz + b[2] && z - room < cz + b[5]) return false;
    }
  }
  return true;
}

/** Moves at by dx, dy, dz as far as the blocks allow, one axis after the other, so that the eye slides along a wall. An eye that is already in a wall may leave it. */
export function glide(world, at, dx, dy, dz) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.2)), stuck = !free(world, at.x, at.y, at.z);
  for (let i = 0; i < steps; i++) {
    if (stuck || free(world, at.x + dx / steps, at.y, at.z)) at.x += dx / steps;
    if (stuck || free(world, at.x, at.y + dy / steps, at.z)) at.y += dy / steps;
    if (stuck || free(world, at.x, at.y, at.z + dz / steps)) at.z += dz / steps;
  }
}

/** Is the lens inside of this body? p: its feet, tall: its height. From in there one sees the back of the own face and nothing else. */
export function within(p, tall, at) {
  const y = clamp(at.y, p.y + 0.25, p.y + Math.max(0.3, tall - 0.12));
  return Math.hypot(at.x - p.x, at.y - y, at.z - p.z) < SKIN;
}

/** Takes the camera and the body until end(). moved(): the body was taken somewhere else. stirred(): the picture has changed. */
export function createEye(app, a, { moved, stirred }) {
  const { engine, player, input } = app, { THREE } = engine;
  const at = engine.camera.position.clone(), speed = new THREE.Vector3(), wish = new THREE.Vector3(), turn = new THREE.Euler().setFromQuaternion(engine.camera.quaternion, 'YXZ');
  const eye = { fov: engine.camera.fov, roll: 0 }, body = { x: player.x, y: player.y, z: player.z }, blend = a.calm() ? 0 : 350;
  let yaw = turn.y, pitch = turn.x, held = false, waited = 0, shown = eye.fov, tilt = 0;
  const gentle = () => shown / 72;                                   // a long lens turns slowly

  function look(dx, dy) {
    yaw -= dx;
    pitch = clamp(pitch - dy, -1.55, 1.55);
    stirred();
  }

  /** The body stands still as soon as it has ground under its feet: nobody can hang in the air. */
  function still(dt) {
    waited += dt;
    if (player.grounded || !['walk', 'air', 'glide', 'slide'].includes(player.mode) || waited > PATIENCE) { held = true; player.hold('atmos.photo', true); }
    body.x = player.x; body.y = player.y; body.z = player.z;
  }
  /** On a platform or in a tram the eye rides along. */
  function ride() {
    const dx = player.x - body.x, dy = player.y - body.y, dz = player.z - body.z;
    body.x = player.x; body.y = player.y; body.z = player.z;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < 1e-4) return;
    if (Math.hypot(dx, dy, dz) > JUMP) { moved(); return; }
    at.x += dx; at.y += dy; at.z += dz;
  }

  function fly(dt) {
    const { move } = input, up = (input.held('jump') ? 1 : 0) - (input.held('crouch') || input.held('atmos.photo.down') ? 1 : 0);
    const flat = Math.cos(pitch), sin = Math.sin(yaw), cos = Math.cos(yaw);
    wish.set(move.x * cos + move.z * sin * flat, up - move.z * Math.sin(pitch), -move.x * sin + move.z * cos * flat);
    if (wish.lengthSq() > 1) wish.normalize();
    wish.multiplyScalar(input.held('sprint') ? FAST : SPEED);
    speed.lerp(wish, 1 - Math.exp(-9 * dt));
    if (speed.lengthSq() < 1e-4) { speed.set(0, 0, 0); return; }
    glide(app.voxels.world, at, speed.x * dt, speed.y * dt, speed.z * dt);
    const dx = at.x - player.x, dy = at.y - player.y - HEART, dz = at.z - player.z, far = Math.hypot(dx, dy, dz);
    if (far > LEASH) glide(app.voxels.world, at, -dx * (1 - LEASH / far), -dy * (1 - LEASH / far), -dz * (1 - LEASH / far));
    stirred();
  }

  // Before the head of the body turns: what the hands do belongs to the eye alone.
  const quiet = engine.onUpdate(dt => {
    if (held) ride(); else still(dt);
    if (input.look.x || input.look.y) look(input.look.x * gentle(), input.look.y * gentle());
    fly(dt);
    input.look.x = input.look.y = input.move.x = input.move.z = 0;
  }, ORDER.INPUT + 0.5);

  const back = app.camera.push('atmos.photo', {
    update(cam, dt) {
      const k = 1 - Math.exp(-12 * dt);
      shown += (eye.fov - shown) * k; tilt += (eye.roll - tilt) * k;
      cam.position.copy(at);
      cam.quaternion.setFromEuler(turn.set(pitch, yaw, tilt));
      cam.fov = shown;
    },
  }, { blend, priority: 40 });

  const from = [0, 0, 0], dir = [0, 0, 0], ray = new THREE.Vector3(), ahead = new THREE.Vector3(), among = { props: true, players: true, ents: true };
  return {
    eye, at, turn: (dx, dy) => look(dx * TURN * gentle(), dy * TURN * gentle()),
    /** How far away, straight ahead, is what one sees at this place of the window (-1..1)? Infinity for the sky. */
    depthAt(x, y) {
      const { camera } = engine;
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
      ahead.set(0, 0, -1).applyQuaternion(camera.quaternion);
      from[0] = camera.position.x; from[1] = camera.position.y; from[2] = camera.position.z;
      dir[0] = ray.x; dir[1] = ray.y; dir[2] = ray.z;
      const hit = app.physics.ray(from, dir, 250, among);
      return hit ? Math.max(0.2, hit.t * ray.dot(ahead)) : Infinity;
    },
    end() { quiet(); back(); player.hold('atmos.photo', false); },
  };
}
