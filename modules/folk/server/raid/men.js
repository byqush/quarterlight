// The Collectors of one raid: walking out, hanging, looking about, bolting, and going home without a bag. Owner: W19.5.
// Nobody sends positions: a man is a LEG in the state of the room (shared/walk.js), and the server judges with the same pose every browser draws.
import { hash } from '../../../../shared/rng.js';
import { MSG, STATE } from '../../shared/ids.js';
import { HURRY, lasts, poseAt, stand, yawTo } from '../../shared/walk.js';
import { REACH, TIME, manAt, sees } from '../../shared/raid.js';

const NUMBERS = [14, 17, 23, 27, 31, 34, 38, 41, 46, 49, 52, 58, 63, 67, 71, 74, 79, 85, 88, 92, 96];
const LONGEST = 18;                           // seconds a way may take: whoever has far to go walks faster
const FASTEST = 4.6;                          // m/s
const APART = 1100;                           // ms between two who leave the office
const TURN = 0.3;                             // radians: smaller corrections are not worth a message
const BLINK = 400;                            // ms after a turn in which his old view counts, too: the player saw that one when pressing
const HEARD = 26;                             // metres

const LINES = {
  hung: ['Kindly note the meter.', 'This door is now in order.', 'Play on, for a small charge.', 'A tidy door is a paying door.'],
  pulled: ['That is company property.', 'I shall have to fill in a form.', 'This will be missing in the books.', 'I was told this could not happen.'],
  over: ['Office hours are over.', 'We close now. The meters stay.'],
  stamp: ['Your card, please. Thank you.', 'Noted. Stamped. Good evening.', 'One moment. There. In triplicate.'],
  why: ['Somebody has lit a sign here. There is a charge for that.', 'A new light. That has to go on the list.'],
  bolts: ['Please leave the bolts alone. Both of them.', 'The sign is off. Everything is in order now.'],
  first: ['Kindly note the meter.'], bolt: ['That is company property.'], form: ['I shall have to fill in a form.'],
};

const round = v => Math.round(v * 100) / 100;

/**
 * on.hung(man): his hood is up. on.tighten(man): he has worked on the meter for a while. on.next(man): the door he should go to now, or null to stay.
 * For a first visit (raid/first.js): on.aside(door) is where he steps when the hood hangs; there he only looks on, and he carries no bag. on.extra goes into his state.
 * On the great evening (great/evening.js) the meters hang already, so there is no on.hung. on.eyes(man): somebody of the city who talks to him, { id, x, z }, or null.
 */
export function createMen(folk, room, on) {
  const { k } = folk, men = new Map(), pose = {};
  let office = null, over = false;

  const now = () => room.now;
  const where = (man, out = {}) => poseAt(man.leg, now(), out);
  function show(man, leg) {
    man.leg = leg;
    room.state.set(STATE.collector(man.no), { ...leg, bag: man.bag, busy: man.doing === 'hang' || man.doing === 'busy', ...on.extra });
  }
  /** Numbers nobody in this city wears right now: more than one party may be out. */
  const unused = () => NUMBERS.filter(no => !room.state.get(STATE.collector(no)));
  const made = (no, door, t0, said) => ({ no, door, bag: !on.aside, doing: 'walk', next: 'hang', until: 0, look: null, talked: false, order: 0, before: 0, turned: 0, shown: '', said, t0, leg: null });
  function say(man, kind) {
    const list = LINES[kind], at = where(man, pose);
    room.send(MSG.bubble, { id: `collector-${man.no}`, text: list[hash(man.no, kind, man.said++) % list.length], ms: 3600 }, { near: [at.x, at.y, at.z, HEARD] });
  }

  // ── on his feet ─────────────────────────────────────────────────────────
  /** Sends him on a way. It may take a moment to be found; until then he stays where he is. then: what he does on arrival. */
  function go(man, to, doing, delay = 0) {
    const at = where(man), from = [round(at.x), round(at.y), round(at.z)], order = ++man.order;
    man.doing = 'think'; man.look = null; man.goal = to; man.next = doing;
    Promise.resolve(folk.street?.route(room, from, to)).catch(() => null).then(way => {
      if (man.order !== order || !men.has(man.no)) return;
      const points = (way?.length > 1 ? way : [from, to]).map(p => p.map(round)), leg = folk.street?.leg(room, points, { v: HURRY });
      if (!leg) return;
      leg.v = round(Math.min(FASTEST, Math.max(HURRY, lasts(leg) / 1000 * HURRY / LONGEST)));
      leg.t0 = Math.max(leg.t0, man.t0 ?? 0) + delay;
      man.doing = 'walk';
      show(man, leg);
    });
  }
  function turn(man, yaw) {
    const at = where(man, pose), away = Math.abs(Math.atan2(Math.sin(yaw - at.yaw), Math.cos(yaw - at.yaw)));
    if (away < TURN && man.shown === man.doing) return;
    man.before = at.yaw; man.turned = now(); man.shown = man.doing;
    show(man, stand(round(at.x), round(at.y), round(at.z), round(yaw)));
  }
  function start(man, doing, ms) {
    man.doing = doing; man.until = now() + ms; man.shown = '';
    if (doing !== 'guard') { man.look = null; man.talked = false; turn(man, man.door.yaw); } else turn(man, man.door.yaw + Math.PI);
  }

  // ── whom he looks at ────────────────────────────────────────────────────
  const inView = (man, p, r = REACH.look) => {
    const at = where(man, pose);
    return Math.hypot(p.x - at.x, p.z - at.z) < r && Math.abs(p.y - at.y) < 3 && sees(at.yaw, at.x, at.z, p.x, p.z);
  };
  /** While he stands guard: whoever holds his look keeps it for as long as they stay before him; otherwise the nearest one he can see. */
  function watch(man) {
    const friend = on.eyes?.(man);
    if (friend) { const at = where(man, pose); man.look = null; man.until = now() + 1000; turn(man, yawTo(at.x, at.z, friend.x, friend.z)); return; }       // as long as somebody talks to him he forgets the bolts
    const held = man.look && room.players.get(man.look);
    let best = held && inView(man, held) ? held : null;
    if (!best) {
      let d = Infinity;
      for (const p of room.players.values()) { if (!inView(man, p)) continue; const l = Math.hypot(p.x - pose.x, p.z - pose.z); if (l < d) { d = l; best = p; } }
    }
    man.look = best?.id ?? null;
    if (best) { const at = where(man, pose); turn(man, yawTo(at.x, at.z, best.x, best.z)); } else turn(man, man.door.yaw + Math.PI);
  }

  function think(man) {
    if (man.doing === 'think') return;
    if (man.doing === 'walk') {
      if (!where(man, pose).there) return;
      if (man.next === 'gone') { remove(man); return; }
      if (man.next === 'hang') start(man, 'hang', TIME.hang); else start(man, 'guard', TIME.guard);
      return;
    }
    if (man.doing === 'guard') { watch(man); if (on.aside) return; }
    if (now() < man.until) return;
    if (man.doing === 'hang' && on.aside) { on.hung(man); say(man, 'first'); go(man, on.aside(man.door), 'guard', 900); return; }
    if (man.doing === 'hang') { on.hung(man); say(man, 'hung'); start(man, 'guard', TIME.guard); return; }
    if (man.doing === 'busy') on.tighten(man);
    const door = on.next(man);
    if (door && door !== man.door) { man.door = door; go(man, manAt(door), 'guard'); return; }
    if (man.doing === 'busy') start(man, 'guard', TIME.guard); else start(man, 'busy', TIME.busy);
  }

  function remove(man) { men.delete(man.no); room.state.del(STATE.collector(man.no)); }
  function leave(man, delay = 0) { go(man, office, 'gone', delay); }

  return {
    /** doors: where each of them goes, { x, y, z, yaw, ... }. from: the mark in the office. at: server time at which the first one leaves. */
    send(doors, from, at, seed) {
      const free = unused();
      office = [from.x, from.y, from.z];
      over = false;
      doors.forEach((door, i) => {
        const no = free.splice(hash(seed, i) % free.length, 1)[0], side = (i % 2 ? 0.7 : -0.7);
        const man = made(no, door, at, hash(seed, no) % 7);
        man.leg = stand(from.x + Math.cos(from.yaw) * side, from.y, from.z - Math.sin(from.yaw) * side, from.yaw + Math.PI);
        men.set(no, man);
        show(man, man.leg);
        go(man, manAt(door), on.hung ? 'hang' : 'guard', i * APART);
      });
    },
    /** One man who stands beside his door already. Answers his number. */
    post(door, from, seed) {
      const free = unused(), no = free[hash(seed) % free.length], man = made(no, door, 0, 0), [x, y, z] = on.aside(door);
      office = [from.x, from.y, from.z];
      man.leg = stand(round(x), round(y), round(z), round(door.yaw + Math.PI));
      men.set(no, man);
      start(man, 'guard', 0);
      return no;
    },
    /** All of them say this, one of LINES. */
    speak(kind) { for (const man of men.values()) say(man, kind); },
    tick() { if (men.size) for (const man of men.values()) think(man); },
    get: no => men.get(no) ?? null,
    where,
    /** Is he far enough along to be robbed? He walks with a hand on the cord. */
    still: man => !['walk', 'think'].includes(man.doing),
    working: man => man.doing === 'hang' || man.doing === 'busy',
    /** Does he see this place? For a moment after he turned his old view counts as well, in favour of the player. */
    sees(man, x, z) {
      const at = where(man, pose);
      return sees(at.yaw, at.x, at.z, x, z) && (now() - man.turned > BLINK || sees(man.before, at.x, at.z, x, z));
    },
    /** He turns to somebody who speaks to him, stamps a card, and stays with them a moment longer. */
    stamp(man, player) {
      if (man.doing === 'guard') {
        man.look = player.id;
        if (!man.talked) { man.talked = true; man.until = Math.max(man.until, now() + 4500); }
      }
      say(man, 'stamp');
    },
    /** Somebody asks him something. He says a line of this kind, and looks at them if he only stands there. */
    answer(man, player, kind) { if (man.doing === 'guard') man.look = player.id; say(man, kind); },
    /** The bag is open: he goes home. */
    pull(man) { man.bag = false; say(man, 'pulled'); leave(man, 900); },
    /** All of them go home, with their bags. */
    home(kind = 'over') { if (over) return; over = true; let i = 0; for (const man of men.values()) if (man.next !== 'gone') { say(man, kind); leave(man, 600 + i++ * 500); } },
    /** These go home, the others stay. */
    part(test, kind = 'over') { let i = 0; for (const man of men.values()) if (man.next !== 'gone' && test(man)) { if (!i) say(man, kind); leave(man, 400 + i++ * 500); } },
    /** The first one who looks at this player from near by, or null. */
    watching(player) { for (const man of men.values()) if (man.bag && man.doing === 'guard' && inView(man, player, 4)) return man; return null; },
    all: () => men.values(),
    count: () => men.size,
    bags() { let n = 0; for (const man of men.values()) if (man.bag) n++; return n; },
    clear() { for (const man of [...men.values()]) remove(man); },
  };
}
