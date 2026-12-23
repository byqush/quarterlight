// Where a thing stands when it is put down: the arithmetic behind the ghost at the crosshair and behind the arrows and the ring.
export const STEP = Math.PI / 12;                  // 15 degrees
export const GRID = 0.5;                           // metres
export const SCALES = [0.1, 10];                   // what the server accepts, see server/kernel/props.js
const DROP = 24;                                   // metres below the crosshair in which a floor is looked for
const AIR = 0.02;

export const snapTo = (v, step) => Math.round(v / step) * step;
/** An angle between 0 and a full turn, without the crumbs of adding up. */
export const wrap = a => { const v = a % (Math.PI * 2), w = Number((v < 0 ? v + Math.PI * 2 : v).toFixed(5)); return w > 6.28318 ? 0 : w; };
export const degrees = a => Math.round(wrap(a) * 180 / Math.PI) % 360;
const tidy = v => Number(v.toFixed(3));

/** The next size: ten percent more or less, but always over whole tens, so that 100 % is met again on the way back. */
export function nextScale(scale, step) {
  const pace = scale < 0.995 || (scale < 1.005 && step < 0) ? 0.05 : scale < 1.995 || (scale < 2.005 && step < 0) ? 0.1 : 0.5;
  return Math.min(SCALES[1], Math.max(SCALES[0], tidy(snapTo(scale + step * pace, pace))));
}

/** The yaw that turns the front of a thing (+Z) towards somebody who looks along (dx, dz), in quarter turns. */
export const towards = (dx, dz) => snapTo(Math.atan2(-dx, -dz), Math.PI / 2);

/**
 * aim: what the crosshair rests on, see client/aim.js. def: the thing. spin: radians added by the player. snap: keep to the half metre.
 * floor(x, y, z, far): height of the ground below a point, or null. on: things may be put on other things.
 * Writes into out: x, y, z, yaw, ok, why (words for what is wrong, '' when it can stand there).
 */
export function spotFor(aim, def, { spin = 0, scale = 1, snap = false, floor, inside }, out) {
  const [w, h, d] = (def.size ?? [1, 1, 1]).map(v => v * scale), [nx, ny, nz] = aim.normal, wall = aim.kind !== 'air' && ny === 0;
  out.ok = false;
  out.why = '';
  if (aim.kind === 'none') { out.why = 'Too far away'; return out; }
  let [x, y, z] = aim.point;
  if (def.mount === 'wall') {
    out.yaw = wall ? wrap(Math.atan2(nx, nz)) : wrap(towards(aim.dir[0], aim.dir[2]));
    y -= h / 2;
    if (snap) { y = snapTo(y, GRID); if (nx) z = snapTo(z, GRID); else x = snapTo(x, GRID); }
    if (!wall) { y = aim.point[1]; out.why = 'This one needs a wall behind it'; }
  } else {
    out.yaw = wrap(towards(aim.dir[0], aim.dir[2]) + spin);
    if (wall) { const deep = Math.min(d, w) / 2 + AIR; x += nx * deep; z += nz * deep; }        // beside the wall, not inside it
    if (snap) { x = snapTo(x, GRID); z = snapTo(z, GRID); }
    if (ny !== 1 || aim.kind === 'air' || snap) {
      const ground = floor(x, y + (ny === 1 && aim.kind !== 'air' ? AIR * 2 : -AIR), z, DROP);
      if (ground === null) out.why = 'Nothing to stand on'; else y = ground;
    }
  }
  out.x = tidy(x); out.y = tidy(y); out.z = tidy(z);
  if (!out.why && !inside(out.x, out.y + 0.01, out.z)) out.why = 'The world ends here';
  out.ok = !out.why;
  return out;
}

/** The solid boxes of a thing touch the box of a body? body: { x, y, z, half, height }. Only then somebody would be stuck in it. */
export function traps(def, p, body) {
  if (def.colliders === 'none') return false;
  const [w, h, d] = def.size ?? [1, 1, 1], list = Array.isArray(def.colliders) ? def.colliders : [{ c: [0, h / 2, 0], h: [w / 2, h / 2, d / 2] }], cos = Math.cos(p.yaw), sin = Math.sin(p.yaw), k = p.scale;
  const dx = body.x - p.x, dz = body.z - p.z, lx = dx * cos - dz * sin, lz = dx * sin + dz * cos, r = body.half * 1.2;
  return list.some(b => Math.abs(lx - b.c[0] * k) < b.h[0] * k + r && Math.abs(lz - b.c[2] * k) < b.h[2] * k + r && p.y + (b.c[1] + b.h[1]) * k > body.y + 0.3 && p.y + (b.c[1] - b.h[1]) * k < body.y + body.height);
}
