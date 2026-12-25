// W07.2: two ways to bring somebody into a world.
//   A code can be read out, written down or sent by any means. A builder's code works for one person and makes them a builder,
//   a visitor's code lets several people in, each as often as they like until it ends. Both open private worlds.
//   A call goes to somebody who is online right now: a card with Come and Not now, for two minutes.
//   Whoever says yes is brought there, and whoever asked comes along: nobody lands alone in the world of somebody who stayed behind.
import { randomInt } from 'node:crypto';
import { MOST, TELL } from '../shared/messages.js';

const DAY = 86400000;
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';           // nothing that looks like something else when read out
const LENGTH = 8;
const USES = { editor: 1, visitor: 25 };                    // people one code lets in
const KEEP = 30 * DAY;                                      // an ended code can still say why it does not work any more
const CALL_MS = 120000, REST_MS = 45000, MOST_CALLS = 5;
const ALONG_MS = 6000;                                      // the same six seconds a party has, TIME.partyMove in modules/social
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
    if (!free && !isIn(row.by_id, world.id)) note(row.by_id, `${ctx.user.name} came to ${world.name} with your invitation.`, 'good');      // whoever is there sees them come, and reads it once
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
    if (byParty(userId, world.id)) fail(`${to.name} is on the way already.`);
    const open = [...calls.values()].filter(c => c.to === userId);
    if (open.some(c => c.from === me)) fail(`You have asked ${to.name} already. Wait for the answer.`);
    if ((rests.get(key) ?? 0) > now()) fail(`You have just asked ${to.name}. Give it a moment.`);
    if (open.length >= MOST_CALLS) fail(`${to.name} has a lot of people to answer. Try again in a moment.`);
    if (rests.size > 500) for (const [old, until] of rests) if (until < now()) rests.delete(old);

    const ring = { id: k.uid('c'), from: me, to: userId, worldId: world.id, party: k.tryUse('social')?.takes?.(me, userId) ?? null, until: now() + CALL_MS, off: null };
    ring.off = k.after(CALL_MS, () => { end(ring, true); note(me, `${nameOf(userId)} did not answer.`); });
    calls.set(ring.id, ring);
    rests.set(key, now() + REST_MS);
    const { id, name, color, initials } = k.users.get(me);
    k.net.toUser(userId, TELL.called, { call: ring.id, until: ring.until, from: { id, name, color, initials }, card: w.card(world, to), party: Boolean(ring.party) });
  }
  w.on('call', { rate: [10, 30] }, (ctx, { world, userId }) => { call(world, ctx.user.id, userId); return {}; });

  /** Beside the one who called, when there is ground to stand on; otherwise null, and it is the arrival point. */
  function spotBeside(room, p) {
    const free = p && k.tryUse('social')?.beside?.(room, p);                // where nobody stands yet, and the ground below for somebody who flies
    if (free) return free;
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
    const no = world && bring(world.id, call.from, me);
    if (no) note(call.from, `${ctx.user.name} said yes, but could not come. ${no}`, 'warn');
    if (!world || no) fail('That door has closed in the meantime.');
    const room = k.rooms.ofUser(call.from), there = room?.world.id === world.id && !room.members ? room : null;
    const at = there && spotBeside(there, k.rooms.playerOf(call.from));
    try { await k.rooms.send(me, world.id, { ...(there && { instance: there.instance }), ...(at && { at }) }); } catch (err) {
      note(call.from, `${ctx.user.name} said yes, but something went wrong on the way. Ask again in a moment.`, 'warn');
      throw err;
    }
    if (call.party) k.tryUse('social')?.along?.(call.from, me, call.party);
    follow(call.from, me, world);
    return {};
  });

  // ── whoever asks comes along ────────────────────────────────────────────
  const trips = new Map();                                                  // host -> { worldId, guests, from: key of the room they stand in, at, off }
  const stays = new Map();                                                  // host -> { worldId, until }: they have chosen to stay, so the next guest is no new question
  const isIn = (userId, worldId) => k.rooms.ofUser(userId)?.world.id === worldId;
  /** The party of this person takes them to that world already: nobody is asked twice for the same journey. */
  function byParty(userId, worldId) { return k.tryUse('social')?.coming?.(userId) === worldId; }
  /** What nobody is pulled out of. */
  const busyIn = userId => (k.rooms.ofUser(userId)?.members ? 'round' : k.tryUse('race')?.busy?.(userId) === true ? 'race' : null);
  const names = ids => { const all = ids.map(nameOf); return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]; };
  const onTheWay = (ids, world) => `${names(ids)} ${ids.length > 1 ? 'are' : 'is'} on the way to ${world.name}`;
  const tellGuests = (trip, text) => { for (const id of trip.guests) if (isIn(id, trip.worldId)) note(id, text); };

  function endTrip(host) {
    const trip = trips.get(host);
    if (!trip) return null;
    trips.delete(host);
    trip.off();
    k.net.toUser(host, TELL.follow, { off: true });
    return trip;
  }
  function tellTrip(host) {
    const { worldId, guests, at } = trips.get(host), world = k.worlds.get(worldId);
    if (world) k.net.toUser(host, TELL.follow, { title: onTheWay(guests, world), at });
  }
  function stayBehind(host) {
    const trip = endTrip(host);
    if (!trip) return;
    stays.set(host, { worldId: trip.worldId, until: now() + CALL_MS });
    tellGuests(trip, `${nameOf(host)} stays behind this time.`);
  }
  const stayBusy = (host, guests, world, busy) => {
    note(host, `${onTheWay(guests, world)}. You stay in your ${busy} and can follow later from the atlas.`);
    for (const id of guests) note(id, `${nameOf(host)} is in a ${busy} right now.`);
  };

  /** The guest has just arrived. A host who is somewhere else goes there too in six seconds, unless they would rather stay. */
  function follow(host, guest, world) {
    if (isIn(host, world.id)) { note(host, `${nameOf(guest)} has just arrived here.`, 'good'); return; }     // these very words: modules/avatars/client/faces/news.js puts its own line in their place
    if (byParty(host, world.id)) return;                                    // the guest leads the party of the host
    if (!k.users.isOnline(host)) { note(guest, `${nameOf(host)} has lost the connection.`); return; }
    const busy = busyIn(host), trip = trips.get(host), stay = stays.get(host);
    if (busy) { stayBusy(host, [guest], world, busy); return; }
    if ((trip && trip.worldId !== world.id) || (stay?.worldId === world.id && stay.until > now())) {
      note(host, `${onTheWay([guest], world)}.`, 'good');
      note(guest, `${nameOf(host)} stays behind this time.`);
      return;
    }
    if (trip) { if (!trip.guests.includes(guest)) trip.guests.push(guest); } else trips.set(host, { worldId: world.id, guests: [guest], from: k.rooms.ofUser(host)?.key ?? null, at: now() + ALONG_MS, off: k.after(ALONG_MS, () => depart(host)) });
    note(guest, `${nameOf(host)} is on the way too.`, 'good');
    tellTrip(host);
  }

  /** The six seconds are over, or the host did not want to wait. Anything may have happened meanwhile, so everything is asked again. */
  async function depart(host) {
    const trip = endTrip(host), world = trip && k.worlds.get(trip.worldId), user = k.users.get(host);
    if (!world || !user || isIn(host, world.id)) return;
    const guest = trip.guests.find(id => isIn(id, world.id) && !apart(host, id)), busy = busyIn(host);
    if (!k.users.isOnline(host)) { tellGuests(trip, `${user.name} has lost the connection.`); return; }
    if (!guest) { note(host, `${names(trip.guests)} ${trip.guests.length > 1 ? 'have' : 'has'} left ${world.name} again.`); return; }
    if (busy) { stayBusy(host, trip.guests, world, busy); return; }
    if (!mayCall(world, user)) { note(host, 'That door has closed in the meantime.'); tellGuests(trip, `${user.name} stays behind this time.`); return; }
    const room = k.rooms.ofUser(guest), open = !room.members, at = open && spotBeside(room, k.rooms.playerOf(guest));
    try { await k.rooms.send(host, world.id, { ...(open && { instance: room.instance }), ...(at && { at }) }); } catch (err) {
      note(host, err.expose ? err.message : `The way to ${world.name} was closed. The atlas takes you there.`, 'warn');
      tellGuests(trip, `${user.name} could not follow you this time.`);
      if (!err.expose) k.log.warn('a host could not follow a guest:', err);
    }
  }
  w.on('along', { rate: [10, 10] }, async (ctx, { go }) => {
    if (go) await depart(ctx.user.id); else stayBehind(ctx.user.id);
    return {};
  });

  k.bus.on('room:join', ({ room, player }) => {
    if (stays.get(player.id)?.worldId === room.world.id) stays.delete(player.id);      // they have been there since: the next guest is a question again
    const trip = trips.get(player.id);
    if (!trip) return;
    if (room.world.id === trip.worldId) endTrip(player.id);                 // went ahead alone
    else if (trip.from && trip.from !== room.key) stayBehind(player.id);    // chose another way
    else { trip.from = room.key; tellTrip(player.id); }
  });
  k.bus.on('room:back', ({ player }) => { if (trips.has(player.id)) tellTrip(player.id); });      // the card went with the connection
  k.bus.on('social:trip', ({ userId, worldId }) => {
    drop(c => c.to === userId && c.worldId === worldId, true);
    if (trips.get(userId)?.worldId === worldId) endTrip(userId);
  });

  // ── what ends with something else ───────────────────────────────────────
  const drop = (test, told) => { for (const call of [...calls.values()]) if (test(call)) end(call, told); };
  k.bus.on('user:offline', ({ user }) => {
    stays.delete(user.id);
    for (const call of [...calls.values()]) if (call.to === user.id) note(call.from, `${user.name} has left.`);
    drop(c => c.from === user.id || c.to === user.id, true);
  });
  k.bus.on('room:join', ({ room, player }) => drop(c => c.to === player.id && c.worldId === room.world.id, true));      // they found the way without the card
  k.bus.on('world:remove', ({ world }) => {
    drop(c => c.worldId === world.id, true);
    for (const [host, trip] of [...trips]) if (trip.worldId === world.id) endTrip(host);
    forget('world_id = ?', world.id);
  });
  k.bus.on('world:role', ({ world, userId, role }) => { if (role === 'banned') drop(c => c.worldId === world.id && c.to === userId, true); });
  k.bus.on('user:remove', ({ user }) => db.run('DELETE FROM worlds_invited WHERE user_id = ?', user.id));

  return { list, holds, reachable, apart, bring, call, spotBeside };
}
