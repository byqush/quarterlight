// What somebody can see and walk up to from where they stand. A mark that points through a wall is worse than none.
const ROOF = 30;                  // metres above a thing in which something solid counts as a roof
const FORGIVEN = 0.9;             // the last stretch of a look, because things stand on and in blocks (as in client/kernel/interact.js)
const REMEMBER_MS = 8000;         // what was seen a moment ago is still there when a lamp post stands in the way
const HOOD = 4;                   // metres around a door: a meter of Amalgam that hangs there

export function createSight(app) {
  const up = [0, 1, 0], from = [0, 0, 0], way = [0, 0, 0];
  let last = null, lastAt = -Infinity;

  const blocked = (o, d, far) => !!app.voxels?.world?.raycast(o, d, far);
  const high = p => (app.reg.props.get(p.type)?.size?.[1] ?? 1) * (p.scale || 1);
  function covered(x, y, z) { from[0] = x; from[1] = y; from[2] = z; return blocked(from, up, ROOF); }
  function free(p, eye) {
    way[0] = p.x - eye[0]; way[1] = p.y + Math.min(high(p) * 0.6, 1.4) - eye[1]; way[2] = p.z - eye[2];
    const d = Math.hypot(way[0], way[1], way[2]);
    return d < 1 || !blocked(eye, way, d - FORGIVEN);
  }

  /** The picture is taken over the shoulder: beside a corner the eye sees a thing that is behind the wall on the screen. */
  function lens() { const m = app.engine.camera?.matrixWorld?.elements; return m ? [m[12], m[13], m[14]] : app.player.eye(); }

  return {
    /** Is the player under a roof? Then what else is under one may be in the same room. */
    inside() { const { player } = app; return covered(player.x, player.y + 2.2, player.z); },
    /** Does the sky stand over this thing? */
    open: p => !covered(p.x, p.y + high(p) + 0.3, p.z),
    /** A free line from the eye to it. The one thing that is kept, the target of the mark, stays seen for a while. */
    seen(p, now, kept) {
      if (free(p, app.player.eye())) { if (p === kept) { last = p; lastAt = now; } return true; }
      return p === kept && p === last && now - lastAt < REMEMBER_MS;
    },
    /** Does nothing solid stand before it on the screen either? */
    shown: p => free(p, lens()),
    /** A door Amalgam has put its meter on: nobody is told to walk in there now. */
    hooded: door => app.props.all('folk:meter').some(m => Math.hypot(m.x - door.x, m.z - door.z) < HOOD),
  };
}
