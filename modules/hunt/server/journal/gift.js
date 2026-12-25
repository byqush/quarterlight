// The gift of the fourth quarter, from hand to hand. One holds it out, the other takes it or does not. Whether somebody may give, and that it happens
// only once, is decided by the engine; here is what stands around it: being near, the question, every way it can end, and the two of them face to face. Owner: W13.1.
//
// MSG.offer carries { text } together with { id, gone: true }: why the hand is not there any more, or nothing when there is nothing to say.
// MSG.handover, to the giver only, is { refused: true, to, why, text }: why is 'no', 'late', 'left', 'else' (somebody was faster) or 'off'.
import { BODY, FLAGS } from '../../../../shared/constants.js';
import { LINE, MSG, SCHEMA } from '../../shared/ids.js';
import { EXTRA, GIFT, SETTING, TELL } from '../../shared/defs/journal.js';

const WAIT_S = 45;                     // how long a hand stays out
const SLACK = 8;                       // metres they may have moved apart until the answer
const PAUSE_MS = 60000;                // after a no, before the same person can be asked again
const GAP = 1;                         // metres between the two, so that their hands meet: GAP of modules/avatars/shared/emotes.js
const LEVEL = 0.03;                    // the floor under both is equally high
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4].map(n => n * Math.PI / 4);
const LEAD_MS = 700;                   // until both browsers know, and the bodies have arrived

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function createGift(hunt) {
  const { k, engine } = hunt;
  const offers = new Map();            // giver -> { id, from, to, names, line, room, stop }
  const pauses = new Map();            // 'giver>receiver' -> until

  const blocked = (a, b) => !!k.tryUse('accounts')?.blocked?.(a, b);
  const person = p => ({ id: p.id, name: p.name });

  // ── how it ends without a gift ──────────────────────────────────────────
  /** Takes the hand down. giver and taker are the sentences each of them reads, null for none. */
  function end(o, why, giver, taker = null) {
    if (offers.get(o.from.id) !== o) return;
    offers.delete(o.from.id);
    o.stop();
    k.rooms.playerOf(o.from.id)?.extra({ [EXTRA.out]: null });
    if (why !== 'given' && why !== 'back') k.net.toUser(o.from.id, MSG.handover, { refused: true, to: o.to, why, text: giver ?? '' });
    if (why !== 'given' && why !== 'no') k.net.toUser(o.to.id, MSG.offer, { id: o.id, gone: true, text: taker ?? '' });
  }

  function engrave(userId, line) {
    const accounts = k.tryUse('accounts');
    if (!line) return '';
    if (accounts?.muted?.(userId)) k.fail('You cannot write to others at the moment. Give it without words, or wait a while.');
    const c = accounts?.clean?.(line) ?? { ok: true, text: line };
    if (!c.ok) k.fail(c.reason);
    return c.text.slice(0, LINE);
  }

  // ── holding it out ──────────────────────────────────────────────────────
  k.net.on(MSG.give, { schema: SCHEMA.give, rate: [12, 30], room: true }, (ctx, { to, line = '' }) => {
    const a = ctx.player, no = engine.mayGive(a.id, to);
    if (no) k.fail(no);
    const b = ctx.room.players.get(to);
    if (!b) k.fail('That person is not here any more.');
    if (far(a, b) > GIFT.reach) k.fail(`${b.name} is too far away. A quarter goes from hand to hand.`);
    if (b._lostAt) k.fail(`${b.name} is away for a moment. Wait until they are back.`);
    const mine = offers.get(a.id);
    if (mine) k.fail(`You are holding it out to ${mine.to.name} already.`);
    const key = `${a.id}>${b.id}`;
    if ((pauses.get(key) ?? 0) > k.now()) k.fail(`${b.name} said not yet. Give it a minute.`);
    const o = { id: k.uid('g'), from: person(a), to: person(b), line: engrave(a.id, line), room: ctx.room, stop: null };
    o.stop = k.after(WAIT_S * 1000, () => end(o, 'late', `${o.to.name} did not answer. You still hold yours.`, `You did not answer in time. ${o.from.name} still holds theirs.`));
    offers.set(a.id, o);
    a.extra({ [EXTRA.out]: b.id });
    b.send(MSG.offer, { id: o.id, from: { ...o.from, color: a.user.color }, line: o.line, seconds: WAIT_S });
    return { id: o.id, seconds: WAIT_S };
  });

  k.net.on(MSG.back, { schema: SCHEMA.back, rate: [6, 10] }, ctx => {
    const o = offers.get(ctx.user.id);
    if (o) end(o, 'back', null, `${o.from.name} took it back. The quarter is still theirs to give.`);
    return {};
  });

  // ── the answer ──────────────────────────────────────────────────────────
  k.net.on(MSG.answer, { schema: SCHEMA.answer, rate: [10, 10], room: true }, (ctx, { id, yes }) => {
    const o = [...offers.values()].find(x => x.id === id && x.to.id === ctx.user.id);
    if (!o) k.fail('That quarter is no longer held out to you.');
    if (!yes) {
      pauses.set(`${o.from.id}>${o.to.id}`, k.now() + PAUSE_MS);
      end(o, 'no', `${o.to.name} says: not yet. You still hold yours.`);
      return {};
    }
    const a = o.room.players.get(o.from.id), b = ctx.player;
    if (!a || b.room !== o.room) k.fail(`${o.from.name} is not here any more.`);
    if (a._lostAt) k.fail(`${a.name} has lost the connection. Try again in a moment.`);
    if (far(a, b) > SLACK) k.fail(`Go back to ${a.name} first. A quarter goes from hand to hand.`);       // the hand stays out
    if (blocked(a.id, b.id)) { end(o, 'off', 'That did not work out. You still hold yours.'); k.fail('That did not work out.'); }
    const no = engine.mayGive(a.id, b.id);
    if (no) { end(o, 'else', `${b.name} holds one already. You still hold yours.`); k.fail(no); }
    end(o, 'given');
    engine.give(a.id, b.id, o.line);
    for (const x of [...offers.values()]) if (x.to.id === b.id) end(x, 'else', `${b.name} has just been given one. You still hold yours.`);
    handOver(o, a, b);
    return {};
  });

  /** It is done and written down. What follows is only for the eyes. */
  function handOver(o, a, b) {
    const { room } = o, face = pose(room, a, b), at = k.now() + LEAD_MS;
    for (const p of [a, b]) p.send(MSG.handover, { from: o.from, to: o.to, line: o.line, at, face });
    for (const p of room.players.values()) if (p !== a && p !== b) p.send(TELL.pass, { from: a.id, to: b.id, at, face });
    try { k.tryUse('social')?.system?.(room, `${a.name} gave ${b.name} their quarter. There was only one.`); } catch (err) { k.log.warn('The chat did not hear about a gift:', err.message); }
  }

  // ── face to face ────────────────────────────────────────────────────────
  const ready = p => p.mode === 'walk' && !p._lostAt && !(p.flags & FLAGS.AWAY);
  const clear = (room, p, to) => room.space.cast(p.x, p.y + 1, p.z, 0.12, to.x - p.x, to.y - p.y, to.z - p.z) === 1;
  function floorAt(room, x, y, z) {
    const top = y + 0.45;
    if (!room.space.fits(x, top, z)) return null;
    const down = room.space.drop({ x, y: top, z, width: BODY.width, height: BODY.height }, 1.4);
    return down >= 1.4 || room.inLiquid(x, top - down, z) ? null : top - down;
  }
  /** Puts both where their hands can meet, and says which way each of them looks; without room for it they stay where they are: null. */
  function pose(room, a, b) {
    if (!ready(a) || !ready(b)) return null;
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, y = Math.min(a.y, b.y), way = Math.atan2(b.z - a.z, b.x - a.x);
    for (const turn of TURNS) {
      const ux = Math.cos(way + turn) * GAP / 2, uz = Math.sin(way + turn) * GAP / 2, pa = { x: cx - ux, z: cz - uz }, pb = { x: cx + ux, z: cz + uz };
      pa.y = floorAt(room, pa.x, y, pa.z);
      pb.y = floorAt(room, pb.x, y, pb.z);
      if (pa.y === null || pb.y === null || Math.abs(pa.y - pb.y) > LEVEL) continue;
      if (!clear(room, a, pa) || !clear(room, b, pb) || !clear(room, pa, pb)) continue;          // nobody is carried through a wall
      const face = [Math.atan2(pa.x - pb.x, pa.z - pb.z), Math.atan2(pb.x - pa.x, pb.z - pa.z)];
      a.teleport(pa.x, pa.y, pa.z, face[0], 'gift');
      b.teleport(pb.x, pb.y, pb.z, face[1], 'gift');
      return face;
    }
    return null;
  }

  // ── what happens around it ──────────────────────────────────────────────
  k.bus.on('room:leave', ({ player }) => {
    for (const o of [...offers.values()]) {
      if (o.from.id === player.id) end(o, 'left', `You left before ${o.to.name} could answer. You still hold yours.`, `${o.from.name} has left. The quarter is still theirs to give.`);
      else if (o.to.id === player.id) end(o, 'left', `${o.to.name} left before answering. You still hold yours.`, `You left before you could answer ${o.from.name}.`);
    }
  });
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    if (on === false) return;
    for (const o of [...offers.values()]) {
      if ((o.from.id === userId && o.to.id === otherId) || (o.from.id === otherId && o.to.id === userId)) end(o, 'off', 'That did not work out. You still hold yours.');
    }
  });
  k.every(PAUSE_MS, () => { const now = k.now(); for (const [key, until] of pauses) if (until < now) pauses.delete(key); });

  // What everybody may see of somebody: which quarters they hold. Whoever still needs the fourth can be told apart from whoever has it.
  const show = userId => k.rooms.playerOf(userId)?.extra({ [EXTRA.has]: engine.quarters(userId) });
  k.bus.on('room:join', ({ player }) => show(player.id));

  /** The setting stays with the giver. The key makes sure of one, however often this is asked, also when the server stopped in the wrong second. */
  function keepsake(userId) {
    const { given } = engine.state(userId);
    if (!given) return;
    try { k.inventory.add(userId, SETTING, 1, { meta: { to: given.to.name, line: given.line, at: given.at }, key: `${SETTING}:${userId}` }); } catch (err) { k.log.error('The setting could not be handed over:', err); }
  }
  engine.onChange((userId, kind) => {
    if (kind === 'given') keepsake(userId);
    if (kind === 'quarter') show(userId);
  });
  k.bus.on('user:online', ({ user }) => keepsake(user.id));

  return {
    /** Who is online and holds one they could give to this player: { here: the names of those in the same room, away: how many are somewhere else }. */
    others(userId) {
      const room = k.rooms.playerOf(userId)?.room, out = { here: [], away: 0 };
      for (const u of k.users.online()) if (u.id !== userId && !blocked(u.id, userId) && engine.mayGive(u.id, userId) === null) { if (room?.players.has(u.id)) out.here.push(u.name); else out.away++; }
      return out;
    },
    /** For tests. */
    _offers: offers,
  };
}
