// The Collectors: when they come, what they bolt onto the doors, how they are sent home. Owner: W19.5.
//
// What hangs on a door lives longer than a raid: a meter is a prop with a number of bolts, saved in `global/meters`, and anybody may take it off at any time.
// Saved with it: `hands`, everybody who has loosened a bolt of it, and `due`, whose bolts are out and not paid yet, one name for each, in the order they came out.
// A raid (raid/course.js) only decides who hangs them, when it is won and what it pays. The men themselves are in raid/men.js.
// The first visit of a player's life is no raid: raid/first.js. Its meter has `first`, the id of that player, is taken off like any other, and is remembered there.
// The meters at the three cables of the great evening (great/) hang on no door: they have `great`, are never saved, and the evening knows what their bolts are worth.
import { BOLT, HOUSE, MSG, PROP } from '../shared/ids.js';
import { BOLTS, MEN, REACH, SLACK, TIME, hits, manAt, meterAt } from '../shared/raid.js';
import { createGreat } from './great/index.js';
import { createCourse, listed } from './raid/course.js';
import { createFirst } from './raid/first.js';
import { createTray } from './raid/tray.js';

const ROUND_MS = 250, ODD_JOBS = 20;          // a look at every raid, and every twentieth time at everything else
const AT_DOOR = 1.2, AT_MARK = 3;             // metres: a saved meter belongs to the door that stands there, a door to the ring when it stands at a mark
const LATER_PAY = 6;                          // coins for every bolt of a meter that was left behind
const NEWS = 64;                              // letters on the screens of the city
const ASIDE = 2;                              // metres between the bell and the tray with the letter: closer together, and whoever looks at the one is offered the other

const minutes = ms => { const n = Math.max(1, Math.ceil(ms / 60000)); return n === 1 ? 'one minute' : `${n} minutes`; };
const reached = (list, player, ms, r) => { const p = player.at(Math.max(0, ms)); return Math.min(Math.hypot(p.x - list[0], p.z - list[2]), Math.hypot(player.x - list[0], player.z - list[2])) <= r + SLACK && Math.abs(p.y - list[1]) < 4; };

export function create(folk) {
  const { k } = folk, rooms = new Map();      // room -> what this file knows about it
  let turn = 0;

  // ── the doors of the city ───────────────────────────────────────────────
  const doorsOf = room => {
    const marks = room.world.marks?.portal ?? [];
    return room.props.all('core:portal').filter(p => !p.by && p.data?.world && marks.some(m => Math.hypot(m.x - p.x, m.z - p.z) < AT_MARK));
  };
  /** Doors without a hood, and without a man on his way to them. */
  const litDoors = c => { const taken = first.booked(c); for (const m of c.meters.values()) taken.add(m.door); return doorsOf(c.room).filter(p => !taken.has(p.id)); };
  const worldOf = ref => (ref && !ref.startsWith('show:') ? k.worlds.get(ref) ?? k.worlds.bySlug(ref) : null);
  const tray = createTray(folk, worldOf);
  const first = createFirst(folk, { of: room => rooms.get(room) ?? null, worldOf, doorsOf, litDoors, putUp, freed: world => { tray.freed(world); great.door(); } });
  const great = createGreat(folk, { of: room => rooms.get(room) ?? null, all: () => [...rooms.values()], putUp, take(c, m) { c.meters.delete(m.id); c.room.props.remove(m.id); }, busy: c => first.busy(c), listed });

  // ── meters ──────────────────────────────────────────────────────────────
  /** Only the first copy of the city is remembered: the others exist for an evening. */
  function save(c) {
    if (c.room.instance !== 'main') return;
    k.store.set('global', 'meters', [...c.meters.values()].filter(m => !m.first && !m.great).map(({ id, no, at, left, hung, hands, due }) => ({ id, no, at, left, hung, hands: [...hands], due })));
  }
  function putUp(c, door, { id, no, left, hung, hands = [], due = [], of = BOLTS, first: whose = '', great: post = false }) {
    const m = { id, no, left, hung, of, first: whose, great: post, door: door.id, place: door, at: [door.x, door.y, door.z], changed: 0, hands: new Set(hands), due: [...due] };
    c.meters.set(id, m);
    c.room.props.add({ id, type: PROP.meter, x: door.x, y: door.y, z: door.z, yaw: door.yaw, by: HOUSE, data: { left, no, of, first: whose, post } }, { save: false });
    return m;
  }
  /** Whoever has bolts in a meter that no raid has paid gets their coins. Only in the transaction that takes it off the list. Answers [{ id, coins }]. */
  const payDue = m => [...new Set(m.due)].filter(id => k.users.get(id)).map(id => {
    const coins = folk.pay(id, LATER_PAY * m.due.filter(who => who === id).length, 'A door is lit again', `meter:${m.id}:${id}`);
    give(id, 1, `meter:${m.id}:${id}`);
    return { id, coins };
  });
  /** A meter goes, and what is due for it is paid in the same step. */
  function takeDown(c, m) {
    c.meters.delete(m.id);
    let paid;
    try { paid = k.db.tx(() => { save(c); return payDue(m); }); } catch (err) { c.meters.set(m.id, m); throw err; }                    // it hangs on, with everything that is due
    c.room.props.remove(m.id);
    tray.freed(worldOf(m.place.data?.world));
    return paid;
  }
  const tellPaid = (c, paid) => { for (const { id, coins } of paid) k.net.toUser(id, MSG.raid, { what: 'later', coins, bolts: 1, left: c.meters.size }); };
  const metersOf = c => ({
    hang(door, no) { const m = putUp(c, door, { id: k.uid('meter'), no, left: BOLTS, hung: k.now() }); save(c); return m; },
    get: id => c.meters.get(id) ?? null,
    tighten(id, no) {
      const m = c.meters.get(id);
      if (!m || m.left >= m.of) return;
      m.left++; m.changed = k.now();
      m.due.pop();                                                         // that bolt is in again: whoever loosens it next has it
      c.room.props.update(id, { data: { left: m.left } });
      save(c);
      c.course?.push();
      c.room.send(MSG.raid, { what: 'again', meter: id, no, left: m.left });
    },
    /** pay() pays for every bolt that is out of these meters. In the same step they stop being due, or somebody would get them once more with the last bolt. */
    settle(ids, pay) {
      const mine = ids.map(id => c.meters.get(id)).filter(m => m?.due.length), old = mine.map(m => m.due);
      try {
        return k.db.tx(() => {
          const paid = pay();
          for (const m of mine) m.due = [];
          if (mine.length) save(c);
          return paid;
        });
      } catch (err) { mine.forEach((m, i) => { m.due = old[i]; }); throw err; }
    },
    give,
  });
  function give(userId, n, key) {
    try { k.inventory.add(userId, BOLT, n, { key: `folk:${key}` }); } catch (err) { k.log.error('Brass bolts could not be given', err); }
  }
  function restore(c) {
    if (c.room.instance !== 'main') return;
    const doors = doorsOf(c.room), gone = [];
    for (const m of k.store.get('global', 'meters', [])) {
      const door = doors.find(d => Math.hypot(d.x - m.at[0], d.z - m.at[2]) < AT_DOOR);
      if (door && m.left > 0 && k.now() - m.hung < TIME.odile) putUp(c, door, m); else if (m.due?.length) gone.push(m);
    }
    try { tellPaid(c, k.db.tx(() => { save(c); return gone.flatMap(payDue); })); } catch (err) { k.log.error('Meters that came off while nobody was there could not be paid', err); }
  }
  /** The city closes. Another copy of it is not remembered, so what is due there is paid now. */
  function shut(c) {
    if (c.room.instance === 'main') { save(c); return; }
    try { k.db.tx(() => [...c.meters.values()].filter(m => !m.first && !m.great).forEach(payDue)); } catch (err) { k.log.error('The meters of a copy of the city could not be paid', err); }
  }

  /** The last bolt is out. */
  function off(c, m) {
    if (m.first) { first.off(m); return; }
    if (m.great) { c.great.off(m); return; }
    const hands = [...m.hands].filter(id => k.users.get(id)), names = hands.map(id => k.users.get(id).name), world = worldOf(m.place.data?.world);
    if (c.course?.phase === 'on' && c.course.has(m.id)) m.due = [];        // the raid pays for them when it ends
    const paid = takeDown(c, m);
    great.door();
    c.room.send(MSG.raid, { what: 'meter', meter: m.id, door: m.door, by: names });
    c.course?.freed(m.id);
    tellPaid(c, paid);
    for (const id of hands) folk.favours?.progress?.(id, 'meter', 1, m.id);
    if (world?.ownerId) thank(world, hands);
  }
  /** The wright of the door reads who did it, once a day at most. Nobody is told about somebody they have blocked. */
  function thank(world, hands) {
    const owner = world.ownerId, blocked = k.tryUse('accounts')?.blocked, names = hands.filter(id => id !== owner && !blocked?.(owner, id)).map(id => k.users.get(id)?.name).filter(Boolean);
    if (!names.length) return;
    try {
      k.tryUse('social')?.letter?.(owner, {
        name: 'Odile Wick', key: `folk-relit:${world.id}:${folk.today()}`,
        text: `Amalgam had hung a meter on the door of ${world.name}. ${listed(names)} took it off again, bolt by bolt. The marquee burns, visibility is good. I thought you would want to know the names.`,
      });
    } catch (err) { k.log.error('The letter about a door could not be posted', err); }
  }

  // ── a raid begins and ends ──────────────────────────────────────────────
  function count(what) { const n = k.store.get('global', 'raids', { start: 0, won: 0, gone: 0 }); n[what]++; k.store.set('global', 'raids', n); }

  function begin(c, centre, bell) {
    const { room } = c, office = folk.mark(room.world, 'amalgam-office'), way = p => Math.hypot(p.x - office.x, p.z - office.z) + 0.5 * Math.hypot(p.x - centre.x, p.z - centre.z);
    if (!office) return false;
    const doors = litDoors(c).map(p => [way(p), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
    if (!doors.length) return false;
    c.company = c.held = 0;
    c.wait = TIME.next[0] + Math.random() * (TIME.next[1] - TIME.next[0]);
    count('start');
    c.course = createCourse(folk, room, { meters: metersOf(c), doors, office, centre, bell, over: (state, about) => ended(c, state, about) });
    k.tryUse('atmos')?.spectacle?.('grey', { text: 'The Collectors are out' });
    return true;
  }
  function ended(c, state, { names, doors }) {
    count(state);
    c.rested = k.now() + TIME.rest;
    c.held = state === 'won' ? k.now() : 0;
    tray.tell(c);
    if (state !== 'won' || !names.length) return;
    const many = doors.length === 1 ? 'A door' : `${doors.length} doors`, long = `${many} relit by ${listed(names)}`, line = long.length <= NEWS ? long : `${many} relit by ${names.length} people`;
    try { k.tryUse('hub')?.news?.(line); } catch (err) { k.log.error('The city could not be told', err); }
    folk.street?.say?.(c.room, 'fitch', `Extra! ${line}! And this time it is true!`, 7000);
  }

  function ring(room, prop, player) {
    const c = rooms.get(room);
    if (!c) k.fail('It rings, and nobody comes. The Collectors only work in Overglass.');
    const hang = c.meters.size, still = hang === 1 ? 'One meter still hangs: take it off' : `${hang} meters still hang: take one off`;
    if (c.course?.running) k.fail(c.course.phase === 'warn' ? 'They are putting on their caps. Step aside.' : 'They are out already. Follow the crosses on the compass.');
    if (c.course) k.fail('They are just coming home. Give them a moment.');
    if (great.ring(c, player)) return { great: true };
    if (k.now() < c.rested) k.fail(`The office opens again in ${minutes(c.rested - k.now())}.${hang ? ` ${still} while you wait.` : ` Until then every door is safe.${c.tray ? ' A letter lies beside the bell.' : ''}`}`);
    if (!begin(c, player, true)) k.fail(hang ? `No lit door is left for them. ${still} first, then ring.` : 'No door in the city is lit yet, so there is nothing to collect. Drop a coin in a world of your own.');
    tray.rung(player.id);
    room.send(MSG.raid, { what: 'ring', by: player.name });
    return { men: c.course.now() && room.state.get('folk.raid')?.men };
  }

  // ── what a player does ──────────────────────────────────────────────────
  const handsOf = (c, id) => { let h = c.hands.get(id); if (!h) c.hands.set(id, h = { last: 0, at: 0, slip: 0, stamp: 0, meter: null, on: 0 }); return h; };
  const known = ctx => rooms.get(ctx.room) ?? k.fail('There is nothing of Amalgam here.');

  /** Whose men are out in this room: those of the great evening, or of a visit that is on. */
  const party = c => c.great ?? (c.course?.phase === 'on' ? c.course : null);
  /** He takes the card, stamps it, and that is two seconds gone. */
  function stamped(c, man, player, hand) {
    hand.stamp = k.now() + TIME.stamp;
    party(c).men.stamp(man, player);
    c.room.send(MSG.raid, { what: 'seen', no: man.no, user: player.id });
  }

  folk.on('bolt', (ctx, { meter, at }) => {
    const c = known(ctx), { player } = ctx, m = c.meters.get(meter), hand = handsOf(c, player.id), now = k.now();
    if (!m) k.fail(c.great ? 'That meter is off already. Look for the next one.' : 'That meter is off already. The door is free.');
    hand.meter = m.id; hand.on = now;                                       // also when the press comes too late: whoever has a slow line has their hands on it all the same
    if (now < hand.stamp) k.fail('He is still stamping your card. One moment.');
    if (now - hand.last < TIME.press || at < hand.at + TIME.press) k.fail('One press at a time. Wait for the light, then press.');
    if (now < hand.slip) k.fail('The spanner has slipped. Take a breath, then press while the needle is in the light.');
    if (now - at > TIME.late || at - now > TIME.ahead) k.fail('That press came through too late. Try the next swing.');
    if (!reached(meterAt(m.place), player, now - at, REACH.bolt)) k.fail('Too far from the meter. Go up to the grey box beside the door.');
    hand.last = now; hand.at = at;
    const man = party(c)?.men.watching(player);
    if (man) { stamped(c, man, player, hand); return { hit: false, seen: true, left: m.left }; }
    if (at < m.changed) {                                                  // two hands on the same bolt: the second one finds it out already
      if (hits(m.id, Math.min(m.of, m.left + 1), at, m.of)) return { hit: true, together: true, left: m.left };
    } else if (hits(m.id, m.left, at, m.of)) {
      m.left--; m.changed = now;
      m.hands.add(player.id); m.due.push(player.id);
      if (m.great) c.great.bolt(player.id); else if (c.course?.running && c.course.has(m.id)) c.course.helper(player.id).bolts++;
      c.room.send(MSG.raid, { what: 'bolt', meter: m.id, user: player.id, left: m.left });
      if (m.left > 0) { c.room.props.update(m.id, { data: { left: m.left } }); if (m.first) first.bolt(m); else if (!m.great) save(c); c.course?.push(); } else try { off(c, m); } catch (err) { m.left = 1; m.due.pop(); throw err; }      // it could not be saved: the last bolt is in again
      folk.favours?.progress?.(player.id, 'bolt', 1, `${m.id}:${m.left}`);
      return { hit: true, left: m.left };
    }
    hand.slip = now + TIME.slip;
    return { hit: false, left: m.left };
  }, { room: true, rate: [40, 10] });

  /** Hands on the meter, one careless step, and one would stand in another world with the bolt half out. The door waits until they have let go. */
  k.net.use((ctx, type, data) => {
    if (type !== 'prop.use') return;
    const c = rooms.get(ctx.room), hand = c?.hands.get(ctx.user.id), m = hand?.meter && c.meters.get(hand.meter);
    if (m && m.door === data.id && k.now() - hand.on < TIME.work) k.fail('The door waits while you work on its meter. Walk a few steps away, then come back and go in.');      // a few: core.doors takes nobody again who has not been 2.2 m away
  });

  folk.on('bag', (ctx, { no }) => {
    const c = known(ctx), { player } = ctx, course = party(c), man = course?.men.get(no), hand = handsOf(c, player.id), now = k.now();
    if (!man) k.fail('He is on his way home. Let him go.');
    if (!man.bag) k.fail('His bag is empty already. Look for the next one.');
    if (now < hand.stamp) k.fail('He is still stamping your card. One moment.');
    if (!course.men.still(man)) k.fail('He keeps a hand on the cord while he walks. Wait until he stands at a door.');
    const at = course.men.where(man);
    if (!reached([at.x, at.y, at.z], player, 100, REACH.bag)) k.fail('Too far away. Go up close behind him.');
    if (course.men.sees(man, player.x, player.z)) { stamped(c, man, player, hand); return { ok: false, seen: true }; }
    const eyes = course.bag(man, player);
    c.room.send(MSG.raid, { what: 'bag', no, user: player.id, by: player.name, with: eyes?.name ?? null });
    return { ok: true, seen: false };
  }, { room: true, rate: [20, 10] });

  // ── the room ────────────────────────────────────────────────────────────
  const solid = (room, x, y, z) => room.voxels.solid(Math.floor(x), Math.floor(y), Math.floor(z));

  /**
   * The bell stands on the counter behind the mark; without a counter it gets a foot of its own. Beside it, to the right of whoever stands there, because their
   * own body does not hide it on that side, is the tray with the letter, unless there is no room for it. Outside, a board says what the bell is for. Answers the tray.
   */
  function furnish(room) {
    const m = folk.mark(room.world, 'amalgam-office');
    if (!m) return null;
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw), counter = (x, z) => solid(room, x, m.y, z) && !solid(room, x, m.y + 1, z);
    let bell = null;
    for (let d = 1.5; d <= 6 && !bell; d += 0.5) { const x = m.x - fx * d, z = m.z - fz * d; if (counter(x, z)) bell = { x: x - fx * 0.2, y: m.y + 1, z: z - fz * 0.2, yaw: m.yaw }; }
    const stand = !bell, at = bell ?? { x: m.x - fx * 2, y: m.y, z: m.z - fz * 2, yaw: m.yaw };
    folk.place(room, PROP.bell, at, { stand });
    const beside = [ASIDE, -ASIDE].map(s => ({ ...at, x: at.x + fz * s, z: at.z - fx * s })).find(p => stand || counter(p.x, p.z)), letters = beside ? folk.place(room, PROP.tray, beside, { stand }) : null;
    for (const [d, side] of [[8.5, 4.2], [8.5, -4.2], [9.5, 4.2], [9.5, -4.2]]) {
      const x = m.x + fx * d + fz * side, z = m.z + fz * d - fx * side;
      let free = solid(room, x, m.y - 1, z);
      for (const s of [-1, 0, 1]) for (const up of [0, 1, 2]) free &&= !solid(room, x + fz * s, m.y + up, z - fx * s);
      if (!free) continue;
      folk.place(room, 'core:notice-board', { x, y: m.y, z, yaw: m.yaw }, {
        title: 'COLLECTIONS', text: 'Is your door still free of charge? Ring the bell inside.\n\n(By hand:) Ring it. Then take their meters off again. Works alone, works better with a friend. O. W.',
      });
      break;
    }
    return letters;
  }

  k.props.handle(PROP.bell, { use: ring });
  k.props.handle(PROP.tray, { use: (room, prop, player) => tray.read(rooms.get(room) ?? k.fail('The tray is empty. The office only writes in Overglass.'), player) });
  k.bus.on('room:open', ({ room }) => {
    if (!folk.isCity(room)) return;
    const c = { room, meters: new Map(), hands: new Map(), course: null, company: 0, wait: TIME.first, rested: 0, held: 0, read: new Map(), tray: null, great: null };
    rooms.set(room, c);
    c.tray = furnish(room);
    restore(c);
    tray.tell(c);
    great.open(c);
  }, { order: 60 });                          // after the ring has given its doors their worlds
  k.bus.on('room:close', ({ room }) => { const c = rooms.get(room); if (!c) return; c.course?.end(); great.shut(c); first.shut(c); shut(c); rooms.delete(room); });
  k.bus.on('room:leave', ({ room, player }) => { const c = rooms.get(room), h = c?.hands.get(player.id); c?.read.delete(player.id); if (h && h.stamp < k.now()) c.hands.delete(player.id); });

  /** Doors that are gone, meters nobody came for, and the time people have spent here. */
  function oddJobs(c) {
    const running = c.great || (c.course && !c.course.closed);
    tray.tell(c);
    for (const m of [...c.meters.values()]) {
      if (m.first || m.great) continue;                                    // first.js looks after its own, and so does the great evening
      if (!c.room.props.get(m.door)) { tellPaid(c, takeDown(c, m)); c.course?.freed(m.id); continue; }
      if (running || k.now() - m.hung < TIME.odile) continue;
      tellPaid(c, takeDown(c, m));
      c.room.send(MSG.raid, { what: 'meter', meter: m.id, door: m.door, by: ['Odile Wick'] });
    }
    if (running || !c.room.players.size || great.ready()) return;          // the next thing that happens here is the great evening
    c.company += ROUND_MS * ODD_JOBS;
    if (c.company < c.wait || first.busy(c)) return;                       // somebody has just got their first one: the others wait a few minutes
    const list = [...c.room.players.values()], centre = list[Math.floor(Math.random() * list.length)];
    if (!begin(c, centre, false)) c.company = c.wait - 60000;              // every door is dark or hooded: look again in a minute
  }
  function round() {
    const odd = turn++ % ODD_JOBS === 0;
    for (const c of rooms.values()) {
      if (c.course) { c.course.tick(); if (c.course.closed) c.course = null; }
      first.tick(c);
      great.tick(c);
      if (odd) oddJobs(c);
    }
  }

  k.provide('folk.great', great.service);

  return {
    start() { great.start(); k.every(ROUND_MS, () => k.metrics.time('folk.raid', round)); },
    /** { id, phase, meters } while a raid runs in the city, else null. */
    now() { for (const c of rooms.values()) if (c.course?.running) return c.course.now(); return null; },
    /** For tests and for whoever runs the place: what is known about a room, and a raid without the bell. */
    of: room => rooms.get(room) ?? null,
    begin: (room, centre, bell = false) => { const c = rooms.get(room); return Boolean(c && !c.course && !c.great && begin(c, centre, bell)); },
    most: MEN.most, manAt, first, great,
  };
}
