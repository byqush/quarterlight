// W07.2: looking after a world: people and roles, the arrival point, saved states, numbers, taking it down. Invitations: invites.js.
// Name, blurb, tags, sky, rules and who may come are changed with the kernel's own message 'world.settings'. We only stand before it,
// so that words others read go through the filter, and behind it, to tell the city when a world opens to everybody.
//
// Who may do what: visitors and strangers nothing. Builders look at everything, save states and call people.
// Moderators change what 'world.settings' changes. Everything else belongs to the owner (and to admins).
import { FLAGS } from '../../../shared/constants.js';
import { HUB, MOST, TELL } from '../shared/messages.js';
import { createAsks } from './asks.js';
import { createInvites } from './invites.js';

const STATES = 20;                        // the kernel keeps this many and forgets the oldest
const FALL = 4;                           // metres of air under somebody who sets the arrival point
const fold = name => name.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
const round = n => Math.round(n * 100) / 100;

export function createKeep(k, w) {
  const { fail } = k, busy = new Set();   // worlds that are being put back right now

  const settles = (world, user) => k.worlds.can(user, world, 'settings');
  const builder = (world, user) => k.worlds.role(user.id, world.id) === 'editor' || settles(world, user);
  function builders(ref, user) {
    const world = w.need(ref, user);
    if (!builder(world, user)) fail('Only the builders of this world can do that.');
    return world;
  }
  const built = world => { if (world.system) fail('This world belongs to the house, which builds it anew by itself.'); return world; };

  /** Makes somebody a builder. A world where only the owner may build opens up to its builders with that, or the word would be empty. */
  function welcome(world, userId, byId) {
    k.worlds.setRole(world.id, userId, 'editor');
    if (world.rules.build === 'owner') k.worlds.update(world.id, { rules: { build: 'editors' } });
    const user = k.users.get(userId), by = k.users.get(byId);
    const name = by?.name || world.ownerName, told = k.net.toUser(userId, TELL.welcomed, { card: w.card(world, user), by: name, here: k.rooms.ofUser(userId)?.world.id === world.id });
    if (!told) w.welcomeLater(userId, world.id, name);
  }
  const invites = createInvites(k, w, { builder, welcome });
  createAsks(k, w, { apart: invites.apart, welcome });
  Object.assign(w, { bring: invites.bring, call: invites.call, spotBeside: invites.spotBeside, apart: invites.apart });

  // Everybody in a world may see who builds it: the owner's menu offers "Let Bob build here" only to those who cannot yet.
  const badge = (player, world) => player.extra({ worldsBuilder: k.worlds.role(player.id, world.id) === 'editor' || null });
  k.bus.on('room:join', ({ room, player }) => badge(player, room.world));
  k.bus.on('world:role', ({ world, userId }) => { const p = k.rooms.playerOf(userId); if (p?.room.world.id === world.id) badge(p, world); });

  // ── what the panel shows ────────────────────────────────────────────────
  const face = id => { const u = k.users.get(id); return u?.name ? { userId: id, name: u.name, color: u.color, initials: u.initials, online: k.users.isOnline(id) } : null; };
  const nameOf = id => k.users.get(id)?.name || 'Somebody';
  const members = worldId => k.worlds.members(worldId).map(m => { const f = face(m.userId); return f && { ...f, role: m.role }; }).filter(Boolean);

  const owed = new Map();                 // user id -> { world, text }: sent home while their line was broken, so they go when it is back
  /** Is the door closed to this person? Whoever is inside then stays all the same, but could not come back by themselves. */
  const shut = (world, userId) => !k.worlds.can(k.users.get(userId), world, 'visit');
  const inside = worldId => new Set(k.rooms.byWorld(worldId).flatMap(room => [...room.players.keys()]));
  /** Everybody who is in there without belonging to the world. shut: see above; code: they hold a code that lets them in again. Both only for the owner. */
  function guests(world, user) {
    const known = new Set(k.worlds.members(world.id).map(m => m.userId)), mine = k.worlds.can(user, world, 'manage');
    return [...inside(world.id)].filter(u => u !== user.id && !known.has(u) && !owed.has(u)).map(u => { const f = face(u); return f && mine && shut(world, u) ? { ...f, shut: true, code: invites.holds(world.id, u) } : f; }).filter(Boolean);
  }

  w.on('keep', { rate: [30, 10] }, (ctx, { world: ref }) => {
    const world = builders(ref, ctx.user), { id } = world, me = ctx.user.id, here = inside(id);
    const may = { settings: settles(world, ctx.user), manage: k.worlds.can(ctx.user, world, 'manage') };
    return {
      card: w.card(world, ctx.user), world: { id, slug: world.slug, system: world.system }, may,
      env: world.env, rules: world.rules, spawn: world.spawn, members: members(id),
      here: guests(world, ctx.user),
      friends: w.cards.friendsOf(me).filter(u => !here.has(u) && k.users.isOnline(u) && invites.reachable(u, me)).map(face).filter(Boolean),
      invites: may.manage ? invites.list(id) : [],
      states: k.worlds.snapshots(id), most: { states: STATES, invites: MOST.invites }, days: w.life.days(id), stays: w.life.stays(id),
      wait: w.wait(ctx.user, 'The name and the words of your world have to stay as they are until then.'),
    };
  });

  // ── before and behind world.settings ────────────────────────────────────
  let opening = null;                     // { world, userId } while a message is being handled that may make a world public
  k.net.use((ctx, type, data) => {
    opening = null;
    if (type !== 'world.settings') return;
    const { patch } = data, world = k.worlds.get(data.id);
    if (!world || !patch || typeof patch !== 'object' || !settles(world, ctx.user)) return;          // the kernel has the words for that
    for (const key of ['name', 'blurb']) if (typeof patch[key] === 'string' && patch[key].trim()) patch[key] = w.words(patch[key]);
    if (Array.isArray(patch.tags)) {
      const tags = [...new Set(patch.tags.filter(t => typeof t === 'string').map(t => t.trim().toLowerCase()).filter(Boolean))];
      if (tags.length > MOST.tags) fail(`A world can carry ${MOST.tags} words. Take one off first.`);
      patch.tags = tags.map(t => w.words(t));
      if (world.tags.includes('show')) patch.tags.push('show');                                      // a mark of the house that cards do not show
    }
    if (patch.visibility !== 'public' || world.visibility === 'public') return;
    opening = { world, userId: ctx.user.id };
    queueMicrotask(() => { opening = null; });                                                      // the handler runs before that, whatever it says
  });
  k.bus.on('world:update', ({ world, patch }) => {
    if (opening?.world !== world || patch.visibility !== 'public') return;
    const { userId } = opening;
    opening = null;
    k.bus.emit('worlds:publish', { world, userId });
  });

  // ── people ──────────────────────────────────────────────────────────────
  /** Somebody is no builder any more. The door of a private world was open to them only because they were one, so they are brought to the city, unless they also hold a code. -> were they? */
  async function dismiss(world, id) {
    const text = `You are no longer a builder of ${world.name}`;
    if (!inside(world.id).has(id) || !shut(world, id) || invites.holds(world.id, id)) { k.net.toUser(id, 'notice', { text: `${text}.`, kind: 'info' }); return false; }
    try { await sendHome(world, id, `${text}, and it is private, so you are back in the city.`); } catch (err) {
      if (!err.expose) k.log.error('on the way home:', err);
      k.net.toUser(id, 'notice', { text: `${text}.`, kind: 'info' });
      return false;                                                         // the owner is asked about them, like about everybody who is still inside
    }
    return true;
  }
  w.on('role', { rate: [20, 10] }, async (ctx, { world: ref, who, role }) => {
    const world = w.own(ref, ctx.user), user = k.users.get(who) ?? k.users.byName(who);
    if (!user?.name) fail(`There is nobody called ${who} here.`);
    const { id } = user, was = k.worlds.role(id, world.id);
    if (id === world.ownerId) fail(id === ctx.user.id ? 'This world is yours. To step back, hand it to one of its builders.' : `${user.name} owns this world.`);
    if (id === ctx.user.id && role === 'banned') fail('You cannot ban yourself.');
    if (was === role) return { members: members(world.id) };
    if (role === 'editor' || role === 'owner') {
      if (invites.apart(id, ctx.user.id) || invites.apart(id, world.ownerId)) fail(`${user.name} cannot be reached.`);
    }
    if (role === 'owner') {
      built(world);
      if (was !== 'editor') fail(`Make ${user.name} a builder first. A world goes to somebody who knows it.`);
      const most = user.guest ? MOST.guestWorlds : MOST.worlds;
      if (k.worlds.list({ owner: id }).length >= most) fail(`${user.name} owns ${most} worlds already and has no room for another.`);
      k.worlds.setRole(world.id, id, 'owner');
      if (world.rules.build === 'owner') k.worlds.update(world.id, { rules: { build: 'editors' } });
      k.net.toUser(id, 'notice', { text: `${ctx.user.name} gave you ${world.name}. It is yours now.`, kind: 'good' });
    } else if (role === 'editor') welcome(world, id, ctx.user.id);
    else {
      k.worlds.setRole(world.id, id, role);
      if (was === 'editor' && role === 'visitor') return { members: members(world.id), home: await dismiss(world, id) };
    }
    return { members: members(world.id) };
  });

  // ── sending home ────────────────────────────────────────────────────────
  // A door that is closed keeps people out and puts nobody out: whoever was called or came with a code may not "visit" either, and is welcome.
  // Which of them is, only the owner knows. So the browser asks, with names, and this sends the ones who shall go. A builder whose role is taken away is no such case: dismiss().
  const closedBy = (by, world) => `${by} has closed ${world.name} to visitors, so you are back in the city. An invitation lets you in again.`;
  /** text: what they read when they are back in the city. */
  async function sendHome(world, userId, text) {
    owed.delete(userId);
    if (k.rooms.ofUser(userId)?.world.id !== world.id || !shut(world, userId)) return;
    if (!k.users.isOnline(userId)) { owed.set(userId, { world, text }); return; }
    await k.rooms.send(userId, k.worlds.bySlug(HUB).id);
    k.net.toUser(userId, 'notice', { text, kind: 'info' });
  }
  const later = (...of) => { sendHome(...of).catch(err => k.log.warn('Somebody could not be sent home:', err.message)); };
  k.bus.on('room:back', ({ player }) => { const o = owed.get(player.id); if (o) later(o.world, player.id, o.text); });
  k.bus.on('room:leave', ({ player }) => owed.delete(player.id));

  w.on('home', { rate: [20, 10] }, async (ctx, { world: ref, who }) => {
    const world = w.own(ref, ctx.user), there = inside(world.id), named = [...new Set(who)].filter(id => id !== ctx.user.id && there.has(id));
    const free = named.find(id => !shut(world, id));
    if (free && named.length === 1) fail(`${nameOf(free)} may come in here at any time. Make the world private first, or ban them.`);
    // The kernel's words for a journey that fails are meant for the one who travels, so they stay here.
    await Promise.all(named.map(id => sendHome(world, id, closedBy(ctx.user.name, world)).catch(err => { if (!err.expose) k.log.error('on the way home:', err); })));
    const here = guests(world, ctx.user), left = here.filter(p => p.shut && named.includes(p.userId)).map(p => p.name);
    if (left.length) fail(`Still in ${world.name}: ${left.join(', ')}. Try again in a moment.`);
    return { here };
  });

  // ── the arrival point ───────────────────────────────────────────────────
  w.on('spawn', { rate: [10, 10] }, (ctx, { world: ref }) => {
    const world = w.need(ref, ctx.user), { player: p, room } = ctx;
    if (!settles(world, ctx.user)) fail('Only the owner of this world can do that.');
    if (!p || room.world.id !== world.id) fail('Go to that world first and stand where people should arrive.');
    let { y } = p;
    if (!(p.flags & FLAGS.GROUND)) {
      const under = room.voxels.raycast([p.x, p.y + 0.2, p.z], [0, -1, 0], FALL);
      if (!under) fail('There is no ground under you. Stand where people should arrive.');
      y = p.y + 0.2 - under.t;
    }
    k.worlds.update(world.id, { spawn: [round(p.x), round(y), round(p.z), round(p.yaw)] });
    return { spawn: world.spawn };
  });

  // ── saved states ────────────────────────────────────────────────────────
  w.on('save', { rate: [6, 60] }, (ctx, { world: ref, label }) => {
    const world = built(builders(ref, ctx.user));
    if (busy.has(world.id)) fail('This world is being put back right now. One moment.');
    // The oldest state makes room for a new one. That is for the owner to decide, or a builder could wash all of them away.
    if (!k.worlds.can(ctx.user, world, 'manage') && k.worlds.snapshots(world.id).length >= STATES) fail(`All ${STATES} places are taken. Only the owner can save over the oldest one.`);
    k.worlds.snapshot(world.id, w.words(label));
    return { states: k.worlds.snapshots(world.id) };
  });

  w.on('restore', { rate: [6, 60] }, async (ctx, { world: ref, state }) => {
    const world = built(w.own(ref, ctx.user)), { id } = world, wanted = k.worlds.snapshots(id).find(s => s.id === state);
    if (!wanted) fail('That saved state no longer exists.');
    if (busy.has(id)) fail('This world is being put back right now. One moment.');
    busy.add(id);
    try {
      await k.worlds.restore(id, state);
      if (k.worlds.get(id)) k.worlds.update(id, { spawn: world.spawn });     // the kernel says nothing about a restore, and pictures of this world are old now
    } finally { busy.delete(id); }
    for (const room of k.rooms.byWorld(id)) room.send('notice', { text: `${ctx.user.name} put ${world.name} back to "${wanted.label}".`, kind: 'info' }, { except: ctx.user.id });
    return { states: k.worlds.snapshots(id) };
  });

  // ── the end ─────────────────────────────────────────────────────────────
  w.on('remove', { rate: [6, 60] }, (ctx, { world: ref, name }) => {
    const world = built(w.own(ref, ctx.user));
    if (fold(name) !== fold(world.name)) fail(`Type the name ${world.name} to show that you mean it.`);
    k.worlds.remove(world.id);
    return {};
  });
}
