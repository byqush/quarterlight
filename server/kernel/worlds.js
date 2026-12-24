// Worlds: who owns them, who may do what in them, how brightly their marquee burns. There is one live object per world, changed in place.
// Rooms keep their own copy with temporary weather and rules; see room.js.
import { VoxelWorld } from '../../shared/voxel.js';
import { roleAtLeast } from '../../shared/constants.js';
import { check, must } from '../../shared/schema.js';
import { createGenerator } from './generator.js';
import { createWorldStore } from './worlds-store.js';
import { cleanWorld, cleanEnv, cleanRules, cleanSize, fullEnv, fullRules, slugify, glowOf, dayOf } from './worlds-rules.js';

const HOUR = 3600000;
const ROLES = ['owner', 'editor', 'visitor', 'banned'];
const SORTS = {
  glow: (a, b) => b.glow - a.glow || b.visits - a.visits || b.created - a.created,
  new: (a, b) => b.created - a.created,
  visits: (a, b) => b.visits - a.visits || b.created - a.created,
  name: (a, b) => a.name.localeCompare(b.name),
};
/** Fields that live in memory only and are never written to the table. */
const DERIVED = ['ownerName', 'glow'];

export function createWorlds(kernel) {
  const { db, bus, log, now, fail } = kernel;
  const store = createWorldStore(kernel);
  const generator = createGenerator({ log, files: () => kernel.modules._content() });
  const byId = new Map(), bySlug = new Map(), roles = new Map(), guards = new Set();     // roles: worldId -> Map(userId -> role)
  let visits = store.visitDays(dayOf(now()));

  function keep(world) {
    world.ownerName = kernel.users.get(world.ownerId)?.name ?? '';
    world.glow = glowOf(visits.get(world.id) ?? [], now());
    byId.set(world.id, world);
    bySlug.set(world.slug, world);
    return world;
  }
  for (const world of store.all()) keep(world);

  const need = id => byId.get(id) ?? fail('That world is no longer here.');

  // ── changes ─────────────────────────────────────────────────────────────
  /** Applies checked fields to the live object, saves them and tells everyone. env and rules in patch hold only what changed. */
  function apply(world, patch) {
    const fields = { ...patch, updated: now() };
    if (patch.env) fields.env = { ...world.env, ...patch.env };
    if (patch.rules) fields.rules = { ...world.rules, ...patch.rules };
    store.update(world.id, Object.fromEntries(Object.entries(fields).filter(([key]) => !DERIVED.includes(key))));
    Object.assign(world, fields);
    bus.emit('world:update', { world, patch });
    return world;
  }

  function update(id, patch) {
    const world = need(id), clean = cleanWorld(patch);
    if (clean.spawn && clean.spawn.some((v, i) => i < 3 && (v < (i === 1 ? world.rules.voidY : 0) || v > world.size[i] * 32 + (i === 1 ? 64 : 0)))) fail('The arrival point must be inside the world.');
    const floor = clean.rules?.voidY, spawn = clean.spawn ?? world.spawn;
    if (floor !== undefined && floor > spawn[1] - 1) fail('The void has to begin below the arrival point, or nobody could ever stand there.');
    return Object.keys(clean).length ? apply(world, clean) : world;
  }

  function freeSlug(name) {
    const base = slugify(name), reserved = new Set(kernel.reg.templates.all().map(t => t.system?.slug));
    for (let n = 1; ; n++) {
      const slug = n === 1 ? base : `${base}-${n}`;
      if (!bySlug.has(slug) && !reserved.has(slug)) return slug;
    }
  }

  // ── making worlds ───────────────────────────────────────────────────────
  async function build(template, { name, seed, size }) {
    try { return await generator.generate({ template: template.id, name, seed, size }); }
    catch (err) { log.error('world generator:', err); throw err; }
  }
  const newProps = props => props.map(p => ({ id: kernel.uid('p'), ...p, by: null }));

  async function create({ name, template, ownerId, blurb, seed, size, env, rules, visibility = 'private', tags = [] }) {
    const def = kernel.reg.templates.get(template) ?? fail('That kind of world does not exist.');
    const clean = cleanWorld({ name, blurb: blurb ?? def.blurb ?? '', visibility, tags, env, rules });
    const chunks = cleanSize(size ?? def.size);
    const start = Number.isInteger(seed) ? seed >>> 0 : Math.floor(Math.random() * 0xffffffff);
    const made = await build(def, { name: clean.name, seed: start, size: chunks }).catch(() => fail('This world could not be built. Try another starting point.'));
    const t = now();
    const row = {
      id: kernel.uid('w'), slug: freeSlug(clean.name), name: clean.name, blurb: clean.blurb, ownerId: ownerId ?? null, template: def.id, version: def.version ?? 1, seed: start,
      size: chunks, env: fullEnv(cleanEnv(def.env), clean.env), rules: fullRules(cleanRules(def.rules), clean.rules), spawn: made.spawn, marks: made.marks,
      visibility: clean.visibility, system: 0, tags: clean.tags, created: t, updated: t, visits: 0,
    };
    store.insert(row, made.chunks, newProps(made.props));
    const world = keep({ ...row, system: false });
    bus.emit('world:create', { world });
    return world;
  }

  /** One world per template that asks for it. A raised template version rebuilds blocks and props, its visitors and address stay. */
  async function buildSystem(def) {
    const { slug, name, visibility = 'public' } = def.system, there = bySlug.get(slug), version = def.version ?? 1;
    const old = there?.system ? there : null;
    if (old && old.template === def.id && old.version === version) return;
    const t0 = performance.now(), size = cleanSize(def.size), seed = old?.seed ?? hashSeed(slug);
    const made = await build(def, { name, seed, size });
    if (there && !old) {                                    // a player's world had the address before this module arrived
      bySlug.delete(slug);
      there.slug = freeSlug(there.name);
      bySlug.set(there.slug, there);
      store.update(there.id, { slug: there.slug });
    }
    const fields = {
      name, blurb: def.blurb ?? '', template: def.id, version, seed, size, env: fullEnv(cleanEnv(def.env)), rules: fullRules(cleanRules(def.rules)),
      spawn: made.spawn, marks: made.marks, visibility, updated: now(),
    };
    if (old) {
      store.rebuild(old.id, fields, made.chunks, newProps(made.props));
      Object.assign(old, fields);
    } else {
      const row = { id: kernel.uid('w'), slug, ownerId: null, system: 1, tags: [], created: now(), visits: 0, ...fields };
      store.insert(row, made.chunks, newProps(made.props));
      keep({ ...row, system: true });
    }
    log.info(`${old ? 'rebuilt' : 'built'} ${name} in ${Math.round(performance.now() - t0)} ms`);
  }
  const hashSeed = slug => [...slug].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

  // ── who may do what ─────────────────────────────────────────────────────
  function rolesOf(worldId) {
    let map = roles.get(worldId);
    if (!map) roles.set(worldId, map = new Map(store.members(worldId).map(m => [m.userId, m.role])));
    return map;
  }
  function role(userId, worldId) {
    if (userId && byId.get(worldId)?.ownerId === userId) return 'owner';
    return rolesOf(worldId).get(userId) ?? 'visitor';
  }
  function setRole(worldId, userId, next) {
    const world = need(worldId);
    if (!ROLES.includes(next)) throw new Error(`unknown world role "${next}"`);
    if (role(userId, worldId) === next) return;
    if (next === 'owner') {
      const before = world.ownerId;
      db.tx(() => {
        store.setMember(worldId, userId, null);
        if (before) store.setMember(worldId, before, 'editor');
        store.update(worldId, { ownerId: userId });
      });
      roles.delete(worldId);
      world.ownerId = userId;
      world.ownerName = kernel.users.get(userId)?.name ?? '';
      if (before) bus.emit('world:role', { world, userId: before, role: 'editor' });
      bus.emit('world:update', { world, patch: { ownerId: userId, ownerName: world.ownerName } });
    } else {
      if (world.ownerId === userId) fail('The owner of a world cannot be given another role. Hand the world to somebody else first.');
      store.setMember(worldId, userId, next === 'visitor' ? null : next);
      roles.delete(worldId);
    }
    bus.emit('world:role', { world, userId, role: next });
  }

  /** The rule without guards. world may be a room's copy, so rules changed for one room count there. */
  function allowed(user, world, action) {
    const mine = role(user?.id, world.id), staff = roleAtLeast(user?.role ?? 'guest', world.system ? 'admin' : 'mod');
    switch (action) {
      case 'visit': return staff || (mine !== 'banned' && (world.visibility !== 'private' || mine !== 'visitor'));
      case 'build':
        if (mine === 'banned' || world.rules.build === 'none') return false;
        return staff || world.rules.build === 'everyone' || mine === 'owner' || (mine === 'editor' && world.rules.build === 'editors');
      case 'settings': return mine === 'owner' || staff;
      case 'manage': return mine === 'owner' || user?.role === 'admin';
      default: throw new Error(`unknown action "${action}"`);
    }
  }
  let why = '';                          // what the guard that said no to the last question gave as its reason
  function can(user, world, action, detail) {
    why = '';
    if (!world || !allowed(user, world, action)) return false;
    for (const g of guards) {
      try {
        const said = g.fn({ user, world, action, detail });
        if (said === false || typeof said === 'string') { why = said || ''; return false; }
      } catch (err) { log.error(`guard of "${g.owner}" failed and forbids:`, err); return false; }
    }
    return true;
  }

  // ── finding ─────────────────────────────────────────────────────────────
  function list({ owner, visibility, system, search, tag, sort = 'glow', limit, offset = 0, for: viewer } = {}) {
    const words = search?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
    const found = [...byId.values()].filter(w => {
      if (owner !== undefined && w.ownerId !== owner) return false;
      if (visibility !== undefined && w.visibility !== visibility) return false;
      if (system !== undefined && w.system !== system) return false;
      if (tag !== undefined && !w.tags.includes(tag)) return false;
      if (viewer !== undefined && w.visibility !== 'public' && !['owner', 'editor'].includes(role(viewer?.id, w.id))) return false;
      if (viewer && role(viewer.id, w.id) === 'banned') return false;
      const text = words.length ? `${w.name} ${w.blurb} ${w.ownerName} ${w.tags.join(' ')}`.toLowerCase() : '';
      return words.every(word => text.includes(word));
    });
    return found.sort(SORTS[sort] ?? SORTS.glow).slice(offset, limit === undefined ? undefined : offset + limit);
  }

  function remove(id) {
    const world = need(id);
    if (world.system) fail('This world belongs to the house and cannot be deleted.');
    store.remove(id);                                        // first: when this fails the world stays as it is, and what is built in it goes on being saved
    byId.delete(id);
    bySlug.delete(world.slug);
    roles.delete(id);
    visits.delete(id);
    bus.emit('world:remove', { world });
  }

  // ── saved states ────────────────────────────────────────────────────────
  const cleanLabel = label => {
    const r = check({ label: 'string:1..60' }, { label });
    return r.ok ? r.value.label : 'Saved by hand';
  };
  function snapshot(worldId, label) {
    const world = need(worldId), id = kernel.uid('s');
    kernel.rooms?._flush(worldId);
    store.snapshot(world, id, cleanLabel(label), now());
    store.pruneSnapshots(worldId);
    return id;
  }
  async function restore(worldId, snapshotId) {
    const world = need(worldId), wanted = store.snapshots(worldId).find(s => s.id === snapshotId) ?? fail('That saved state no longer exists.');
    kernel.rooms?._flush(worldId);
    const fields = db.tx(() => {
      store.snapshot(world, kernel.uid('s'), cleanLabel(`Before "${wanted.label.slice(0, 48)}"`), now());
      const back = store.restore(worldId, snapshotId);
      store.pruneSnapshots(worldId);
      return back;
    });
    Object.assign(world, fields);                            // only now: when the write failed, nothing has changed
    await kernel.rooms?._reload(worldId);
  }

  // ── visits and glow ─────────────────────────────────────────────────────
  function light(world) {
    const glow = glowOf(visits.get(world.id) ?? [], now());
    if (glow === world.glow) return;
    const step = Math.abs(glow - world.glow);
    world.glow = glow;
    if (step >= 0.01) bus.emit('world:update', { world, patch: { glow, visits: world.visits } });
  }
  function visit(worldId, userId) {
    const world = byId.get(worldId), day = dayOf(now());
    if (!world) return;
    try {                                                    // nobody is kept out because a visit could not be counted. The next arrival on this day counts it
      const first = db._brief(() => db.tx(() => {
        if (!store.visit(worldId, day, userId)) return false;
        store.update(worldId, { visits: world.visits + 1 });
        return true;
      }));
      if (!first) return;
    } catch (err) { log.warn(`a visit to ${world.name} was not counted:`, err); return; }
    if (!visits.has(worldId)) visits.set(worldId, new Map());
    const days = visits.get(worldId);
    days.set(day, (days.get(day) ?? 0) + 1);
    world.visits++;
    light(world);
  }
  const fading = setInterval(() => {
    // Nobody stands above a timer: what it throws would stop the server. Without the news from the disk the old numbers fade.
    try { visits = db._brief(() => store.visitDays(dayOf(now()))); } catch (err) { log.warn('old visits could not be cleared away, trying again in an hour:', err); }
    for (const world of byId.values()) light(world);
  }, HOUR);
  fading.unref();

  bus.on('user:update', ({ user, patch }) => {
    if (!('name' in patch)) return;
    for (const world of byId.values()) {
      if (world.ownerId !== user.id) continue;
      world.ownerName = user.name;
      bus.emit('world:update', { world, patch: { ownerName: user.name } });
    }
  });

  // ── what browsers may ask and see ───────────────────────────────────────
  /** A world as it may be sent to browsers. Marks whose name starts with "_" are for the server only. */
  const forClients = world => ({ ...world, marks: Object.fromEntries(Object.entries(world.marks).filter(([name]) => name[0] !== '_')) });

  kernel.net.on('world.settings', { schema: { id: 'id', patch: 'json:0..8192' }, role: 'guest', rate: [20, 10] }, (ctx, { id, patch }) => {
    const world = need(id);
    if (!can(ctx.user, world, 'settings', { patch })) fail('Only the owner of this world can change its settings.');
    return { world: forClients(update(id, must({ patch: { map: 'json' } }, { patch }).patch)) };
  });

  return {
    get: id => byId.get(id) ?? null,
    bySlug: slug => bySlug.get(slug) ?? null,
    list, create, update, remove, role, setRole,
    members(worldId) {
      const owner = byId.get(worldId)?.ownerId;
      return [...(owner ? [{ userId: owner, role: 'owner' }] : []), ...store.members(worldId)];
    },
    can,
    guard(fn) {
      const g = { fn, owner: kernel.owner ?? 'kernel' };
      guards.add(g);
      return () => guards.delete(g);
    },
    snapshot, snapshots: store.snapshots, restore,
    /**
     * What is saved of a world, open or not: for pictures and copies. Reading disturbs nobody; what was built in the last two seconds may be missing.
     * A large world in pages: { after: [cx, cy, cz] of the last chunk, limit }. They come in the order of their places.
     */
    chunks: (id, page) => (byId.has(id) ? store.chunks(id, page) : []),
    props: id => (byId.has(id) ? store.props(id) : []),

    /** The reason a guard gave for the no to the question asked just before, or ''. */
    _why: () => why,
    _forClients: forClients,
    _visit: visit,
    async _ready() {
      const wanted = kernel.reg.templates.where(t => t.system);
      const results = await Promise.allSettled(wanted.map(buildSystem));
      results.forEach((r, i) => { if (r.status === 'rejected') log.error(`the world "${wanted[i].system.slug}" is not available:`, r.reason); });
    },
    async _load(worldId) {
      const world = need(worldId), voxels = new VoxelWorld(world.size, kernel.blockInfo);
      const props = store.props(worldId);
      await store.loadChunks(worldId, voxels);
      return { world, voxels, props };
    },
    _saveChunks(worldId, chunks) {
      const world = byId.get(worldId);
      if (!world || !chunks.length) return;
      store.saveChunks(worldId, chunks);
      world.updated = now();
      store.update(worldId, { updated: world.updated });
    },
    _saveProps(worldId, props) { if (byId.has(worldId)) store.saveProps(worldId, props); },
    _close() {
      clearInterval(fading);
      return generator.close();
    },
  };
}
