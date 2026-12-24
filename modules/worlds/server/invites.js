// W07.2: two ways to bring somebody into a world.
//   A code can be read out, written down or sent by any means. A builder's code works for one person and makes them a builder,
//   a visitor's code lets several people in, each as often as they like until it ends. Both open private worlds.
//   A call goes to somebody who is online right now: a card with Come and Not now, for two minutes.
import { randomInt } from 'node:crypto';
import { MOST, TELL } from '../shared/messages.js';

const DAY = 86400000;
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';           // nothing that looks like something else when read out
const LENGTH = 8;
const USES = { editor: 1, visitor: 25 };                    // people one code lets in
const KEEP = 30 * DAY;                                      // an ended code can still say why it does not work any more
const CALL_MS = 120000, REST_MS = 45000, MOST_CALLS = 5;
const HIDDEN = 'That world is not here, or it is private.';   // the same words for both, and the name of a private world is told to nobody. That an address is taken can still be found out: a second world of that name gets another one
const BESIDE = [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]];

/** rights: { builder(world, user), welcome(world, userId, by) } from keep.js. welcome makes somebody a builder. */
export function createInvites(k, w, rights) {
  const { db, now, fail } = k;
  db.migrate([
    `CREATE TABLE worlds_invites (code TEXT PRIMARY KEY, world_id TEXT NOT NULL, role TEXT NOT NULL, by_id TEXT NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL,
      most INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0) STRICT`,
    'CREATE INDEX worlds_invites_world ON worlds_invites (world_id)',
    'CREATE TABLE worlds_invited (code TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (code, user_id)) STRICT, WITHOUT ROWID',
  ]);

  const nameOf = id => k.users.get(id)?.name || 'Somebody';
  const note = (userId, text, kind = 'info') => k.net.toUser(userId, 'notice', { text, kind });
  const apart = (a, b) => !!a && !!b && a !== b && !!k.tryUse('accounts')?.blocked?.(a, b);
  /** False when this person does not want invitations from that one, whatever the reason. */
  const reachable = (to, from) => !apart(to, from) && k.tryUse('accounts')?.allows?.(to, 'invite', from) !== false;

  // ── codes ───────────────────────────────────────────────────────────────
  const pretty = code => `${code.slice(0, 4)}-${code.slice(4)}`;
  const plain = text => text.toUpperCase().replace(/[^0-9A-Z]/g, '');
  const guests = code => db.all('SELECT user_id FROM worlds_invited WHERE code = ? ORDER BY at', code).map(r => r.user_id);

  /** The codes that still open the door, newest first. A visitor's code whose places are all taken is one of them: whoever used it may come back with it, so the owner has to see it to withdraw it. */
  function list(worldId) {
    return db.all('SELECT * FROM worlds_invites WHERE world_id = ? AND gone = 0 AND until > ? ORDER BY at DESC, rowid DESC', worldId, now())
      .map(r => ({ r, who: guests(r.code) })).filter(({ r, who }) => r.role === 'visitor' || who.length < r.most)
      .map(({ r, who }) => ({ code: pretty(r.code), role: r.role, at: r.at, until: r.until, used: who.length, most: r.most, who: who.slice(0, 5).map(nameOf) }));
  }
  /** Has this person come with a code that still opens the door to them? */
  const holds = (worldId, userId) => !!db.get("SELECT 1 FROM worlds_invited g JOIN worlds_invites i ON i.code = g.code WHERE g.user_id = ? AND i.world_id = ? AND i.role = 'visitor' AND i.gone = 0 AND i.until > ?", userId, worldId, now());
  function forget(where, value) {
    db.tx(() => {
      db.run(`DELETE FROM worlds_invited WHERE code IN (SELECT code FROM worlds_invites WHERE ${where})`, value);
      db.run(`DELETE FROM worlds_invites WHERE ${where}`, value);
    });
  }

  w.on('invite', { rate: [12, 60] }, (ctx, { world: ref, role, days }) => {
    const world = w.own(ref, ctx.user);
    if (list(world.id).filter(i => i.used < i.most).length >= MOST.invites) fail(`${MOST.invites} invitations are open already. Withdraw one first.`);
    forget('until < ?', now() - KEEP);
    let code;
    do code = Array.from({ length: LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (db.get('SELECT 1 FROM worlds_invites WHERE code = ?', code));
    db.run('INSERT INTO worlds_invites (code, world_id, role, by_id, at, until, most) VALUES (?, ?, ?, ?, ?, ?, ?)', code, world.id, role, ctx.user.id, now(), now() + days * DAY, USES[role]);
    return { invites: list(world.id), code: pretty(code) };
  });

  w.on('uninvite', {}, (ctx, { world: ref, code }) => {
    const world = w.own(ref, ctx.user);
    db.run('UPDATE worlds_invites SET gone = ? WHERE code = ? AND world_id = ? AND gone = 0', now(), plain(code), world.id);
    return { invites: list(world.id) };
  });

  // Slow on purpose: nobody finds a code by trying.
  w.on('redeem', { rate: [8, 60] }, async (ctx, { code: typed }) => {
    const me = ctx.user.id, code = plain(typed), row = db.get('SELECT * FROM worlds_invites WHERE code = ?', code), world = row && k.worlds.get(row.world_id);
    if (!world || apart(me, row.by_id) || apart(me, world.ownerId)) fail('No world opens with that code. Compare it letter by letter.');
    const role = k.worlds.role(me, world.id);
    if (role === 'banned') fail(`You are not welcome in ${world.name} any more.`);
    if (row.gone) fail('That invitation was withdrawn.');
    if (row.until <= now()) fail('That invitation has run out. Ask for a new one.');

    const mine = role !== 'visitor', who = guests(code), again = who.includes(me);
    const free = mine || (again && row.role === 'visitor');                 // a builder's code does not give back what was taken away
    if (!free && who.length >= row.most) fail('That invitation has been used up. Ask for a new one.');
    if (!free) db.run('INSERT INTO worlds_invited VALUES (?, ?, ?)', code, me, now());
    try {
      if (!free && row.role === 'editor') rights.welcome(world, me, row.by_id);
      if (k.rooms.ofUser(me)?.world.id !== world.id) await k.rooms.send(me, world.id);
    } catch (err) {
      if (!free && row.role === 'visitor') db.run('DELETE FROM worlds_invited WHERE code = ? AND user_id = ?', code, me);      // the place was not used
      throw err;
    }
    if (!free) note(row.by_id, `${ctx.user.name} came to ${world.name} with your invitation.`, 'good');
    return { card: w.card(world, ctx.user) };
  });

  // ── calls ───────────────────────────────────────────────────────────────
  const calls = new Map();                                                  // id -> { id, from, to, worldId, until, off }
  const rests = new Map();                                                  // 'from to' -> when that person may be asked again

  /** Takes a call off the table. told: the other browser must take its card away too. */
  function end(call, told = false) {
    if (!calls.delete(call.id)) return;
    call.off();
    if (told) k.net.toUser(call.to, TELL.called, { call: call.id, off: true });
  }
  /** Who may call people into this world: everybody where everybody may come, otherwise its builders. */
  const mayCall = (world, user) => rights.builder(world, user) || (world.visibility !== 'private' && k.worlds.can(user, world, 'visit'));

  /** May this host bring this guest into that world? null, or a sentence for the host that says why not. Changes nothing and tells nobody. */
  function bring(ref, hostId, guestId) {
    const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref), host = k.users.get(hostId), guest = k.users.get(guestId);
    if (!world || !host || (!k.worlds.can(host, world, 'visit') && k.rooms.ofUser(hostId)?.world.id !== world.id)) return HIDDEN;
    if (!mayCall(world, host)) return 'Only the builders of a private world can ask people to come.';
    if (!guest) return 'That person is not here any more.';
    if (apart(guestId, hostId) || apart(guestId, world.ownerId)) return `${guest.name} cannot be reached.`;
    if (k.worlds.role(guestId, world.id) === 'banned') return `${guest.name} is not allowed in ${world.name}. ${world.ownerId === hostId ? 'Let them back in first.' : 'Only the owner can change that.'}`;
    return null;
  }

  /** Sends somebody the card with Come and Not now. Throws a sentence for the host when it cannot be sent. */
  function call(ref, me, userId) {
    const no = bring(ref, me, userId);
    if (no) fail(no);
    const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref), to = k.users.get(userId), key = `${me} ${userId}`;
    if (userId === me) fail('You can go there yourself.');
    if (!k.users.isOnline(userId)) fail(`${to.name} is not online right now.`);
    if (!reachable(userId, me)) fail(`${to.name} cannot be reached.`);
    if (k.rooms.ofUser(userId)?.world.id === world.id) fail(`${to.name} is in ${world.name} already.`);
    const open = [...calls.values()].filter(c => c.to === userId);
    if (open.some(c => c.from === me)) fail(`You have asked ${to.name} already. Wait for the answer.`);
    if ((rests.get(key) ?? 0) > now()) fail(`You have just asked ${to.name}. Give it a moment.`);
    if (open.length >= MOST_CALLS) fail(`${to.name} has a lot of people to answer. Try again in a moment.`);
    if (rests.size > 500) for (const [old, until] of rests) if (until < now()) rests.delete(old);

    const ring = { id: k.uid('c'), from: me, to: userId, worldId: world.id, until: now() + CALL_MS, off: null };
    ring.off = k.after(CALL_MS, () => { end(ring, true); note(me, `${nameOf(userId)} did not answer.`); });
    calls.set(ring.id, ring);
    rests.set(key, now() + REST_MS);
    const { id, name, color, initials } = k.users.get(me);
    k.net.toUser(userId, TELL.called, { call: ring.id, until: ring.until, from: { id, name, color, initials }, card: w.card(world, to) });
  }
  w.on('call', { rate: [10, 30] }, (ctx, { world, userId }) => { call(world, ctx.user.id, userId); return {}; });

  /** Beside the one who called, when there is ground to stand on; otherwise null, and it is the arrival point. */
  function spotBeside(room, p) {
    if (!p || p.mode !== 'walk') return null;
    for (const [dx, dz] of BESIDE) {
      const spot = room.roomAt?.(p.x + dx, p.y, p.z + dz);
      if (spot && Math.abs(spot[1] - p.y) < 1.1 && room.voxels.raycast([spot[0], spot[1] + 0.3, spot[2]], [0, -1, 0], 1.6)) return [...spot, p.yaw];
    }
    return null;
  }

  w.on('answer', { rate: [20, 10] }, async (ctx, { call: id, yes }) => {
    const call = calls.get(id), me = ctx.user.id;
    if (!call || call.to !== me) fail('That invitation is over.');
    end(call);
    if (!yes) { note(call.from, `${ctx.user.name} cannot come right now.`); return {}; }
    const world = k.worlds.get(call.worldId);
    if (!world || bring(world.id, call.from, me)) fail('That door has closed in the meantime.');
    const room = k.rooms.ofUser(call.from), there = room?.world.id === world.id && !room.members ? room : null;
    const at = there && spotBeside(there, k.rooms.playerOf(call.from));
    await k.rooms.send(me, world.id, { ...(there && { instance: there.instance }), ...(at && { at }) });
    note(call.from, `${ctx.user.name} is coming.`, 'good');
    return {};
  });

  // ── what ends with something else ───────────────────────────────────────
  const drop = (test, told) => { for (const call of [...calls.values()]) if (test(call)) end(call, told); };
  k.bus.on('user:offline', ({ user }) => {
    for (const call of [...calls.values()]) if (call.to === user.id) note(call.from, `${user.name} has left.`);
    drop(c => c.from === user.id || c.to === user.id, true);
  });
  k.bus.on('room:join', ({ room, player }) => drop(c => c.to === player.id && c.worldId === room.world.id, true));      // they found the way without the card
  k.bus.on('world:remove', ({ world }) => { drop(c => c.worldId === world.id, true); forget('world_id = ?', world.id); });
  k.bus.on('world:role', ({ world, userId, role }) => { if (role === 'banned') drop(c => c.worldId === world.id && c.to === userId, true); });
  k.bus.on('user:remove', ({ user }) => db.run('DELETE FROM worlds_invited WHERE user_id = ?', user.id));

  return { list, holds, reachable, apart, bring, call };
}
