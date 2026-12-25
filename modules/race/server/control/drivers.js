// The drivers of the house in a race: who fills the grid, who makes room when a person comes, what they say, and when they go. How one of them drives: driver.js, how quick: pace.js,
// who they are: shared/defs/drivers.js. The race itself, with its gates and places: races.js. Owner: f-drivers.
//
// They live in g.house (Map 'house:<id>' -> h) and never in g.racers, so whatever counts people counts only people. h has the shape of a racer: { id, name, color, house: true, race, cart, run,
// ms, place, out, driver }. Nothing about them is saved: after a restart of the server there is nobody to clear away.
import { DRIVERS, HOUSE } from '../../shared/defs/drivers.js';
import { RULES } from '../../shared/ids.js';
import { metres } from '../../shared/track.js';
import { DT, createDriver } from './driver.js';
import { FOLLOWS, castOf, followed, levelOf, needsBest, planOf, unasked } from './pace.js';

const SPOTS = [[3.5, 3], [-5, 1.2], [0.9, 1.2]];     // metres to the right of the middle, and before the first place of the grid, so that one sees who has come. The last goes first
const LAST = 350;                            // ms before GO: until then a person can take the place of one of them
const MOST = 9;                              // steps one tick may make up for
const PARKS = { change: [24, 31, 38], mile: [22, 30, 38] };        // metres behind the line where they come to a stop
const ROLLS = 15000;                         // ms after the last person at the finish until nobody waits for them any more
const FOLLOW = 500;                          // ms between two looks at how the people are doing
const TALK = { gap: 3400, sorry: 1300, near: 45 };      // ms between two lines in a race, and before one that cannot wait; metres in which somebody has to be to hear it
const SORTS = 4000;                          // ms after GO until the order is worth a word
const NEVER = { x: 0, y: -1000, z: 0, vx: 0, vy: 0, vz: 0 };

export function createCrews(race) {
  const { k } = race, shown = new Set(), scope = id => `user:${id}`;                     // shown: races with drivers in the world, also those that are over
  const house = g => [...g.house.values()], people = g => [...g.racers.values()];
  function wanted(g) { const n = people(g).filter(r => r.here).length; return n && g.track.house && !g.alone ? Math.max(0, RULES.full - n) : 0; }

  // ── on the grid ─────────────────────────────────────────────────────────
  /** As many as are missing. Whoever stands there already stays where they are, so nothing jumps for anybody. Not in the last moment: nobody appears out of nothing on GO. */
  function fill(g) {
    const want = wanted(g), now = k.now();
    let changed = false;
    while (g.house.size > want) { lose(house(g).at(-1)); changed = true; }
    if (g.house.size < want && now < g.goAt - LAST) {
      clear(g.room, g.track);
      const there = () => new Set([...shown].filter(o => o.room === g.room).flatMap(o => [...o.house.keys()]));
      if (DRIVERS.length - there().size < want - g.house.size) clear(g.room);                // there are only five of them: whoever still stands at the finish of the other road is wanted here
      const taken = there(), seen = g.room.data.raceCrew ??= [];
      const free = DRIVERS.filter(d => !taken.has(HOUSE + d.id)).map(d => [d, Math.random() + (seen.includes(d.id) ? 0.4 : 0)]).sort((a, b) => a[1] - b[1]).map(([d]) => d);
      if (needsBest(g.track, folk(g))) free.sort((a, b) => (b.strong === 1) - (a.strong === 1));
      while (g.house.size < want && free.length) { join(g, free.shift()); changed = true; }
      g.room.data.raceCrew = house(g).map(h => h.driver.who.id);
      g.talkAt = now + 700 - TALK.gap;
    }
    if (g.house.size) shown.add(g); else shown.delete(g);
    return changed;
  }
  function join(g, who) {
    const { track, room } = g, { road } = race.layout(room), { ribbon, grid: [pole] } = track, used = new Set(house(g).map(h => h.spot)), spot = SPOTS.find(o => !used.has(o)), at = {};
    road.near(pole.x, pole.y, pole.z, at);
    const pose = ribbon.pose(ribbon.wrap(at.s + spot[1]), spot[0], 0.05), driver = createDriver({ who, track, road, space: room.space, pose });
    const cart = race.carts.park(room, pose, who.cart, { house: HOUSE + who.id, say: '', sayAt: 0, up: 0 });
    const run = Object.assign(driver.run, { race: g.id, track, splits: [], keys: [], lapAt: 0, stops: 0, falls: 0 });
    g.house.set(HOUSE + who.id, { id: HOUSE + who.id, name: who.name, color: who.color, house: true, race: g, here: true, ready: true, spot, cart, run, driver, ms: 0, place: 0, out: '', doneAt: 0, clock: 0, cast: null, behind: new Set() });
  }
  function lose(h) { h.race.house.delete(h.id); if (!h.cart.gone) h.cart.remove(); }
  /** Everybody of a race goes. */
  function away(g) { for (const h of house(g)) lose(h); shown.delete(g); }
  /** Whoever still stands at the finish of an old race makes room for the next one on this road, or on any. */
  function clear(room, track = null) {
    for (const g of [...shown]) {
      if (g.room !== room || track && g.track !== track || g.dirty || people(g).some(r => !r.out && !r.ms)) continue;       // dirty: places are still being given out
      g.left = house(g);                                                                 // the card of somebody else goes on naming them
      away(g);
    }
  }

  // ── how quick ───────────────────────────────────────────────────────────
  const lastOf = (id, track) => k.store.get(scope(id), `last:${track.id}`, 0);
  /** Has somebody ever come in on a road of the house? Old boards count as well. */
  const known = id => !!k.db.get("SELECT 1 AS yes FROM scores WHERE board >= 'race:' AND board < 'race;' AND user_id = ? LIMIT 1", id);
  const folk = g => people(g).filter(r => r.here).map(r => ({ r, best: r.best?.ms ?? 0, level: levelOf(r.best?.ms ?? 0, lastOf(r.id, g.track)) }));
  /** GO: from the people who really stand there it follows who of them drives how. */
  function go(g) {
    if (!g.house.size) return;
    g.folk = folk(g).map(p => ({ ...p, first: !p.best && !known(p.r.id) }));
    g.plan = planOf(g.track, race.layout(g.room).road);
    const cast = castOf(g.track, g.folk, house(g).map(h => h.driver.who));
    for (const h of house(g)) { h.cast = cast.get(h.driver.who.id); h.driver.aim(h.cast.ms); h.clock = g.goAt; h.run.startAt = g.goAt; }
  }
  /** Quicker or slower than expected: they notice, up to the last quarter. */
  function follow(g, now) {
    const { track } = g, t = now - g.goAt, total = track.length * track.laps;
    for (const h of house(g)) {
      const p = g.folk[h.cast.with], r = p?.r;
      if (h.ms || !r || r.out || r.ms) continue;
      const far = metres(track, r.run, r.cart), done = far / total;
      if (done >= FOLLOWS) continue;
      const how = { level: p.level, pace: t * g.plan.total / Math.max(1, g.plan.at(far)), done };
      h.driver.aim(followed(h.cast, track, how));
      if (h.cast.company) h.usual = unasked(h.cast, track, how);
    }
  }

  // ── on the road ─────────────────────────────────────────────────────────
  /** One tick for all of them. through(h, from, to, since, now) looks which gates they passed. */
  function drive(g, now, through) {
    if (!g.house.size) return;
    if (g.phase !== 'run') { chat(g, now); return; }
    const touch = g.touch ??= [];
    touch.length = 0;
    for (const r of g.racers.values()) if (r.here && !r.out && !r.ms && r.cart && !r.cart.gone) touch.push(seenAt(r, now));
    for (const h of g.house.values()) if (!h.ms) touch.push(h.driver.cart);
    for (const h of g.house.values()) {
      const { driver, cart } = h, c = driver.cart;
      if (driver.parked || cart.gone) continue;
      if (now - h.clock > MOST * DT * 1000 * 4) h.clock = now - DT * 1000;                 // the server was busy: nobody jumps ahead for that
      const from = h.from ??= { x: 0, y: 0, z: 0 }, since = h.clock;
      from.x = c.x; from.y = c.y; from.z = c.z;
      for (let n = 0; n < MOST && h.clock + DT * 1000 <= now; n++) {
        h.clock += DT * 1000;
        driver.step((h.clock - g.goAt) / 1000, h.clock, touch);
        if (driver.news === 'back') { from.x = c.x; from.y = c.y; from.z = c.z; }           // being put back is no way through a gate
        if (driver.news) { heard(g, h, driver.news, now); driver.news = ''; }
      }
      if (h.clock === since) continue;
      cart.move({ x: c.x, y: c.y, z: c.z, q: c.q, vx: c.vx, vy: c.vy, vz: c.vz });
      if (!h.ms) through(h, from, c, since, h.clock);
    }
    if (now - (g.followAt ?? 0) > FOLLOW) { g.followAt = now; follow(g, now); passing(g, now); }
  }
  /** Where a person is by now: their last news is a few hundredths of a second old. */
  function seenAt(r, now) {
    const o = r.seen ??= { ...NEVER, person: true, r }, e = r.cart, dt = Math.min(0.12, Math.max(0, now - (e.data.heard ?? now)) / 1000);
    o.vx = e.vx; o.vy = e.vy; o.vz = e.vz; o.x = e.x + e.vx * dt; o.y = e.y + e.vy * dt; o.z = e.z + e.vz * dt;
    return o;
  }
  /** Through the finish: an arm goes up, and they roll out to their place beside the road. */
  function arrived(g, h) {
    const n = house(g).filter(o => o.ms).length - 1;
    h.driver.park((PARKS[g.track.id] ?? PARKS.mile)[n % 3], n % 2 ? 1 : -1);
    h.cart.set({ up: Math.round(k.now()) });
    say(g, h, people(g).some(r => r.ms) || n > 0 ? 'end' : 'first', k.now(), true);
  }
  /** A person comes through: whoever stands there already throws up an arm for them. */
  function greet(g) { for (const h of g.house.values()) if (h.ms && !h.cart.gone) h.cart.set({ up: Math.round(k.now()) }); }
  /** The driver of the house who is behind this person only because they have waited, or ''. */
  const waited = (g, r) => house(g).find(h => h.usual && g.folk[h.cast.with]?.r === r && r.ms > h.usual && !(h.ms && h.ms <= r.ms))?.driver.who.id ?? '';
  /** Is there anybody left to wait for once all people are through? */
  const rolling = (g, now) => { g.tail ??= now + ROLLS; return now < g.tail && house(g).some(h => !h.driver.parked); };

  // ── what they say ───────────────────────────────────────────────────────
  const near = (g, h) => people(g).some(r => r.here && r.cart && Math.hypot(r.cart.x - h.cart.x, r.cart.y - h.cart.y, r.cart.z - h.cart.z) < TALK.near);
  /** One line at a time in a race, and only where somebody can hear it. */
  function say(g, h, kind, now, soon = false) {
    const lines = h.driver.who.says[kind];
    if (!lines?.length || h.cart.gone || now - (g.talkAt ?? 0) < (soon ? TALK.sorry : TALK.gap) || !near(g, h)) return false;
    const told = h.told ??= {}, i = told[kind] = told[kind] === undefined ? Math.floor(Math.random() * lines.length) : (told[kind] + 1) % lines.length;
    g.talkAt = now;
    h.cart.set({ say: lines[i], sayAt: Math.round(now) });
    return true;
  }
  /** Before GO: one after the other, as long as there is time. Whoever sleeps is heard first. */
  function chat(g, now) {
    if (now > g.goAt - 1200) return;
    const h = house(g).filter(o => !o.told?.grid && o.told?.grid !== 0).sort((a, b) => !!b.driver.who.temper.sleeps - !!a.driver.who.temper.sleeps)[0];
    if (h) say(g, h, 'grid', now);
  }
  function heard(g, h, news, now) {
    if (news === 'bump') say(g, h, 'bump', now, h.driver.who.temper.gives);
    else if (news === 'back') say(g, h, 'back', now);
    else if (news === 'wake') say(g, h, 'go', now, true);
    else if (news === 'wall' && Math.random() < 0.5) say(g, h, 'wall', now);
  }
  /** Somebody got past somebody: h.behind holds the people who are behind this driver. In the first seconds everybody passes everybody, and nobody speaks of it. */
  function passing(g, now) {
    const early = now - g.goAt < SORTS;
    for (const h of g.house.values()) for (const r of g.racers.values()) {
      if (h.ms || r.ms || r.out || !r.here) continue;
      const lead = h.driver.far - metres(g.track, r.run, r.cart), first = lead > 0;
      if (first === h.behind.has(r.id) || !early && Math.abs(lead) < 3) continue;
      if (first) h.behind.add(r.id); else h.behind.delete(r.id);
      if (!early && Math.abs(lead) < 25) say(g, h, first ? 'pass' : 'passed', now);
    }
  }

  return {
    fill, go, drive, arrived, greet, rolling, away, clear, waited,
    /** May a person still take a place here? */
    open: (g, now) => g.phase === 'count' && g.house.size > 0 && now < g.goAt - LAST,
    /** Do they want the road for themselves? Remembered for as long as there is somebody to remember it for. */
    alone: userId => k.store.get(scope(userId), 'alone', false),
    keepAlone(userId, on) { if (on) k.store.set(scope(userId), 'alone', true); else k.store.del(scope(userId), 'alone'); },
    noteLast: (userId, track, ms) => k.store.set(scope(userId), `last:${track.id}`, ms),
    /** Worked out once, before the first race: the good line and the plan take a moment. */
    warm(road, tracks) { for (const t of tracks) if (t.house) planOf(t, road); },
  };
}
