// The day of the people in the city: who goes where and when, whom they meet and what they say to each other in passing.
// The plan of a round (seven minutes by the server clock) is drawn once from its number: everybody leaves their place once in it, alone, to visit
// somebody, or to meet a friend half way. A round of the street is evaluated twice a second, and only while somebody is there to see it.
import { PEOPLE, personOf } from '../../shared/people.js';
import { STROLL, bodyYaw, poseAt, stand, walk, yawTo } from '../../shared/walk.js';

export const ROUND = 420000;                  // ms: everybody leaves their place once in it
const EVERY = 500;                            // ms between two evaluations
const REST = 1.6;                             // home again somebody stays this many times as long as they were away, so that they are at their place 60 % of the time
const LONGEST = 200000;                       // ms a whole outing may take
const STAY = [26000, 48000], WAIT = 60000;    // ms at a place alone, and how long one waits for a friend
const LATE = 130000;                          // ms: whoever should have left within this time before the first visitor came leaves now, so that nobody finds a street of statues
const HELD = 12000;                           // ms somebody stays with a player who has said nothing more
const NOTICE = 4;                             // metres
const GREET = { again: 360000, player: 40000, person: 25000 };         // ms: the same two, one player by anybody, one person anybody
const TRAM = [44.4, 57.6];                    // metres from the middle of the Glass: the ring street belongs to the tram, nobody stops there

/** Two lines between two friends. Every pair has two scenes, they take turns. [who begins, what they say, what the other answers] */
export const SCENES = {
  'imani+odile': [
    ['odile', 'Lamp six is back. Clear until the corner.', 'Good. Now you. You have stood long enough. Lean on something.'],
    ['imani', 'Your hands are cold. Put them in your pockets.', 'Cold hands, warm lamps. No change expected.'],
  ],
  'gus+odile': [
    ['gus', 'Six letters over that door, and two are dark.', 'Reported. Light by evening. It is evening.'],
    ['odile', 'Strong glow from your last sign.', 'Four letters. I left one out. Nobody misses it.'],
  ],
  'coco+juno': [
    ['coco', 'Those dungarees again. Never change them. That is an order.', 'Would you say that to a daisy?'],
    ['juno', 'Is that scarf teal, or is it sulking?', 'Teal, cut on the bias. It sulks beautifully.'],
  ],
  'juno+osric': [
    ['osric', 'There are meadows behind the third door. Waist high. I am told.', 'And did anybody bring you one, or only the word for it?'],
    ['juno', 'Where would a flower grow here, all by itself?', 'Between two stones, facing west. I have drawn it. I have not seen it.'],
  ],
  'fitch+osric': [
    ['fitch', 'EXTRA! Map seller draws a new coast! He has not seen it!', 'Nobody there has complained about it. So I am told.'],
    ['osric', 'What is new behind the doors? Slowly. I am drawing.', 'EXTRA! Nothing confirmed! Still checking!'],
  ],
  'lull+tam': [
    ['tam', 'Captain! Big bowl! Sit, before it cools!', 'Aye. Soup ahead. Steady as she goes.'],
    ['lull', 'Canal is quiet. Same as last night. Which was tonight.', 'Then eat! Quiet is hungry work!'],
  ],
  'lull+pell': [
    ['pell', 'Number four has applied for sea duty.', 'Tell her. There is no ship. There is a very good bench.'],
    ['lull', 'One of yours crossed my bow. Flying low.', 'Number two. She is short-sighted and will not be told.'],
  ],
  'ansel+teodor': [
    ['teodor', 'Your left pocket ticks in G.', 'It ticks five times a second. The G is your department.'],
    ['ansel', 'You are forty seconds late.', 'I heard you counting from the corner. It was lovely.'],
  ],
  'ansel+dot': [
    ['dot', 'Time me, dear. From here to that lamp.', 'Nineteen seconds. You have been faster by two.'],
    ['ansel', 'One round lasts ninety seconds. You take eighty.', 'And I spend the other ten being modest.'],
  ],
  'dot+imani': [
    ['imani', 'That knee wants rest. You will give it ten minutes.', 'This knee has beaten better nurses than you, sweetheart.'],
    ['dot', 'Care for a game? I will go easy on you.', 'You will not. And you will drink some water first.'],
  ],
  'fitch+pell': [
    ['fitch', 'EXTRA! Pigeon promoted! What rank?', 'Corporal. Print it small. The others are sensitive.'],
    ['pell', 'Any word of my best girl?', 'Nothing confirmed. I ask at every roof. That part is true.'],
  ],
  'coco+gus': [
    ['gus', 'That coat says too much. Take off one button.', 'That button is the whole argument, darling.'],
    ['coco', 'Paint on the cuffs. A disaster. Leave it exactly there.', 'Two colours. I was trying to stop at one.'],
  ],
  'tam+wren': [
    ['tam', 'Wren! Bowl for you! Put the spanner down!', 'Can\'t. It\'s holding the. Fine. Bowl.'],
    ['wren', 'Your stove. It hums. Want me to?', 'Touch nothing! It hums because it is happy!'],
  ],
  'coco+teodor': [
    ['teodor', 'Your shoes are two notes apart.', 'The left one is a diva. I cut it that way.'],
    ['coco', 'Velvet, this evening. Bold. Nearly right.', 'It is the only cloth that listens.'],
  ],
  'gus+wren': [
    ['wren', 'Hold this. No, the. Thanks.', 'Five words. One would have done. I am holding it.'],
    ['gus', 'Another small machine has followed you here.', 'Didn\'t build it to. It just. I know.'],
  ],
};

/** What somebody says to a player who passes. The last one is for people whose name they know. */
export const GREETINGS = {
  odile: ['Visitor sighted. Brightness rising.', 'Mild dark this evening. Lamps holding.', '{name} in view. Outlook improving.'],
  juno: ['Hello. Would you like to be a marigold today?', 'Was that you, or the lilac?', 'Is that {name}, or a sunflower with somewhere to be?'],
  osric: ['Good evening. Excellent roads ahead of you. I am told.', 'You came all this way on foot? What is it like?', '{name}! Which colour was the sky behind the last door?'],
  lull: ['Evening. Mind the kerb.', 'Fair winds. Or whatever that was.', '{name}. Good to see you. On dry land.'],
  ansel: ['One second early. I noticed.', 'Two steps a second. Keep it.', '{name}. Nine seconds sooner than I guessed.'],
  imani: ['You look thirsty. Drink something.', 'Slow down. The sun is not going anywhere.', '{name}. You have been on your feet too long. Sit.'],
  pell: ['Mind number six. She is on duty.', 'Walk, please. The staff are resting.', '{name}. The pigeons have approved you.'],
  coco: ['Those shoes with that face. Bold. Carry on.', 'Turn round. Yes. Keep the back.', '{name}! Nearly a disaster. I love it.'],
  tam: ['Hungry? You look hungry! Everybody looks hungry!', 'Hot broth! Careful, hot!', '{name}! Sit! The big bowl is yours!'],
  dot: ['Nice walk, dear. My thumbs are faster.', 'Look at those hands. Untrained. Adorable.', '{name}, dear. Come to lose again?'],
  fitch: ['EXTRA! Somebody walks past! Confirmed!', 'EXTRA! Still evening! Checked it myself!', 'EXTRA! {name} seen in the street! By this paper!'],
  teodor: ['You walk in four-four. Good shoes.', 'Quiet. The street is holding a note.', '{name}. I heard you two corners ago.'],
  gus: ['Evening. Seven letters. Enough.', 'Hello. Five letters, no waste.', '{name}. That would fit on a sign.'],
  wren: ['Hi. Careful, that\'s. Never mind.', 'Don\'t step on the. Good.', '{name}! Hold this. Later, then.'],
};

export const pairOf = (a, b) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const hostOf = new Map(PEOPLE.map(p => [`folk-${p.mark}`, p.id]));

/** Dice that fall the same way for the same number. */
function dice(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Everybody has their own hour in the round, so that nobody is out twice in a row; and whoever visits somebody has theirs far away from the hour of the host.
const HOURS = ['odile', 'dot', 'teodor', 'juno', 'gus', 'osric', 'lull', 'imani', 'ansel', 'wren', 'coco', 'fitch', 'tam', 'pell'];

/** The outings of round number n, by their time in it: [{ at, who, to: [marks, best first], with: a friend who comes, too, or null }]. Nobody is in two of them. */
export function plan(n) {
  const roll = dice(n * 7919 + 13), order = PEOPLE.map(p => [roll(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p), busy = new Set(), trips = [];
  for (const p of order) {
    if (busy.has(p.id)) continue;
    busy.add(p.id);
    const turn = (n + p.id.length) % p.haunts.length, to = [...p.haunts.slice(turn), ...p.haunts.slice(0, turn)], pals = n % 2 ? p.pals : p.pals.toReversed();
    const pal = hostOf.has(to[0]) || roll() > 0.8 ? null : pals.find(id => !busy.has(id)) ?? null;
    if (pal) busy.add(pal);
    trips.push({ who: p.id, to, with: pal, at: Math.round((HOURS.indexOf(p.id) + roll() * 0.4) / HOURS.length * ROUND) });
  }
  return trips.sort((a, b) => a.at - b.at);
}

/** What is left of a way, from where somebody is right now. */
function remaining(leg, now) {
  const at = poseAt(leg, now, {});
  let s = Math.max(0, (now - leg.t0) / 1000 * leg.v), i = 1;
  for (; i < leg.p.length - 1; i++) {
    const a = leg.p[i - 1], b = leg.p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (s < d) break;
    s -= d;
  }
  return [[at.x, at.y, at.z], ...leg.p.slice(i)];
}
const long = points => points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1], p[2] - points[i - 1][2]) : 0), 0);
const apart = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };

/** street: { leg(room, id), set(room, id, leg), say(room, id, text, ms, act), route(room, from, to), ground(room) } */
export function createDay(folk, street) {
  const days = new WeakMap(), pose = {};

  /** The people of one room: id -> { id, home, spot, mode: 'home'|'ready'|'out'|'there'|'back', holds, rest, trip, ... }. */
  function dayOf(room) {
    let d = days.get(room);
    if (!d) days.set(room, d = { people: new Map(), talks: [], stop: null, last: 0, scenes: new Map(), met: new Map(), players: new Map() });
    return d;
  }
  const personIn = (room, id) => dayOf(room).people.get(id) ?? null;
  const where = (room, id) => { const leg = street.leg(room, id); return leg ? poseAt(leg, room.now, pose) : null; };

  /** Is this place in the ring street, where the tram comes? */
  function inTheWay(room, x, z) {
    const m = folk.mark(room.world, 'glass');
    if (!m) return false;
    const r = Math.hypot(x - m.x, z - m.z);
    return r > TRAM[0] && r < TRAM[1];
  }

  /** Somebody belongs here: { x, y, z, yaw }, yaw of the body. A place in the way of the tram, or inside something, moves to the nearest good one. */
  function live(room, id, at) {
    let home = at;
    const ground = street.ground(room), m = folk.mark(room.world, 'glass');
    if (folk.isCity(room)) {
      if (inTheWay(room, at.x, at.z)) {
        const r = Math.hypot(at.x - m.x, at.z - m.z), to = r < (TRAM[0] + TRAM[1]) / 2 ? TRAM[0] - 0.6 : TRAM[1] + 0.6;
        home = { ...at, x: m.x + (at.x - m.x) * to / r, z: m.z + (at.z - m.z) * to / r };
      }
      const free = ground.settle([home.x, home.y, home.z]);
      if (free) home = { ...home, x: free[0], y: free[1], z: free[2] };
    }
    const p = { id, home, spot: home, mode: 'home', holds: new Map(), rest: null, halt: false, trip: null, until: 0, left: 0, restUntil: 0, talking: null, turned: false };
    dayOf(room).people.set(id, p);
    street.set(room, id, stand(home.x, home.y, home.z, home.yaw));
    return p;
  }

  // ── going ───────────────────────────────────────────────────────────────
  function go(room, p, points, yaw) {
    p.turned = false;
    if (p.holds.size) { p.rest = { points, yaw }; return; }
    p.rest = null;
    street.set(room, p.id, walk(points, room.now, { yaw }));
  }
  function face(room, p, yaw, busy) {
    const at = where(room, p.id);
    p.turned = busy;
    street.set(room, p.id, { ...stand(at.x, at.y, at.z, yaw), ...(busy && { busy: true }) });
  }

  /** n free places beside each other in front of a mark, looking at it or, when there are two, at each other. Null when there is no room. */
  function spots(room, name, n) {
    const m = folk.mark(room.world, name), ground = street.ground(room);
    if (!m) return null;
    const deep = m.data.d ?? 1, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), host = hostOf.has(name), taken = [...dayOf(room).people.values()].filter(p => p.mode !== 'home').map(p => p.spot);
    const place = (out, side) => {
      const x = m.x + sin * out + cos * side, z = m.z + cos * out - sin * side, y = ground.near(x, z, 0.4, m.y);
      return y === y && !inTheWay(room, x, z) && !taken.some(t => Math.hypot(t.x - x, t.z - z) < 1.1) ? { x, y, z, yaw: m.yaw } : null;
    };
    for (const out of deep > 8 ? [0, 2, -2, 4] : [deep / 2 + 0.9, deep / 2 + 1.7, deep / 2 + 2.6, 0]) for (const side of host ? [0.7, -0.7, 1.4, -1.4] : [0, 1.3, -1.3, 2.6, -2.6, 3.9, -3.9]) {
      if (n === 1) { const a = place(out, side); if (a) return [host ? { ...a, yaw: yawTo(a.x, a.z, m.x, m.z) } : a]; continue; }
      const a = place(out, side - 0.7), b = place(out, side + 0.7);
      if (a && b) return [{ ...a, yaw: yawTo(a.x, a.z, b.x, b.z) }, { ...b, yaw: yawTo(b.x, b.z, a.x, a.z) }];
    }
    return null;
  }

  const free = (p, now) => p && p.mode === 'home' && !p.holds.size && !p.talking && now >= p.restUntil;

  /** Sends one or two people out. The ways are looked for first; whatever is too far or cannot be reached is left out, and the next place is tried. */
  async function start(room, trip) {
    const d = dayOf(room), a = d.people.get(trip.who), pal = trip.with ? d.people.get(trip.with) : null;
    if (!free(a, room.now)) return;
    const b = free(pal, room.now) ? pal : null, both = b ? [a, b] : [a];
    for (const p of both) p.mode = 'ready';
    for (const name of trip.to) {
      const group = b && !hostOf.has(name) ? both : [a], found = spots(room, name, group.length);
      if (!found) continue;
      const ways = [];
      for (const [i, p] of group.entries()) { p.spot = found[i]; ways.push(await street.route(room, [p.home.x, p.home.y, p.home.z], [found[i].x, found[i].y, found[i].z])); }
      if (room.closed) return;
      if (!ways[0] || long(ways[0]) / STROLL * 2000 + STAY[0] > LONGEST) { for (const p of group) p.spot = p.home; continue; }
      const together = group.length === 2 && ways[1] && long(ways[1]) / STROLL * 2000 + STAY[0] <= LONGEST;
      const times = ways.map(w => (w ? long(w) / STROLL * 1000 : 0)), latest = Math.max(times[0], together ? times[1] : 0);
      const host = hostOf.get(name), out = { host: host && SCENES[pairOf(a.id, host)] ? host : null, pal: together ? b : null, a, said: false, until: room.now + latest + WAIT };
      for (const [i, p] of (together ? group : [a]).entries()) {
        const end = ways[i].at(-1);
        p.spot = { ...found[i], x: end[0], y: end[1], z: end[2] };
        p.mode = 'out'; p.trip = out; p.left = room.now; p.until = 0;
        go(room, p, ways[i], p.spot.yaw);
      }
      if (b && !together) { b.mode = 'home'; b.spot = b.home; }
      return;
    }
    for (const p of both) { p.mode = 'home'; p.spot = p.home; }
  }

  async function goHome(room, p) {
    const at = where(room, p.id);
    p.mode = 'back'; p.trip = null; p.until = 0;
    const from = [at.x, at.y, at.z], points = await street.route(room, from, [p.home.x, p.home.y, p.home.z]);
    if (room.closed) return;
    if (points) go(room, p, points, p.home.yaw); else p.until = room.now + 20000;                       // something is in the way for now: ask again in a while
  }

  // ── talking to each other ───────────────────────────────────────────────
  function meet(room, a, b) {
    const d = dayOf(room), key = pairOf(a.id, b.id), scenes = SCENES[key];
    if (!scenes) return false;
    const n = d.scenes.get(key) ?? Math.floor(room.now / ROUND), [first, one, two] = scenes[n % scenes.length], at = { ...where(room, a.id) }, to = { ...where(room, b.id) };
    d.scenes.set(key, n + 1);
    const lead = first === a.id ? a : b, other = lead === a ? b : a, t = { a, b, step: 0, next: room.now + 900, lines: [[lead.id, one], [other.id, two]] };
    a.talking = b.talking = t;
    d.talks.push(t);
    face(room, a, yawTo(at.x, at.z, to.x, to.z), true);
    face(room, b, yawTo(to.x, to.z, at.x, at.z), true);
    return true;
  }
  function talkOn(room, t, now) {
    if (t.a.holds.size || t.b.holds.size) return false;                       // a player comes first
    if (now < t.next) return true;
    const line = t.lines[t.step++];
    if (!line) return false;
    const ms = 2600 + line[1].length * 50;
    street.say(room, line[0], line[1], ms, line[1].endsWith('?') ? 'shrug' : '');
    t.next = now + ms + 500;
    return true;
  }
  function part(room, t, now) {
    for (const p of [t.a, t.b]) {
      p.talking = null;
      if (p.mode === 'there') p.until = now + 1200 + (p === t.a ? 0 : 900);
      else if (p.mode === 'home' && !p.holds.size) face(room, p, p.home.yaw, false);
    }
  }

  /** Somebody stands where they wanted to go. */
  function linger(room, p, now) {
    const { trip } = p, d = dayOf(room);
    if (p.talking) return;
    if (!p.until) {
      const other = trip.pal ? (p === trip.a ? trip.pal : trip.a) : trip.host ? d.people.get(trip.host) : null;
      if (!trip.said && other && !other.holds.size && !other.talking && other.mode === (trip.pal ? 'there' : 'home') && meet(room, p, other)) { trip.said = true; return; }
      if (trip.said || !other || now > trip.until) { p.until = now + STAY[0] + ((p.left >> 4) % 1000) / 1000 * (STAY[1] - STAY[0]); if (other) p.until = now + 6000; }
      return;
    }
    if (now >= p.until) goHome(room, p);
  }

  // ── players ─────────────────────────────────────────────────────────────
  function stop(room, p, player) {
    const at = where(room, p.id), leg = street.leg(room, p.id);
    if (!at.there && at.speed > 0) {
      if (inTheWay(room, at.x, at.z)) { p.halt = true; return; }              // first off the rails, then the conversation
      p.rest = { points: remaining(leg, room.now), yaw: leg.yaw };
    }
    p.halt = false;
    const yaw = yawTo(at.x, at.z, player.x, player.z);
    if (at.there && p.turned && apart(yaw, leg.yaw) < 0.3) return;
    face(room, p, yaw, true);
  }
  function carryOn(room, p) {
    p.halt = false;
    if (p.rest) { const { points, yaw } = p.rest, at = where(room, p.id); points[0] = [at.x, at.y, at.z]; go(room, p, points, yaw); return; }
    if (p.turned && !p.talking) face(room, p, p.mode === 'there' ? p.spot.yaw : p.home.yaw, false);
  }

  function greet(room, d, now) {
    for (const player of room.players.values()) {
      if (now < (d.players.get(player.id) ?? 0)) continue;
      for (const p of d.people.values()) {
        const lines = GREETINGS[p.id];
        if (!lines || p.holds.size || p.talking || now < (p.quiet ?? 0)) continue;
        const at = where(room, p.id);
        if (at.speed > 0 || Math.hypot(at.x - player.x, at.z - player.z) > NOTICE || Math.abs(at.y - player.y) > 2) continue;
        const key = `${player.id}:${p.id}`;
        if (now < (d.met.get(key) ?? 0)) continue;
        const known = (folk.talk?.friendship?.(player.id, p.id) ?? 0) >= 10, text = known ? lines[2] : lines[Math.floor(now / 1000) % 2];
        d.met.set(key, now + GREET.again); d.players.set(player.id, now + GREET.player); p.quiet = now + GREET.person;
        street.say(room, p.id, text.replace('{name}', () => player.name), 3000 + text.length * 40, 'wave');
        break;
      }
    }
    if (d.met.size > 600) for (const [key, until] of d.met) if (until < now) d.met.delete(key);
    if (d.players.size > 120) for (const [key, until] of d.players) if (until < now) d.players.delete(key);
  }

  // ── the round of the street ─────────────────────────────────────────────
  function step(room, now = room.now) {
    const d = dayOf(room);
    if (folk.isCity(room)) {
      const since = now - d.last > EVERY * 10 ? now - LATE : d.last;
      for (let n = Math.floor(since / ROUND); n <= Math.floor(now / ROUND); n++) {
        if (d.round !== n) { d.round = n; d.plan = plan(n); }
        for (const t of d.plan) { const at = n * ROUND + t.at; if (at > since && at <= now) start(room, t).catch(err => folk.k.log.error('Somebody could not set out', err)); }
      }
    }
    d.last = now;
    for (const p of d.people.values()) {
      if (p.holds.size) {
        for (const [id, h] of p.holds) if (now >= h.until || !room.players.has(id)) p.holds.delete(id);
        if (p.holds.size) { if (p.halt) stop(room, p, [...p.holds.values()].at(-1).player); continue; }
        carryOn(room, p);
      }
      if (p.mode === 'home' || p.mode === 'ready') continue;
      const at = where(room, p.id);
      if (!at.there) continue;
      if (p.mode === 'out') p.mode = 'there';
      if (p.mode === 'there') linger(room, p, now);
      else if (p.mode === 'back') {
        if (Math.hypot(at.x - p.home.x, at.z - p.home.z) < 0.3) { p.mode = 'home'; p.spot = p.home; p.restUntil = now + (now - p.left) * REST; }
        else if (p.until && now >= p.until) goHome(room, p);
      }
    }
    for (let i = d.talks.length - 1; i >= 0; i--) if (!talkOn(room, d.talks[i], now)) part(room, d.talks.splice(i, 1)[0], now);
    greet(room, d, now);
  }

  /** From now on until the last player has gone. */
  function wake(room) {
    const d = dayOf(room);
    d.stop ??= room.every(EVERY, () => { if (room.players.size) step(room); else { d.stop(); d.stop = null; } });
  }

  return {
    live, step, wake, inTheWay,
    person: personIn,
    leave(room, id) { days.get(room)?.people.delete(id); },
    hold(room, id, player) {
      const p = personIn(room, id);
      if (!p) return;
      p.holds.delete(player.id);                                             // whoever spoke last is looked at
      p.holds.set(player.id, { until: room.now + HELD, player });
      stop(room, p, player);
    },
    release(room, id, userId) {
      const p = personIn(room, id);
      if (!p?.holds.size) return;
      if (userId === undefined) p.holds.clear(); else p.holds.delete(userId);
      if (p.holds.size) stop(room, p, [...p.holds.values()].at(-1).player); else carryOn(room, p);
    },
    /** Is a street of people running in this room? */
    awake: room => Boolean(days.get(room)?.stop),
  };
}
