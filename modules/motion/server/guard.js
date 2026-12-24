// The kernel checks how fast and how high somebody moves. This checks whether the way they claim to move is possible where they are:
// nobody grinds without a rail, swings without a line, floats where things fall, or glides uphill. Owner: L03, frozen.
import { MSG } from '../shared/ids.js';

const PATIENCE = 0.7;                    // seconds a claim may look wrong: reports, things and the line come a little late
const FORGET = 0.5;                      // how fast that is forgiven, per second

export function createGuard(k) {
  const claims = new Map();
  const memory = p => (p.data.motion ??= { mode: '', since: 0, bad: 0, x: p.x, y: p.y, z: p.z, denied: new Map() });

  /**
   * claim(mode, fn(room, player, m, now, dt)): true when this player may be in this mode right now. A mode with several claims is fine when one of them says yes;
   * a mode without claims is not looked at. m is the memory of the player: m.since is when the mode began, and parts may keep their own fields in it (m.air, m.lines, m.weight).
   */
  function claim(mode, fn) { if (claims.has(mode)) claims.get(mode).push(fn); else claims.set(mode, [fn]); }

  function look(room, p, now, dt) {
    const m = memory(p);
    if (m.room !== room) { m.room = room; m.mode = ''; m.bad = 0; m.x = p.x; m.y = p.y; m.z = p.z; }
    if (m.mode !== p.mode) { m.mode = p.mode; m.since = now; }
    const list = claims.get(p.mode);
    let ok = !list || room.mayFly(p.user);
    for (let i = 0; !ok && i < list.length; i++) ok = list[i](room, p, m, now, dt);
    if (ok) {
      m.bad = Math.max(0, m.bad - FORGET * dt);
      if (m.bad === 0) { m.x = p.x; m.y = p.y; m.z = p.z; }
      return;
    }
    if ((m.bad += dt) < PATIENCE) return;
    m.bad = 0;
    k.metrics.count(`motion.refused.${p.mode}`);
    k.log.debug(`${p.name}: "${p.mode}" is not possible here`);
    p.teleport(m.x, m.y, m.z, undefined, 'refused');
  }

  /** what: 'glide' or 'hook'. False while the rules of the world or a game forbid it. */
  function may(p, what) {
    if (!p.room.world.rules.glide || (what === 'hook' && p.data.logicGame)) return false;
    for (const list of memory(p).denied.values()) if (list.includes(what)) return false;
    return true;
  }
  /** Takes away 'glide' or 'hook' while a reason exists: deny(player, 'race', ['hook']), later deny(player, 'race', null). Ends when the player leaves the room. */
  function deny(p, id, what) {
    const { denied } = memory(p);
    if (what?.length) denied.set(id, what); else if (!denied.delete(id)) return;
    p.send(MSG.deny, { id, what: what?.length ? what : null });
  }

  k.bus.on('room:open', ({ room }) => {
    room.onTick((dt, now) => { for (const p of room.players.values()) look(room, p, now, dt); });
  });
  k.bus.on('room:back', ({ player }) => { for (const [id, what] of memory(player).denied) player.send(MSG.deny, { id, what }); });

  return { claim, may, deny };
}
