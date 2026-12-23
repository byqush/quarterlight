// Reports, warnings, mutes and bans: what they do and to whom. The desk from which staff use them is server/desk.js. Owner: W09.4.
//
// createSafety(a) returns muted(userId) and refuse(user, ip, step) for the rest of the platform, and for the desk:
//   may(by, target)            throws a sentence when this member of staff may not act against that person
//   punish(by, target, order)  order = { kind, minutes, reason, report, address }
//   lift(by, sanctionId)       ends a mute or a ban
//   settle(by, report, ...)    closes a report; thank(by, report) then tells the reporter that somebody has looked at it
//   reach(userId)              { known, own }: whether an address could be kept out
//   tellStaff(), waiting(user), sees(user, report), later(userId, text, kind)
import { networkInterfaces } from 'node:os';
import { roleAtLeast } from '../../../shared/constants.js';
import { MEASURES, TELL } from '../shared/messages.js';
import { left, span } from '../shared/time.js';
import { createHeard } from './heard.js';
import { createDesk } from './desk.js';

const MOST_OPEN = 10;                     // reports one person may have waiting
const WARNED_DAYS = 14;                   // how long a warning is shown to somebody who has not been here since
const MOST_NOTES = 5;
const ADDRESSES = 5000;
const DAY = 86400000;

const isStaff = user => !!user && roleAtLeast(user.role, 'mod');
const sentence = text => (/[.!?…]$/.test(text) ? text : `${text}.`);
const plainAddress = ip => String(ip ?? '').replace(/^::ffff:/i, '').replace(/%.*$/, '').toLowerCase();

/** This computer itself: loopback, or one of its own addresses in the network. Nobody is ever kept out from here. */
export function isOwnAddress(ip) {
  const address = plainAddress(ip);
  if (!address || address === '::1' || address === 'localhost' || /^127\./.test(address)) return true;
  return Object.values(networkInterfaces()).flat().some(i => plainAddress(i?.address) === address);
}

export function createSafety(a) {
  const { k, data } = a;
  const heard = a.heard = createHeard(a);

  // ── who may speak, who may come in ──────────────────────────────────────
  /** False, or { until, reason, say } with say = the sentence for whoever tries to speak. */
  function muted(userId) {
    const s = data.sanctions.active(userId, 'mute');
    return s ? { until: s.until, reason: s.reason, say: `You are muted ${left(s.until, k.now())}. The reason: ${sentence(s.reason)}` } : false;
  }
  const banned = s => `You are banned ${left(s.until, k.now())}. The reason: ${sentence(s.reason)}`;

  /** Called by the kernel at every sign-in. user is null for guests and new accounts. Returns a sentence, or null to let them in. */
  function refuse(user, ip) {
    const own = user && data.sanctions.active(user.id, 'ban');
    if (own) return banned(own);
    if (isStaff(user) || isOwnAddress(ip)) return null;
    const s = data.sanctions.onAddress(plainAddress(ip));
    return s ? banned(s) : null;
  }

  // ── addresses, in memory only ───────────────────────────────────────────
  const addresses = new Map();
  function seenAt(ctx) {
    addresses.delete(ctx.user.id);
    addresses.set(ctx.user.id, plainAddress(ctx.ip));
    if (addresses.size > ADDRESSES) addresses.delete(addresses.keys().next().value);
  }
  function reach(userId) {
    const address = addresses.get(userId);
    return { known: address !== undefined, own: address !== undefined && isOwnAddress(address) };
  }

  // ── telling people ──────────────────────────────────────────────────────
  /** A line for somebody: now, or when they come back. */
  function later(userId, text, kind = 'info') {
    if (k.rooms.playerOf(userId) && k.net.toUser(userId, 'notice', { text, kind })) return;
    if (!k.users.get(userId)) return;
    k.store.set(`user:${userId}`, 'notes', [...k.store.get(`user:${userId}`, 'notes', []), { text, kind }].slice(-MOST_NOTES));
  }
  k.bus.on('room:join', ({ player }) => {
    const scope = `user:${player.id}`, notes = k.store.get(scope, 'notes');
    if (!notes) return;
    k.store.del(scope, 'notes');
    k.after(3000, () => { for (const note of notes) later(player.id, note.text, note.kind); });         // once the city is on the screen
  });

  /** A moderator does not see what is said about themselves. An admin sees everything: somebody has to. */
  function sees(user, report) {
    if (user.role === 'admin') return true;
    return report.targetId !== user.id && !(report.kind === 'world' && k.worlds.get(report.targetId)?.ownerId === user.id);
  }
  function waiting(user) {
    if (user.role === 'admin') return data.reports.waiting();
    return data.reports.open().filter(r => sees(user, r)).length;
  }
  function tellStaff() {
    for (const user of k.users.online()) if (isStaff(user)) k.net.toUser(user.id, TELL.news, { open: waiting(user) });
  }
  const tellMuted = (userId, s) => k.net.toUser(userId, TELL.muted, s ? { id: s.id, until: s.until, reason: s.reason } : { until: null, reason: null });

  /** What somebody has to know when a page of theirs opens. Once per connection: a quick reload does not count as going offline. */
  const greeted = new WeakSet();
  function greet(ctx) {
    if (greeted.has(ctx)) return;
    greeted.add(ctx);
    seenAt(ctx);
    const { user } = ctx, mute = data.sanctions.active(user.id, 'mute');
    if (mute) tellMuted(user.id, mute);
    const warning = data.sanctions.of(user.id).find(s => s.kind === 'warn');
    if (warning && k.now() - warning.at < WARNED_DAYS * DAY) k.net.toUser(user.id, TELL.warned, { id: warning.id, reason: warning.reason, at: warning.at });
    if (isStaff(user)) k.net.toUser(user.id, TELL.news, { open: waiting(user) });
  }
  heard.watch('clock', greet);
  heard.watch('travel', greet);
  k.bus.on('user:update', ({ user, patch }) => { if ('role' in patch && isStaff(user)) k.net.toUser(user.id, TELL.news, { open: waiting(user) }); });

  // ── measures end by themselves ──────────────────────────────────────────
  const ends = new Map();                 // sanction id -> { userId, kind, until }
  const follow = s => { if (s.until) ends.set(s.id, s); };
  function over({ userId, kind }) {
    if (data.sanctions.active(userId, kind)) return;               // a longer one is still running
    if (kind === 'mute') tellMuted(userId, null);
    k.bus.emit('accounts:lifted', { userId, kind });
  }
  for (const s of data.sanctions.running()) follow(s);
  k.every(1000, () => {
    const now = k.now();
    for (const [id, s] of ends) if (s.until <= now) { ends.delete(id); over(s); }
  });

  // ── acting ──────────────────────────────────────────────────────────────
  function may(by, target) {
    if (by.id === target.id) k.fail('You cannot act on yourself. Ask somebody else who looks after this place.');
    if (isStaff(target) && by.role !== 'admin') k.fail(`${target.name} looks after this place too. Only an admin can act here.`);
  }

  /** Words of staff which others will read. */
  function reasonOf(text) {
    const r = a.clean(text);
    if (!r.ok) k.fail('Give the reason without repeating those words. The report keeps them.');
    if (r.text.length < 3) k.fail('Give a reason that can be read.');
    return r.text;
  }

  /** An open report this member of staff may decide, or a sentence. */
  function openReport(by, id) {
    const r = data.reports.get(id);
    if (!r || !sees(by, r)) k.fail('That report is not there.');
    if (r.doneAt) k.fail(`${r.doneBy === by.name ? 'You have' : `${r.doneBy} has`} settled this report already.`);
    return r;
  }
  function settle(by, report, outcome, note = '') {
    if (!data.reports.settle(report.id, by, outcome, note)) k.fail('Somebody else has just settled this report.');
  }
  /** The reporter hears that somebody has looked, never what was done. */
  function thank(by, report) {
    if (report.byId !== by.id) later(report.byId, `Your report about ${report.targetName} was looked at. Thank you for speaking up.`, 'good');
  }

  function punish(by, target, { kind, minutes, reason, report, address = false }) {
    may(by, target);
    const measure = MEASURES[kind];
    if (kind === 'kick' && !k.users.isOnline(target.id)) k.fail(`${target.name} is not here, so there is nobody to send out.`);
    if (measure.timed && minutes === undefined) k.fail('Say how long it should last.');
    const why = reasonOf(reason), ms = measure.timed ? minutes * 60000 : 0, until = ms ? k.now() + ms : 0;
    const about = report === undefined ? null : openReport(by, report);
    if (about && (about.kind === 'user' ? about.targetId : k.worlds.get(about.targetId)?.ownerId) !== target.id) k.fail('That report is about somebody else.');
    const { known, own } = reach(target.id), keepOut = kind === 'ban' && address && known && !own;

    const saved = k.db.tx(() => {
      // A new mute or ban takes the place of the old one: what staff said last is what counts, also when it is shorter.
      for (let old = measure.timed ? data.sanctions.active(target.id, kind) : null; old && data.sanctions.lift(old.id, by); old = data.sanctions.active(target.id, kind)) ends.delete(old.id);
      const s = data.sanctions.add({ userId: target.id, kind, reason: why, by, until, address: keepOut ? addresses.get(target.id) : null });
      const length = measure.timed ? `${ms ? `for ${span(ms)}` : 'until it is lifted'}${keepOut ? ', the address too' : ''}: ` : '';
      data.log.note(by, kind, target, `${length}${why}${about ? ` (report ${about.id})` : ''}`);
      if (about) settle(by, about, 'acted', `${measure.label}: ${why}`.slice(0, 200));
      return s;
    });

    follow(saved);
    if (about) thank(by, about);
    k.bus.emit('accounts:punished', { userId: target.id, kind, reason: why, until });
    if (kind === 'mute') tellMuted(target.id, saved);
    else if (kind === 'warn') k.net.toUser(target.id, TELL.warned, { id: saved.id, reason: why, at: saved.at });
    else if (kind === 'kick') k.users.kick(target.id, `You were sent out. The reason: ${sentence(why)} You may come back when you are ready to play nicely.`);
    else k.users.signOut(target.id, `You are banned ${ms ? `for ${span(ms)}` : 'until somebody lifts it'}. The reason: ${sentence(why)}`);
    tellStaff();
    return { sanction: saved, address: keepOut };
  }

  function lift(by, id) {
    const s = data.sanctions.get(id) ?? k.fail('That measure is not there.');
    if (!MEASURES[s.kind].timed) k.fail('Only a mute or a ban can be lifted.');
    const target = k.users.get(s.userId);
    if (target) may(by, target);
    k.db.tx(() => {
      if (!data.sanctions.lift(id, by)) k.fail('That is over already.');
      data.log.note(by, 'lift', target ?? { id: s.userId, name: 'Somebody who has left' }, `${s.kind}, given by ${s.byName}: ${s.reason}`);
    });
    ends.delete(id);
    over(s);
    if (s.kind === 'mute' && !k.rooms.playerOf(s.userId)) later(s.userId, 'You can speak again. A moderator has lifted the mute.', 'good');
    tellStaff();
    return data.sanctions.get(id);
  }

  // ── reporting ───────────────────────────────────────────────────────────
  function aboutPerson(ctx, id) {
    if (id === ctx.user.id) k.fail('That is you.');
    return { name: a.person(id).name, evidence: { said: heard.of(id, ctx.user.id) } };
  }
  function aboutWorld(ctx, id) {
    const world = k.worlds.get(id);
    if (!world || !k.worlds.can(ctx.user, world, 'visit')) k.fail('That world is not here, or it is private.');
    if (world.ownerId === ctx.user.id) k.fail('That is your own world. You can change it, or delete it.');
    return { name: world.name, evidence: { world: { name: world.name, blurb: world.blurb, by: world.ownerName, visibility: world.visibility } } };
  }
  /** Where the reporter stood, so that staff can go and look. */
  function placeOf({ room, player }) {
    if (!room || !player) return null;
    return { id: room.world.id, name: room.world.name, at: [player.x, player.y, player.z].map(v => Math.round(v * 10) / 10) };
  }

  a.ask('accounts.report', (ctx, { kind, id, reason, text = '' }) => {
    const { user } = ctx, { name, evidence } = kind === 'user' ? aboutPerson(ctx, id) : aboutWorld(ctx, id);
    const watched = k.users.online().some(u => isStaff(u) && u.id !== user.id && u.id !== id);          // so the answer can say truthfully how soon somebody looks
    if (data.reports.same(user.id, id)) return { again: true, watched };
    if (data.reports.open().filter(r => r.byId === user.id).length >= MOST_OPEN) k.fail(`${MOST_OPEN} of your reports are still waiting. Let somebody look at those first.`);
    // The text of the reporter stays as it is: whoever reports an insult has to be able to repeat it. Only staff ever read it.
    data.reports.add({ by: user, kind, targetId: id, targetName: name, reason, text, evidence: { ...evidence, where: placeOf(ctx) } });
    tellStaff();
    return { again: false, watched };
  });

  const safety = { muted, refuse, may, punish, lift, settle, thank, openReport, reasonOf, reach, tellStaff, waiting, sees, later };
  createDesk(a, safety);
  return safety;
}
