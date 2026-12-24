// The cabinet that is out of order: who has found which part, who has mended it, and the ride on the line it drives. Owner: W16.5.
//
// Kept for every person in the store, scope user:<id>, key `broken`: { parts: [part id], mended: ms or 0, rode: ms or 0 }.
//   parts    found. Everybody finds their own, so a part is there for whoever comes later
//   mended   put together, alone or with friends who stood beside the machine and had what was missing. From then on it always works for this person
//   rode     the last stop was reached: the prize is paid once, ever
// While the machine runs, the state of the room `arcade.broken` { by, until } tells everybody, and everybody may ride.
import { PROP, STATE } from '../../shared/ids.js';
import { gameOf } from '../../shared/games/index.js';
import { MINE, PARTS, PUNCHED, REACH, partOf } from '../../shared/defs/hall.js';
import { AT_THE_END, BEFORE_THE_END, STOPS } from './line.js';
import { WORDS } from './places.js';

const KEY = 'broken';
const AWAKE_MS = 10 * 60000;           // how long it runs for everybody after somebody has used it
const COINS = 40;
const COUNT = ['no', 'one', 'two', 'three'];

export function createBroken(arcade) {
  const { k } = arcade, scope = id => `user:${id}`;

  // ── what a person has ───────────────────────────────────────────────────
  function mine(userId) {
    const v = k.store.get(scope(userId), KEY, null);
    return { parts: (v?.parts ?? []).filter(partOf), mended: v?.mended ?? 0, rode: v?.rode ?? 0 };
  }
  const keep = (userId, v) => k.store.set(scope(userId), KEY, v);
  const told = v => ({ parts: v.parts, mended: v.mended > 0, rode: v.rode > 0 });

  const far = (p, thing) => Math.hypot(p.x - thing.x, p.y - thing.y, p.z - thing.z);
  const lacking = parts => PARTS.filter(p => !parts.has(p.id));

  // ── the parts ───────────────────────────────────────────────────────────
  function take(room, prop, player) {
    const part = partOf(prop.data.part);
    if (!part || !arcade.inHall(room)) k.fail('That belongs to no machine here.');
    if (far(player, prop) > REACH.part) k.fail('You cannot reach it from here. Go closer.');
    const v = mine(player.id);
    if (v.parts.includes(part.id)) k.fail('You have that one already.');
    v.parts.push(part.id);
    keep(player.id, v);
    return { part: part.id, left: PARTS.length - v.parts.length, ...told(v) };
  }

  // ── the machine ─────────────────────────────────────────────────────────
  const awake = room => { const s = room.state.get(STATE.broken); return !!s && s.until > k.now(); };
  function wake(room, name) { room.state.set(STATE.broken, { by: awake(room) ? room.state.get(STATE.broken).by : name, until: k.now() + AWAKE_MS }); }

  /** Somebody opens it. With friends beside them, what all of them carry counts together. */
  function open(room, prop, player) {
    if (!arcade.inHall(room)) k.fail('This machine only runs in The Tuppenny.');
    if (far(player, prop) > REACH.broken) k.fail('Come closer to the machine.');
    const v = mine(player.id);
    if (v.mended) { wake(room, player.name); return { way: 'awake', ...told(v) }; }
    const beside = [...room.players.values()].filter(p => p !== player && far(p, prop) <= REACH.friends).map(p => ({ p, v: mine(p.id) }));
    const all = new Set([...v.parts, ...beside.flatMap(o => o.v.parts)]), missing = lacking(all);
    if (missing.length) {
      return {
        way: 'lacks', ...told(v), awake: awake(room), together: beside.some(o => o.v.parts.some(id => !v.parts.includes(id))),
        slots: PARTS.map(({ id, title }) => ({ id, title, have: all.has(id), words: WORDS[id] })),
      };
    }
    const hands = [{ p: player, v }, ...beside.filter(o => o.v.parts.length && !o.v.mended)], names = hands.map(h => h.p.name);
    k.db.tx(() => { for (const h of hands) keep(h.p.id, { ...h.v, mended: k.now() }); });      // for all of them or for nobody
    wake(room, names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
    for (const h of hands.slice(1)) h.p.send('notice', { text: `${player.name} and you have put it together. It runs.`, kind: 'good' });
    k.bus.emit('arcade:mended', { userIds: hands.map(h => h.p.id) });
    return { way: 'mended', ...told(mine(player.id)), with: names.slice(1) };
  }

  // ── the ride ────────────────────────────────────────────────────────────
  function ask(room, prop, player) {
    if (!awake(room) && !mine(player.id).mended) {
      const n = PARTS.length - mine(player.id).parts.length;
      k.fail(n ? `It is out of order. ${COUNT[n][0].toUpperCase()}${COUNT[n].slice(1)} ${n === 1 ? 'part is' : 'parts are'} missing.` : 'You have all the parts. Open it first.');
    }
    wake(room, player.name);
    return { game: gameOf('tram'), opts: { line: 0, names: STOPS } };
  }

  function ended(room, prop, player, run) {
    const out = { best: false, mine: 0, rank: 0, record: false, tickets: 0, next: null, top: [], counted: false, line: true };
    if (!run.state.done) return { ...out, why: BEFORE_THE_END };
    const v = mine(run.userId), first = !v.rode;
    if (first) keep(run.userId, { ...v, rode: k.now() });
    prize(run.userId);
    return { ...out, why: AT_THE_END, stops: STOPS, first };
  }

  /** Called at every arrival: each of the two is paid once, ever, and what a power cut has swallowed comes with the next ride. */
  function prize(userId) {
    const key = `arcade:line-zero:${userId}`;
    try {
      const economy = k.tryUse('economy');
      if (economy?.reward) economy.reward(userId, { coins: COINS, items: [PUNCHED], once: true }, 'Line 0, to the last stop', key);
      else k.inventory.add(userId, PUNCHED, 1, { key });
    } catch (err) { k.log.error('The ticket of Line 0 could not be given', err); }
    try { k.tryUse('hunt')?.clue(userId, 'line-zero'); } catch (err) { k.log.debug('The Hunt has no trace called line-zero', err.message); }
  }

  k.props.handle(PROP.part, { use: take });
  k.props.handle(PROP.broken, { use: open });
  k.net.on(MINE, { schema: {}, rate: [20, 5] }, ({ user }) => told(mine(user.id)));

  return {
    mine,
    /** Every few seconds: it falls asleep again when nobody has used it for a while. */
    rest(room) {
      const s = room.state.get(STATE.broken);
      if (!s) return;
      const prop = room.props.all(PROP.broken)[0];
      if (prop && arcade.cabinets?.busy(room, prop.id)) { if (s.until - k.now() < AWAKE_MS / 2) wake(room, s.by); } else if (s.until <= k.now()) room.state.del(STATE.broken);
    },
    start() { arcade.cabinets?.special?.(PROP.broken, { ask, ended }); },
  };
}
