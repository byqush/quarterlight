// Parties of up to eight who travel together. Owner: W10.3.
//
// createParty(s) returns
//   of(userId)        { id, leader, members: [userId] } or null
//   together(a, b)    true when both are in the same party
//   follows(userId)   whether this member travels along with the party. False without one
//   coming(userId)    the room this person is on the way to with the party, or null
//   takes(host, guest)      id of the party of the host if this guest would join it by coming to them, or null: it is full, they travel with others, or a block stands in between
//   along(host, guest, id)  the guest has come, and joins that party. When it does not take them any more, they are told, and stay beside the host
//
// A party is a thing of one evening. It lives in memory, and party-keep.js writes down who belongs to it, so that a restart separates nobody.
// Each member has at most one trip on the way, and each timer belongs to a member, an invitation, a check or a party, so that whatever ends
// takes its timers along.
import { MOST, TIME } from '../shared/messages.js';
import { createKeep, FRESH, LATE } from './party-keep.js';
import { createKnocks } from './party-knock.js';
import { createRally, groundUnder, hasSpace, placeAround } from './rally.js';

const LEAD_WAIT = 20000;                 // a leader who reloads the page keeps the lead; one who stays away longer passes it on
const SHOW_RESULT = 7000;                // how long the outcome of a ready check stays on screen
const SETTLE = 10000;                    // how long somebody who came back beside the leader is watched, in case the page puts them somewhere else
const OPEN = Infinity;
const REFUSED = 60000;                   // nobody is asked again right after saying no
const BUNDLE = 40;                       // ms: a party that arrives together is told about it once

export function createParty(s) {
  const { k, isOpen } = s, { fail } = k, rally = createRally(s), keep = createKeep(k);
  const parties = new Map();             // id -> party
  const mine = new Map();                // user id -> party
  const asked = new Map();               // "party>user" -> invitation. The party may not exist yet: it begins with the first yes
  const refused = new Map();             // "from>to" -> stops the timer that forgets it

  const online = id => k.users.isOnline(id);
  const ids = p => [...p.members.keys()];
  const need = userId => mine.get(userId) ?? fail('You are not in a party.');
  function lead(userId) {
    const p = need(userId);
    if (p.leader !== userId) fail(`Only ${s.nameOf(p.leader)} can do that, as the leader of the party.`);
    return p;
  }

  // ── telling ─────────────────────────────────────────────────────────────
  function describe(p, viewer) {
    const members = [];
    for (const [id, m] of p.members) {
      const person = s.person(id);
      if (person) members.push({ ...person, place: s.whereIs(viewer, id), follow: m.follow, coming: Boolean(m.trip) });
    }
    const c = p.check;
    return { id: p.id, leader: p.leader, members, check: c && { by: c.by, until: c.until, answers: { ...c.answers }, who: [...c.who], done: c.done } };
  }
  /** asked: people who have not answered yet, for the ones who wait for them. */
  function stateOf(userId) {
    const p = mine.get(userId), waiting = [];
    for (const i of asked.values()) {
      const person = (p ? i.party === p.id : i.from === userId) ? s.person(i.to) : null;
      if (person) waiting.push({ ...person, until: i.until });
    }
    return { party: p ? describe(p, userId) : null, asked: waiting };
  }
  const tell = userId => s.tell(userId, 'social.party', stateOf(userId));
  /** Everybody in the party hears the news, soon and once. */
  function touch(p) {
    p.news ??= k.after(BUNDLE, () => { p.news = null; keep.save(p); for (const id of p.members.keys()) tell(id); });
  }
  const say = (p, text, except) => { for (const id of p.members.keys()) if (id !== except) s.note(id, text); };
  function changed(p, left = null) {
    k.bus.emit('social:party', { id: p.id, leader: p.leader, members: ids(p), left });
    knocks.heed(p);
    for (const i of [...asked.values()]) if (i.party === p.id && ids(p).some(id => s.blocked(id, i.to))) lapse(i);      // somebody has joined whom they would not travel with
    touch(p);
  }

  // ── a party begins, changes and ends ────────────────────────────────────
  function begin(id, leader) {
    const p = { id, leader, members: new Map(), at: k.rooms.ofUser(leader)?.key ?? null, check: null, news: null, wait: null, behind: new Map(), report: null };
    parties.set(id, p);
    enlist(p, leader);
    return p;
  }
  function enlist(p, userId) {
    // beside: stood in the same room as the leader when they were last seen. missed: until when they are taken to the leader after a lost line
    // stayed: until when the leader may not bring them, because they have just chosen to stay
    p.members.set(userId, { follow: true, trip: null, missed: 0, beside: sameRoom(userId, p.leader), keep: null, stayed: 0 });
    mine.set(userId, p);
    keep.told(userId);
    for (const i of [...asked.values()]) if (i.from === userId && i.party !== p.id && !parties.has(i.party)) withdraw(i);     // their own party will not begin now
    if (!online(userId)) away(p, userId);
  }

  /** text: for those who stay. sent: the sentence for somebody who did not go by themselves; they read it now or when they are back, and no way leads back in without a new invitation. */
  function remove(p, userId, text, sent = null) {
    const m = p.members.get(userId);
    if (!m) return;
    m.keep?.();
    dropTrip(m, userId);
    p.members.delete(userId);
    p.behind.delete(userId);
    mine.delete(userId);
    for (const i of [...asked.values()]) if (i.from === userId && i.party === p.id) withdraw(i);      // a yes to them would lead to the others, without them
    if (sent && online(userId)) s.note(userId, sent);
    else if (sent) keep.miss(userId, { party: null, with: [], text: sent });
    else if (!online(userId)) keep.miss(userId, { party: p.id, with: ids(p), text: p.restarted ? 'The server was restarted, and the party ended.' : 'You were away for a while, and your place in the party was given up.' });
    tell(userId);
    if (p.members.size < 2) { end(p, userId, text); return; }
    say(p, text);
    if (p.leader === userId) hand(p, next(p));
    excuse(p, userId);
    changed(p, userId);
  }
  function end(p, left, text) {
    p.news?.(); p.wait?.(); p.report?.(); p.check?.stop();
    parties.delete(p.id);
    keep.drop(p.id);
    for (const i of [...asked.values()]) if (i.party === p.id) withdraw(i);
    for (const [id, m] of p.members) {
      m.keep?.();
      dropTrip(m, id);
      mine.delete(id);
      if (!online(id)) keep.miss(id, { party: p.id, with: left ? [left] : [], text: p.restarted ? 'The server was restarted, and the party ended.' : 'The party ended while you were away.' });
      s.note(id, `${text} You are the last one, so the party is over.`);
      tell(id);
    }
    p.members.clear();
    knocks.heed(p, true);
    k.bus.emit('social:party', { id: p.id, leader: null, members: [], left });
  }

  const sameRoom = (a, b) => { const room = k.rooms.ofUser(a); return Boolean(room) && room === k.rooms.ofUser(b); };
  const next = p => ids(p).find(id => id !== p.leader && online(id)) ?? ids(p).find(id => id !== p.leader);
  function hand(p, userId) {
    p.wait?.(); p.wait = null;
    p.leader = userId;
    p.at = k.rooms.ofUser(userId)?.key ?? null;
    p.behind.clear();
    const waited = [];                                                          // for the old leader, who was nowhere: the new one is somewhere
    for (const [id, m] of p.members) {
      if (online(id)) {                                                         // whoever is away catches up with the new leader later
        if (m.missed === OPEN && id !== userId) waited.push(id);
        m.missed = 0;
        m.beside = sameRoom(id, userId);
      }
      dropTrip(m, id);
    }
    if (!online(userId)) waitForLeader(p);
    s.note(userId, 'You lead the party now.');
    say(p, `${s.nameOf(userId)} leads the party now.`, userId);
    for (const id of waited) fetch(p, id);
  }

  // ── travelling together ─────────────────────────────────────────────────
  /** Takes back a trip that was announced. quiet: another announcement follows and replaces it on screen. */
  function dropTrip(m, userId, quiet = false) {
    if (!m.trip) return;
    m.trip.stop();
    m.trip = null;
    if (!quiet) s.tell(userId, 'social.party.move', { off: true });
  }

  /**
   * Why somebody cannot come along, or null. why: the sentence for them, which never names a closed world. lead: the one for the leader.
   * call: whether calling them would help. how: 'door' the leader has just gone there, 'yes' the leader is there already, 'bring' and wants them there, 'take' they asked for it
   * themselves, so a round or a fight of their own is no reason to stay.
   */
  function hurdle(p, userId, room, how = 'door') {
    const name = `${s.nameOf(p.leader)} ${how === 'door' ? 'went to' : 'is in'}`, here = k.rooms.ofUser(userId), lead = s.refusal(p.leader, userId, room.world);
    if (lead) return { why: room.world.visibility === 'private' ? `${name} a private world. Its owner can invite you.` : `${name} a world that is closed to you.`, lead, call: false };
    const busy = how === 'take' ? null : here && !isOpen(here) ? 'round' : k.use('core.busy').of(userId);
    if (busy) return { why: `${name} ${room.world.name}. You stay in your ${busy} and can follow later from the People panel.`, lead: `${s.nameOf(userId)} is in a ${busy} right now.`, call: true };
    return null;
  }
  /** A race runs in a room that is open to everybody, so only modules/race knows of it. */
  const racing = userId => k.tryUse('race')?.busy?.(userId) === true;

  /** The leader hears who did not come along and why. Everybody who stays behind at the same door is told in one go. */
  function leftBehind(p, userId, lead, call) {
    p.behind.set(userId, { lead, call });
    p.report ??= k.after(BUNDLE, () => {
      p.report = null;
      const who = [], call = [], join = [], words = new Set();
      for (const [id, b] of p.behind) {
        const person = s.person(id);
        if (!person) continue;
        who.push(person);
        words.add(b.lead);
        if (b.call) call.push(id);
        if (s.whereIs(p.leader, id).join) join.push(id);
      }
      p.behind.clear();
      if (who.length) s.tell(p.leader, 'social.party.behind', { who, text: [...words].join(' '), call, join: join[0] ?? null });
    });
  }

  /** how: see hurdle(). */
  function announce(p, userId, room, how = 'door') {
    const m = p.members.get(userId);
    if (!online(userId)) { m.missed = m.follow ? OPEN : 0; dropTrip(m, userId); return; }
    if (!m.follow || !isOpen(room) || k.rooms.ofUser(userId) === room) { dropTrip(m, userId); return; }
    if (how === 'door' && k.tryUse('worlds')?.rides?.(userId, room.world.id)) { dropTrip(m, userId); return; }        // the coin of somebody in the party takes them there at once
    const why = hurdle(p, userId, room, how);
    if (why) { dropTrip(m, userId); s.note(userId, why.why); leftBehind(p, userId, why.lead, why.call); return; }
    dropTrip(m, userId, true);
    m.trip = { room, how, waits: false, at: 0, stop() {} };
    countdown(p, userId, TIME.partyMove);
    k.bus.emit('social:trip', { userId, worldId: room.world.id });              // whoever has asked them into the same world need not wait for an answer
    touch(p);
  }
  function countdown(p, userId, ms) {
    const { trip } = p.members.get(userId);
    trip.stop();
    trip.at = k.now() + ms;
    trip.stop = k.after(ms, () => depart(p, userId));
    tellTrip(p, userId);
  }
  function tellTrip(p, userId) {
    const { room, at, how, waits } = p.members.get(userId).trip;
    s.tell(userId, 'social.party.move', { by: s.nameOf(p.leader), world: { id: room.world.id, name: room.world.name }, at, how, waits });
  }

  const lostWords = name => `${name} has lost the connection. You follow as soon as ${name} is back.`;
  /** Whoever has just joined goes to where the leader is by now: the journey is the one of a door. Otherwise both hear why not. */
  function fetch(p, userId) {
    const m = p.members.get(userId), room = k.rooms.ofUser(p.leader), name = s.nameOf(p.leader);
    if (!room) {                                                                // between two worlds, or gone: they are taken along when the leader arrives
      m.missed = OPEN;
      if (!online(p.leader)) s.note(userId, lostWords(name));
      return;
    }
    if (isOpen(room) || k.rooms.ofUser(userId) === room) { announce(p, userId, room, 'yes'); return; }
    s.note(userId, `${name} is in a private round. You follow when it is over.`);
    s.note(p.leader, `${s.nameOf(userId)} follows when your round is over.`);
  }

  /** The six seconds are over. Anything may have happened meanwhile, so everything is asked again. True when they have arrived. */
  async function depart(p, userId) {
    const m = p.members.get(userId), { room, how } = m?.trip ?? {};
    if (!room) return false;
    m.trip = null;
    const stay = (why, lead, call = false) => {
      s.tell(userId, 'social.party.move', { off: true });
      if (why) s.note(userId, why, 'warn');
      if (mine.get(userId) !== p) return false;                                 // the party may have ended on the way
      if (lead) leftBehind(p, userId, lead, call);
      touch(p);
      return false;
    };
    const leader = k.rooms.playerOf(p.leader), name = s.nameOf(p.leader), user = k.users.get(userId);
    if (!user || !online(userId)) { m.missed = OPEN; return false; }
    if (!leader && !online(p.leader)) { m.missed = OPEN; return stay(lostWords(name)); }
    if (room.closed || leader?.room !== room || k.rooms.ofUser(userId) === room) return stay();
    const why = hurdle(p, userId, room, how);
    if (why) return stay(why.why, why.lead, why.call);
    if (!hasSpace(room, user)) return stay(`${name} ${how === 'door' ? 'went to' : 'is in'} ${room.world.name}, which is full right now. You can join from the People panel when somebody leaves.`, `${room.world.name} is full.`);
    const y = racing(p.leader) ? null : groundUnder(room, leader);              // nobody is put on the road in front of the carts
    // Eight people on one spot would stand inside each other, so whoever comes after the first gets a place of their own.
    const at = y === null ? undefined : placeAround(room, { x: leader.x, y, z: leader.z }) ?? s.beside(room, leader);
    try { await k.rooms.send(userId, room.world.id, { instance: room.instance, at }); } catch (err) {
      if (!err.expose) k.log.warn('a party member could not follow:', err);
      return stay(err.expose ? err.message : `You could not follow ${name} this time.`, 'Something went wrong on the way.', true);
    }
    return true;
  }

  k.bus.on('room:join', ({ room, player }) => {
    const p = mine.get(player.id);
    if (!p) return;
    touch(p);
    if (player.id !== p.leader) {
      const m = p.members.get(player.id), { trip } = m, elsewhere = trip && isOpen(room) && trip.room.world.id !== room.world.id;
      // Into the same room they have only gone ahead. Whoever has set out for another world meant it, and stays there. Another room of the same world is nobody's choice: the journey goes on.
      // And whoever is in a round by now hears that at the end of the seconds, from hurdle().
      if (trip?.room === room || elsewhere) dropTrip(m, player.id);
      if (elsewhere) s.note(p.leader, `${player.name} went somewhere else and stays behind this time.`);
      m.beside = sameRoom(player.id, p.leader);
      catchUp(p, player.id);
      return;
    }
    const same = room.key === p.at;                          // only came back after a lost line or a restart
    p.at = room.key;
    for (const [id, m] of p.members) {
      if (id === p.leader) continue;
      if (online(id)) m.beside = sameRoom(id, p.leader);
      if (same) catchUp(p, id); else announce(p, id, room);
    }
  });
  /** Whoever stood beside the leader, or was on the way to them, when the line broke, gets there after all. */
  function catchUp(p, userId) {
    const m = p.members.get(userId), room = k.rooms.ofUser(p.leader), here = k.rooms.ofUser(userId);
    if (m.missed < k.now() || !room || !here || !online(userId) || userId === p.leader) return;
    // Their place is still there. A page that was loaded anew leaves it in a moment, and may not get back into a private world by itself.
    if (here === room) { m.missed = Math.min(m.missed, k.now() + SETTLE); return; }
    m.missed = 0;
    announce(p, userId, room, 'yes');                         // the leader has not gone anywhere just now
  }
  /** The leader is back in the same place after a short break, and no 'room:join' says so. */
  k.bus.on('room:back', ({ player }) => {
    const p = mine.get(player.id);
    if (p?.leader === player.id) for (const id of p.members.keys()) catchUp(p, id);
  });
  k.bus.on('room:leave', ({ player }) => { const p = mine.get(player.id); if (p) touch(p); });

  // ── lines that break ────────────────────────────────────────────────────
  function away(p, userId) {
    const m = p.members.get(userId);
    if (m.trip || (m.beside && m.follow)) m.missed = OPEN;
    dropTrip(m, userId);
    m.keep ??= k.after(TIME.partyKeep, () => { m.keep = null; remove(p, userId, `${s.nameOf(userId)} did not come back and is no longer in the party.`); });
    if (p.leader === userId) waitForLeader(p);
    excuse(p, userId);
    touch(p);
  }
  function waitForLeader(p) {
    p.wait ??= k.after(Math.min(LEAD_WAIT, TIME.partyKeep / 3), () => {
      p.wait = null;
      const id = next(p);
      if (online(p.leader) || !id || !online(id)) return;    // nobody there to take over: whoever comes back first will
      hand(p, id);
      changed(p);
    });
  }
  k.bus.on('user:offline', ({ user }) => { const p = mine.get(user.id); if (p) away(p, user.id); });
  k.bus.on('user:online', ({ user }) => {
    const p = mine.get(user.id);
    if (!p) return;
    const m = p.members.get(user.id);
    m.keep?.(); m.keep = null;
    if (p.leader === user.id) { p.wait?.(); p.wait = null; }
    else if (!online(p.leader) && !p.wait) { hand(p, user.id); changed(p); }
    catchUp(p, user.id);                                     // the others left while the line was down
    touch(p);
  });
  k.bus.on('user:update', ({ user }) => { const p = mine.get(user.id); if (p) touch(p); });
  k.bus.on('social:share', ({ userId }) => { const p = mine.get(userId); if (p) touch(p); });

  k.bus.on('user:remove', ({ user }) => {                    // the account is being deleted
    for (const i of [...asked.values()]) if (i.to === user.id || i.from === user.id) withdraw(i);
    const p = mine.get(user.id);
    if (p) remove(p, user.id, `${user.name} left the party.`);
  });

  // ── invitations ─────────────────────────────────────────────────────────
  function close(i) { asked.delete(`${i.party}>${i.to}`); i.stop(); }
  function withdraw(i) { close(i); s.tell(i.to, 'social.party.invited', { party: i.party, off: true }); }
  /** A yes would be refused by now. It ends like a question without an answer, and nobody is told why. */
  function lapse(i) { withdraw(i); s.note(i.from, `${s.nameOf(i.to)} did not answer.`); waitingChanged(i); }
  function waitingChanged(i) { const p = parties.get(i.party); if (p) touch(p); else tell(i.from); }
  const tellInvite = i => s.tell(i.to, 'social.party.invited', { party: i.party, from: s.person(i.from), size: parties.get(i.party)?.members.size ?? 1, until: i.until });

  // Whoever blocks somebody shall not have to travel with them. Neither of the two reads the word block, and the others see somebody leave.
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    if (!on) return;
    for (const i of [...asked.values()]) {
      const other = i.to === userId ? otherId : i.to === otherId ? userId : null;
      if (!other) continue;
      if (i.from === other) { withdraw(i); waitingChanged(i); } else if (parties.get(i.party)?.members.has(other)) lapse(i);
    }
    const p = mine.get(userId);
    if (!p?.members.has(otherId)) return;
    const goes = p.leader === userId ? otherId : userId;     // the leader stays with the others, everybody else leaves on their own feet
    remove(p, goes, `${s.nameOf(goes)} left the party.`, goes === userId ? `You left the party, because ${s.nameOf(otherId)} is in it.` : 'You are no longer in the party.');
  });

  const full = p => p.members.size >= MOST.party;
  s.on('social.party.invite', (ctx, { to }) => invite(ctx.user.id, to));
  function invite(from, to) {
    s.mayReach(from, to);
    const p = mine.get(from), name = s.nameOf(to), others = p ? ids(p) : [from];
    if (p?.members.has(to)) fail(`${name} is in your party already.`);
    if (others.some(id => s.blocked(id, to))) fail(`${name} cannot be reached.`);
    if (k.tryUse('accounts')?.allows?.(to, 'invite', from) === false) fail(`${name} cannot be reached.`);
    if (!online(to)) fail(`${name} is not online right now.`);
    if (p && !full(p) && knocks.take(p, to)) { admit(p, to); return { joined: true }; }       // they have asked for the same already
    if (mine.has(to)) {                                      // whoever asks may ask to come along instead, see party-knock.js
      if (full(mine.get(to))) fail(`${name} travels with another party right now, and it is full.`);
      return { travels: name };
    }
    if (refused.has(`${from}>${to}`)) fail(`${name} said no a moment ago. Give it a minute.`);
    const waiting = [...asked.values()].filter(i => (p ? i.party === p.id : i.from === from));
    if (others.length >= MOST.party) fail(`Your party is full: ${MOST.party} is the most.`);
    if (others.length + waiting.length >= MOST.party) fail('If everybody you invited says yes, your party is full. Wait for their answers first.');
    if (waiting.some(i => i.to === to)) fail(`${name} has been asked and did not answer yet.`);
    const i = { party: p?.id ?? waiting[0]?.party ?? k.uid('pt'), from, to, until: k.now() + TIME.invite, stop: null };
    i.stop = k.after(TIME.invite, () => { close(i); s.note(from, `${s.nameOf(to)} did not answer.`); waitingChanged(i); });
    asked.set(`${i.party}>${to}`, i);
    tellInvite(i);
    waitingChanged(i);
    return { until: i.until };
  }

  s.on('social.party.answer', (ctx, { party, yes }) => {
    const me = ctx.user.id, i = asked.get(`${party}>${me}`) ?? fail('That invitation is not open any more.');
    close(i);
    if (!yes) {
      const key = `${i.from}>${me}`;
      refused.get(key)?.();
      refused.set(key, k.after(REFUSED, () => refused.delete(key)));
      s.note(i.from, `${ctx.user.name} would rather not right now.`);
      waitingChanged(i);
      return {};
    }
    comeAlong(me, i);
    return {};
  });
  /** Somebody said yes. */
  function comeAlong(me, i) {
    const there = parties.get(i.party);
    if (!there && (mine.has(i.from) || !k.users.get(i.from))) fail('That party is over.');
    if ((there ? ids(there) : [i.from]).some(id => s.blocked(id, me))) fail(`${s.nameOf(i.from)} cannot be reached.`);
    if (there && full(there)) fail('That party is full by now.');
    admit(there, me, i);
  }
  /**
   * They leave their old party, belong to this one, and are brought to its leader. p: null when it begins with this yes, to the invitation i.
   * brought: false for somebody who has just come to one of the party, and shall not be taken away from there again.
   */
  function admit(p, me, i = null, brought = true) {
    const { name } = k.users.get(me), before = mine.get(me);
    if (before) { knocks.met(p ? ids(p) : [i.from], p ? p.leader : i.from, me, before); remove(before, me, `${name} left the party.`); }
    p ??= begin(i.party, i.from);
    say(p, `${name} joined the party.`);
    enlist(p, me);
    changed(p);
    if (brought) fetch(p, me);
  }
  function takes(host, guest) {
    const p = mine.get(host);
    return p && !mine.has(guest) && !full(p) && !ids(p).some(id => s.blocked(id, guest)) ? p.id : null;
  }
  function along(host, guest, id) {
    if (takes(host, guest) !== id) {                         // the card had said that the party is part of it
      if (!mine.has(guest)) s.note(guest, `You came to ${s.nameOf(host)}, but not into the party: it has ended or changed since they asked.`);
      return;
    }
    const p = parties.get(id), i = asked.get(`${id}>${guest}`);
    if (i) withdraw(i);                                      // the same question a second time, and it is answered by now
    knocks.take(p, guest);
    admit(p, guest, null, false);
  }
  const knocks = createKnocks(s, {
    of: userId => mine.get(userId), by: id => parties.get(id), ids, full, invite, admit,
    invited: (p, userId) => asked.get(`${p.id}>${userId}`) ?? null,
    accept(userId, i) { close(i); comeAlong(userId, i); },
  });

  /**
   * Back into a party whose place was lost during a long break. While it goes on they simply return; otherwise everybody who was in it and
   * is here is asked again, and when one of them had the same idea first, that is a yes.
   */
  s.on('social.party.back', ctx => {
    const me = ctx.user.id, was = keep.missed(me);
    if (!was || mine.has(me)) return { asked: 0 };
    const p = parties.get(was.party);
    if (p && p.members.size < MOST.party && !ids(p).some(id => s.blocked(id, me))) {
      const i = asked.get(`${p.id}>${me}`);
      if (i) withdraw(i);                                    // they have been asked back meanwhile, and that is answered by now
      say(p, `${ctx.user.name} is back in the party.`);
      enlist(p, me);
      changed(p);
      fetch(p, me);
      return { asked: 0 };
    }
    const open = [...asked.values()].find(i => i.to === me && was.with.includes(i.from));
    if (open) { close(open); comeAlong(me, open); return { asked: 0 }; }
    let sent = 0, why = 'None of them is online right now. Invite them when they are back.';
    for (const id of was.with) {
      if (!k.users.get(id) || !online(id)) continue;
      try { if (invite(me, id).travels) why = `${s.nameOf(id)} travels with another party right now.`; else sent++; } catch (err) { if (!err.expose) throw err; why = err.message; }
    }
    if (!sent) fail(why);
    return { asked: sent };
  });

  // ── what members do ─────────────────────────────────────────────────────
  /** Also sent again after every lost line, so whatever still waits for an answer is asked once more. */
  s.on('social.party.get', ctx => {
    const me = ctx.user.id, p = mine.get(me);
    for (const i of asked.values()) if (i.to === me) tellInvite(i);
    if (p?.members.get(me).trip) tellTrip(p, me);
    knocks.remind(me);
    const was = p ? null : keep.missed(me);
    if (was && !was.told) {                                  // said once; the way back stays open a little longer
      was.told = true;
      s.tell(me, 'social.party.over', { text: was.text, going: parties.has(was.party), who: was.with.filter(id => k.users.get(id) && !s.blocked(me, id)).map(s.nameOf) });
    }
    rally.remind(me);
    return stateOf(me);
  });
  s.on('social.party.leave', ctx => { remove(need(ctx.user.id), ctx.user.id, `${ctx.user.name} left the party.`); return {}; });
  s.on('social.party.kick', (ctx, { id }) => {
    const p = lead(ctx.user.id);
    if (id === ctx.user.id) fail('That is you. Leave the party instead.');
    if (!p.members.has(id)) fail('That person is not in your party.');
    remove(p, id, `${s.nameOf(id)} is no longer in the party.`, `${ctx.user.name} took you out of the party.`);
    return {};
  });
  s.on('social.party.lead', (ctx, { id }) => {
    const p = lead(ctx.user.id);
    if (id === ctx.user.id) fail('You lead the party already.');
    if (!p.members.has(id)) fail('That person is not in your party.');
    if (!online(id)) fail(`${s.nameOf(id)} is not online right now.`);
    hand(p, id);
    changed(p);
    return {};
  });
  s.on('social.party.follow', (ctx, { on }) => {
    const p = need(ctx.user.id), m = p.members.get(ctx.user.id);
    m.follow = on;
    if (!on) { m.missed = 0; dropTrip(m, ctx.user.id); }
    touch(p);
    return {};
  });
  s.on('social.party.stay', ctx => {
    const me = ctx.user.id, p = need(me), m = p.members.get(me);
    if (!m.trip) return {};
    s.note(p.leader, `${ctx.user.name} stays behind this time.`);
    m.stayed = k.now() + REFUSED;
    dropTrip(m, me);
    touch(p);
    return {};
  });
  /** Whoever cannot answer right now, because they write or are on their way, gets more time. Once for each journey. */
  s.on('social.party.wait', ctx => {
    const p = need(ctx.user.id), { trip } = p.members.get(ctx.user.id);
    if (!trip || trip.waits || trip.how === 'take') return {};
    trip.waits = true;
    countdown(p, ctx.user.id, TIME.partyWait);
    return {};
  });
  /** The leader wants this one here. It is an offer like the one at a door, so whoever has just said no is left in peace. */
  s.on('social.party.bring', (ctx, { id }) => {
    const me = ctx.user.id, p = lead(me), m = p.members.get(id), name = s.nameOf(id), room = k.rooms.ofUser(me);
    if (id === me) fail('That is you.');
    if (!m) fail('That person is not in your party.');
    if (!online(id)) fail(`${name} is not online right now.`);
    if (!room) fail('You are between worlds right now. Try again in a moment.');
    if (!isOpen(room)) fail('You are in a private round. Bring them when it is over.');
    if (k.rooms.ofUser(id) === room) fail(`${name} is here already.`);
    if (m.trip?.room === room) fail(`${name} is on the way already.`);
    if (!m.follow) fail(`${name} does not follow the leader right now. Ask them to come instead.`);
    if (m.stayed > k.now()) fail(`${name} chose to stay a moment ago. Give it a minute.`);
    const why = hurdle(p, id, room, 'bring');
    if (why) fail(why.call ? `${why.lead} Try again when it is over.` : why.lead);
    if (!hasSpace(room, k.users.get(id))) fail(`${room.world.name} is full right now.`);
    announce(p, id, room, 'bring');
    return {};
  });
  /** A member wants to be with the leader. They have asked for it themselves, so nobody counts to six. */
  s.on('social.party.take', async ctx => {
    const me = ctx.user.id, p = need(me), m = p.members.get(me), room = k.rooms.ofUser(p.leader), name = s.nameOf(p.leader);
    if (p.leader === me) fail('You lead the party. Bring the others to you.');
    if (!room) fail(online(p.leader) ? `${name} is between worlds right now. Try again in a moment.` : `${name} has lost the connection. Try again in a moment.`);
    if (k.rooms.ofUser(me) === room) fail(`${name} is here already.`);
    if (!isOpen(room)) fail(`${name} is in a private round. Try again when it is over.`);
    const why = hurdle(p, me, room, 'take');
    if (why) { leftBehind(p, me, why.lead, false); fail(why.why); }
    dropTrip(m, me);                                         // the card of a journey that was offered goes away
    m.stayed = 0;
    m.trip = { room, how: 'take', at: k.now(), stop() {} };
    return { there: await depart(p, me) };
  });
  s.on('social.party.go', async ctx => {
    const me = ctx.user.id, p = need(me), { trip } = p.members.get(me);
    trip?.stop();
    if (trip) { trip.how = 'take'; await depart(p, me); }                       // they want to: a fight of their own holds nobody back
    return {};
  });

  // ── everybody ready? ────────────────────────────────────────────────────
  function finish(p) {
    const c = p.check;
    c.stop();
    c.done = true;
    c.until = k.now();
    c.stop = k.after(SHOW_RESULT, () => { p.check = null; touch(p); });
    touch(p);
  }
  function judge(p) { const c = p.check; if (c && !c.done && [...c.who].every(id => id in c.answers)) finish(p); }

  /** Nobody waits for the answer of somebody who is gone. */
  function excuse(p, userId) {
    const c = p.check;
    if (!c || c.done) return;
    c.who.delete(userId);
    delete c.answers[userId];
    judge(p);
  }

  s.on('social.party.check', ctx => {
    const p = lead(ctx.user.id), who = ids(p).filter(online);
    if (p.check && !p.check.done) fail('You have asked already. Give them a moment to answer.');
    if (who.length < 2) fail('Nobody else in your party is online right now.');
    p.check?.stop();
    p.check = { by: ctx.user.id, until: k.now() + TIME.readyCheck, answers: { [ctx.user.id]: true }, who: new Set(who), done: false, stop: k.after(TIME.readyCheck, () => finish(p)) };
    touch(p);
    return {};
  });
  s.on('social.party.ready', (ctx, { yes }) => {
    const p = need(ctx.user.id), c = p.check;
    if (!c || c.done || !c.who.has(ctx.user.id)) fail('That question is over.');
    c.answers[ctx.user.id] = yes;
    judge(p);
    touch(p);
    return {};
  });

  // ── the parties of the server before this one ───────────────────────────
  for (const { id, leader, at, members, age } of keep.load()) {
    const there = members.filter(m => k.users.get(m.id));
    if (age > FRESH || there.length < 2) {
      if (age < LATE) for (const m of there) keep.miss(m.id, { party: id, with: there.map(x => x.id).filter(x => x !== m.id), text: 'The server was restarted, and the party ended.' });
      keep.drop(id);
      continue;
    }
    const p = { id, leader: there.some(m => m.id === leader) ? leader : there[0].id, members: new Map(), at, check: null, news: null, wait: null, behind: new Map(), report: null, restarted: true };
    parties.set(id, p);
    for (const m of there) {
      p.members.set(m.id, { follow: m.follow, trip: null, missed: 0, beside: m.beside, keep: null, stayed: 0 });
      mine.set(m.id, p);
    }
    for (const m of there) away(p, m.id);                    // each of them has the usual time to come back
    k.after(TIME.partyKeep + 1000, () => { p.restarted = false; });
  }

  return {
    of(userId) { const p = mine.get(userId); return p ? { id: p.id, leader: p.leader, members: ids(p) } : null; },
    together: (a, b) => mine.has(a) && mine.get(a) === mine.get(b),
    follows: userId => Boolean(mine.get(userId)?.members.get(userId).follow),
    coming: userId => mine.get(userId)?.members.get(userId)?.trip?.room ?? null,
    takes, along,
  };
}
