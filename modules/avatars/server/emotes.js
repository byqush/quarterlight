// Emotes: the server passes them on with one start time, so everybody sees the same step of the same dance.
// A looped one is also kept in player.extra['avatars.emote'] = { id, at }, so that people who come later see it too; a dance for two adds { role, with, face }.
// Two people only ever start something together after one has asked and the other has said yes.
import { ASK, GAP } from '../shared/emotes.js';
import { BODY, FLAGS } from '../../../shared/constants.js';

const LEAD = 300;                                    // ms between the word go and the first step: time for both to arrive in their places
const STRAY = 0.7;                                   // metres a partner may be off his place before the dance is over
const LEVEL = 0.03;                                  // the floor under both must be equally high, otherwise the hands miss each other
const PAUSE = { no: 20000, late: 8000, back: 5000, top: 600000 };      // how long one waits before asking the same person again; doubles every time
const TURNS = Array.from({ length: 8 }, (_, i) => (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 4);
const SPOTS = [[0, 0]];
for (const r of [0.6, 1.2, 1.9]) for (let i = 0; i < 8; i++) SPOTS.push([Math.cos(i * Math.PI / 4) * r, Math.sin(i * Math.PI / 4) * r]);

export function createEmotes(k) {
  const asks = new Map();                            // ask id -> { ask, from, to, id, room, stop }
  const duos = new Map();                            // user id -> the duo he is in, both people point to the same one
  const waits = new Map();                           // 'from>to' -> { until, times }
  let count = 0;

  // ── alone ───────────────────────────────────────────────────────────────
  function rest(player) {
    if (!player.data.avatarsLoop) return;
    player.data.avatarsLoop = false;
    player.extra({ 'avatars.emote': null });
    player.room.send('avatars.still', { user: player.id });
  }
  k.net.on('avatars.emote', { schema: { id: 'id' }, rate: [8, 6], room: true }, (ctx, { id }) => {
    const def = k.reg.emotes.get(id), { player } = ctx;
    if (!def) k.fail('Nobody here knows that move.');
    if (def.two) k.fail('That one takes two. Ask somebody close to you.');
    part(player.id);
    const at = k.now();
    player.data.avatarsLoop = def.loop;
    player.extra({ 'avatars.emote': def.loop ? { id, at } : null });
    ctx.room.send('avatars.emote', { user: player.id, id, at });
    return { at };
  });
  k.net.on('avatars.still', { rate: [10, 5], room: true }, ctx => { part(ctx.player.id); rest(ctx.player); });

  // ── two people: may they? ───────────────────────────────────────────────
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const clear = (room, x, y, z, to) => room.space.cast(x, y + 1, z, 0.12, to.x - x, to.y - y, to.z - z) === 1;
  const ready = p => p.mode === 'walk' && !p._lostAt && !(p.flags & FLAGS.AWAY);
  const pending = userId => [...asks.values()].find(q => q.to === userId || q.from === userId);

  /** Why these two cannot do it right now, as a sentence for a, or null. Who blocked whom is never told. */
  function hurdle(a, b, reach) {
    const { room } = a, accounts = k.tryUse('accounts');
    if (accounts?.blocked(a.id, b.id) || accounts?.allows?.(b.id, 'invite', a.id) === false) return `${b.name} is not free for that right now.`;
    if (!ready(a)) return a.mode === 'seat' ? 'Stand up first.' : 'Stand on the ground first, then try again.';
    if (b.flags & FLAGS.AWAY || b._lostAt) return `${b.name} is away for a moment.`;
    if (!ready(b)) return b.mode === 'seat' ? `${b.name} is sitting. Wait until they stand up.` : `${b.name} has no hands free right now.`;
    if (distance(a, b) > reach) return `${b.name} is too far away. Step closer.`;
    if (!clear(room, a.x, a.y, a.z, b)) return `There is something between you and ${b.name}.`;
    if (duos.has(a.id)) return 'You are still doing something with somebody. Step away first.';
    if (duos.has(b.id)) return `${b.name} is busy with somebody else.`;
    return null;
  }

  // ── free floor for both ─────────────────────────────────────────────────
  /** The floor under a point, starting a little above the feet of its owner, or null. */
  function floorAt(room, x, y, z) {
    const top = y + 0.45;
    if (!room.space.fits(x, top, z)) return null;
    const down = room.space.drop({ x, y: top, z, width: BODY.width, height: BODY.height }, 1.4);
    if (down >= 1.4 || room.inLiquid(x, top - down, z)) return null;
    return top - down;
  }
  function placeFor(room, a, b, roomy) {
    const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, y = Math.min(a.y, b.y), way = Math.atan2(b.z - a.z, b.x - a.x);
    const others = room.list.filter(p => p !== a && p !== b && Math.abs(p.y - y) < 2);
    for (const [ox, oz] of SPOTS) for (const turn of TURNS) {
      const ux = Math.cos(way + turn), uz = Math.sin(way + turn), x = cx + ox, z = cz + oz;
      const pa = { x: x - ux * GAP / 2, z: z - uz * GAP / 2 }, pb = { x: x + ux * GAP / 2, z: z + uz * GAP / 2 };
      if (others.some(p => Math.hypot(p.x - x, p.z - z) < (roomy ? 1.15 : 0.6) || Math.hypot(p.x - pa.x, p.z - pa.z) < 0.6 || Math.hypot(p.x - pb.x, p.z - pb.z) < 0.6)) continue;
      pa.y = floorAt(room, pa.x, y, pa.z);
      if (pa.y === null) continue;
      pb.y = floorAt(room, pb.x, y, pb.z);
      if (pb.y === null || Math.abs(pa.y - pb.y) > LEVEL) continue;
      // They circle around each other: the places beside the middle must be free as well.
      if (roomy && [-1, 1].some(s => { const f = floorAt(room, x - uz * s * GAP / 2, y, z + ux * s * GAP / 2); return f === null || Math.abs(f - pa.y) > LEVEL; })) continue;
      if (!clear(room, a.x, a.y, a.z, pa) || !clear(room, b.x, b.y, b.z, pb) || !clear(room, pa.x, pa.y, pa.z, pb)) continue;
      pa.yaw = Math.atan2(pa.x - pb.x, pa.z - pb.z); pb.yaw = Math.atan2(pb.x - pa.x, pb.z - pa.z);
      return [pa, pb];
    }
    return null;
  }

  // ── asking ──────────────────────────────────────────────────────────────
  /** Ends a question. Both sides hear how: 'yes', 'no', 'late', 'back' (taken back), 'left' or 'off' (it became impossible). */
  function settle(q, reason, text) {
    if (!asks.delete(q.ask)) return;
    q.stop();
    for (const id of [q.from, q.to]) k.net.toUser(id, 'avatars.told', { ask: q.ask, yes: reason === 'yes', reason, ...(id === q.from && text ? { text } : {}) });
    if (!PAUSE[reason]) return;
    const key = `${q.from}>${q.to}`, times = (waits.get(key)?.times ?? 0) + 1;
    // Changing one's mind once is free. Asking and taking it back over and over would only ring somebody's bell.
    const pause = reason === 'back' && times === 1 ? 0 : PAUSE[reason] * 2 ** (times - 1);
    waits.set(key, { times, until: k.now() + Math.min(PAUSE.top, pause) });
  }

  k.net.on('avatars.ask', { schema: { to: 'id', id: 'id' }, rate: [6, 20], room: true }, (ctx, { to, id }) => {
    const def = k.reg.emotes.get(id), a = ctx.player, b = ctx.room.players.get(to);
    if (!def?.two) k.fail('That is nothing for two.');
    if (to === a.id) k.fail('That one takes two. You are one.');
    if (!b) k.fail('They are not here any more.');
    const theirs = [...asks.values()].find(q => q.from === b.id && q.to === a.id && q.id === id);
    if (theirs) return { yes: true, at: agree(theirs) };          // both have asked the other for the same thing: that is a yes from each of them
    const no = hurdle(a, b, ASK.reach);
    if (no) k.fail(no);
    const mine = pending(a.id);
    if (mine) k.fail(mine.from === a.id ? `You are still waiting for an answer from ${k.users.get(mine.to)?.name ?? 'somebody'}.` : 'Answer the question you were asked first.');
    if (pending(b.id)) k.fail(`${b.name} is thinking about another question.`);
    const wait = waits.get(`${a.id}>${b.id}`), now = k.now();
    if (wait && wait.until > now) k.fail(`${b.name} is not free for that right now.`);
    if (!placeFor(ctx.room, a, b, def.loop)) k.fail('There is not enough flat ground here for two. Try it a few steps away.');
    const q = { ask: `q${++count}`, from: a.id, to: b.id, id, room: ctx.room };
    q.stop = k.after(ASK.ms, () => settle(q, 'late', `${b.name} did not answer.`));
    asks.set(q.ask, q);
    b.send('avatars.asked', { ask: q.ask, from: a.id, name: a.name, id, until: now + ASK.ms });
    return { ask: q.ask, name: b.name, until: now + ASK.ms };
  });

  k.net.on('avatars.answer', { schema: { ask: 'id', yes: 'bool' }, rate: [10, 10], room: true }, (ctx, { ask, yes }) => {
    const q = asks.get(ask);
    if (!q || q.to !== ctx.player.id) k.fail('That question is no longer open.');
    if (yes) return { at: agree(q) };
    settle(q, 'no', `${ctx.player.name} would rather not.`);
    return {};
  });
  /** The one who asked takes it back. */
  k.net.on('avatars.unask', { rate: [10, 10], room: true }, ctx => {
    const q = pending(ctx.player.id);
    if (q?.from === ctx.player.id) settle(q, 'back');
  });

  // ── together ────────────────────────────────────────────────────────────
  /** Said yes: everything is looked at once more, because twelve seconds are long. */
  function agree(q) {
    const { room, id } = q, def = k.reg.emotes.get(id), a = room.players.get(q.from), b = room.players.get(q.to);
    if (!a || !b || !def) { settle(q, 'left'); k.fail('They are not here any more.'); }
    const no = hurdle(b, a, ASK.slack), spots = no ? null : placeFor(room, a, b, def.loop);
    if (!spots) { settle(q, 'off', 'That did not work out. Try again a little closer together.'); k.fail(no ?? 'There is not enough flat ground here for two. Try it a few steps away.'); }
    settle(q, 'yes');
    waits.delete(`${a.id}>${b.id}`);
    [a, b].forEach((p, i) => { rest(p); const s = spots[i]; p.allowSpeed(BODY.sprint, 800); p.teleport(s.x, s.y, s.z, s.yaw, 'duo'); });
    const at = k.now() + LEAD, face = spots.map(s => s.yaw), duo = { a: a.id, b: b.id, id, at, room, spots };
    duos.set(a.id, duo); duos.set(b.id, duo);
    if (def.loop) [a, b].forEach((p, i) => { p.data.avatarsLoop = true; p.extra({ 'avatars.emote': { id, at, role: i, with: i ? a.id : b.id, face: face[i] } }); });
    room.send('avatars.duo', { a: a.id, b: b.id, id, at, face });
    const started = k.now();
    duo.stop = room.every(300, () => {
      if (!def.loop && k.now() > at + def.ms) { forget(duo); return; }
      if (k.now() - started > 700 && [a, b].some((p, i) => !ready(p) || Math.hypot(p.x - spots[i].x, p.z - spots[i].z) > STRAY)) part(a.id);
    });
    k.bus.emit('avatars:duo', { a: a.id, b: b.id, id });
    return at;
  }
  function forget(duo) { duo.stop?.(); for (const id of [duo.a, duo.b]) if (duos.get(id) === duo) duos.delete(id); }
  /** One of two stops, so both do. */
  function part(userId) {
    const duo = duos.get(userId);
    if (!duo) return;
    forget(duo);
    for (const id of [duo.a, duo.b]) {
      const p = duo.room.players.get(id);
      if (p?.data.avatarsLoop) rest(p); else duo.room.send('avatars.still', { user: id });
    }
  }

  k.bus.on('room:leave', ({ player }) => {
    part(player.id);
    for (const q of [...asks.values()]) if (q.from === player.id || q.to === player.id) settle(q, 'left', `${player.name} has left.`);
  });
  k.bus.on('accounts:block', ({ userId, otherId, on }) => {
    if (!on) return;
    for (const q of [...asks.values()]) if ((q.from === userId && q.to === otherId) || (q.from === otherId && q.to === userId)) settle(q, 'off', 'That did not work out.');
    const duo = duos.get(userId);
    if (duo && (duo.a === otherId || duo.b === otherId)) part(userId);
  });
  k.every(60000, () => { const now = k.now(); for (const [key, w] of waits) if (w.until + PAUSE.top < now) waits.delete(key); });
}
