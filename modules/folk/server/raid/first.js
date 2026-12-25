// The first visit: whoever has lit the first marquee of their life and comes back to the city gets one Collector to themselves, at the door of that very world.
// One man, one small meter, no clock. It happens once in a lifetime, and the note about it is the store `user:<id>`, `first`:
//   { state: 'due', world }                            the coin has fallen, nobody has come yet
//   { state: 'out', world, at, seen, left, hands, behind }   he is out, or the hood hangs. From here on he never sets out again. at: when he set out, seen: when the player
//                                                      was last in the city, behind: the world behind that door
//   { state: 'done', news? }                           over. news: what the owner has not heard yet, { what: 'won' | 'missed', name, by }
// The browser knows when nothing else speaks, so it says when he may come (client/grey/first.js); everything else is decided here.
import { BOLT } from '../../shared/ids.js';
import { FIRST, REACH, SLACK, asideAt } from '../../shared/raid.js';
import { createMen } from './men.js';

const PART = 'first', NEAR = 40;              // metres within which somebody of the city calls out
const KEEP = 30000;                           // ms: so often it is written down that the player is still there
const CALLS = [
  name => `The grey man has a hood with him. He is asking for the door of ${name}!`,
  name => `Look out! That is a Collector, and he wants the door of ${name}!`,
];
const NO_DOOR = name => `A Collector! ${name} has no door in the street yet, so he takes the one beside it!`;

/** host: what raid.js knows about doors and meters: { of, worldOf, doorsOf, litDoors, putUp, freed }. */
export function createFirst(folk, host) {
  const { k } = folk, visits = new Map();     // user id -> the visit that is running, in whatever copy of the city
  const read = id => folk.memory(id, PART, null), write = (id, note) => folk.remember(id, PART, note);
  /** Whose names are told. Nobody hears about somebody they have blocked. */
  const told = (owner, hands) => { const blocked = k.tryUse('accounts')?.blocked; return hands.filter(id => id === owner || !blocked?.(owner, id)).map(nameOf); };
  const nameOf = id => k.users.get(id)?.name ?? 'Somebody';

  k.bus.on('worlds:ignite', ({ world }) => {
    const id = world.ownerId, lit = k.tryUse('worlds')?.lit;
    if (!id || world.system || read(id)) return;
    if (k.worlds.list({ owner: id }).some(w => w.id !== world.id && lit?.(w.id))) return;        // not their first: they know the city already
    write(id, { state: 'due', world: world.id });
  });

  const booked = c => new Set([...visits.values()].filter(v => v.c === c).map(v => v.door.id));
  const keep = v => { v.kept = k.now(); write(v.user, { state: 'out', world: v.world, at: v.at, seen: v.seen, left: v.m?.left ?? FIRST.bolts, hands: [...(v.m?.hands ?? v.hands)], behind: v.behind }); };
  /** The same, where nobody waits for an answer: it is tried again soon. */
  const note = v => { try { keep(v); } catch (err) { k.log.error('A first visit could not be written down', err); } };

  // ── he comes ────────────────────────────────────────────────────────────
  function visit(c, user, { world, door, at, left, hands }) {
    const { id: behind, name } = host.worldOf(door.data.world);
    const v = { c, user, world, door, behind, name, at, left, hands, m: null, seen: k.now(), kept: 0, over: false };
    v.extra = { first: user, door: door.id, name };                         // for every browser: whose visit it is, and the name that is about to go out
    v.men = createMen(folk, c.room, { hung: man => hang(v, man.no), next: () => null, tighten() {}, aside: asideAt, extra: v.extra });
    visits.set(user, v);
    return v;
  }
  function hang(v, no) {
    v.m = host.putUp(v.c, v.door, { id: k.uid('meter'), no, left: v.left, hung: k.now(), hands: v.hands, of: FIRST.bolts, first: v.user });
    keep(v);
  }

  /** Answers true when he is on his way. */
  function begin(c, player, note, came) {
    const world = k.worlds.get(note.world), office = folk.mark(c.room.world, 'amalgam-office');
    if (!world || world.ownerId !== player.id) { write(player.id, { state: 'done' }); return false; }
    if (!office || c.course || c.great || world.visibility !== 'public' || booked(c).size >= FIRST.most) return false;       // Amalgam only bills doors that stand in the street, and one thing happens at a time
    const free = host.litDoors(c), own = host.doorsOf(c.room).find(p => host.worldOf(p.data.world)?.id === world.id);
    if (own && !free.includes(own)) return false;                          // it hangs under a hood already
    if (!own && k.now() - came < FIRST.door) return false;
    const door = own ?? free.filter(p => host.worldOf(p.data.world)).sort((a, b) => folk.dist(a, player) - folk.dist(b, player))[0];       // the ring is full: the nearest neighbour's
    if (!door) return false;
    const v = visit(c, player.id, { world: world.id, door, at: k.now(), left: FIRST.bolts, hands: [] });
    keep(v);                                                                // from now on it has happened, whatever becomes of the server
    v.men.send([door], office, k.now() + 600, `${player.id}:${world.id}`);
    const who = folk.street?.near(c.room, player, NEAR)[0] ?? 'fitch', text = own ? CALLS[world.name.length % CALLS.length](world.name) : NO_DOOR(world.name);
    folk.street?.say(c.room, who, text, 6500, 'wave');
    k.net.toUser(player.id, FIRST.message, { what: 'call', who: folk.street?.named(who)?.name ?? '', text });
    return true;
  }
  /** The server went down, or the city closed: the hood hangs there as it did, with the bolts that were left, and he stands beside it. The ring deals its places anew after a start, so the door is known by its world. */
  function resume(c, player, note) {
    const door = host.litDoors(c).find(p => host.worldOf(p.data.world)?.id === note.behind), office = folk.mark(c.room.world, 'amalgam-office'), name = k.worlds.get(note.world)?.name ?? 'your world';
    if (!door || !office || k.now() - (note.seen ?? note.at) > FIRST.again) { write(player.id, { state: 'done' }); return { what: 'missed', name, by: ['Odile Wick'] }; }
    const v = visit(c, player.id, { world: note.world, door, at: note.at, left: note.left, hands: note.hands });
    hang(v, v.men.post(door, office, note.world));
    return null;
  }

  // ── he goes ─────────────────────────────────────────────────────────────
  function end(v, say) {
    v.over = true; v.extra.first = '';                                      // from here on he is only somebody who walks home
    if (v.m) { v.c.meters.delete(v.m.id); v.c.room.props.remove(v.m.id); }
    v.men.home(say);
  }
  /** The last bolt is out. The note and the pay are one step, so nobody is paid twice and nobody goes empty-handed. */
  function off(v) {
    const { m, c } = v, hands = [...m.hands].filter(id => k.users.get(id)), by = told(v.user, hands), owner = c.room.players.get(v.user), here = Boolean(owner && !owner._lostAt);      // a broken line hears nothing: then it is news
    const paid = k.db.tx(() => {
      write(v.user, { state: 'done', ...(!here && { news: { what: 'won', name: v.name, by } }) });
      return hands.map(id => {
        const coins = folk.pay(id, FIRST.coins, 'A door is lit again', `first:${v.user}:${id}`);
        k.inventory.add(id, BOLT, 1, { key: `folk:first:${v.user}:${id}` });
        return { id, coins };
      });
    });
    end(v, 'form');
    host.freed(host.worldOf(v.door.data?.world));
    c.room.send(FIRST.message, { what: 'won', user: v.user, name: v.name, by, paid });
    for (const id of hands) folk.favours?.progress?.(id, 'meter', 1, m.id);
  }
  function giveUp(v) {
    write(v.user, { state: 'done', news: { what: 'missed', name: v.name, by: ['Odile Wick'] } });
    end(v, 'over');
  }

  // ── what the browser of the owner asks ──────────────────────────────────
  const came = new Map();                     // user id -> when they came into the city
  k.net.on(FIRST.message, { schema: { ready: 'bool' }, room: true, rate: [6, 2] }, (ctx, { ready }) => {
    const { player, room } = ctx, c = host.of(room), note = c && read(player.id), none = { due: false, begun: false, news: null };
    if (!note || visits.get(player.id)?.over === false) return none;
    if (!came.has(player.id)) came.set(player.id, k.now());
    if (note.state === 'done') { if (note.news) write(player.id, { state: 'done' }); return { ...none, news: note.news ?? null }; }
    if (note.state === 'out') return { ...none, news: resume(c, player, note) };
    const begun = ready && begin(c, player, note, came.get(player.id));
    return { due: read(player.id)?.state === 'due', begun, news: null };
  });
  k.bus.on('room:leave', ({ player }) => came.delete(player.id));
  k.net.on(FIRST.talk, { schema: { no: 'int:1..99' }, room: true, rate: [4, 1] }, ({ player, room }, { no }) => {
    const v = [...visits.values()].find(o => o.c.room === room && !o.over && o.men.get(no)), man = v?.men.get(no);
    if (!man) k.fail('He is on his way home. Let him go.');
    if (folk.dist(v.men.where(man), player) > REACH.bag + SLACK) k.fail('Too far away. Go up to him.');
    v.men.answer(man, player, v.m ? 'bolts' : 'why');
    return {};
  });

  return {
    booked,
    /** Has somebody just got theirs? */
    busy: c => { for (const v of visits.values()) if (v.c === c && !v.over && k.now() - v.at < FIRST.alone) return true; return false; },
    of: id => visits.get(id) ?? null,
    /** A bolt is out of a meter of ours, not the last one. */
    bolt(m) { const v = visits.get(m.first); if (!v) return; keep(v); v.men.speak('bolt'); },
    off(m) { const v = visits.get(m.first); if (v) off(v); },
    tick(c) {
      for (const v of visits.values()) {
        if (v.c !== c) continue;
        v.men.tick();
        if (v.over) { if (!v.men.count()) visits.delete(v.user); continue; }
        const now = k.now();
        if (c.room.players.has(v.user)) v.seen = now;
        if (now - v.kept > KEEP) note(v);
        if (now - v.seen > FIRST.away || !c.room.props.get(v.door.id)) giveUp(v);
      }
    },
    /** The city closes. The note says how it hangs and when the player was last here, so whoever comes back soon finds the hood where it was. */
    shut(c) { for (const v of [...visits.values()]) if (v.c === c) { if (!v.over) note(v); v.men.clear(); if (v.m) c.meters.delete(v.m.id); visits.delete(v.user); } },
  };
}
