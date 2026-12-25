// Every lamp at once: the evening everybody wins together. Here is what leads up to it and what follows: the doors that are counted, the call to everybody, how it
// begins (the bell, a host, or by itself), the plaque at the coin, the pay, and what Odile Wick says about it. The evening itself is great/evening.js. Owner: L19.
import { GREAT, GUEST, PLAQUE, SPAN } from '../../shared/great.js';
import { minutes } from '../common.js';
import { createBook } from './book.js';
import { createEvening } from './evening.js';

const NEWS = 64;                              // letters on the screens of the city
const HOME = 'The Great Meter has gone home, and it means to come back';
const LOOK = 1000;                            // ms between two looks at whether it should begin
const TOLD = 4000;                            // ms after somebody is back: the arrival comes first. The same after the city has closed, before whoever left in the light is paid
const STEP = 2;                               // metres: whoever has gone so far is awake
const AGAIN = 10000;                          // ms until something that could not be written down is tried again
const SOON = 3, FRESH = 1800000;              // doors, and ms: when a letter in the tray is about it

const doors = n => (n === 1 ? 'One more door' : `${n} more doors`);

/** raid: what raid.js lends: { of(room), all(), putUp(c, door, data), take(c, m), busy(c), listed(names) }. */
export function createGreat(folk, raid) {
  const { k } = folk, book = createBook(folk);
  let called = false, company = 0, rest = 0, asked = null, looked = 0, lit = 0;       // lit: when it was won last, asked: { by } when a host has started it and it has only to become possible

  let untold = false;                                                        // an evening was won, and nobody has read it yet
  let idle = null;                                                           // the last one was lost without a single hand: user -> [x, z], where everybody was then. It waits for somebody who is awake, for a door, the bell or a host

  const owed = new Map();                                                    // user -> what they were paid while they were away: they hear about it when they are back
  const main = () => raid.all().find(c => c.room.instance === 'main') ?? null, now = () => k.now();
  const running = () => { for (const c of raid.all()) if (c.great) return c.great; return null; };
  const broken = () => { const run = book.run(); return run && now() - run.at < SPAN.keep ? run : null; };
  const ready = () => book.left() === 0;
  /** What the browsers of the city know about it. */
  function push() { for (const c of raid.all()) c.room.state.set(GREAT.count, { left: book.left(), rest: rest > now() ? rest : 0, main: c.room.instance === 'main' }); }

  // ── before ──────────────────────────────────────────────────────────────
  function call() {
    called = true; company = 0;
    k.net.toAll(GREAT.message, { what: 'call' });
    const c = main();
    if (c) folk.street?.say?.(c.room, 'odile', 'All doors counted. Amalgam is losing its patience. So am I. To the bell.', 7000, 'wave');
    tell('Every lamp at once: ring the bell of the Amalgam office');
  }
  const tell = (line, about) => { try { k.tryUse('hub')?.news?.(line, { key: 'folk.great', ...about }); } catch (err) { k.log.error('The city could not be told', err); } };
  function headline() {
    untold = false;
    const list = book.last(), long = `Every lamp burned at once, thanks to ${raid.listed(list.map(([, name]) => name))}`, named = list.length > 0 && long.length <= NEWS;
    tell(named ? long : `Every lamp burned at once, thanks to ${list.length || 'many'} people`, { users: named ? list.map(([id]) => id) : [] });
  }
  function begin(c, by = '') {
    const glass = folk.mark(c.room.world, 'glass'), office = folk.mark(c.room.world, 'amalgam-office');
    if (!glass || !office) return false;
    const run = broken();
    asked = idle = null; company = 0;
    c.great = createEvening(folk, c, {
      book, glass, office, run, by,
      host: {
        putUp: (door, data) => raid.putUp(c, door, { ...data, hung: now(), great: true }),
        drop: m => raid.take(c, m),
        pay,
        join(n, id) { book.join(n, id); thank(id); },
        lit() { tell('Every lamp in the city is lit'); },                      // while the screens are still dark: the light shows it
        but() { tell('Correction: every lamp but one'); },                     // her lantern is small, and the screens beside the coin are not
        news() { headline(); push(); },
        /** nobody: there was not a single helper. Then nobody is called a second time. */
        rest(nobody) {
          rest = now() + SPAN.rest; called &&= nobody;
          idle = nobody ? new Map([...c.room.players.values()].map(p => [p.id, [p.x, p.z]])) : null;
          tell(HOME); push();
        },
      },
    });
    tell('Overglass goes dark: every hand to the coin');
    k.net.toAll(GREAT.message, { what: 'begin', by, again: Boolean(run) });
    return true;
  }
  /** Everybody who is due, wherever they are. After a crash it is made up for. */
  function pay() {
    try { for (const { id, ...got } of book.pay()) if (!k.net.toUser(id, GREAT.message, { what: 'paid', ...got })) owed.set(id, got); } catch (err) { failed('A great evening could not be paid yet', err); }
  }
  let pause = 0;                                                             // until then settle() rests: a full disk is not asked, and not complained about, every second
  function failed(what, err) { pause = now() + AGAIN; k.log.error(what, err); }

  const thank = id => folk.talk?.befriend?.(id, 'odile', 6, 'raid');
  /** What an evening has left behind that did not come to its end here: the city closed in the light, or nobody came back to it. */
  function settle() {
    if (running() || pause > now()) return;
    if (book.due()) pay();
    if (book.run() && !broken()) { try { book.lost(); tell(HOME); } catch (err) { failed('An evening nobody came back to could not be settled', err); } }
  }
  /** Somebody new is here, or somebody has gone a few steps. A ride goes on by itself. */
  const awake = c => [...c.room.players.values()].some(p => { const at = idle.get(p.id); return !at || (p.mode !== 'seat' && Math.hypot(p.x - at[0], p.z - at[1]) > STEP); });

  function back({ player: { id } }) {
    const got = owed.get(id);
    if (!got) return;
    owed.delete(id);
    k.after(TOLD, () => { if (!k.net.toUser(id, GREAT.message, { what: 'paid', ...got, late: true })) owed.set(id, got); });
  }

  /** Somebody rings the bell. Answers true when it was this evening they have rung in; a sentence is thrown when the bell has nothing to say. */
  function ring(c, player) {
    if (c.great) k.fail('Nobody is at the counter. They are all at the coin.');
    if (c.room.instance !== 'main' || !(ready() || asked || broken())) return false;
    if (rest > now()) k.fail(`The office has to rest first. In ${minutes(rest - now())} the bell works again.`);
    if (c.course) return false;                                                // a visit is on: raid.js says so
    return begin(c, player.name);
  }

  function look() {
    if (now() - looked < LOOK) return;
    const gone = Math.min(5000, now() - looked), c = main();
    looked = now();
    if (running()) return;
    settle();
    if (untold && c) headline();
    if (!c?.room.players.size || c.course) return;
    if (idle && awake(c)) idle = null;
    if (ready() && !called && !idle && rest < now() && !asked && !broken()) call();       // nobody is sent to the bell for an evening that begins by itself in the same breath
    if (asked || broken()) { begin(c, asked?.by ?? ''); return; }
    if (!ready() || idle || rest > now() || raid.busy(c)) return;
    company += gone;
    if (company >= SPAN.auto) begin(c);
  }

  // ── what a player does ──────────────────────────────────────────────────
  k.net.on(GREAT.press, { schema: { at: 'num:0..100000000000000' }, room: true, rate: [12, 4] }, ({ room, player }, { at }) => {
    const c = raid.of(room);
    if (!c?.great) k.fail('Nothing hangs over the plaza.');
    return c.great.press(player, at);
  });
  k.net.on(GREAT.hello, { schema: {}, rate: [6, 1] }, () => {
    const city = main()?.room.world ?? k.worlds.bySlug('overglass'), g = city?.marks ? folk.mark(city, 'glass') : null;
    return { on: running()?.phase ?? null, ready: ready() && called && !idle, at: g ? [g.x + GUEST.x, g.y + 0.5, g.z + GUEST.z] : null };
  });
  k.net.on(GREAT.names, { schema: { before: 'int:1..1000000?' }, rate: [10, 5] }, (ctx, { before }) => ({ evenings: book.names(before ?? Infinity), left: book.left(), of: book.of() }));

  function furnish(c) {
    const g = folk.mark(c.room.world, 'glass');
    if (g) folk.place(c.room, GREAT.plaque, { x: g.x + PLAQUE.x, y: g.y, z: g.z + PLAQUE.z, yaw: Math.PI / 2 });
  }

  // ── what is said about it ───────────────────────────────────────────────
  function odile() {
    const c = main(), left = book.left(), n = book.evenings;
    if (c?.great) return { text: 'Not now. Look up.', mood: 'grave' };
    const next = left ? `${doors(left)} to free, and Amalgam loses its patience. Then it is all or nothing.` : 'All doors are counted. Somebody has to ring that bell. Then come to the coin.';
    if (n) return { text: `Every lamp, for one minute. It is on record${n > 1 ? `, ${n} times` : ''}. Then one lamp went out. I read the entry when it is dim. ${next}`, mood: 'glad' };
    return { text: `I want every lamp in the city lit at once, for one minute. It has never happened. ${next}`, mood: 'grave' };
  }

  return {
    /** A door is free again, and people have done it. */
    door() { book.door(); idle = null; push(); },
    /** Is this evening the next thing that happens here? Then no visit comes by itself. */
    ready: () => (ready() && !idle) || Boolean(asked) || Boolean(broken()),
    ring, begin, book,
    /** What Sterling Grist would write about it, see raid/letters.js. */
    mood: () => (lit && now() - lit < FRESH ? 'now' : book.left() <= SOON ? 'soon' : book.evenings ? 'once' : null),
    open(c) { furnish(c); push(); },
    /** The city closes. Whoever has won and gone through a door is not left waiting until somebody opens it again. */
    shut(c) { if (!c.great) return; c.great.end(); k.after(TOLD, settle); },
    tick(c) { if (c.great) { c.great.tick(); if (c.great.closed) { c.great = null; pay(); } } else look(); },
    start() {
      untold = book.due(); pay();                                            // whoever was due when the server went down in the light, and the headline that was not written
      k.bus.on('room:join', back); k.bus.on('room:back', back);
      folk.talk?.topic?.({ id: 'folk:great', who: 'odile', label: 'Every lamp at once?', run: odile });
      k.bus.on('folk:great', ({ state, helpers }) => { if (state !== 'won') return; lit = now(); called = false; untold = true; helpers.forEach(thank); });
    },
    service: {
      /** A host starts it for friends, also when the doors are not full yet: it begins as soon as nothing else is going on, and somebody is in the city. by: the name that is shown. Answers a sentence. */
      start({ by = '' } = {}) {
        if (running()) return 'It is on already. Everybody to the coin.';
        rest = 0; asked = { by: String(by).slice(0, 40) };
        looked = 0; look();
        return running() ? 'The lamps go out in half a minute. Everybody to the coin.' : 'It begins as soon as somebody is in the city and the Collectors are home.';
      },
      /** { phase, by } while it is on, else null. */
      now() { const e = running(); return e ? { phase: e.phase, by: e.by } : null; },
      /** Doors that still have to be freed until it begins by itself, and how many evenings there were. */
      left: () => ({ doors: book.left(), of: book.of(), evenings: book.evenings }),
    },
  };
}
