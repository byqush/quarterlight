// What fourteen people remember of a player: how close they are, what was said already, what was brought and done. One small saved record per player,
// so it outlives a restart: store of the module, scope `user:<id>`, key `talk`:
//   { people: { <id>: { points, met, talks, at, day, spoke, gave, raid, heard: { <pool>: bits }, events: [{ kind: 'favour'|'gift'|'brought', id, what, at, told }] } } }
import { GREET } from '../lines/index.js';

export const DAILY = { talk: 3, gift: 6, other: 12 };      // points one person can give one player per day. Favours have their own limits, in favours.js
const KEEP = 4, STALE = 30 * 86400000;                     // events kept, and how long one is worth a word
const DAY = 86400000;

export function createMemory(folk) {
  const { k } = folk;
  const load = userId => folk.memory(userId, 'talk', { people: {} });
  const fresh = () => ({ points: 0, met: k.now(), talks: 0 });

  /** The record of one person, complete whatever an older version saved, and with the counters of today. */
  function of(all, id) {
    const one = all.people[id] ??= fresh();
    one.heard ??= {}; one.events ??= []; one.at ??= 0;
    if (one.day !== folk.today()) { one.day = folk.today(); one.spoke = 0; one.gave = false; one.more = 0; }
    return one;
  }
  /** Reads, lets fn change the record of one person, and saves. Answers what fn answers. */
  function edit(userId, id, fn) {
    const all = load(userId), out = fn(of(all, id));
    folk.remember(userId, 'talk', all);
    return out;
  }
  const look = (userId, id) => of(load(userId), id);

  /** Points for a reason, never more than the reason is worth today. Answers the new number of points. */
  function add(one, points, why) {
    let n = Math.max(0, Number(points) || 0);
    if (why === 'talk') { n = Math.min(n, DAILY.talk - one.spoke); one.spoke += n; }
    else if (why === 'gift') { n = one.gave ? 0 : Math.min(n, DAILY.gift); one.gave = true; }
    else if (why !== 'favour') { n = Math.min(n, DAILY.other - one.more); one.more += n; }
    one.points = Math.min(100, one.points + n);
    return one.points;
  }

  /**
   * The number of the next line of a pool: any that was not heard yet, by chance, and none twice before all were heard. allowed: which ones count now.
   * After the last one the pool starts anew, but not with the line that was just said.
   */
  function pick(one, pool, count, allowed = null) {
    const can = [];
    for (let i = 0; i < count; i++) if (!allowed || allowed(i)) can.push(i);
    if (!can.length) return -1;
    let bits = one.heard[pool] ?? 0, open = can.filter(i => !(bits & (1 << i)));
    if (!open.length) {
      const last = one.heard[`${pool}.last`];
      for (const i of can) bits &= ~(1 << i);
      open = can.length > 1 ? can.filter(i => i !== last) : can;
    }
    const i = open[Math.floor(Math.random() * open.length)];
    one.heard[pool] = bits | (1 << i);
    one.heard[`${pool}.last`] = i;
    return i;
  }
  const unheard = (one, pool, count) => { let n = 0; for (let i = 0; i < count; i++) if (!((one.heard[pool] ?? 0) & (1 << i))) n++; return n; };

  /**
   * Greetings are for degrees of friendship; whoever was away for days hears that first.
   * The two for anybody come before those with a name: one of them is about Ida, and nobody should have to become a friend to hear it.
   */
  function greeting(one) {
    const away = one.at ? (k.now() - one.at) / DAY : 0, long = GREET.findIndex(g => g.days > 0);
    if (away >= GREET[long].days && one.points >= GREET[long].from) return long;
    const early = GREET.some((g, i) => !g.from && !((one.heard.greet ?? 0) & (1 << i)));
    return pick(one, 'greet', GREET.length, i => i !== long && (early ? !GREET[i].from : one.points >= GREET[i].from));
  }

  function happened(one, event) {
    one.events = [{ ...event, at: k.now(), told: 0 }, ...one.events.filter(e => e.kind !== event.kind || e.id !== event.id)].slice(0, KEEP);
  }
  /** The newest thing nobody has spoken about yet, or null. It counts as told from now on. */
  function recall(one) {
    const e = one.events.find(x => !x.told && k.now() - x.at < STALE);
    if (e) e.told = 1;
    return e ?? null;
  }

  return { edit, look, add, pick, unheard, greeting, happened, recall };
}
