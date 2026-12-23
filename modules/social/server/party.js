// Parties of up to eight who travel together. Owner: W10.3.
//
// createParty(s) returns
//   of(userId)        { id, leader, members: [userId] } or null
//   together(a, b)    true when both are in the same party
//
// Everything lives in memory: a party is a thing of one evening. Each member has at most one trip on the way, and each timer belongs to a
// member, an invitation, a check or a party, so that whatever ends takes its timers along.
import { MOST, TIME } from '../shared/messages.js';
import { createRally, groundUnder, hasSpace, placeAround } from './rally.js';

const LEAD_WAIT = 20000;                 // a leader who reloads the page keeps the lead; one who stays away longer passes it on
const SHOW_RESULT = 7000;                // how long the outcome of a ready check stays on screen
const REFUSED = 60000;                   // nobody is asked again right after saying no
const BUNDLE = 40;                       // ms: a party that arrives together is told about it once

export function createParty(s) {
  const { k, isOpen } = s, { fail } = k, rally = createRally(s);
  const parties = new Map();             // id -> party
  const mine = new Map();                // user id -> party
  const asked = new Map();               // "party>user" -> invitation. The party may not exist yet: it begins with the first yes
  const refused = new Map();             // "from>to" -> stops the timer that forgets it

  const online = id => k.users.isOnline(id);
  const ids = p => [...p.members.keys()];
  const need = userId => mine.get(userId) ?? fail('You are not in a party.');
  function lead(userId) {
    const p = need(userId);
    if (p.leader !== userId) fail(`Only ${s.nameOf(p.leader)} can do that, who leads the party.`);
    return p;
  }

  // ── telling ─────────────────────────────────────────────────────────────
  function describe(p, viewer) {
    const members = [];
    for (const [id, m] of p.members) {
      const person = s.person(id);
      if (person) members.push({ ...person, place: s.whereIs(viewer, id), follow: m.follow });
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
    p.news ??= k.after(BUNDLE, () => { p.news = null; for (const id of p.members.keys()) tell(id); });
  }
  const say = (p, text, except) => { for (const id of p.members.keys()) if (id !== except) s.note(id, text); };
  function changed(p, left = null) {
    k.bus.emit('social:party', { id: p.id, leader: p.leader, members: ids(p), left });
    touch(p);
  }

  // ── a party begins, changes and ends ────────────────────────────────────
  function begin(id, leader) {
    const p = { id, leader, members: new Map(), at: k.rooms.ofUser(leader)?.key ?? null, check: null, news: null, wait: null };
    parties.set(id, p);
    enlist(p, leader);
    return p;
  }
  function enlist(p, userId) {
    p.members.set(userId, { follow: true, trip: null, missed: false, keep: null });
    mine.set(userId, p);
    for (const i of [...asked.values()]) if (i.from === userId && i.party !== p.id && !parties.has(i.party)) withdraw(i);     // their own party will not begin now
    if (!online(userId)) away(p, userId);
  }

  function remove(p, userId, text) {
    const m = p.members.get(userId);
    if (!m) return;
    m.keep?.();
    dropTrip(m, userId);
    p.members.delete(userId);
    mine.delete(userId);
    tell(userId);
    if (p.members.size < 2) { end(p, userId, text); return; }
    say(p, text);
    if (p.leader === userId) hand(p, next(p));
    excuse(p, userId);
    changed(p, userId);
  }
  function end(p, left, text) {
    p.news?.(); p.wait?.(); p.check?.stop();
    parties.delete(p.id);
    for (const i of [...asked.values()]) if (i.party === p.id) withdraw(i);
    for (const [id, m] of p.members) {
      m.keep?.();
      dropTrip(m, id);
      mine.delete(id);
      s.note(id, `${text} You are the last one, so the party is over.`);
      tell(id);
    }
    p.members.clear();
    k.bus.emit('social:party', { id: p.id, leader: null, members: [], left });
  }

  const next = p => ids(p).find(id => id !== p.leader && online(id)) ?? ids(p).find(id => id !== p.leader);
  function hand(p, userId) {
    p.wait?.(); p.wait = null;
    p.leader = userId;
    p.at = k.rooms.ofUser(userId)?.key ?? null;
    for (const [id, m] of p.members) { m.missed = false; dropTrip(m, id); }
    if (!online(userId)) waitForLeader(p);
    s.note(userId, 'You lead the party now.');
    say(p, `${s.nameOf(userId)} leads the party now.`, userId);
  }

  // ── travelling together ─────────────────────────────────────────────────
  /** Takes back a trip that was announced. quiet: another announcement follows and replaces it on screen. */
  function dropTrip(m, userId, quiet = false) {
    if (!m.trip) return;
    m.trip.stop();
    m.trip = null;
    if (!quiet) s.tell(userId, 'social.party.move', { off: true });
  }

  /** Why somebody cannot come along, as a sentence, or null. */
  function hurdle(p, userId, room) {
    const name = s.nameOf(p.leader), here = k.rooms.ofUser(userId);
    if (!s.mayEnter(userId, room)) return room.world.visibility === 'private' ? `${name} went to a private world. Its owner can invite you.` : `${name} went to a world that is closed to you.`;
    if (here && !isOpen(here)) return `${name} went to ${room.world.name}. You stay in your round and can follow later from the People panel.`;
    return null;
  }

  function announce(p, userId, room) {
    const m = p.members.get(userId);
    if (!online(userId)) { m.missed = m.follow; dropTrip(m, userId); return; }
    if (!m.follow || !isOpen(room) || k.rooms.ofUser(userId) === room) { dropTrip(m, userId); return; }
    const why = hurdle(p, userId, room);
    if (why) { dropTrip(m, userId); s.note(userId, why); return; }
    dropTrip(m, userId, true);
    m.trip = { room, at: k.now() + TIME.partyMove, stop: k.after(TIME.partyMove, () => depart(p, userId)) };
    tellTrip(p, userId);
  }
  function tellTrip(p, userId) {
    const { room, at } = p.members.get(userId).trip;
    s.tell(userId, 'social.party.move', { by: s.nameOf(p.leader), world: { id: room.world.id, name: room.world.name }, at });
  }

  /** The six seconds are over. Anything may have happened meanwhile, so everything is asked again. */
  async function depart(p, userId) {
    const m = p.members.get(userId), room = m?.trip?.room;
    if (!room) return;
    m.trip = null;
    const stay = why => { s.tell(userId, 'social.party.move', { off: true }); if (why) s.note(userId, why, 'warn'); };
    const leader = k.rooms.playerOf(p.leader), name = s.nameOf(p.leader), user = k.users.get(userId);
    if (!user || !online(userId)) { m.missed = true; return; }
    if (room.closed || leader?.room !== room || k.rooms.ofUser(userId) === room) { stay(); return; }
    const why = hurdle(p, userId, room);
    if (why) { stay(why); return; }
    if (!hasSpace(room, user)) { stay(`There is no space left beside ${name} in ${room.world.name}. Join from the People panel when somebody leaves.`); return; }
    const y = groundUnder(room, leader);
    // Eight people on one spot would stand inside each other, so whoever comes after the first gets a place of their own.
    const at = y === null ? undefined : placeAround(room, { x: leader.x, y, z: leader.z }) ?? s.beside(room, leader);
    try { await k.rooms.send(userId, room.world.id, { instance: room.instance, at }); } catch (err) {
      stay(err.expose ? err.message : `You could not follow ${name} this time.`);
      if (!err.expose) k.log.warn('a party member could not follow:', err);
    }
  }

  k.bus.on('room:join', ({ room, player }) => {
    const p = mine.get(player.id);
    if (!p) return;
    touch(p);
    if (player.id !== p.leader) {
      const m = p.members.get(player.id);
      if (m.trip?.room === room) dropTrip(m, player.id);     // went ahead alone
      return;
    }
    if (room.key === p.at) return;
    p.at = room.key;
    for (const id of p.members.keys()) if (id !== p.leader) announce(p, id, room);
  });
  k.bus.on('room:leave', ({ player }) => { const p = mine.get(player.id); if (p) touch(p); });

  // ── lines that break ────────────────────────────────────────────────────
  function away(p, userId) {
    const m = p.members.get(userId);
    if (m.trip) { m.missed = true; dropTrip(m, userId); }
    m.keep ??= k.after(TIME.partyKeep, () => { m.keep = null; remove(p, userId, `${s.nameOf(userId)} did not come back and left the party.`); });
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
    if (m.missed) {                                          // the others left while the line was down
      m.missed = false;
      const room = k.rooms.ofUser(p.leader);
      if (room && user.id !== p.leader) announce(p, user.id, room);
    }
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
  function waitingChanged(i) { const p = parties.get(i.party); if (p) touch(p); else tell(i.from); }
  const tellInvite = i => s.tell(i.to, 'social.party.invited', { party: i.party, from: s.person(i.from), size: parties.get(i.party)?.members.size ?? 1, until: i.until });

  s.on('social.party.invite', (ctx, { to }) => {
    const from = ctx.user.id;
    s.mayReach(from, to);
    const p = mine.get(from), name = s.nameOf(to), others = p ? ids(p) : [from];
    if (p?.members.has(to)) fail(`${name} is in your party already.`);
    if (others.some(id => s.blocked(id, to))) fail(`${name} cannot be reached.`);
    if (k.tryUse('accounts')?.allows?.(to, 'invite', from) === false) fail(`${name} cannot be reached.`);
    if (!online(to)) fail(`${name} is not here right now.`);
    if (mine.has(to)) fail(`${name} travels with another party right now.`);
    if (refused.has(`${from}>${to}`)) fail(`${name} said no a moment ago. Give it a minute.`);
    const waiting = [...asked.values()].filter(i => (p ? i.party === p.id : i.from === from));
    if (others.length >= MOST.party) fail(`Your party is full: ${MOST.party} is the most.`);
    if (others.length + waiting.length >= MOST.party) fail('Everybody you asked would not fit any more. Wait for their answers first.');
    if (waiting.some(i => i.to === to)) fail(`${name} has been asked and did not answer yet.`);
    const i = { party: p?.id ?? waiting[0]?.party ?? k.uid('pt'), from, to, until: k.now() + TIME.invite, stop: null };
    i.stop = k.after(TIME.invite, () => { close(i); s.note(from, `${s.nameOf(to)} did not answer.`); waitingChanged(i); });
    asked.set(`${i.party}>${to}`, i);
    tellInvite(i);
    waitingChanged(i);
    return { until: i.until };
  });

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
    const there = parties.get(party);
    if (!there && (mine.has(i.from) || !k.users.get(i.from))) fail('That party is over.');
    if ((there ? ids(there) : [i.from]).some(id => s.blocked(id, me))) fail(`${s.nameOf(i.from)} cannot be reached.`);
    if (there?.members.size >= MOST.party) fail('That party is full by now.');
    const before = mine.get(me);
    if (before) remove(before, me, `${ctx.user.name} left the party.`);
    const p = there ?? begin(party, i.from);
    say(p, `${ctx.user.name} joined the party.`);
    enlist(p, me);
    changed(p);
    return {};
  });

  // ── what members do ─────────────────────────────────────────────────────
  /** Also sent again after every lost line, so whatever still waits for an answer is asked once more. */
  s.on('social.party.get', ctx => {
    const me = ctx.user.id, p = mine.get(me);
    for (const i of asked.values()) if (i.to === me) tellInvite(i);
    if (p?.members.get(me).trip) tellTrip(p, me);
    rally.remind(me);
    return stateOf(me);
  });
  s.on('social.party.leave', ctx => { remove(need(ctx.user.id), ctx.user.id, `${ctx.user.name} left the party.`); return {}; });
  s.on('social.party.kick', (ctx, { id }) => {
    const p = lead(ctx.user.id);
    if (id === ctx.user.id) fail('That is you. Leave the party instead.');
    if (!p.members.has(id)) fail('That person is not in your party.');
    s.note(id, `${ctx.user.name} took you out of the party.`);
    remove(p, id, `${s.nameOf(id)} is no longer in the party.`);
    return {};
  });
  s.on('social.party.lead', (ctx, { id }) => {
    const p = lead(ctx.user.id);
    if (id === ctx.user.id) fail('You lead the party already.');
    if (!p.members.has(id)) fail('That person is not in your party.');
    if (!online(id)) fail(`${s.nameOf(id)} is away right now.`);
    hand(p, id);
    changed(p);
    return {};
  });
  s.on('social.party.follow', (ctx, { on }) => {
    const p = need(ctx.user.id), m = p.members.get(ctx.user.id);
    m.follow = on;
    if (!on) { m.missed = false; dropTrip(m, ctx.user.id); }
    touch(p);
    return {};
  });
  s.on('social.party.stay', ctx => { dropTrip(need(ctx.user.id).members.get(ctx.user.id), ctx.user.id); return {}; });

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
    if (who.length < 2) fail('Nobody else is here to answer.');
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

  return {
    of(userId) { const p = mine.get(userId); return p ? { id: p.id, leader: p.leader, members: ids(p) } : null; },
    together: (a, b) => mine.has(a) && mine.get(a) === mine.get(b),
  };
}
