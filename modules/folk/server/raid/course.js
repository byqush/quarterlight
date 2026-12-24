// One raid in one copy of the city, from the first grey light to the pay: warn, on, won or gone. Owner: W19.5.
import { MSG, STATE } from '../../shared/ids.js';
import { MEN, TIME, share } from '../../shared/raid.js';
import { createMen } from './men.js';

const PAY = { base: 15, door: 25, most: 90 }, TRY = { each: 3, most: 25 };        // coins: a raid that is won, and one that is not
const KEEP = 3;                                // bolts somebody may keep from one raid
const NAMES = 3;                               // so many are named, the others are counted

/** 'Ann', 'Ann and Bob', 'Ann, Bob, Cy and 2 more' */
export function listed(names) {
  if (names.length <= 1) return names[0] ?? '';
  const some = names.slice(0, NAMES), rest = names.length - some.length;
  return rest ? `${some.join(', ')} and ${rest} more` : `${some.slice(0, -1).join(', ')} and ${some.at(-1)}`;
}

/**
 * meters: what hangs in this room (server/raid.js). doors: lit doors without a hood, the best ones first. office: the mark. over(state): called once at the end.
 */
export function createCourse(folk, room, { meters, doors, office, centre, bell, over }) {
  const { k } = folk, id = k.uid('raid'), helpers = new Map(), plan = [];           // plan: { door, meter: id or null, done }
  let phase = 'warn', at = room.now, until = at + (bell ? TIME.warnBell : TIME.warn), empty = 0, closed = false;

  let near = 0;
  for (const p of room.players.values()) if (Math.hypot(p.x - centre.x, p.z - centre.z) < MEN.near) near++;
  const count = Math.min(doors.length, MEN.most, Math.max(MEN.least, near + 1));
  for (const door of doors.slice(0, count)) plan.push({ door, meter: null, done: false });

  const men = createMen(folk, room, {
    hung(man) {
      const step = plan.find(s => s.door === man.door);
      if (!step || step.meter || step.done || phase !== 'on') return;
      step.meter = meters.hang(man.door, man.no).id;
      push();
    },
    tighten(man) { const step = plan.find(s => s.door === man.door); if (phase === 'on' && step?.meter) meters.tighten(step.meter, man.no); },
    /** A freed door is no work any more: he joins the others where a hood still hangs. */
    next(man) {
      if (phase !== 'on' || !plan.find(s => s.door === man.door)?.done) return null;
      const busy = new Set([...men.all()].filter(m => m !== man && m.bag).map(m => m.door)), open = plan.filter(s => !s.done);
      return (open.find(s => !busy.has(s.door)) ?? null)?.door ?? null;
    },
  });

  function push() {
    const list = {};
    for (const s of plan) if (s.meter && !s.done) { const m = meters.get(s.meter); if (m) list[m.id] = { door: s.door.id, left: m.left, of: m.of }; }
    room.state.set(STATE.raid, {
      id, phase, at, until, meters: list, doors: plan.map(s => ({ id: s.door.id, done: s.done })), men: count, bags: phase === 'warn' ? count : men.bags(),
      helpers: [...helpers].map(([user, h]) => ({ id: user, name: h.name, bolts: h.bolts, bags: h.bags, looks: h.looks })),
    });
  }
  function enter(next, ms) { phase = next; at = room.now; until = at + ms; }
  function helper(userId) {
    let h = helpers.get(userId);
    if (!h) helpers.set(userId, h = { name: k.users.get(userId)?.name ?? 'Somebody', bolts: 0, bags: 0, looks: 0, last: 0 });
    h.last = room.now;
    return h;
  }
  const ids = () => [...helpers].filter(([, h]) => share(h) > 0).sort((a, b) => share(b[1]) - share(a[1])).map(([user]) => user);

  /** Everybody by what they did. The key pays once per raid and player, whatever happens in between. Answers what each of them hears. */
  function pay(won) {
    const list = ids(), all = list.reduce((n, user) => n + share(helpers.get(user)), 0);
    return list.map(user => {
      const h = helpers.get(user), mine = share(h), key = `raid:${id}:${user}`;
      const coins = won ? Math.min(PAY.most, PAY.base + Math.round(PAY.door * plan.length * mine / all)) : Math.min(TRY.most, TRY.each * mine);
      const got = folk.pay(user, coins, won ? 'The doors are lit again' : 'You stood up to the Collectors', key), bolts = Math.min(KEEP, Math.max(won ? 1 : 0, h.bolts));
      if (bolts) meters.give(user, bolts, key);
      if (won) folk.talk?.befriend?.(user, 'odile', 4, 'raid');
      return { user, won, coins: got, bolts };
    });
  }

  function finish(won) {
    if (phase === 'won' || phase === 'gone') return;
    enter(won ? 'won' : 'gone', won ? TIME.won : TIME.gone);
    men.home();
    const list = ids();
    try {
      for (const { user, ...rest } of meters.settle(plan.map(s => s.meter), () => pay(won))) k.net.toUser(user, MSG.raid, { what: 'paid', ...rest });
    } catch (err) { k.log.error('A raid could not be paid, its bolts are paid with the last one of their meter', err); }
    push();
    k.bus.emit('folk:raid', { state: phase, world: room.world, helpers: list });
    over(phase, { names: list.map(user => helpers.get(user).name), doors: plan });
  }
  /** Everything of this raid leaves the city; hoods that still hang stay. */
  function close() {
    if (closed) return;
    closed = true;
    men.clear();
    room.state.del(STATE.raid);
  }

  const begin = () => {
    enter('on', TIME.on);
    men.send(plan.map(s => s.door), office, room.now, id);
    push();
  };

  push();
  k.bus.emit('folk:raid', { state: 'start', world: room.world, helpers: [] });

  return {
    id, men, helper, push,
    get phase() { return phase; },
    get closed() { return closed; },
    get running() { return !closed && (phase === 'warn' || phase === 'on'); },
    /** A meter came off. True when it was one of this raid. */
    freed(meterId) {
      const step = plan.find(s => s.meter === meterId);
      if (!step || step.done || phase !== 'on') return false;
      step.done = true;
      push();
      return true;
    },
    has: meterId => plan.some(s => s.meter === meterId),
    left: () => plan.filter(s => !s.done).length,
    tick() {
      if (closed) return;
      const now = room.now;
      if (!room.players.size) {
        empty ||= now;
        if (now - empty > TIME.alone) { finish(false); close(); }
        return;
      }
      empty = 0;
      men.tick();
      if (phase === 'warn') { if (now >= until) begin(); return; }
      if (phase === 'on') {
        if (plan.every(s => s.done) && !men.bags()) finish(true); else if (now >= until) finish(false);
        return;
      }
      if (now >= until && (!men.count() || now >= until + 60000)) close();
    },
    /** The bag of this man is open. Whoever held his look has a part in it. */
    bag(man, player) {
      helper(player.id).bags++;
      const eyes = man.look && man.look !== player.id ? room.players.get(man.look) : null;
      if (eyes) { const h = helper(eyes.id); h.looks++; }
      men.pull(man);
      const step = plan.find(s => s.door === man.door);
      if (step && !step.meter) step.done = true;                         // he had not even hung it yet
      push();
      return eyes;
    },
    end: () => { if (!closed) { if (phase === 'warn' || phase === 'on') finish(false); close(); } },
    now: () => ({ id, phase, meters: plan.filter(s => s.meter && !s.done).length }),
  };
}
