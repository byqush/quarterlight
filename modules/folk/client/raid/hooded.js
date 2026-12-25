// While a hood hangs on a door, the key does not lead through that door: a target of our own lies exactly over "Step through" and turns whoever presses to the meter.
// In the lesson of a player it lies over both of their doors, the one in the ring and the one under the coin, and shows them the Collector until his hood hangs.
// Walking in on foot stays possible. No picture and no request here, so the tests can ask it. Owner: L19.

const RING = 'core:portal', OWN = 'hub:own-door';
const SAME = 0.5;                             // metres: a meter prop stands exactly where its door stands
const ARM = 1.1;                              // metres to each side of its middle where looking at a door counts, as in the kernel
const TURN = 0.2;                             // seconds until one looks at it
const FACED = 0.96;                           // the cosine from which on one looks at it already, and turning would do nothing
const METER = 'Turn to the meter', MAN = 'Turn to the Collector';

/** meters: the map of client/raid.js. visit(): the lesson that is going on here, { door, hood, man, mine }, or null. */
export function createHooded(folk, { meters, visit }) {
  const { app } = folk, covers = new Map(), aim = [0, 0, 0];      // door prop id -> { off, prop, to, label, target }
  let left = 0, yaw = 0, pitch = 0;           // of a turn that is going on

  /** The point one is turned to: the dial, or the face of the man who brings it. Answers false when there is nothing to look at yet. */
  function point(c) {
    const { hood, man } = c;
    if (hood) { aim[0] = hood.at[0]; aim[1] = hood.at[1]; aim[2] = hood.at[2]; return true; }
    const p = man?.figure.pose;
    if (!p || !Number.isFinite(p.x)) return false;
    aim[0] = p.x; aim[1] = p.y + 1.5; aim[2] = p.z;
    return true;
  }
  function turn(c) {
    if (!point(c)) return;
    const { player } = app, eye = player.eye(), x = aim[0] - eye[0], y = aim[1] - eye[1], z = aim[2] - eye[2];
    yaw = Math.atan2(-x, -z) - player.yaw;
    yaw -= Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;                    // the short way round
    pitch = Math.atan2(y, Math.hypot(x, z)) - player.pitch;
    left = folk.calm() ? 1e-6 : TURN;
  }

  /** The same place, box and reach as the prompt of the door has (propUse in client/kernel/props.js), one rank above it. */
  function lay(prop, about) {
    const old = covers.get(prop.id);
    if (old) { old.hood = about.hood; old.man = about.man; return; }
    const def = app.reg.props.get(prop.type), [w, h, d] = def?.size ?? [1, 1, 1], k = prop.scale || 1, c = { prop, ...about, reach: (def?.range ?? 3) + Math.max(w, d) * 0.4 * k };
    covers.set(prop.id, c);
    c.off = app.interact.add({
      id: `folk:hood:${prop.id}`, priority: 1, range: c.reach, at: [prop.x, prop.y + Math.min(h * 0.6, 1.4) * k, prop.z], box: { c: [prop.x, prop.y + h * k / 2, prop.z], h: [Math.min(w * k / 2, ARM), h * k / 2, Math.min(d * k / 2, ARM)], yaw: prop.yaw },
      label: () => (c.hood ? METER : MAN), run: () => turn(c),
    });
  }
  function lift(id) { covers.get(id)?.off?.(); covers.delete(id); }

  return {
    /** Looks which doors are covered now. Asked at every change, and a few times a second. */
    look() {
      const v = visit(), mine = v?.mine ? v : null, now = new Set();
      const put = (prop, about) => { if (!prop) return; now.add(prop.id); lay(prop, about); };
      if (mine) for (const prop of [mine.door, ...app.props.all(OWN)]) put(prop, { hood: mine.hood, man: mine.man });
      for (const m of meters.values()) if (!m.prop.data.post) put(app.props.all(RING).find(d => Math.hypot(d.x - m.prop.x, d.z - m.prop.z) < SAME), { hood: m, man: null });
      for (const id of [...covers.keys()]) if (!now.has(id)) lift(id);
    },
    /** Is this the prompt of a covered door? The kernel looks only at every fourth picture, and a hood falls faster than that. */
    covers: id => typeof id === 'string' && id.startsWith('prop:') && covers.has(id.slice(5)),
    /** Does somebody at this door look at the meter already, only from too far away? Then the key has nothing to do. */
    faced() {
      if (!covers.size) return false;
      const eye = app.player.eye(), { yaw } = app.player;                    // where the picture looks, as turn() leaves it. look() bends towards whatever is near the crosshair, over the shoulder by 20 degrees
      for (const c of covers.values()) {
        if (Math.hypot(c.prop.x - eye[0], c.prop.z - eye[2]) > c.reach || !point(c)) continue;
        const x = aim[0] - eye[0], z = aim[2] - eye[2];
        if ((-Math.sin(yaw) * x - Math.cos(yaw) * z) / (Math.hypot(x, z) || 1) > FACED) return true;
      }
      return false;
    },
    update(dt) {
      if (left <= 0) return;
      const { player } = app, k = Math.min(1, dt / left);
      player.yaw += yaw * k; player.pitch += pitch * k;
      yaw -= yaw * k; pitch -= pitch * k; left -= dt;
    },
    clear() { for (const id of [...covers.keys()]) lift(id); left = 0; },
  };
}
