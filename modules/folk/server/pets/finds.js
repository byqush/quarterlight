// Lost things. Whoever really walks about with a companion comes past one now and then: the server picks a place one can get to on foot, tells only the owner
// of the companion, and hands the thing over when that person stands there. Nothing a browser says decides anything. Owner: W19.3.
import { Space } from '../../../../shared/physics.js';
import { hash } from '../../../../shared/rng.js';
import { MSG } from '../../shared/ids.js';
import { FINDS_A_DAY, FIND_REACH, LOST, lostOf } from '../../shared/defs/pets.js';

const FIRST = 45, WAY = [130, 230];            // metres walked until the very first find, and between two later ones
const RETRY = 35;                              // metres until the next try when no place was found or a thing was left lying
const NEAREST = 6, FARTHEST = 20;              // metres from the walker to the thing
const STAYS = 180000;                          // ms a thing lies there
const FASTEST = 10;                            // metres in one second that still count as walking
const CELLS = 460, SLICE = 1;                  // places looked at for one find, and ms of work at a time
const CROWDED = 2.6;                           // metres kept to everything else that can be used
const COINS = 6, COINS_BACK = 14, POINTS_BACK = 10;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** What people say when they get it back. */
const THANKS = {
  odile: 'Eleven years without a flicker. Clear skies over the tram stop, all of them. I will hang it up unlit.',
  juno: 'Is that not the one flower in this city that came by itself? Would you call that a dandelion, or a miracle?',
  osric: 'My ticket! Window seat, on the left, where one sees the sea first. So I am told. By the ticket.',
  lull: 'Two long. Aye. I have been listening for that. Funny. It was in my own pocket all the time, once.',
  ansel: 'Short by 0.4 millimetres. She got 3 extra seconds with everybody she loved. Thank you. That took you 1 evening.',
  imani: 'You found it. Good. Stand still, I am not crying, I am checking your posture. The moon was that big. Go and sleep.',
  pell: 'Number one took it off herself, then. So she is not lost. She has resigned. That is quite another matter. Thank you.',
  tam: 'THE SPOON! She came every night for a year! I give her the recipe tomorrow! No! Next year! Sit, eat!',
  dot: 'Best of five. I won that, sweetheart. Then I let her win the sixth. Do not tell anybody I can lose on purpose.',
  fitch: 'EXTRA! Lost page found! Correction: it is still empty. That is the good part.',
  teodor: 'Turn it. Hear that? A very small complaint, in D. I have missed being told I am wrong.',
  gus: 'Four letters, O P E N. My best work. Nobody has read it since the shop closed. You just did.',
};

export function createFinds(folk) {
  const { k } = folk, walkers = new Map();     // user id -> { x, z, room, left, scent, busy }

  const fresh = () => ({ day: folk.today(), today: 0, found: {}, back: {} });
  function load(userId) {
    const s = { ...fresh(), ...folk.memory(userId, 'pets', {}) };
    if (s.day !== folk.today()) { s.day = folk.today(); s.today = 0; }
    return s;
  }
  const save = (userId, s) => folk.remember(userId, 'pets', s);

  /** What could turn up for this player next: first what they never had, never something they are carrying. */
  function choose(userId, s) {
    const free = LOST.filter(l => !k.inventory.count(userId, l.id)), fresh_ = free.filter(l => !s.found[l.id]), pool = fresh_.length ? fresh_ : free;
    return pool.length ? pool[hash(userId, s.day, s.today, Object.keys(s.found).length) % pool.length].id : null;
  }

  // ── a place one can get to ──────────────────────────────────────────────
  /** Walks outwards from the feet, a metre at a time, over ground one can really go over. A few places per slice, so that a tick never waits. */
  function* spread(room, from) {
    const space = new Space(room.voxels, room.colliders), { info } = room.voxels, seen = new Set(['0,0']), found = [], body = { x: 0, y: 0, z: 0, width: 0.6, height: 1.75 };
    let queue = [[0, 0, from.y]], looked = 0;
    while (queue.length && looked < CELLS) {
      const next = [];
      for (const [i, j, y] of queue) for (const [di, dj] of STEPS) {
        const a = i + di, b = j + dj, key = `${a},${b}`;
        if (seen.has(key) || a * a + b * b > FARTHEST * FARTHEST || looked >= CELLS) continue;
        looked++;
        yield null;
        body.x = from.x + a; body.z = from.z + b; body.y = y + 1.05;
        if (!space.fits(body.x, body.y, body.z, 0.6, 0.7)) continue;
        const down = space.drop(body, 2.5), ny = body.y - down;
        if (down >= 2.49 || !space.fits(body.x, ny + 0.02, body.z)) continue;
        if (space.cast(from.x + i, Math.max(y, ny) + 0.55, from.z + j, 0.24, di, 0, dj) < 1) continue;
        const cell = room.voxels.get(Math.floor(body.x), Math.floor(ny + 0.1), Math.floor(body.z)) & 1023, floor = room.voxels.get(Math.floor(body.x), Math.floor(ny - 0.1), Math.floor(body.z)) & 1023;
        if (info.liquid[cell] || info.hurt[cell] || info.hurt[floor]) continue;
        seen.add(key);
        next.push([a, b, ny]);
        if (Math.hypot(a, b) >= NEAREST) found.push({ x: body.x, y: ny, z: body.z });
      }
      queue = next;
    }
    return found;
  }
  /** Calls done(place or null) after a few ticks. */
  function place(room, from, done) {
    const way = spread(room, { x: from.x, y: from.y, z: from.z });
    const work = () => {
      const until = performance.now() + SLICE;
      let r = { done: false };
      try { while (!r.done && performance.now() < until) r = way.next(); } catch (err) { k.log.error('No place could be found for a lost thing', err); done(null); return; }
      if (!r.done) { room.after(60, work); return; }
      const all = r.value, busy = room.props.all().filter(p => k.reg.props.get(p.type)?.use && Math.hypot(p.x - from.x, p.z - from.z) < FARTHEST + 4);
      for (let n = 0; n < 14 && all.length; n++) {
        const at = all.splice(Math.floor(Math.random() * all.length), 1)[0];
        if (!busy.some(p => Math.hypot(p.x - at.x, p.z - at.z) < CROWDED && Math.abs(p.y - at.y) < 4)) { done(at); return; }
      }
      done(null);
    };
    work();
  }

  // ── walking ─────────────────────────────────────────────────────────────
  const between = ([a, b]) => a + Math.random() * (b - a);
  /** The city, and every world somebody has made: things travel. Not the houses with a game of their own. */
  const lair = room => folk.isCity(room) || !room.world.system;

  function tell(userId, w) {
    const s = w.scent;
    if (s) k.net.toUser(userId, MSG.scent, { id: s.id, x: s.x, y: s.y, z: s.z, until: s.until }); else k.net.toUser(userId, MSG.scent, { id: null });
  }
  function gone(userId, w, left = RETRY) { w.scent = null; w.left = left; tell(userId, w); }

  function lay(player, w) {
    const { room, id } = player, s = load(id);
    if (s.today >= FINDS_A_DAY) { w.left = WAY[1]; return; }
    const item = choose(id, s);
    if (!item) { w.left = WAY[1]; return; }
    w.busy = true;
    place(room, player, at => {
      w.busy = false;
      if (!at || player.room !== room || walkers.get(id) !== w || room.players.get(id) !== player) { w.left = RETRY; return; }
      w.scent = { id: k.uid('s'), room: room.key, item, ...at, until: k.now() + STAYS };
      tell(id, w);
    });
  }

  function look() {
    for (const [id, w] of walkers) {
      const player = k.rooms.playerOf(id);
      if (!player) continue;
      const { room } = player, same = w.room === room.key, way = same ? Math.hypot(player.x - w.x, player.z - w.z) : 0;
      w.x = player.x; w.z = player.z; w.room = room.key;
      if (w.scent) { if (k.now() > w.scent.until || w.scent.room !== room.key) gone(id, w); continue; }
      if (w.busy || player.mode !== 'walk' || way < 0.5 || way > FASTEST || !lair(room)) continue;
      w.left -= way;
      if (w.left <= 0) lay(player, w);
    }
  }

  /** Somebody has a companion with them from now on, or no longer. */
  function follow(userId, on) {
    const w = walkers.get(userId);
    if (!on) { if (w?.scent) gone(userId, w); walkers.delete(userId); return; }
    if (!w) walkers.set(userId, { x: 0, z: 0, room: '', left: Object.keys(load(userId).found).length ? between(WAY) : FIRST, scent: null, busy: false });
  }

  folk.on('find', (ctx, { id }) => {
    const me = ctx.user.id, w = walkers.get(me), s = w?.scent;
    if (!s || s.id !== id || k.now() > s.until) k.fail('There is nothing here any more. Walk on, there will be something else.');
    if (s.room !== ctx.room?.key) k.fail('That lies in another place.');
    if (Math.hypot(s.x - ctx.player.x, s.z - ctx.player.z) > FIND_REACH || Math.abs(s.y - ctx.player.y) > FIND_REACH) k.fail('You cannot reach it from here. Go right up to it.');
    const lost = lostOf(s.item);
    const { today, coins } = k.db.tx(() => {
      const own = load(me);
      if (own.today >= FINDS_A_DAY) k.fail('That is enough for one day. Tomorrow something else will be lost.');
      own.today++;
      own.found[s.item] = (own.found[s.item] ?? 0) + 1;
      k.inventory.add(me, s.item, 1, { key: `folk:find:${s.id}` });
      save(me, own);
      return { today: own.today, coins: folk.pay(me, COINS, 'Found something that was lost', `find:${me}:${s.id}`) };
    });
    gone(me, w, between(WAY));
    return { item: s.item, title: lost.title, note: lost.note, owner: lost.owner, coins, left: FINDS_A_DAY - today };
  }, { room: true });

  return {
    follow,
    /** Back in the room after F5 or a broken line: what was lying there still lies there. */
    again(userId) { const w = walkers.get(userId), player = k.rooms.playerOf(userId); if (w?.scent && player?.room.key === w.scent.room && k.now() < w.scent.until) tell(userId, w); },
    forget: userId => walkers.delete(userId),
    /** For tests: the next metres bring a find. */
    soon(userId) { const w = walkers.get(userId); if (w) w.left = 1; },
    scent: userId => walkers.get(userId)?.scent ?? null,
    start() {
      k.every(1000, look);
      // The first machine is a gift, and whoever only talks to Wren has to hear of it.
      const told = new Map();                                              // user -> when: she does not say it twice in one talk
      folk.talk?.topic?.({
        id: 'first-machine', who: 'wren', label: 'Do they follow anybody?', when: userId => !k.store.get(`user:${userId}`, 'pet-gift') && !(k.now() - told.get(userId) < 600000),
        run: ({ userId }) => (told.set(userId, k.now()), { text: 'They pick. I only wind them. One of them has been staring at your. Yes, you. Take it. The first one is a. It costs nothing.', mood: 'glad', note: 'The bench with the small machines stands beside Wren. Go up to it and choose one: it is a gift.' }),
      });
      for (const l of LOST) folk.talk?.topic?.({
        id: `back-${l.id.slice(10)}`, who: l.owner, label: `Is this yours? (${l.title})`,
        when: userId => k.inventory.count(userId, l.id) > 0,
        run({ userId }) {
          const stack = k.inventory.list(userId).find(x => x.item === l.id);
          const given = stack && k.db.tx(() => {
            if (!k.inventory.remove(userId, l.id, 1, { from: stack.id })) return false;
            const s = load(userId);
            s.back[l.id] = s.day;
            save(userId, s);
            folk.talk?.befriend?.(userId, l.owner, POINTS_BACK, 'gift');
            folk.pay(userId, COINS_BACK, `${l.title}, back where it belongs`, `back:${stack.id}`);
            return true;
          });
          if (!given) return 'You had it a moment ago. Look again.';
          return { text: THANKS[l.owner], mood: 'glad' };
        },
      });
    },
  };
}
