// "May I come along?" Whoever wants to travel with somebody who has a party already asks its leader, who gets one yes or no. Owner: L10.
//
// createKnocks(s, party) returns
//   remind(userId)     tells a leader who has just loaded the page about questions that are still open
//   take(p, userId)    true when this person is asking that party right now; the question is closed, because somebody in it has just invited them
//   met(who, lead, joins, from)   joins leaves the party from for these people, whom lead leads: whoever of them asked from for joins has what they wanted and hears nothing of it.
//                      The same for lead, who has just decided. A friend of theirs who asked for somebody else over there still waits for the answer
//   heed(p, over)      after every change of a party: the question goes to the new leader, or ends with the party, when the one who asks travels with others by now, or when
//                      somebody has joined or leads whom they could not have asked. So no card stands there whose yes a block would refuse
//
// party is what party.js lends: { of(userId), by(id), ids(p), full(p), invite(from, to), invited(p, userId), accept(userId, invitation), admit(p, userId) }.
// One person has at most one question on the way, the last one.
import { TIME } from '../shared/messages.js';

const REFUSED = 60000;                   // nobody is asked again right after saying no

export function createKnocks(s, party) {
  const { k } = s, { fail } = k;
  const open = new Map();                // who asks -> { from, to, was, party, leader, until, stop }. to: whom they would like to travel with. was: the party they were in when they asked, or null
  const refused = new Map();             // "who>party" -> stops the timer that forgets it

  const off = x => s.tell(x.leader, 'social.party.knocked', { id: x.from, off: true });
  function show(x) {
    const from = s.person(x.from);
    if (from) s.tell(x.leader, 'social.party.knocked', { id: x.from, from, until: x.until });
  }
  function close(x, words = null) {
    if (open.get(x.from) !== x) return;
    open.delete(x.from);
    x.stop();
    if (words) s.note(x.from, words);
  }

  /** Nobody asks a party with somebody in it who has blocked them, or whom they have blocked, nor a leader who wants no questions from them. */
  const shut = (p, who) => party.ids(p).some(id => s.blocked(id, who)) || k.tryUse('accounts')?.allows?.(p.leader, 'invite', who) === false;

  s.on('social.party.knock', (ctx, { to }) => {
    const me = ctx.user.id, name = s.nameOf(to);
    s.mayReach(me, to);
    const p = party.of(to);
    if (!p) { party.invite(me, to); return { invited: name }; }                // travels alone by now, so the first wish can be granted
    if (p.members.has(me)) fail(`${name} is in your party already.`);
    const leader = s.nameOf(p.leader), key = `${me}>${p.id}`, old = open.get(me);
    if (shut(p, me)) fail('That party cannot be asked right now.');
    if (old?.party === p.id) fail(`You have asked ${leader} already. Wait for the answer.`);
    const mine = party.invited(p, me);
    if (mine) { party.accept(me, mine); return { joined: true }; }             // they had the same idea first, and that is a yes
    if (party.full(p)) fail('That party is full.');
    if (!k.users.isOnline(p.leader)) fail(`${leader} leads that party and has lost the connection. Try again in a moment.`);
    if (refused.has(key)) fail(`${leader} said no a moment ago. Give it a minute.`);
    if (old) { off(old); close(old); }
    const x = { from: me, to, was: party.of(me)?.id ?? null, party: p.id, leader: p.leader, until: k.now() + TIME.invite, stop: null };
    x.stop = k.after(TIME.invite, () => close(x, `${s.nameOf(x.leader)} did not answer.`));
    open.set(me, x);
    show(x);
    return { leader };
  });

  s.on('social.party.let', (ctx, { id, yes }) => {
    const x = open.get(id), p = x && party.by(x.party);
    if (!p || p.leader !== ctx.user.id) fail('That question is over.');
    if (!yes) {
      const key = `${id}>${p.id}`;
      refused.get(key)?.();
      refused.set(key, k.after(REFUSED, () => refused.delete(key)));
      close(x, `${ctx.user.name} would rather not right now.`);
      return {};
    }
    const no = party.full(p) ? 'That party is full by now.' : null;
    close(x, no);
    if (no) fail('Your party is full by now.');
    party.admit(p, id);
    return {};
  });

  k.bus.on('user:offline', ({ user }) => { const x = open.get(user.id); if (x) { off(x); close(x); } });
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {                    // nobody is told why: it ends like a question without an answer
    if (!on) return;
    for (const x of [...open.values()]) {
      const p = party.by(x.party), other = x.from === userId ? otherId : x.from === otherId ? userId : null;
      if (other && p?.members.has(other)) { off(x); close(x, x.from === userId ? null : `${s.nameOf(x.leader)} did not answer.`); }
    }
  });

  return {
    take(p, userId) { const x = open.get(userId); if (x?.party !== p.id) return false; off(x); close(x); return true; },
    met(who, lead, joins, from) {
      for (const x of [...open.values()]) if (x.party === from.id && who.includes(x.from) && (x.from === lead || x.to === joins)) { off(x); close(x); }
    },
    remind(userId) { for (const x of open.values()) if (x.leader === userId) show(x); },
    heed(p, over = false) {
      for (const x of [...open.values()]) {
        if (x.party !== p.id) {                                                  // they said yes to somebody else meanwhile: a late answer must not pull them out again
          if (!over && p.id !== x.was && p.members.has(x.from)) { off(x); close(x); }
          continue;
        }
        if (over || p.members.has(x.from)) { off(x); close(x, over ? 'That party is over by now. Invite them into yours.' : null); continue; }
        if (shut(p, x.from)) { off(x); close(x, `${s.nameOf(x.leader)} did not answer.`); continue; }
        if (x.leader === p.leader) continue;
        off(x);
        x.leader = p.leader;
        show(x);
      }
    },
  };
}
