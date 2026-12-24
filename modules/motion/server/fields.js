// Keeps the zones, lines and springs of every thing of this module in the colliders of its room, and knows where the things are.
// Owner: L03, frozen.
import { FIELDS, layFields, clearFields } from '../shared/fields.js';

const NONE = [];

export function createFields(k) {
  const handlers = new Map();
  const store = room => (room.data.motion ??= { laid: new Map(), types: new Map() });

  const same = (e, p) => e.x === p.x && e.y === p.y && e.z === p.z && e.yaw === p.yaw && e.scale === p.scale && e.data === p.data;
  const look = p => ({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.scale, data: p.data });

  function open(room, prop) {
    const s = store(room);
    remove(room, prop);
    s.laid.set(prop.id, { ids: layFields(room.colliders, prop), seen: look(prop) });
    if (!s.types.has(prop.type)) s.types.set(prop.type, []);
    s.types.get(prop.type).push(prop);
    handlers.get(prop.type)?.open?.(room, prop);
  }
  function remove(room, prop) {
    const s = store(room), e = s.laid.get(prop.id);
    if (!e) return;
    clearFields(room.colliders, e.ids);
    s.laid.delete(prop.id);
    const list = s.types.get(prop.type), i = list.findIndex(p => p.id === prop.id);
    if (i >= 0) list.splice(i, 1);
    handlers.get(prop.type)?.remove?.(room, prop);
  }
  /** Moved or given other settings: there is no event for that, but comparing six values costs nothing. */
  function tick(room, prop) {
    const e = store(room).laid.get(prop.id);
    if (!e || same(e.seen, prop)) return;
    e.seen = look(prop);
    clearFields(room.colliders, e.ids);
    e.ids = layFields(room.colliders, prop);
    handlers.get(prop.type)?.changed?.(room, prop);
  }

  return {
    /** h: { open(room, prop), remove(room, prop), changed(room, prop), use(room, prop, player, payload) }, all optional. One per type, during setup. */
    handle(type, h) {
      if (handlers.has(type)) throw new Error(`motion: "${type}" already has a handler`);
      handlers.set(type, h);
    },
    /** Live list, do not change it. */
    props: (room, type) => room.data.motion?.types.get(type) ?? NONE,
    start() {
      for (const type of new Set([...Object.keys(FIELDS), ...handlers.keys()])) {
        const h = handlers.get(type);
        k.props.handle(type, { open, remove, tick, ...(h?.use && { use: (...a) => h.use(...a) }) });
      }
    },
  };
}
