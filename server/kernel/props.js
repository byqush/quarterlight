// Props: the things that stand in a world. The server keeps them, checks who may place them and lets their modules give them behaviour.
import { LIMITS } from '../../shared/constants.js';
import { check } from '../../shared/schema.js';
import { tooFar } from './room-edits.js';

const NUM = 'num:-10000..10000';
const PLACE = { type: 'id', x: NUM, y: NUM, z: NUM, yaw: 'num:-100..100?', scale: 'num:0.1..10?', data: 'json:0..16384?' };
const PATCH = { x: `${NUM}?`, y: `${NUM}?`, z: `${NUM}?`, yaw: 'num:-100..100?', scale: 'num:0.1..10?', data: 'json:0..16384?' };
const BORDER = 8;                        // metres a prop may stand outside the world
const REACH = 3;                         // use distance of a prop that names none, as in the browser
const LAG_REACH = 2.5;                   // the body may be a little farther than the server thinks
const KEEP_MS = 43200000, KEEP = 500;    // half a day, and so many of them for one person, removed things that nobody can place by hand are kept

const copy = value => structuredClone(value);
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The solid boxes of a prop in world coordinates; the same rule as in client/kernel/props.js. */
function boxesOf(def, p) {
  const k = p.scale, shape = def.colliders ?? 'box', [w, h, d] = def.size ?? [1, 1, 1], c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  if (shape === 'none') return [];
  const list = shape === 'box' ? [{ c: [0, h / 2, 0], h: [w / 2, h / 2, d / 2] }] : shape;
  return list.map(b => ({ c: [p.x + (b.c[0] * c + b.c[2] * s) * k, p.y + b.c[1] * k, p.z + (b.c[2] * c - b.c[0] * s) * k], h: b.h.map(v => v * k), yaw: p.yaw }));
}

/** Metres from a point to the box around a prop, 0 inside. */
function distanceTo(def, p, x, y, z) {
  const [w, h, d] = def.size ?? [1, 1, 1], k = p.scale, dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const away = (v, half) => Math.max(0, Math.abs(v) - half);
  return Math.hypot(away(dx * c - dz * s, w * k / 2), away(y - p.y - h * k / 2, h * k / 2), away(dx * s + dz * c, d * k / 2));
}

/** The props of one room. An entry holds the live prop and, when it belongs to the saved world, the version that is saved. */
class RoomProps {
  constructor(kernel, handlers, room) {
    this.kernel = kernel; this.handlers = handlers; this.room = room;
    this.map = new Map();                // id -> { prop, def, h, base }
    this.ticking = new Map();            // handler with a tick -> its entries
    this.kept = [];                      // saved props without a body here: their module is switched off, or this room removed them for now
  }

  // ── for modules ─────────────────────────────────────────────────────────
  get(id) { return this.map.get(id)?.prop ?? null; }
  all(type) {
    const out = [];
    for (const { prop } of this.map.values()) if (type === undefined || prop.type === type) out.push(prop);
    return out;
  }
  add(p, { save = this.room.saves } = {}) {
    const def = this.kernel.reg.props.get(p?.type);
    if (!def) throw new Error(`there is no prop "${p?.type}"`);
    const prop = { id: p.id ?? this.kernel.uid('p'), type: p.type, x: p.x, y: p.y, z: p.z, yaw: p.yaw ?? 0, scale: p.scale ?? 1, data: this.dataOf(def, p.data, true), by: p.by ?? null };
    if (![prop.x, prop.y, prop.z, prop.yaw, prop.scale].every(Number.isFinite) || prop.scale <= 0) throw new Error(`prop "${p.type}" cannot stand at ${p.x}, ${p.y}, ${p.z}`);
    if (this.map.has(prop.id)) throw new Error(`there is already a prop ${prop.id}`);
    return this.insert(prop, save, null);
  }
  update(id, patch) {
    const e = this.map.get(id);
    if (!e) return null;
    const { data, ...rest } = patch, clean = {};
    for (const key of ['x', 'y', 'z', 'yaw', 'scale']) {
      if (rest[key] === undefined) continue;
      if (!Number.isFinite(rest[key]) || (key === 'scale' && rest[key] <= 0)) throw new Error(`prop "${e.prop.type}": ${key} cannot be ${rest[key]}`);
      clean[key] = rest[key];
    }
    if (data !== undefined) clean.data = this.dataOf(e.def, { ...e.prop.data, ...data }, true);
    return this.change(e, clean, this.room.saves);
  }
  remove(id) { return this.take([id], this.room.saves).length > 0; }

  // ── data ────────────────────────────────────────────────────────────────
  /** Default data plus the given data. Browsers only get in what the schema names; modules may keep more in it. */
  dataOf(def, data, trusted) {
    const own = copy(def.data ?? {});
    if (data === undefined || data === null) return own;
    if (!plain(data)) this.kernel.fail('This thing cannot be set like that. Take back your last change and try again.');
    if (!def.schema) return trusted ? { ...own, ...copy(data) } : own;
    const r = check(def.schema, { ...own, ...data });
    if (!r.ok) { if (trusted) throw new Error(`prop "${def.id}": ${r.error}`); this.kernel.fail(`${r.error[0].toUpperCase()}${r.error.slice(1)}.`); }
    return trusted ? { ...own, ...copy(data), ...r.value } : r.value;
  }

  // ── changes ─────────────────────────────────────────────────────────────
  enter(prop, base) {
    const def = this.kernel.reg.props.get(prop.type), h = this.handlers.get(prop.type) ?? null, e = { prop, def, h, base };
    this.map.set(prop.id, e);
    if (h?.tick) { if (!this.ticking.has(h)) this.ticking.set(h, new Set()); this.ticking.get(h).add(e); }
    this.solidify(e);
    return e;
  }
  solidify({ prop, def }) {
    const id = `prop:${prop.id}`, boxes = boxesOf(def, prop), { colliders } = this.room;
    if (boxes.length) colliders.set(id, boxes, { kind: 'prop', id: prop.id }); else colliders.remove(id);
  }
  call(e, step, ...args) {
    if (!e.h?.[step] || !this.kernel.modules._active(e.h.owner)) return undefined;
    try { return e.h[step](this.room, e.prop, ...args); } catch (err) {
      if (err?.expose && step === 'place') throw err;         // a refusal in its own words
      this.kernel.modules._fail(e.h.owner, err, `${e.prop.type}.${step}`);
      return undefined;
    }
  }
  /** Asks the handler, puts the prop into the room and, when it is saved, into every other room of the world. Null when the handler says no. */
  insert(prop, save, player) {
    const { room } = this;
    if (this.map.size >= LIMITS.propsPerWorld) this.kernel.fail(`This world is full: ${LIMITS.propsPerWorld} things is the limit.`);
    const h = this.handlers.get(prop.type);
    if (h?.place && this.call({ prop, h }, 'place', player) === false) return null;
    const e = this.enter(prop, save ? copy(prop) : null);
    room.send('prop.add', { prop });
    this.call(e, 'open');
    if (save) {
      room.keeper.touchProps();
      for (const other of room.keeper.others(room)) if (!other.props.map.has(prop.id)) other.props.mirror(copy(prop));
    }
    return prop;
  }
  mirror(prop) {
    const e = this.enter(prop, copy(prop));
    this.room.send('prop.add', { prop });
    this.call(e, 'open');
  }
  change(e, clean, save) {
    const { prop } = e, { room } = this;
    if (!Object.keys(clean).length) return prop;
    Object.assign(prop, clean);
    if (Object.keys(clean).some(k => k !== 'data')) this.solidify(e);
    room.send('prop.update', { id: prop.id, patch: clean });
    if (save && e.base) {
      Object.assign(e.base, copy(clean));
      room.keeper.touchProps();
      for (const other of room.keeper.others(room)) {
        const twin = other.props.map.get(prop.id);
        if (!twin) continue;
        Object.assign(twin.base ?? {}, copy(clean));
        other.props.change(twin, copy(clean), false);
      }
    }
    return prop;
  }
  /** Removes several at once and returns those that were there. Without save the saved world still has them. */
  take(ids, save, tellOthers = true) {
    const { room } = this, gone = [];
    let saved = false;
    for (const id of new Set(ids)) {
      const e = this.map.get(id);
      if (!e) continue;
      this.call(e, 'remove');
      this.map.delete(id);
      this.ticking.get(e.h)?.delete(e);
      room.colliders.remove(`prop:${id}`);
      if (e.base && save) saved = true;
      else if (e.base) this.kept.push(e.base);
      gone.push(e.prop);
    }
    if (!gone.length) return gone;
    room.send('prop.remove', { ids: gone.map(p => p.id) });
    if (saved && tellOthers) {
      room.keeper.touchProps();
      for (const other of room.keeper.others(room)) other.props.take(ids, true, false);
    }
    return gone;
  }

  // ── for the room ────────────────────────────────────────────────────────
  load(list) {
    for (const p of list) if (this.kernel.reg.props.has(p.type)) this.enter(p, copy(p)); else this.kept.push(p);
  }
  open() { for (const e of [...this.map.values()]) this.call(e, 'open'); }
  saved() { return [...[...this.map.values()].filter(e => e.base).map(e => e.base), ...this.kept]; }
  step(dt) {
    for (const [h, entries] of this.ticking) this.room.timed(h.owner, () => { for (const e of entries) this.call(e, 'tick', dt); });
  }
}

export function createProps(kernel) {
  const { net, fail } = kernel, handlers = new Map();

  /** The entry of a prop in the room of the asking player, who must be allowed to build there. */
  function builder(ctx, detail) {
    if (!kernel.worlds.can(ctx.user, ctx.room.world, 'build', { room: ctx.room, ...detail })) fail(kernel.worlds._why() || 'You cannot build here. In a world of your own you always can.');
  }
  const need = (room, id) => room.props.map.get(id) ?? fail('That thing is no longer there.');
  function inWorld(room, { x, y, z }) {
    const [sx, sy, sz] = room.voxels.size;
    if (x < -BORDER || z < -BORDER || y < -BORDER || x > sx + BORDER || y > sy + BORDER || z > sz + BORDER) fail('The world ends here.');
  }

  function inReach(ctx, ...places) {
    for (const p of places) if (tooFar(ctx.room, ctx.player, p.x, p.z)) fail('That is too far away. Go closer and try again.');
  }

  // Things nobody can place by hand, such as the stone with the names of those who raised a house, would be gone for good with one slip of the hand.
  // So whoever removed one can have it back for a while: the same thing in the same place, once, with everything that was written on it.
  // Asked for is only its type and its place. What it says comes from here, never from the browser.
  const kept = new Map();                  // user id -> [{ world, room, prop, at }], room: null when it was gone from the saved world, else the only room that missed it
  function keepRemoved(userId, list) {
    const since = kernel.now() - KEEP_MS;
    for (const [id, old] of kept) { const fresh = old.filter(k => k.at > since); if (fresh.length) kept.set(id, fresh); else kept.delete(id); }
    if (list.length) kept.set(userId, [...(kept.get(userId) ?? []), ...list].slice(-KEEP));
  }
  const near = (a, b) => ['x', 'y', 'z'].every(key => Math.abs(a[key] - b[key]) < 1e-3);
  function removedBy(userId, room, d) {
    const since = kernel.now() - KEEP_MS;
    const entry = kept.get(userId)?.findLast(k => k.at > since && k.world === room.world.id && (k.room === null || k.room.deref() === room) && k.prop.type === d.type && near(k.prop, d));
    if (!entry) return null;
    const text = JSON.stringify(entry.prop.data);                               // an older state of the world may have brought it back already
    return room.props.all(d.type).some(p => near(p, d) && JSON.stringify(p.data) === text) ? null : entry;
  }
  function givenBack(userId, entry) {
    const rest = kept.get(userId).filter(k => k !== entry);
    if (rest.length) kept.set(userId, rest); else kept.delete(userId);
  }

  net.on('prop.place', { schema: PLACE, rate: [120, 10], room: true }, (ctx, d) => {
    const { room, player } = ctx, def = kernel.reg.props.get(d.type);
    const mine = def?.hidden ? removedBy(player.id, room, d) : null;
    if (!def || (def.hidden && !mine && ctx.user.role !== 'admin')) fail('That thing does not exist here.');
    inWorld(room, d);
    const prop = mine ? { ...copy(mine.prop), id: kernel.uid('p') } : { id: kernel.uid('p'), type: def.id, x: d.x, y: d.y, z: d.z, yaw: d.yaw ?? 0, scale: d.scale ?? 1, data: null, by: player.id };
    builder(ctx, { prop });
    inReach(ctx, prop);
    if (!mine) prop.data = room.props.dataOf(def, d.data, false);
    if (!room.props.insert(prop, room.savesFor(ctx.user) && !mine?.room, player)) fail('That cannot stand here.');
    if (mine) givenBack(player.id, mine);
    kernel.bus.emit('prop:place', { room, prop, player });
    return { prop };
  });

  net.on('prop.update', { schema: { id: 'id', patch: PATCH }, rate: [300, 10], room: true }, (ctx, { id, patch }) => {
    const { room } = ctx, e = need(room, id);
    builder(ctx, { prop: e.prop, patch });
    const { data, ...clean } = patch;
    const next = { ...e.prop, ...clean };
    inWorld(room, next);
    inReach(ctx, e.prop, next);
    if (data !== undefined) {
      if (!plain(data)) fail('This thing cannot be set like that. Take back your last change and try again.');
      if (e.def.schema) clean.data = { ...e.prop.data, ...room.props.dataOf(e.def, { ...e.prop.data, ...data }, false) };
    }
    const prop = room.props.change(e, clean, room.savesFor(ctx.user));
    kernel.bus.emit('prop:update', { room, prop, player: ctx.player, patch: clean });
    return { prop };
  });

  net.on('prop.remove', { schema: { ids: { list: 'id', min: 1, max: LIMITS.propsPerWorld } }, rate: [60, 10], room: true }, (ctx, { ids }) => {
    const { room, player } = ctx;
    const props = ids.map(id => room.props.get(id)).filter(Boolean);
    builder(ctx, { props });
    inReach(ctx, ...props);
    const save = room.savesFor(ctx.user), at = kernel.now(), rare = [];
    for (const id of new Set(ids)) { const e = room.props.map.get(id); if (e?.def.hidden) rare.push({ world: room.world.id, room: save && e.base ? null : new WeakRef(room), prop: copy(e.prop), at }); }
    for (const prop of room.props.take(ids, save)) kernel.bus.emit('prop:remove', { room, prop, player });
    keepRemoved(player.id, rare);
    return {};
  });

  net.on('prop.use', { schema: { id: 'id', payload: 'json:0..16384?' }, rate: [40, 5], room: true }, (ctx, { id, payload }) => {
    const { room, player } = ctx, e = need(room, id);
    if (!e.def.use && !e.h?.use) fail('Nothing happens.');
    if (distanceTo(e.def, e.prop, player.x, player.y + 0.9, player.z) > (e.def.range ?? REACH) + LAG_REACH) fail('That is too far away.');
    const answer = result => { kernel.bus.emit('prop:use', { room, prop: e.prop, player, payload }); return result ?? {}; };
    if (!e.h?.use) return answer();
    if (!kernel.modules._active(e.h.owner)) fail('That does not work right now.');
    const result = e.h.use(room, e.prop, player, payload);
    return typeof result?.then === 'function' ? result.then(answer) : answer(result);
  });

  return {
    handle(type, h) {
      if (handlers.has(type)) throw new Error(`the prop "${type}" already has a handler, from ${handlers.get(type).owner ?? 'the kernel'}`);
      handlers.set(type, { place: h.place?.bind(h), use: h.use?.bind(h), open: h.open?.bind(h), remove: h.remove?.bind(h), tick: h.tick?.bind(h), owner: kernel.owner });
    },
    _room: room => new RoomProps(kernel, handlers, room),
  };
}
