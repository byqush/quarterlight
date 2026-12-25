// The Front desk: what staff can look up and decide. Every act ends up in the log, which the database itself protects. Owner: W09.4.
//
// Messages: accounts.desk, find, person, punish, lift, settle, hide, log, role. Their schemas and roles are in shared/messages.js.
// Worlds taken off the map by staff are remembered in the store of the world ('hidden'), so that their owner cannot simply put them back.
import { REPORT_REASONS, TELL } from '../shared/messages.js';
import { roleAtLeast } from '../../../shared/constants.js';

const FOUND = 30;
const PAGE = 50;                          // of the log, see server/data.js
const RECENT = 90 * 86400000;             // measures older than this no longer make the next one harder
const HOUR = 60, DAY = 1440, WEEK = 10080;
const ROLE_WORD = { user: 'player', mod: 'moderator', admin: 'admin' };

// What to begin with. Each further measure within three months takes one step more. Only an offer: staff decide.
const STEPS = {
  mild: [['warn'], ['mute', HOUR], ['mute', DAY], ['ban', DAY], ['ban', WEEK]],
  spoil: [['warn'], ['kick'], ['ban', DAY], ['ban', WEEK]],
  grave: [['mute', DAY], ['ban', WEEK], ['ban', 0]],
};
const LADDER = { unkind: 'mild', other: 'mild', look: 'mild', spoil: 'spoil', hate: 'grave', threat: 'grave' };

export function createDesk(a, safety) {
  const { k, data } = a;
  const isStaff = user => !!user && roleAtLeast(user.role, 'mod');

  // ── what staff see of a person, a measure, a report ─────────────────────
  const hiddenMark = worldId => k.store.get(`world:${worldId}`, 'hidden', null);
  function face(id) {
    const user = k.users.get(id);
    return user && { id, name: user.name, color: user.color, avatar: user.avatar, initials: user.initials, role: user.role, online: k.users.isOnline(id) };
  }
  const line = user => ({ ...face(user.id), seen: user.seen, muted: !!data.sanctions.active(user.id, 'mute'), banned: !!data.sanctions.active(user.id, 'ban') });
  const measure = s => s && { ...s, person: face(s.userId) };
  const worldOf = id => {
    const w = k.worlds.get(id);
    return w && { id, name: w.name, blurb: w.blurb, by: w.ownerName, ownerId: w.ownerId, visibility: w.visibility, system: w.system, hidden: hiddenMark(id) };
  };
  function firstMeasure(reason, userId) {
    const before = data.sanctions.of(userId).filter(s => k.now() - s.at < RECENT).length, steps = STEPS[LADDER[reason] ?? 'mild'];
    const [kind, minutes] = steps[Math.min(before, steps.length - 1)];
    return { kind, minutes: minutes ?? null };
  }
  function whyNot(by, target) {
    try { safety.may(by, target); return null; } catch (err) { return err.message; }
  }
  function reportFor(viewer, r) {
    const world = r.kind === 'world' ? worldOf(r.targetId) : null, personId = r.kind === 'user' ? r.targetId : world?.ownerId, user = personId ? k.users.get(personId) : null;
    return {
      ...r, by: { id: r.byId, name: r.byName }, world, person: user && face(user.id),
      before: user ? data.sanctions.of(user.id).slice(0, 3) : [],
      others: data.reports.countAbout(r.targetId) - 1,             // whoever sees one report about somebody sees them all
      first: user && !r.doneAt ? firstMeasure(r.reason, user.id) : null,
      whyNot: user ? whyNot(viewer, user) : null,
      reach: user ? safety.reach(user.id) : null,
    };
  }

  // ── looking ─────────────────────────────────────────────────────────────
  a.ask('accounts.desk', (ctx, { state = 'open' }) => ({
    reports: (state === 'done' ? data.reports.done().filter(r => safety.sees(ctx.user, r)) : data.reports.open(r => safety.sees(ctx.user, r))).map(r => reportFor(ctx.user, r)),
    open: safety.waiting(ctx.user),
    running: data.sanctions.running().map(measure),
  }));

  a.ask('accounts.find', (ctx, { text }) => {
    if (!text) return { people: k.users.online().map(line).sort((x, y) => x.name.localeCompare(y.name)), here: true };
    const quoted = s => s.replace(/[\\%_]/g, '\\$&'), key = quoted(text.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim()), plain = quoted(k.users._plain(text));
    const rows = k.db.all(`SELECT id FROM users WHERE name_key LIKE ?1 ESCAPE '\\' OR (?2 <> '%%' AND plain LIKE ?2 ESCAPE '\\')
      ORDER BY (name_key LIKE ?3 ESCAPE '\\' OR plain LIKE ?4 ESCAPE '\\') DESC, seen DESC LIMIT ?5`, `%${key}%`, `%${plain}%`, `${key}%`, `${plain}%`, FOUND + 1);        // "zoe" finds Zoë too
    return { people: rows.slice(0, FOUND).map(r => k.users.get(r.id)).filter(Boolean).map(line), here: false, more: rows.length > FOUND };
  });

  a.ask('accounts.person', (ctx, { id }) => {
    const user = a.person(id), room = k.rooms.ofUser(id);
    return {
      person: { ...line(user), bio: user.bio, created: user.created, guest: user.guest },
      place: room && { id: room.world.id, name: room.world.name },
      mute: data.sanctions.active(id, 'mute'), ban: data.sanctions.active(id, 'ban'),
      history: data.sanctions.of(id),
      reports: data.reports.about(id).filter(r => safety.sees(ctx.user, r)).map(({ id: n, reason, byName, at, doneAt, outcome }) => ({ id: n, reason, byName, at, doneAt, outcome })),
      worlds: k.worlds.list({ owner: id, sort: 'new' }).map(w => worldOf(w.id)),
      whyNot: whyNot(ctx.user, user), reach: safety.reach(id),
    };
  });

  /**
   * The log as this member of staff may read it. A settled report about themselves would tell them that there was one, so that line is left out,
   * and a measure against them does not say that a report led to it. The page of the log says so to everybody.
   */
  const NAMED = { settle: /^report (\d+)/, other: / \(report (\d+)\)$/ };          // where a line of the log names the report it belongs to
  function entryFor(viewer, e) {
    const named = (NAMED[e.action] ?? NAMED.other).exec(e.detail);
    if (!named) return e;
    const report = data.reports.get(Number(named[1])), mine = e.targetId === viewer.id || k.worlds.get(e.targetId)?.ownerId === viewer.id;
    if (!mine && (!report || safety.sees(viewer, report))) return e;
    return e.action === 'settle' ? null : { ...e, detail: e.detail.replace(NAMED.other, '') };
  }
  a.ask('accounts.log', (ctx, { before }) => {
    const entries = data.log.page(before, e => entryFor(ctx.user, e));
    return { entries, more: entries.length === PAGE };
  });

  // ── deciding ────────────────────────────────────────────────────────────
  a.ask('accounts.punish', (ctx, order) => {
    const { sanction, address, others } = safety.punish(ctx.user, a.person(order.id), order);
    return { sanction, address, others };
  });
  a.ask('accounts.lift', (ctx, { id }) => ({ sanction: safety.lift(ctx.user, id) }));

  a.ask('accounts.settle', (ctx, { report, outcome, note = '' }) => {
    const r = safety.openReport(ctx.user, report), words = REPORT_REASONS.find(x => x.id === r.reason)?.label ?? r.reason;
    k.db.tx(() => {
      safety.settle(ctx.user, r, outcome, note);
      data.log.note(ctx.user, 'settle', { id: r.targetId, name: r.targetName }, `report ${r.id}, ${words}: ${outcome === 'acted' ? 'dealt with' : 'nothing to do'}${note ? `. ${note}` : ''}`);
    });
    safety.thank(ctx.user, r);
    safety.tellStaff();
    return {};
  });

  // ── worlds off the map ──────────────────────────────────────────────────
  const refusal = mark => `A moderator took this world out of the atlas. The reason: ${mark.reason} Talk to whoever looks after this place.`;
  let asking = null;                      // whoever is changing a world by hand right now: { user, id }

  a.ask('accounts.hide', (ctx, { world: id, reason, report }) => {
    const world = k.worlds.get(id) ?? k.fail('That world is no longer here.'), owner = world.ownerId ? k.users.get(world.ownerId) : null;
    if (world.system) k.fail('This world belongs to the house and stays where it is.');
    if (owner?.id === ctx.user.id) k.fail('That is your own world. Change it in its settings.');
    if (owner) safety.may(ctx.user, owner);
    if (hiddenMark(id)) k.fail('This world is out of the atlas already.');
    const said = safety.reasonOf(reason), why = /[.!?…]$/.test(said) ? said : `${said}.`, about = report === undefined ? null : safety.openReport(ctx.user, report);
    if (about && about.targetId !== id) k.fail('That report is about something else.');
    k.db.tx(() => {
      k.store.set(`world:${id}`, 'hidden', { by: ctx.user.name, reason: why, at: k.now() });
      data.log.note(ctx.user, 'hide', { id, name: world.name }, `${why}${owner ? ` World of ${owner.name}` : ''}${about ? ` (report ${about.id})` : ''}`);
      if (about) safety.settle(ctx.user, about, 'acted', `Out of the atlas: ${why}`.slice(0, 200));
    });
    if (world.visibility === 'public') k.worlds.update(id, { visibility: 'unlisted' });
    if (about) safety.thank(ctx.user, about);
    if (owner) safety.later(owner.id, `Your world ${world.name} was taken out of the atlas by a moderator. The reason: ${why}`, 'warn');
    safety.tellStaff();
    return { world: worldOf(id) };
  });

  a.heard.watch('world.settings', (ctx, { id, patch }) => {
    const mine = asking = { user: ctx.user, id };
    queueMicrotask(() => { if (asking === mine) asking = null; });       // the handler has run by then, also when it refused
    const mark = patch?.visibility === 'public' && !isStaff(ctx.user) ? hiddenMark(id) : null;
    if (mark) k.fail(refusal(mark));
  });
  a.heard.watch('worlds.ignite', (ctx, { world: ref }) => {
    asking = null;
    const world = k.worlds.get(ref) ?? k.worlds.bySlug(ref), mark = world && hiddenMark(world.id);
    if (mark) k.fail(refusal(mark));
  });
  k.bus.on('world:update', ({ world, patch }) => {
    if (patch.visibility === undefined) return;
    const by = asking?.id === world.id ? asking.user : null;
    asking = null;
    if (patch.visibility !== 'public' || !hiddenMark(world.id)) return;
    if (!isStaff(by) || by.id === world.ownerId && by.role !== 'admin') { k.after(0, () => { if (hiddenMark(world.id)) k.worlds.update(world.id, { visibility: 'unlisted' }); }); return; }
    k.store.del(`world:${world.id}`, 'hidden');
    data.log.note(by, 'show', { id: world.id, name: world.name }, 'may be in the atlas again');
    if (world.ownerId && world.ownerId !== by.id) safety.later(world.ownerId, `Your world ${world.name} is in the atlas again.`, 'good');
    safety.tellStaff();
  });

  // ── who looks after this place ──────────────────────────────────────────
  a.ask('accounts.role', (ctx, { id, role }) => {
    const user = a.person(id), before = user.role;
    if (id === ctx.user.id) k.fail('You cannot change your own role. Ask another admin.');
    if (before === role) return { role };
    if (role !== 'user' && (data.sanctions.active(id, 'ban') || data.sanctions.active(id, 'mute'))) k.fail(`${user.name} is muted or banned. Lift that first.`);
    k.db.tx(() => {
      k.users.update(id, { role });
      data.log.note(ctx.user, 'role', user, `${ROLE_WORD[before] ?? before} before, ${ROLE_WORD[role]} now`);
    });
    if (role === 'user') { k.net.toUser(id, TELL.news, { open: 0 }); safety.later(id, 'You no longer look after this place. Thank you for having done it.'); } else safety.later(id, `You are ${role === 'mod' ? 'a moderator' : 'an admin'} now. The Front desk is in your menu.`, 'good');
    return { role };
  });
}
