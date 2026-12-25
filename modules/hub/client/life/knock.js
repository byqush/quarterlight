// Knocking at the closed front doors. One target for all of them, which moves along to the door one looks at: fifty things that could be used would cost
// more, and each of them would ask for the key. It has the lowest rank there is, so a knock never wins over something that does something.
import { WAYS } from '../../shared/defs/post.js';
import { answer, nameOver } from '../../shared/knock.js';

const RANGE = 3.6, HIGH = 1.25;                 // metres: from the eye to the door, as for any thing of its size, and where a hand knocks
const LOOKS = 0.6;                              // how straight one looks at the door: whoever walks past is not asked
const CLOSE = 1.6;                              // metres: right at the door
const OUT = 0.1;                                // metres: the point lies a little before the leaf
const LAST_OF_ALL = -1;

export function createKnock(hub) {
  const { app } = hub, tuppenny = WAYS.find(way => way.id === 'tuppenny');
  let last = null;

  hub.whileInCity(() => {
    const times = new Map(), at = [0, 0, 0];
    let doors = null, door = null;
    const list = () => app.props.all('hub:door').filter(p => !p.data.open);
    const changed = ({ prop }) => { if (prop.type === 'hub:door') doors = null; };

    function faces(p) {
      const eye = app.player.eye(), s = Math.sin(p.yaw), c = Math.cos(p.yaw), dx = p.x + s * OUT - eye[0], dz = p.z + c * OUT - eye[2], far = Math.hypot(dx, dz);
      if (dx * s + dz * c >= 0) return false;                                                // from the street, not through the house
      // the crosshair rests past the shoulder: right at a wall that is a point far to the side, so there it counts which way one stands
      if (far < CLOSE) return Math.cos(app.player.yaw - p.yaw) > LOOKS;
      const look = app.player.look();
      return look[0] * dx + look[2] * dz > LOOKS * far * Math.hypot(look[0], look[2]);
    }
    /** The nearest closed door that one looks at, for two of them may stand side by side; without such a one simply the nearest. */
    function nearest() {
      doors ??= list();
      const { x, y, z } = app.player;
      let best = Infinity, seen = Infinity, faced = null;
      door = null;
      for (let i = 0; i < doors.length; i++) {
        const p = doors[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
        if (d < best) { best = d; door = p; }
        if (d < RANGE * RANGE && d < seen && faces(p)) { seen = d; faced = p; }
      }
      door = faced ?? door;
      if (!door) return null;
      at[0] = door.x + Math.sin(door.yaw) * OUT; at[1] = door.y + HIGH; at[2] = door.z + Math.cos(door.yaw) * OUT;
      return at;
    }
    const facing = () => !!door && app.player.mode !== 'seat' && faces(door);
    function knock() {
      const n = times.get(door.id) ?? 0, name = nameOver(door, app.props.all('hub:sign')), way = hub.ledTo?.() ?? null, taken = way !== null && way !== tuppenny.id;
      const text = answer(door, { ...name, taken }, n, last);
      times.set(door.id, n + 1);
      app.audio.play('hub:knock', { at: [...at] });
      if (name.game && !taken) hub.lead?.(tuppenny, text, last); else app.ui.toast(text, { icon: 'door-closed', instead: last ?? undefined });
      last = text;
    }

    const offs = [app.bus.on('prop:add', changed), app.bus.on('prop:remove', changed),
      app.interact.add({ id: 'hub:knock', at: nearest, range: RANGE, label: 'Knock', priority: LAST_OF_ALL, enabled: facing, run: knock })];
    return () => { for (const off of offs) off?.(); };
  });
}
