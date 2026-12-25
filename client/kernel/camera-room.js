// What the camera makes of the room it has: how far away it stands in a wide or an upright picture, over which shoulder it looks when a wall takes
// the one somebody has chosen, and when it lifts itself to look down on whoever stands right in front. The arm itself is camera-boom.js.
// No three.js and no page in here: the tests run it in Node.

const THIRD = 0.33;                               // the figure stands this far from the middle of the picture, as a part of half its width
// An upright picture is so narrow that the own head would hide whoever one talks to: there the figure stands farther from the middle, and the lens
// farther back and higher. In full from the second width per height on, nothing of it from the first.
const NARROW = { from: 1, to: 0.5, part: 0.2, back: 1.33, up: 0.6 };

const TAKEN = 0.5, FREE = 0.85;                   // parts of the way to a shoulder: less than this and a wall has it, more and it is free
const CROSS = 0.2, RETURN = 0.7;                  // seconds before it changes the shoulder on its own, and before it comes back
const TIGHT = 1.1;                                // metres behind the head: with less the figure is out of the picture, and so is everything at its feet
const MORE = 0.6;                                 // metres more there must be behind the other shoulder then, or changing would win nothing
const STAY = 0.8;                                 // seconds it goes on looking down after the last reason
const RISE = 3.5, SINK = 1.6;                     // per second
export const OVER = { up: 0.25, tilt: 0.32 };     // metres it lifts itself, and radians it looks down
const LEVEL = { up: 0.45, down: 0.9 };            // radians somebody looks up or down themselves at which it adds nothing any more
export const REACH = { ahead: 2.4, aside: 1.6, tall: 2, body: 0.5 };       // metres: who stands in there stands right in front. body: half of a machine

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const soft = t => t * t * (3 - 2 * t);

/** Writes { up, side, back } of a way of moving into want, for a picture this wide per height. shoulder: -1, 0 or 1. fov: degrees from top to bottom. */
export function frame(want, view, aspect, fov, shoulder) {
  const n = soft(clamp((NARROW.from - aspect) / (NARROW.from - NARROW.to), 0, 1)), half = Math.tan(fov * Math.PI / 360) * aspect;
  want.back = view.back * (1 + (NARROW.back - 1) * n);
  want.up = view.up + NARROW.up * n;
  want.side = shoulder * Math.min(view.side, (THIRD + NARROW.part * n) * half * want.back);
}

/** Radians the picture looks down more than the head does. A crosshair somebody moves up or down themselves never turns around. */
export function tilt(over, pitch) {
  return over * OVER.tilt * soft(clamp(1 - (pitch > 0 ? pitch / LEVEL.up : -pitch / LEVEL.down), 0, 1));
}

/**
 * True for a body at x, y, z right in front of p, who looks along yaw. wide: metres the picture shows to each side for every metre ahead. Whoever stands
 * beside a narrow one would not come into it by looking down.
 */
export function inFront(p, x, y, z, wide = Infinity) {
  const dx = x - p.x, dz = z - p.z, sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), ahead = -dx * sin - dz * cos;
  return ahead > 0.2 && ahead < REACH.ahead && Math.abs(dx * cos - dz * sin) < Math.min(REACH.aside, wide * ahead + REACH.body) && Math.abs(y - p.y) < REACH.tall;
}

export function createRoom() {
  let own = 0, crossed = false, insists = false, waited = 0, since = Infinity;

  const mine = { side: 0, back: 0 }, other = { side: 0, back: 0 };
  /** How far the lens gets beside the head, as a part of the way, and from there how many metres back. */
  function look(out, space, at, lens, aside, far) {
    const h = at.y + at.stand, sin = Math.sin(at.yaw), cos = Math.cos(at.yaw), k = space.cast(at.x, h, at.z, lens, cos * aside, 0, -sin * aside), s = Math.max(0, k * Math.abs(aside) - 0.01) * Math.sign(aside);
    out.side = k;
    out.back = k < TAKEN ? 0 : far * space.cast(at.x + cos * s, h, at.z - sin * s, lens, sin * far, 0, cos * far);
  }

  function choose(space, at, lens, want, dt, cut) {
    look(mine, space, at, lens, own * want.side, want.back);
    if (!crossed && mine.side >= FREE && mine.back >= TIGHT) { insists = false; waited = 0; return; }          // nearly always: nothing in the way
    look(other, space, at, lens, -own * want.side, want.back);
    const change = crossed ? (mine.side >= FREE && (mine.back >= TIGHT || mine.back > other.back - 0.1)) || (other.side < TAKEN && mine.side > other.side)
      : !insists && other.side >= FREE && (mine.side < TAKEN || (mine.back < TIGHT && other.back > mine.back + MORE));
    waited = change ? waited + dt : 0;
    if (change && (cut || waited > (crossed && other.side >= TAKEN ? RETURN : CROSS))) { crossed = !crossed; waited = 0; }
  }

  const room = {
    /** The shoulder it looks over now: -1, 0 or 1. */
    shoulder: 0,
    /** How much it looks down from above, 0..1. */
    over: 0,
    /** Whether it has left the chosen shoulder because of a wall. */
    get crossed() { return crossed; },
    /** Back to the chosen shoulder, wall or not, until there is room for it again. */
    insist() { crossed = false; insists = true; waited = 0; },

    /**
     * at: { x, y, z, yaw, stand }, the feet, the view and the height of the eyes. want: metres { side, back } of the whole arm, side without a sign. chosen: -1, 0 or 1.
     * free: whether it may decide anything here. faced: somebody stands right in front, see inFront. cut: arrive at once.
     */
    step(space, at, want, lens, chosen, free, faced, dt, cut) {
      if (chosen !== own) { own = chosen; crossed = insists = false; waited = 0; }
      if (!free) crossed = insists = false; else if (own) choose(space, at, lens, want, dt, cut);
      room.shoulder = crossed ? -own : own;
      const reason = free && faced && want.back * space.cast(at.x, at.y + at.stand, at.z, lens, Math.sin(at.yaw) * want.back, 0, Math.cos(at.yaw) * want.back) < TIGHT;
      since = reason ? 0 : since + dt;
      const goal = free && since < STAY ? 1 : 0;
      room.over = cut ? (reason ? 1 : 0) : goal > room.over ? Math.min(1, room.over + RISE * dt * (1.15 - room.over)) : Math.max(0, room.over - SINK * dt * (goal ? 0 : 0.15 + room.over));
      return room;
    },
  };
  return room;
}
