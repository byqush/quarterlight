// Whoever joins from somewhere in the yard may stand with their back to it. When the countdown begins, their eyes go to where the game begins:
// the first gate, or else the nearest spark or hold point, or else the finish, or else the cabinet. Whoever has it in view already is left alone.
import { ORDER } from '../../../../shared/constants.js';

const SEEN = 0.6;                        // radians to either side of the middle of the picture
const NEAR = 6;                          // metres: whoever stands at the cabinet of a game without a goal of its own knows where they are
const TURN = 0.45;                       // seconds
const STEEP = 0.5;                       // radians up or down at most: the ground in front of the feet stays in the picture

/** The first goal of a game for somebody at a point { x, y, z }: a prop, or null. all(type) lists the props of this game. */
export function firstGoal(all, at, next = null) {
  if (next) return next;
  const nearest = list => list.reduce((best, p) => { const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2 + (p.z - at.z) ** 2; return !best || d < best.d ? { p, d } : best; }, null)?.p ?? null;
  const gates = all('logic:checkpoint').filter(p => p.data.n > 0).sort((a, b) => a.data.n - b.data.n);
  return gates[0] ?? nearest([...all('logic:pickup').filter(p => p.data.points > 0), ...all('logic:hold')]) ?? nearest(all('logic:finish'));
}
/** How far to turn from yaw and pitch to look at something: { yaw, pitch }, or null when it is in view. */
export function turnTo(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, flat = Math.hypot(dx, dz);
  if (flat < 0.5) return null;
  const turn = Math.atan2(-dx, -dz) - from.yaw, yaw = Math.atan2(Math.sin(turn), Math.cos(turn)), high = Math.atan2(to.y - from.y, flat);
  if (Math.abs(yaw) < SEEN && Math.abs(high - from.pitch) < SEEN) return null;
  return { yaw, pitch: Math.max(-STEEP, Math.min(STEEP, high)) - from.pitch };
}

export function createLook(app, now) {
  let off = null;
  const stop = () => { off?.(); off = null; };
  app.bus.on('world:leave', stop);
  return () => {
    const { id, me } = now.mine, { player } = app;
    stop();
    if (!me || !player.alive || player.mode === 'seat') return;
    const cabinet = app.props.get(id), at = { x: player.x, y: player.y, z: player.z };
    const goal = firstGoal(type => app.props.all(type).filter(p => now.owner(p) === id), at, app.props.get(me.next[0]) ?? null)
      ?? (cabinet && Math.hypot(cabinet.x - at.x, cabinet.z - at.z) > NEAR ? cabinet : null);
    const turn = goal && turnTo({ ...at, yaw: player.yaw, pitch: player.pitch }, goal);
    if (!turn) return;
    // It is added to where the eyes go, not put in its place: a hand on the mouse keeps its say.
    let t = 0, done = 0;
    off = app.engine.onUpdate(dt => {
      t = Math.min(1, t + dt / TURN);
      const k = t * t * (3 - 2 * t) - done;
      done += k;
      player.yaw += turn.yaw * k;
      player.pitch += turn.pitch * k;
      if (t >= 1) stop();
    }, ORDER.INPUT);
  };
}
