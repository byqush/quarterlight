// The trial of Nerve, on the server: what the Mile leaves behind, the hatch in The Chutes, and the rounds of the shut chute. Its answer never leaves this folder. Owner: W13.2.
import { MARK, PROP, SLUG } from '../shared/ids.js';
import { NERVE } from '../shared/defs/nerve.js';
import { createWalk } from './nerve/walk.js';
import { createMeter } from './nerve/meter.js';

const CHUTES = 'chutes', PREFIX = 'nerve', TITLE = 'the Shut Chute';
const FALLBACK = [219, 12, 440, 1.78];             // in the yard beside the garage, its front towards whoever arrives, while nobody has set the mark
const LID_MS = 750;
const OWED = 'nerve.owed';                         // note: true from the end of the scene until the quarter is theirs
const LATE = 'You came when it was already over. If everybody leaves the hall for 20 seconds, the meter starts again.';
const RIDDLE = 'Being first is not the hard part.';
const LAMP_ON = 'The lamp beside the Shut Chute is on now.';
const LATER = [
  [1, 'Your time is on the board. Ida\'s is not. The only run she remembers was too slow for it.'],
  [3, 'Somebody was at the side of the Mile. Did you see the lamp?'],
  [5, 'You were not the only one in there who wanted to get down.'],
];

export function create(hunt) {
  const { k, engine, rounds } = hunt, places = new WeakMap();      // room -> { walk, meter }
  const mile = userId => engine.note(userId, 'nerve.mile', { runs: 0, helped: false, best: 0 });
  const tries = userId => engine.note(userId, 'nerve.tries', { falls: 0, presses: 0, inside: 0 });
  const helped = userId => mile(userId).helped === true;
  const chutes = () => k.worlds.bySlug(CHUTES);
  function count(userId, what) { const t = tries(userId); engine.setNote(userId, 'nerve.tries', { ...t, [what]: (t[what] ?? 0) + 1 }); }

  // ── the Mile ────────────────────────────────────────────────────────────
  k.bus.on('race:mile', ({ userId, ms, helped: did }) => {
    if (!k.users.get(userId)) return;
    const m = mile(userId);
    engine.setNote(userId, 'nerve.mile', { runs: m.runs + 1, helped: m.helped || did === true, best: ms > 0 && (!m.best || ms < m.best) ? ms : m.best });
  });

  // ── the journal ─────────────────────────────────────────────────────────
  hunt.trials.set('nerve', {
    riddle: RIDDLE,
    missing: () => (k.tryUse('race') && chutes() ? null : 'The Chutes are not on this server, and Nerve begins there.'),
    hints(userId) {
      const m = mile(userId), t = tries(userId);
      if (!m.helped) return LATER.filter(([runs]) => m.runs >= runs).map(([, text]) => text);
      const out = [LAMP_ON];
      if (t.falls >= 3) out.push('The old signs do not care how heavy you are. They care about something else.');
      if (t.presses >= 3) out.push('It asks everybody the same question, very politely.');
      if (t.presses >= 8) out.push('You have given it the same answer every time. So has everybody before you.');
      return out;
    },
    next(userId) {
      const m = mile(userId), mark = chutes()?.marks[MARK.chute] ? MARK.chute : undefined;
      if (m.helped) return { text: LAMP_ON, go: { world: CHUTES, ...(mark ? { mark } : {}), label: 'The Shut Chute' } };
      return { text: m.runs ? 'Ride the Mile again. Being first is not the hard part.' : 'Go to The Chutes and ride the Mile once.', go: { world: CHUTES, label: 'The Chutes' } };
    },
  });

  // ── the hatch ───────────────────────────────────────────────────────────
  function placeHatch(room) {
    if (!hunt.inWorld(room, CHUTES) || room.props.all(PROP.hatch).length) return;
    const m = room.world.marks[MARK.chute]?.[0], [x, y, z, yaw] = m ? [m.x, m.y, m.z, m.data?.yaw ?? 0] : FALLBACK;
    room.props.add({ type: PROP.hatch, x, y, z, yaw }, { save: false });
  }
  k.props.handle(PROP.hatch, {
    async use(room, prop, player) {
      if (!hunt.inWorld(room, CHUTES)) k.fail('Rusted shut. This one leads nowhere.');
      if (!helped(player.id)) k.fail('Shut. The lamp beside it is out. It knows how you ride the Mile.');
      room.send(NERVE.lid, { id: prop.id });
      await new Promise(done => k.after(LID_MS, done));
      if (k.rooms.playerOf(player.id)?.room !== room) return {};
      await rounds.start(player, SLUG.chute, { prefix: PREFIX, title: TITLE });
      return {};
    },
  });
  k.net.on(NERVE.lamp, { schema: {}, rate: [20, 10] }, ({ user }) => ({ on: helped(user.id) }));

  // ── the rounds ──────────────────────────────────────────────────────────
  /** Whoever came along may come back after F5: they are among the members of a round that is still open. */
  const invited = userId => { const w = k.worlds.bySlug(SLUG.chute); return !!w && k.rooms.byWorld(w.id).some(r => r.members?.has(userId)); };
  rounds.only(SLUG.chute, { prefix: PREFIX, title: TITLE, may: user => helped(user.id) || invited(user.id) || 'That chute is shut. The way in is a hatch in The Chutes.' });

  function prize(userId, walk) {
    if (engine.has(userId, 'nerve')) return null;
    if (!helped(userId)) return 'You were there, but this quarter is not yours yet. Your own way to it begins with the Mile, in The Chutes.';
    if (!walk.came(userId)) return 'You came in half way, and this has to be walked from the start. Follow the big sign WAY OUT, it takes you back there.';
    settle(userId);
    return null;
  }
  /** The scene takes a quarter of a minute. Whoever has earned it has it, also when the server stops in the middle. */
  function owe(ids, walk) {
    k.db.tx(() => { for (const id of ids) if (k.users.get(id) && !engine.has(id, 'nerve') && helped(id) && walk.came(id)) engine.setNote(id, OWED, true); });
  }
  function settle(userId) {
    engine.award(userId, 'nerve');
    if (engine.note(userId, OWED, false)) engine.setNote(userId, OWED, false);
  }
  k.bus.on('room:join', ({ player: { id } }) => {
    if (!engine.note(id, OWED, false)) return;
    try { settle(id); } catch (err) { k.log.error('The quarter of Nerve could not be given:', err); }
  });
  function late(p) { if (!engine.has(p.id, 'nerve')) k.net.toUser(p.id, NERVE.told, { text: LATE }); }
  function furnish(room) {
    const walk = createWalk(room, { onFall: p => count(p.id, 'falls') });
    const meter = createMeter(room, k, { prize: id => prize(id, walk), owe: ids => owe(ids, walk), pressed: p => count(p.id, 'presses'), late });
    places.set(room, { walk, meter });
    room.onTick((dt, now) => { if (!room.players.size) return; walk.step(now); meter.step(now); });
  }
  k.bus.on('room:open', ({ room }) => { if (hunt.inWorld(room, SLUG.chute)) furnish(room); else placeHatch(room); });
  k.bus.on('room:leave', ({ room, player }) => places.get(room)?.meter.left(player.id));
  k.bus.on('room:join', ({ room, player }) => { if (places.has(room) && room.members) count(player.id, 'inside'); });
  k.net.on(NERVE.press, { schema: {}, rate: [10, 5], room: true }, ({ room, player }) => {
    const place = places.get(room) ?? k.fail('There is no meter here.');
    place.meter.press(player);
    return {};
  });

  return {
    /** The Chutes may have been opened before this part listened. */
    start() { for (const room of k.rooms.all()) placeHatch(room); },
    /** For the tests. */
    placeOf: room => places.get(room),
  };
}
