// The arm that carries the camera: from the head up, over to the shoulder, then back. It never leaves the open: each of the three stretches is
// swept with a small box around the lens, so there is always a free way from the head to the camera and it never looks out of a block.
//
// So that walls do not jerk it, the arm feels ahead: where head and view will be in a moment, and a little to all sides of now. What it finds
// there may be as far away as it can still shorten itself until then. What nobody can foresee, like a beam that a sudden jump puts in the way, does
// not cut the picture either: while the lens itself is in the open it flies to its new place in a moment (see glide). No three.js and no page in
// here: the tests run it in Node.

const FAST = { up: 4, side: 4.6, back: 9, all: 10.5 };        // metres per second at which the arm gives way
const SLOW = { up: 2.6, side: 4.2, back: 4.2 };               // and at which it stretches again
const EASE = { up: 6, side: 8, back: 5 };          // softly into the wished length, per second
const REST = 0.14;                                 // seconds it stays short after the last wall, or a row of posts would pump it
const AHEAD = [0.034, 0.07, 0.11, 0.155, 0.205, 0.26, 0.33];       // seconds
const FEELERS = [0.1, 0.22, 0.42, 0.75];           // radians to each side of the view, and half of it above and below
const STEPS = [[0.1, 0], [0.24, 0.05], [0.5, 0.11]];           // metres somebody who stands still may be away from here, and the seconds that takes at least
const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]];       // down a stair it goes faster
const TURN = 1.2;                                  // radians per second somebody may start to turn without a warning
const HAIR = 0.003;                                // metres
const SLIP = 0.1;                                  // metres the lens may be pushed down or up at once in what is foreseen
const HEAD = 0.25;                                 // half the box that stands for the head in a future place
const OVER = 0.42;                                 // squeezed to the middle, the camera looks over the head instead, metres
const GLIDE = 11;                                  // metres per second at which the lens makes up for a cut, the movement of the arm itself included
const ASIDE = [0.08, 0.16, 0.26];                  // metres it may dodge an edge that brushes it on the way
const SIDES = [[0, -1, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
const STUCK = 0.3;                                 // seconds after which it gives that up and jumps
const CUT = 0.05;                                  // metres it may be moved at once without anybody noticing
const WORTH = 0.25;                                // metres of distance the shoulder gives in for
const STILL = { move: 0.06, turn: 0.04 };          // metres and radians within which somebody stands still
const FRONT = 1.3;                                 // free space the shoulder wants in front of it, or a corner would fill the picture

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k, dt) => 1 - Math.exp(-k * dt);

/** One step from a towards b: soft at the end, never faster than most metres per second. */
function towards(a, b, k, most, dt) {
  const d = (b - a) * ease(k, dt), m = most * dt;
  return a + clamp(d, -m, m);
}

export function createBoom() {
  const now = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, then = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, speed = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const got = { up: 0, side: 0, back: 0, far: 0, tilt: 1, x: 0, y: 0, z: 0 };
  const late = { x: 0, y: 0, z: 0 };                 // how far the lens is still from the end of the arm, after a cut
  let stuck = 0;                                     // seconds the lens has not come nearer: a pane it cannot pass lies between
  let moved = 0;                                     // metres the arm has changed in this step, without turning
  let up = 0, side = 0, back = 0, tilt = 1, rest = 0, room = 1, space = null, half = 0.2, low = 1, stand = 1.6, height = 1;

  // Where the shoulder last had to give in, and how much of it was left. For whoever stands still there that stays true: trying again and again would shake the picture.
  const gave = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, side: Infinity };
  const still = () => Math.abs(now.x - gave.x) + Math.abs(now.y - gave.y) + Math.abs(now.z - gave.z) < STILL.move && Math.abs(now.yaw - gave.yaw) + Math.abs(now.pitch - gave.pitch) < STILL.turn;

  /** The part of a way the lens can go. It stops a hair before the wall: touching it, it would catch on every seam between two blocks. */
  function go(x, y, z, dx, dy, dz) {
    const t = space.cast(x, y, z, half, dx, dy, dz);
    return t === 1 ? 1 : Math.max(0, t - HAIR / Math.hypot(dx, dy, dz));
  }

  /**
   * The arm as far as it can go from a head at x, y, z with this view. u is measured from the eyes, s to the right, b against the view, of
   * whose rise or fall only the part v is used. slip: metres it may miss of that rise and still go on level, edge: metres it may be moved to pass one.
   */
  function reach(x, y, z, yaw, pitch, u, s, b, v, slip = Infinity, edge = 0) {
    const c = Math.cos(yaw), n = Math.sin(yaw), level = Math.cos(pitch), rise = stand + u - low;
    y += low;
    const free = rise * go(x, y, z, 0, rise, 0);
    y += free;
    got.up = u - (rise - free);
    got.side = s;
    if (Math.abs(s) > 0.005) {
      got.side = s * go(x, y, z, c * s, 0, -n * s);
      x += c * got.side; z -= n * got.side;
    }
    got.back = got.far = 0; got.tilt = v;
    if (b > 0.005) {
      const dx = n * level * b, dy = -Math.sin(pitch) * b * v, dz = c * level * b, k = go(x, y, z, dx, dy, dz), rest = 1 - k;
      // Under a low ceiling and close to the floor it goes on level instead of ending at the first touch.
      const on = k < 1 && dy !== 0 && Math.abs(dy) * rest < slip ? rest * go(x + dx * k, y + dy * k, z + dz * k, dx * rest, 0, dz * rest) : 0, all = k + on;
      // An edge in the way, of a lintel or a step: level from the start may pass where the slope catches on it.
      const flat = all < 0.95 && dy !== 0 && Math.abs(dy) * all < edge ? go(x, y, z, dx, 0, dz) : 0, under = flat > all + 0.05 && (flat - all) * b > Math.abs(dy) * all;
      const far = under ? flat : all, fall = under ? 0 : k;
      x += dx * far; y += dy * fall; z += dz * far;
      got.back = b * far;
      got.far = b * (far * level * level + fall * v * (1 - level * level));
      if (under) got.tilt = 0; else if (on > 0) got.tilt = v * k / all;
    }
    got.x = x; got.y = y; got.z = z;
  }

  /** Shortens the goals to what was found at a place one reaches in t seconds. */
  const goal = { up: 0, side: 0, back: 0, tilt: 1 };
  function heed(t) {
    if (got.up < goal.up - 1e-4) goal.up = Math.min(goal.up, got.up + FAST.up * t);
    const most = Math.abs(got.side) + FAST.side * t;
    if (Math.abs(goal.side) > most) goal.side = Math.sign(goal.side) * most;
    if (got.tilt < goal.tilt) goal.tilt = Math.min(goal.tilt, got.tilt + FAST.up * t / height);
    if (got.back < goal.back - 1e-4) { const b = got.back + FAST.back * t; if (b < goal.back) { goal.back = b; rest = REST; } }
  }

  /** The arm at a place one reaches in t seconds. It counts as level only as far as it can get level until then. */
  function foresee(x, y, z, yaw, pitch, s, t) {
    reach(x, y, z, yaw, pitch, goal.up, s, goal.back, goal.tilt);
    const need = got.tilt, can = tilt - FAST.up * t / height;
    if (need >= can - 0.01) return;
    reach(x, y, z, yaw, pitch, goal.up, s, goal.back, can, SLIP);
    got.tilt = need;
  }

  /**
   * One question: could the arm keep its length at this place in t seconds? If a wall beside the shoulder is what is in the way, the shoulder
   * gives in and not the distance, so in an alley one stays behind the figure instead of in its neck.
   */
  function ask(x, y, z, yaw, pitch, t) {
    foresee(x, y, z, yaw, pitch, goal.side, t);
    const first = got.back;
    if (first < goal.back - WORTH && Math.abs(goal.side) > 0.12) {
      for (let k = 0.7; k > 0; k -= 0.23) {
        foresee(x, y, z, yaw, pitch, goal.side * k, t);
        if (got.back >= goal.back - 0.03 || got.back > first + 1.2) { heed(t); return; }
      }
      foresee(x, y, z, yaw, pitch, goal.side, t);
    }
    heed(t);
  }

  /** How much of the shoulder has open space in front of it, 0..1. A wall that is in front of the head as well says nothing. */
  function openFront(x, y, z, yaw, s) {
    const c = Math.cos(yaw), n = Math.sin(yaw), h = y + stand;
    if (Math.abs(s) < 0.1 || space.cast(x, h, z, 0.1, -n * FRONT, 0, -c * FRONT) < 1) return 1;
    for (let k = 1; k > 0.1; k -= 0.25) {
      const w = s * k;
      if (space.cast(x, h, z, 0.1, c * w, 0, -n * w) === 1 && space.cast(x + c * w, h, z - n * w, 0.1, -n * FRONT, 0, -c * FRONT) === 1) return k;
    }
    return 0;
  }

  /**
   * After the last word of reach(): where the whole arm would have been, had nothing come in the way. When the end of the arm has moved farther from there
   * than one step of the eye, the lens follows it through the open air instead of jumping. It never enters a block on the way: what is solid
   * between the two is left out.
   */
  function glide(u, s, b, v, dt) {
    const c = Math.cos(now.yaw), n = Math.sin(now.yaw), level = Math.cos(now.pitch) * b;
    const dx = now.x + c * s + n * level - got.x, dy = now.y + stand + u - Math.sin(now.pitch) * b * v - got.y, dz = now.z - n * s + c * level - got.z;
    if (Math.hypot(dx, dy, dz) > CUT) { late.x += dx; late.y += dy; late.z += dz; }
    const d = Math.hypot(late.x, late.y, late.z);
    if (d === 0) { stuck = 0; return; }
    const { x, y, z } = late, step = Math.max(2, GLIDE - moved / Math.max(dt, 1e-3)) * dt;
    if (stuck < STUCK) for (let left = d - step; left > 0.02; left -= 0.1) if (settle(x * left / d, y * left / d, z * left / d)) { stuck = Math.hypot(late.x, late.y, late.z) > d - step / 4 ? stuck + dt : 0; return; }
    stuck = 0;
    late.x = late.y = late.z = 0;
  }

  /** Leaves the lens this far from the end of the arm, or a hand's breadth beside that, if it is in the open there. */
  function settle(x, y, z) {
    const free = (ax, ay, az) => {
      if (!space.fits(got.x + ax, got.y + ay - half, got.z + az, 2 * half, 2 * half)) return false;
      late.x = ax; late.y = ay; late.z = az;
      return true;
    };
    if (free(x, y, z)) return true;
    for (const by of ASIDE) for (const w of SIDES) if (free(x + w[0] * by, y + w[1] * by, z + w[2] * by)) return true;
    return false;
  }

  const boom = {
    /** Where the lens is, and how long the three stretches are: above the eyes, to the right (negative: left), behind. */
    x: 0, y: 0, z: 0, up: 0, side: 0, back: 0,
    /** Metres along the view from the lens to the plane of the head. */
    far: 0,

    /**
     * from: { x, y, z, yaw, pitch, stand, height }, the feet, the view, the height of the eyes and of the body.
     * want: { up, side, back }. lens: half the box around the lens. nod: a small movement of the head that is not smoothed. cut: arrive at once.
     */
    step(where, from, want, lens, nod, dt, cut) {
      space = where; half = lens; stand = from.stand;
      low = Math.min(stand * 0.7, from.height - 0.35);
      now.x = from.x; now.y = from.y; now.z = from.z; now.yaw = from.yaw; now.pitch = from.pitch;
      if (cut) {
        up = want.up; side = want.side; back = want.back; tilt = 1; rest = 0; room = 1; gave.side = Infinity;
        late.x = late.y = late.z = 0;
        for (const k in speed) speed[k] = 0;
      } else if (dt > 0) {
        const k = ease(32, dt);
        for (const a in speed) {
          let d = now[a] - then[a];
          if (a === 'yaw' && Math.abs(d) > Math.PI) d -= Math.sign(d) * 2 * Math.PI;
          speed[a] += (d / dt - speed[a]) * k;
        }
      }
      Object.assign(then, now);

      const third = want.back > 0.01 || back > 0.03 || Math.abs(side) > 0.03;
      const u0 = up, s0 = side, b0 = back, v0 = tilt;
      if (!cut && third) stretch(want, dt);
      moved = Math.hypot(Math.abs(up - u0) + Math.abs(tilt - v0) * Math.abs(Math.sin(now.pitch)) * back, side - s0, back - b0);
      const s = side, b = back, v = tilt, u = up + nod;
      reach(now.x, now.y, now.z, now.yaw, now.pitch, u, s, b, v, Infinity, SLIP);        // the last word: here and now, whatever was foreseen
      if (got.back < back - 0.002) rest = REST;
      up = Math.min(up, got.up - nod); side = got.side; back = got.back; tilt = got.tilt;
      if (!cut) glide(u, s, b, v, dt);
      boom.x = got.x + late.x; boom.y = got.y + late.y; boom.z = got.z + late.z;
      boom.up = up; boom.side = side; boom.back = back; boom.tilt = tilt;
      const level = Math.cos(now.pitch);
      boom.far = Math.max(0, got.far + late.x * Math.sin(now.yaw) * level - late.y * Math.sin(now.pitch) + late.z * Math.cos(now.yaw) * level);
      return boom;
    },
  };

  /** True when a longer rise or shoulder would push the lens against something that is not in the way now: behind a door, beside an edge. */
  function shuts(u, s, b, v = tilt) {
    const { x, y, z, yaw, pitch } = now;
    reach(x, y, z, yaw, pitch, up, side, b, tilt, Infinity, SLIP);
    const has = got.back - 0.04, a = s - side, k = u - up, t = v - tilt;
    for (let i = 1; i <= 3; i++) {
      reach(x, y, z, yaw, pitch, up + k * i, side + a * i, b, Math.min(1, tilt + t * i), Infinity, SLIP);
      if (got.back < has || (t && got.tilt < v - 0.02)) return true;
    }
    return false;
  }

  function stretch(want, dt) {
    const { x, y, z, yaw, pitch } = now;
    room = towards(room, openFront(x, y, z, yaw, want.side), 9, 4, dt);
    const wide = want.side * room, pushed = want.side ? 1 - clamp(side / want.side, 0, 1) : 0;
    rest = Math.max(0, rest - dt);
    goal.up = towards(up, want.up + OVER * pushed * pushed, EASE.up, SLOW.up, dt);
    goal.side = towards(side, wide, EASE.side, SLOW.side, dt);
    if (gave.side < Infinity && (!still() || side * want.side <= 0)) gave.side = Infinity;
    if (Math.abs(goal.side) > gave.side && Math.abs(goal.side) > Math.abs(side)) goal.side = side;
    goal.back = want.back < back ? towards(back, want.back, EASE.back, FAST.back, dt) : rest > 0 ? back : towards(back, want.back, EASE.back, SLOW.back, dt);

    height = Math.max(0.3, Math.abs(Math.sin(pitch)) * back);                      // metres the tilt stands for
    goal.tilt = towards(tilt, 1, EASE.up, SLOW.up / height, dt);

    // Depth counts for more than the shoulder: coming out of a door the lens stays in line with it until the wall is far enough behind.
    if (goal.tilt > tilt && shuts(up, side, goal.back, goal.tilt)) goal.tilt = tilt;
    if (goal.up > up && shuts(goal.up, side, goal.back, goal.tilt)) goal.up = up;
    if (Math.abs(goal.side) > Math.abs(side) && shuts(goal.up, goal.side, goal.back, goal.tilt)) goal.side = side;

    // Something found between two moments may come right after the first of them, so that is the time there is to give way.
    let before = 0;
    for (let i = 0; i < AHEAD.length; i++) {
      const t = AHEAD[i], dx = speed.x * t, dy = speed.y * t, dz = speed.z * t, free = space.cast(x, y + low, z, HEAD, dx, dy, dz);
      ask(x + dx * free, y + dy * free, z + dz * free, yaw + clamp(speed.yaw * t, -1.3, 1.3), clamp(pitch + clamp(speed.pitch * t, -0.8, 0.8), -1.57, 1.57), before);
      before = t;
    }
    for (let i = 0; i < WAYS.length; i++) {
      const w = WAYS[i];
      for (let k = 0; k < STEPS.length; k++) {
        const far = STEPS[k][0] * (w[1] ? 2.4 : 1), free = w[1] ? 1 : space.cast(x, y + low, z, HEAD, w[0] * far, 0, w[2] * far);
        ask(x + w[0] * far * free, y + w[1] * far, z + w[2] * far * free, yaw, pitch, STEPS[k][1]);
        if (free < 1) break;
      }
    }
    before = 0;
    for (let i = 0; i < FEELERS.length; i++) {
      const a = FEELERS[i];
      for (let k = 0; k < 4; k++) {
        ask(x, y, z, k < 2 ? yaw + (k ? a : -a) : yaw, k < 2 ? pitch : clamp(pitch + (k === 2 ? a : -a) * 0.5, -1.57, 1.57), before);
      }
      before = a / TURN;
    }
    // What was foreseen shortens the arm quickly but evenly. Only reach() of this very moment may cut.
    const u = Math.max(goal.up - up, -FAST.up * dt), v = Math.max(goal.tilt - tilt, -FAST.up * dt / height), s = clamp(goal.side - side, -FAST.side * dt, FAST.side * dt), b = Math.max(goal.back - back, -FAST.back * dt);
    const k = Math.min(1, FAST.all * dt / Math.max(1e-6, Math.hypot(Math.abs(u) + Math.abs(v) * height, s, b)));
    const had = Math.abs(side);
    up += u * k; tilt += v * k; side += s * k; back += b * k;
    if (Math.abs(side) < had - 1e-3 && Math.abs(wide) >= had) { gave.x = x; gave.y = y; gave.z = z; gave.yaw = yaw; gave.pitch = pitch; gave.side = Math.abs(side); }
  }

  return boom;
}
