// The plaque with four slots, the last cabinet, and the world that comes out of it. Owner: W13.5.
//
// Everything that matters is checked here: four quarters, one answer per person, one coin per server. An answer goes through three steps, each of which can be
// repeated: the intent is noted, the world is made, the end is written. Whatever interrupts them, the next look at the plaque or the next visit goes on where
// it stopped, and never makes a second world.
import { CITY, LINE, MARK, MSG, PROP, QUARTERS, SCHEMA } from '../shared/ids.js';
import { GIFT, SHOW, THING, TRACE } from '../shared/defs/traces.js';
import { createCabinets } from './finale/cabinet.js';
import { createCoin } from './finale/coin.js';
import { LAST } from './traces/book.js';

const TEMPLATE = 'hunt:answer', NAME = [2, 40];
const WANTS = 'finale.wants';                // note: { name, line } what somebody has answered, until the end is written
const TELL = 'finale.tell', ELSEWHERE = 'elsewhere';      // note: true until they know what came out of it; 'elsewhere' when they do, but have not heard her last tape in it yet
const TELL_MS = 2500;                        // after an arrival: first the place, then the news

export function create(hunt) {
  const { k, engine } = hunt, coin = createCoin(hunt), cabinets = createCabinets(hunt);
  const busy = new Map();                    // user id -> the answer that is being carried out

  // ── the plaque ──────────────────────────────────────────────────────────
  function put(room) {
    if (!hunt.inWorld(room, CITY) || room.closed || room.props.all(PROP.plaque).length) return;
    const m = room.world.marks[MARK.plaque]?.[0];
    if (!m) { k.log.warn(`The plaque has no place in the city: there is no mark "${MARK.plaque}".`); return; }
    room.props.add({ type: PROP.plaque, x: m.x, y: m.y, z: m.z, yaw: m.data?.yaw ?? 0 }, { save: false });
  }
  k.bus.on('room:open', ({ room }) => put(room));

  const four = userId => engine.quarters(userId).length === QUARTERS.length;
  /** What came out of it, as the browser gets it. null while there is no end. */
  function outcome(userId) {
    const f = engine.state(userId).finale;
    if (!f) return null;
    const world = k.worlds.get(f.world), claim = k.store.get('global', 'coin', null);
    return { world: world?.slug ?? null, name: world?.name ?? '', place: f.place, first: claim?.user === userId, holds: !engine.state(userId).given };
  }

  k.props.handle(PROP.plaque, {
    use(room, prop, player) {
      if (busy.has(player.id)) k.fail('Your world is being built. A moment.');
      resume(player.id);
      const done = outcome(player.id);
      if (done) return { kind: 'done', ...done };
      return four(player.id) ? cabinets.ask(room, prop, player) : { kind: 'panel' };
    },
  });
  k.net.on(TRACE.leave, { schema: {}, rate: [20, 10], room: true }, ctx => { if (!busy.has(ctx.user.id)) cabinets.leave(ctx.room, ctx.user.id); return {}; });

  // ── the answer ──────────────────────────────────────────────────────────
  /** The world that was made for an answer whose end was never written. Only somebody who has answered can have one. */
  function orphan(userId) {
    const wants = engine.note(userId, WANTS, null);
    if (!wants || engine.state(userId).finale) return null;
    const world = k.worlds.list({ owner: userId, limit: 200 }).find(w => w.template === TEMPLATE && w.created >= wants.at);
    return world ? { world, line: wants.line } : null;
  }
  function close(userId, world, line) {
    engine.finish(userId, world.id, line, () => {
      engine.setNote(userId, TELL, true);
      engine.setNote(userId, WANTS, null);
      coin.first(userId);                                              // theirs when it still lies on the glass, whatever their place is
    });
    for (const room of k.rooms.byWorld(world.id)) engrave(room);       // after an interruption somebody may stand in it already
  }
  /** Goes on where something was interrupted. True when that made an end of it. */
  function resume(userId) {
    const left = orphan(userId);
    if (!left || !four(userId)) return false;
    close(userId, left.world, left.line);
    return true;
  }

  function words(text, what) {
    const said = String(text ?? '').replace(/\s+/g, ' ').trim(), clean = k.tryUse('accounts')?.clean?.(said, { strict: true }) ?? { ok: true, text: said };
    if (!clean.ok) k.fail(what === 'name' ? clean.reason : 'Everybody will be able to read that line. Please choose other words for it.');
    return clean.text;
  }
  async function answer(player, room, name, line) {
    const { id } = player;
    if (!resume(id)) {
      engine.setNote(id, WANTS, { name, line, at: k.now() });
      const world = await k.worlds.create({
        name, template: TEMPLATE, ownerId: id, visibility: 'public', tags: ['answer'], blurb: `Ida Arkwright and ${player.name}. ${line}`.trim(),
      });
      if (!k.users.get(id)) { k.worlds.remove(world.id); k.fail('This account was deleted.'); }       // while the world was being made
      close(id, world, line);
    }
    const done = outcome(id);
    if (!done) k.fail('Something went wrong with your world. Look at the plaque again: nothing is lost.');
    cabinets.answered(room, id, done.name);
    room.after(SHOW.leave, () => {
      if (!room.closed && room.players.get(id) && done.world) k.rooms.send(id, engine.state(id).finale.world).catch(err => k.log.warn('The way into the new world was not open:', err));
    });
    return done;
  }
  k.net.on(MSG.finale, { schema: SCHEMA.finale, rate: [10, 10], room: true }, (ctx, d) => {
    const { player, room } = ctx, { id } = ctx.user;
    if (busy.has(id)) return busy.get(id);                             // two clicks, or two windows: the same answer to both
    const done = outcome(id);
    if (done) return done;
    if (!four(id)) k.fail('It takes four quarters.');
    if (!cabinets.has(room, id)) k.fail('The cabinet has gone down again. Look at the four slots, and it comes back. Your words are kept.');
    const name = words(d.name, 'name'), line = words(d.line, 'line').slice(0, LINE);
    if ([...name].length < NAME[0]) k.fail('The name needs at least two letters. What is it called?');
    if (name.length > NAME[1]) k.fail(`The name may have ${NAME[1]} letters. Make it a little shorter.`);
    const work = answer(player, room, name, line).finally(() => busy.delete(id));
    busy.set(id, work);
    return work;
  });

  // ── afterwards ──────────────────────────────────────────────────────────
  k.bus.on('room:join', ({ room, player }) => {
    const { id } = player;
    if (busy.has(id)) return;
    resume(id);
    const due = () => { const now = engine.note(id, TELL, false), f = now && engine.state(id).finale; return f && (now !== ELSEWHERE || room.world.id === f.world) ? f : null; };
    if (!due()) return;
    room.after(TELL_MS, () => {
      const p = room.players.get(id), f = p && due(), done = f && outcome(id);
      if (!done) return;
      const here = room.world.id === f.world;
      engine.setNote(id, TELL, done.world ? ELSEWHERE : false);       // her last tape waits in that world, and plays again for whoever was torn away from it
      p.send(TRACE.done, { ...done, here, tape: here ? LAST.text : '' });
    });
  });

  /** The third name in that world: whoever gave the fourth quarter. It is told each time the world opens, so worlds from before have it as well. */
  function engrave(room) {
    if (room.world.template !== TEMPLATE || !room.world.ownerId) return;
    const mine = engine.state(room.world.ownerId), fourth = mine.finale?.world === room.world.id && mine.quarters.find(q => q.id === 'fourth');
    if (fourth?.from) room.state.set(GIFT, { from: fourth.from.name, line: fourth.line });
  }
  k.bus.on('room:open', ({ room }) => engrave(room));

  /** The recorder beside the bench: whoever has answered her question hears it as often as they like, in anybody's world. */
  k.props.handle(THING.tape, {
    use(room, prop, player) {
      if (!engine.state(player.id).finale) k.fail('This tape is for people who have answered her question. It can wait.');
      return { text: LAST.text };
    },
  });
  k.net.on(TRACE.told, { schema: {}, rate: [6, 10], room: true }, ({ user: { id }, room }) => {
    if (engine.note(id, TELL, false) === ELSEWHERE && room.world.id === engine.state(id).finale?.world) engine.setNote(id, TELL, false);
    return {};
  });

  return { start() { coin.start(); for (const room of k.rooms.all()) put(room); } };
}
