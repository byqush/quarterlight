// One great evening in one copy of the city: gather, dark, cables, meter, light, or lost. Owner: L19.
// Dark is only what browsers draw while the state of the room says so: when this evening ends, breaks off or the server crashes, the state is gone and every lamp burns.
// What was reached is kept in the book after every step (great/book.js), so the same evening goes on where it stopped.
import { MSG } from '../../shared/ids.js';
import { BOLTS, share } from '../../shared/raid.js';
import { GREAT, LANTERN, NIGHT, PRESS, SHOW, SPAN, STANDS, crowd, glow, handsFor, met, slotOf, turn, turns } from '../../shared/great.js';
import { createMen } from '../raid/men.js';
import { createCrew } from './crew.js';

const FROM = 120;                             // metres from the coin within which somebody counts when the cables are shared out
const AWAKE = 3;                              // rounds: whoever has not pressed for so long is only looking on
const SETTLE = 5200, NEXT = 3000;             // ms before the needle runs, the first time and after every bolt
const BREATH = 3800;                          // ms after the last cable
const LATE = 600, AHEAD = 150;                // ms, as at every meter

/**
 * c: what server/raid.js knows about the room. host: { putUp(door, data), drop(m), pay(), join(n, user), lit(), news(), rest(nobody) }. book: great/book.js.
 * run: an evening that was broken off, or null. by: who has rung the bell, or ''.
 */
export function createEvening(folk, c, { host, book, glass, office, run, by }) {
  const { k } = folk, { room } = c, id = run?.id ?? k.uid('great'), first = !book.evenings, helpers = new Map(run?.helpers ?? []);
  const stands = STANDS.map((_, i) => (run?.stands[i] ? room.now : 0)), slots = [], marks = new Set();      // marks: what has been done of the clock of this phase
  let phase = '', at = 0, until = 0, left = run?.left ?? GREAT.bolts, from = 0, empty = 0, last = room.now, closed = false, names = [], n = book.evenings + 1;
  let round = { n: -1, hands: new Set(), out: null };       // the presses that met the light in this round. out: { from, left, n } of the bolt before
  const pressed = new Map();                                 // user -> { left, n } of the last press

  const crew = createCrew(folk, room, glass);
  const men = createMen(folk, room, {
    eyes: man => crew.eyes(man.door),
    tighten(man) {
      const m = metersAt(man.door)[0];
      if (!m || m.left >= m.of) return;
      m.left++; m.changed = k.now();
      room.props.update(m.id, { data: { left: m.left } });
      room.send(MSG.raid, { what: 'again', meter: m.id, no: man.no, left: m.left });
    },
    /** His meter is off, but the cable still hangs: he helps out at the next one of the same stand. */
    next: man => (metersAt(man.door).length ? null : slots.find(s => s.stand === man.door.stand && metersAt(s).length) ?? null),
  });
  const meters = () => [...c.meters.values()].filter(m => m.great), metersAt = slot => meters().filter(m => m.place === slot);

  // ── what everybody sees ─────────────────────────────────────────────────
  const push = () => room.state.set(GREAT.state, { id, n, phase, at, until, stands: [...stands], left, from, who: crew.who(), by: names, first });
  function enter(next, ms) { phase = next; at = room.now; until = at + ms; marks.clear(); }
  /** Does this once when the phase is so old. */
  function when(ms, name, fn) { if (room.now - at < ms || marks.has(name)) return; marks.add(name); fn(); }
  const tell = (what, data = {}) => room.send(GREAT.message, { what, ...data });
  const open = () => ['gather', 'dark', 'cables', 'meter'].includes(phase);
  const keep = () => open() && book.keep({ id, at: k.now(), stands: stands.map(Boolean), left, helpers: [...helpers] });
  function helper(user) { let h = helpers.get(user); if (!h) helpers.set(user, h = { bolts: 0, bags: 0, looks: 0 }); return h; }
  const ids = () => [...helpers].filter(([, h]) => share(h) > 0).sort((a, b) => share(b[1]) - share(a[1])).map(([user]) => user);

  // ── dark, and the three cables ──────────────────────────────────────────
  function dark() {
    enter('dark', SPAN.dark);
    const near = [...room.players.values()].filter(p => Math.hypot(p.x - glass.x, p.z - glass.z) < FROM).length;
    for (let i = 0; i < 4; i++) stands.forEach((done, stand) => { if (!done && i < crowd(near, stand)) slots.push(slotOf(glass, stand, i)); });
    if (slots.length) men.send(slots, office, room.now + 1500, id);
    crew.come(slots);
    push();
  }
  function hang() {
    for (const slot of slots) host.putUp(slot, { id: k.uid('meter'), no: [...men.all()].find(man => man.door === slot)?.no ?? 1, left: BOLTS, of: BOLTS });
  }

  /** The last bolt of a small meter is out. With the last meter of a stand its cable falls. */
  function off(m) {
    host.drop(m);
    const { stand } = m.place;
    if (slots.some(s => s.stand === stand && metersAt(s).length)) return;
    stands[stand] = room.now;
    men.part(man => man.door.stand === stand, 'bolts');
    crew.post(slots.filter(s => !stands[s.stand]));
    keep();
    if (stands.every(Boolean)) { crew.gather(); until = Math.max(until, room.now + BREATH + 1000); }
    push();
  }

  // ── all together ────────────────────────────────────────────────────────
  function meter() {
    men.home('over');
    enter('meter', SPAN.meter);
    from = at + SETTLE;
    crew.gather();
    push();
  }
  /** How many are at it: whoever has pressed not long ago, and at the very beginning everybody who stands there. */
  function awake(nth) {
    const start = left === GREAT.bolts && nth < AWAKE;
    return [...room.players.values()].filter(p => (start && near(p)) || room.now - (pressed.get(p.id)?.at ?? 0) < AWAKE * turn(left)).length;
  }
  const near = p => Math.hypot(p.x - glass.x, p.z - glass.z) < PRESS && !p._lostAt;
  function press(player, when) {
    const now = room.now, old = round.out, before = pressed.get(player.id);
    if (old && (phase === 'light' || when < from) && now - when <= LATE && met(id, old.from, old.left, when) === old.n && follows(player, old, before)) {      // somebody else was a blink faster: this hand was on the same bolt
      if (!old.hands.has(player.id)) follow(player, old);
      return { hit: true, out: true, n: old.hands.size, need: old.need };
    }
    if (phase !== 'meter') k.fail(phase === 'light' ? 'It is off. Look up.' : 'It still hangs on its cables. Free the three cables first.');
    if (!near(player)) k.fail('Too far away. Come closer to the coin.');
    if (now - when > LATE || when - now > AHEAD) k.fail('That press came through too late. Try the next round.');
    if (when < from) k.fail('It is settling. Wait until the needle runs.');
    const nth = Math.floor(turns(from, left, when));
    if (before?.left === left && before.n === nth) k.fail('One press in every round. Wait until the needle comes into the light again.');
    pressed.set(player.id, { left, n: nth, at: now });
    const hit = met(id, from, left, when) === nth, need = handsFor(awake(nth), nth);
    if (round.n !== nth) round = { ...round, n: nth, hands: new Set() };
    if (!hit) return { hit: false, out: false, n: round.hands.size, need };
    round.hands.add(player.id);
    const count = round.hands.size, out = count >= need;
    tell('hands', { user: player.id, n: count, need, out });
    if (out) bolt(nth, need);
    return { hit: true, out, n: count, need };
  }
  /** Not from afar, and not as a second press in the same round. before: their last press. */
  const follows = (player, { hands, left: of, n: nth }, before) => hands.has(player.id) || (near(player) && !(before?.left === of && before.n === nth));
  /** One more hand on the bolt that is out already. After the last one the list is written, so whoever is not on it is added. */
  function follow(player, { hands }) {
    const late = phase === 'light' && !ids().includes(player.id);
    if (late) { host.join(n, player.id); names = [...names, player.name].slice(0, 40); }
    hands.add(player.id); helper(player.id).bolts++;
    if (open()) keep(); else if (late) push();
  }
  function bolt(nth, need) {
    const { hands } = round;
    for (const user of hands) helper(user).bolts++;
    left--;
    round = { n: -1, hands: new Set(), out: { from, left: left + 1, n: nth, hands, need } };
    if (left <= 0) { try { win(); } catch (err) { left = 1; for (const user of hands) helper(user).bolts--; round.out = null; throw err; } return; }      // it could not be saved: the last bolt is in again
    from = room.now + NEXT;
    until = Math.max(until, from + 30000);                                    // nobody loses with a hand on the next bolt
    keep(); push();
  }

  // ── every lamp ──────────────────────────────────────────────────────────
  function win() {
    const list = ids();
    n = book.won(list);
    names = list.map(user => k.users.get(user)?.name).filter(Boolean).slice(0, 40);
    enter('light', SHOW.end);
    push();
    k.bus.emit('folk:great', { state: 'won', n, world: room.world, helpers: list });
  }
  function show() {
    when(SHOW.ground + 700, 'lit', () => host.lit());
    when(SHOW.puff + 900, 'laugh', () => crew.all('laugh', LANTERN, 'fitch'));
    when(SHOW.puff + 1300, 'but', () => host.but());
    when(SHOW.paid, 'paid', () => { crew.all(''); host.pay(); });
    when(SHOW.plaque, 'news', () => host.news());
  }
  function lose() {
    enter('lost', SPAN.lost);
    for (const m of meters()) host.drop(m);
    men.home('over');
    let paid = [];
    try { paid = book.lost({ helpers: [...helpers] }); } catch (err) { k.log.error('A great evening that was lost could not be paid', err); }
    for (const { id: user, coins } of paid) k.net.toUser(user, GREAT.message, { what: 'tried', coins });
    host.rest(!ids().length);
    push();
    k.bus.emit('folk:great', { state: 'lost', n, world: room.world, helpers: ids() });
  }
  /** Everything of this evening leaves the city. What is in the book stays there. */
  function close() {
    if (closed) return;
    closed = true;
    for (const m of meters()) host.drop(m);
    men.clear();
    if (!room.closed) crew.home();
    room.state.del(GREAT.state);
  }

  enter('gather', run ? SPAN.again : SPAN.gather);
  keep(); push();

  return {
    id, men, press, off, by,
    get phase() { return phase; },
    get closed() { return closed; },
    /** A bolt of a small meter is out. */
    bolt(user) { helper(user).bolts++; keep(); },
    bag(man, player) {
      helper(player.id).bags++;
      const friend = crew.eyes(man.door), other = !friend && man.look && man.look !== player.id ? room.players.get(man.look) : null;
      if (other) helper(other.id).looks++;
      men.pull(man);
      keep();
      return friend ? folk.street.named(friend.id) : other;
    },
    tick() {
      if (closed) return;
      const now = room.now, gone = now - last;
      last = now;
      if (!room.players.size && phase !== 'light') {                         // the clock stands still for whoever presses F5, and after a while the evening is put aside
        empty += gone; at += gone; until += gone;
        if (from) from += gone;
        if (empty > SPAN.alone) close();
        return;
      }
      if (empty) { empty = 0; push(); }
      men.tick(); crew.tick();
      if (phase === 'gather') { if (now >= until) dark(); return; }
      if (phase === 'dark') {
        when(NIGHT.meter, 'hang', hang);
        if (now >= until) { if (stands.every(Boolean)) meter(); else { enter('cables', SPAN.cables); push(); } }
        return;
      }
      if (phase === 'cables') {
        if (stands.every(Boolean)) { if (now >= Math.max(...stands) + BREATH) meter(); } else if (now >= until) lose();
        return;
      }
      if (phase === 'meter') { if (now >= until) lose(); return; }
      if (phase === 'light') show();
      if (now >= until) close();
    },
    end: close,
    /** For tests: when the needle is in the light next, server time. */
    moment(after = room.now) { const [a, b] = glow(id, left), t = turn(left); for (let i = Math.max(0, Math.floor(turns(from, left, after))); ; i++) { const m = from + (i + (a + b) / 2) * t; if (m > after) return m; } },
    get left() { return left; },
  };
}
