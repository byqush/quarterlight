// Favours: who asks whom for what, what counts, what it pays. The server watches the events of all squads; a browser can only accept and give up.
// Written by L19 as a working engine; owner from here on: W19.4.
import { hash } from '../../../shared/rng.js';
import { CITY, MSG, friendWord } from '../shared/ids.js';
import { OPEN_AT_ONCE, PAID_A_DAY, POINTS } from '../shared/favours.js';
import { PEOPLE } from '../shared/people.js';

const CHEAPEST = 5;                      // coins somebody needs before they are sent to the market
const NO_PLANT = /rock$|^folk:/;            // a stone does not grow, and neither does a cat
const LAMPS = /lamp|lantern|neon|marquee|bulb/, SIGNS = new Set(['core:marquee', 'core:neon', 'core:notice-board', 'core:arch']);
const STALL = 'economy:stall', STALL_REACH = 9;                        // metres from a stall
const HOUSE_WORLD = 'worlds:';                                         // templates of the showcase worlds: nobody owns them, and everybody may look around
const idOf = p => (typeof p === 'string' ? p : p?.id ?? p?.userId ?? null);
const idsOf = list => (list instanceof Map ? [...list.keys()] : [...(list ?? [])].map(idOf)).filter(Boolean);
const fresh = day => ({ day, today: 0, open: [], done: {} });          // done: favour id -> the day it was last done

export function create(folk) {
  const { k } = folk, kinds = () => k.reg.kind('quests'), sent = new Set();

  function load(userId) {
    const s = folk.memory(userId, 'favours', fresh(folk.today()));
    if (s.day !== folk.today()) { s.day = folk.today(); s.today = 0; }
    s.open = s.open.filter(o => kinds().has(o.id));                      // a favour of a module that is gone now
    return s;
  }
  const save = (userId, s) => { folk.remember(userId, 'favours', s); push(userId); };       // inside a transaction, too: the list is read again when it is sent

  /** The newest world of a player: { id, name }, or undefined. */
  const worldOf = userId => k.worlds.list({ owner: userId, sort: 'new', limit: 1 })[0];
  /** Whoever has a world is asked for it by its name. */
  function askOf(userId, f) { const own = f.own && worldOf(userId); return own ? f.own.replace('{world}', () => own.name) : f.ask; }
  /** coins: what it would really pay today. later: nothing, because the pay of the day is reached; then it is for friendship, and the card says so. */
  function cardOf(userId, f) {
    const coins = Math.min(f.coins ?? 0, folk.payLeft(userId));
    return { id: f.id, who: f.who, title: f.title, ask: askOf(userId, f), hint: f.hint, goal: f.goal, coins, later: !coins && f.coins > 0, thing: f.thing ?? null };
  }
  /** WHERE: { person }, { mark }, { prop } the nearest of a type, or { home: { id, name } } the newest world of the player. */
  function whereOf(userId, f, o) {
    if (f.carry) return o.to.length ? { person: o.to[0] } : null;
    if (!f.home) return f.where ?? null;
    const home = worldOf(userId);
    return home ? { home: { id: home.id, name: home.name } } : { mark: 'create-door' };
  }
  const openCard = (userId, o) => { const f = kinds().get(o.id); return { ...cardOf(userId, f), n: o.n, to: o.to, where: whereOf(userId, f, o) }; };
  function list(userId, s = load(userId)) {
    return { open: s.open.map(o => openCard(userId, o)), today: s.today, most: PAID_A_DAY, dry: folk.payLeft(userId) <= 0 };
  }
  /** For the panel: how well everybody knows this player, in words, and who has something to ask. */
  const people = userId => PEOPLE.map(p => { const points = folk.talk?.friendship(userId, p.id) ?? 0; return { id: p.id, points: points > 0, word: friendWord(points), asks: Boolean(offer(userId, p.id)) }; });
  /** Many blocks can be placed in one second; the browser hears about it once. */
  function push(userId) {
    if (sent.has(userId)) return;
    sent.add(userId);
    k.after(120, () => { sent.delete(userId); if (k.users.isOnline(userId)) k.net.toUser(userId, MSG.favours, list(userId)); });
  }

  /** Worlds this player could visit: open ones of other people, and those the house built to be looked at. */
  const strange = (userId, w) => (w.system ? w.template.startsWith(HOUSE_WORLD) : w.ownerId !== userId);
  const doors = userId => k.worlds.list({ visibility: 'public', limit: 60 }).filter(w => strange(userId, w));

  /** Can this one be done tonight, by this player, on this server? */
  function able(userId, f, s) {
    if (s.done[f.id] === s.day || s.open.some(o => o.id === f.id)) return false;
    if (f.needs?.some(id => !folk.has(id))) return false;
    if (f.props?.some(type => !k.reg.props.has(type))) return false;
    if (f.able && !f.able(userId)) return false;
    if (f.first && worldOf(userId)) return false;
    if (f.where?.world && !k.worlds.bySlug(f.where.world)) return false;
    if (f.key === 'buy') return k.wallet.balance(userId) >= CHEAPEST;
    if (f.key === 'visit' || f.key === 'signed') return doors(userId).length >= f.goal;
    if (f.key === 'like') { const liked = folk.memory(userId, 'liked', []); return doors(userId).filter(w => !liked.includes(w.id)).length >= f.goal; }      // a second heart for the same world is not told
    return true;
  }
  /** What this person would ask this player today. The same answer all day long, and never one that cannot be done. */
  function offer(userId, personId) {
    const s = load(userId);
    if (s.today >= PAID_A_DAY || s.open.length >= OPEN_AT_ONCE || s.open.some(o => kinds().get(o.id).who === personId)) return null;
    const own = kinds().where(f => f.who === personId);
    if (own.some(f => s.done[f.id] === s.day)) return null;              // one a day from each
    const can = own.filter(f => able(userId, f, s)), never = can.filter(f => !s.done[f.id]), fresh = never.length ? never : can, easy = Object.keys(s.done).length ? [] : fresh.filter(f => !f.hard), pool = easy.length ? easy : fresh;
    return pool.length ? cardOf(userId, pool[hash(userId, personId, s.day) % pool.length]) : null;
  }

  function targets(userId, f) {
    const city = k.worlds.bySlug(CITY), here = p => !city || folk.mark(city, `folk-${p.mark}`);
    const known = PEOPLE.filter(here).map(p => p.id).filter(id => id !== f.who && !f.carry.includes(id)), out = [];
    let at = hash(userId, f.id, folk.today());
    for (const to of f.carry) out.push(to === 'any' ? known.splice(at++ % known.length, 1)[0] : to);
    return out;
  }
  function take(userId, id) {
    const s = load(userId), f = kinds().get(id);
    if (!f) k.fail('Nobody needs that right now. The list of favours shows who has something to ask.');
    if (s.open.some(o => o.id === id)) return list(userId, s);
    if (s.open.length >= OPEN_AT_ONCE) k.fail(`You have promised ${OPEN_AT_ONCE} favours already. Finish one, or give one up in the list of favours.`);
    if (s.done[f.id] === s.day) k.fail('You have done that today. Tomorrow it will be needed again.');
    if (!able(userId, f, s)) k.fail('That cannot be done right now. Somebody else in the city has something to ask, too.');
    s.open.push({ id, n: 0, seen: [], to: f.carry ? targets(userId, f) : [] });
    save(userId, s);
    return list(userId, s);
  }

  /** Given up, or "Not today". Whoever has asked may ask again. */
  function drop(userId, id) {
    const s = load(userId), open = s.open.filter(o => o.id !== id);
    if (open.length !== s.open.length) { s.open = open; save(userId, s); }
    return list(userId, s);
  }

  /**
   * After a success there is always exactly one next thing: a promise that is still open; otherwise somebody else with something to ask, first the friends
   * of whoever asked last, then those who know the player best; otherwise somebody worth getting to know. { kind: 'open' | 'ask' | 'talk', who, ... }
   */
  function next(userId, after = null) {
    const o = load(userId).open.at(-1);
    if (o) return { kind: 'open', ...openCard(userId, o) };
    const pals = PEOPLE.find(p => p.id === after)?.pals ?? [], known = new Map(PEOPLE.map(p => [p.id, folk.talk?.friendship(userId, p.id) ?? 0])), weight = id => known.get(id) + (pals.includes(id) ? 200 : 0);
    for (const { id } of [...PEOPLE].sort((p, q) => weight(q.id) - weight(p.id))) { const card = id === after ? null : offer(userId, id); if (card) return { kind: 'ask', ...card }; }
    return { kind: 'talk', who: PEOPLE.filter(p => p.id !== after).sort((p, q) => known.get(p.id) - known.get(q.id))[0].id };
  }

  /** Saves how far somebody is. What is complete now is noted as done, paid and thanked for in the same step: a power cut takes all of it or nothing. */
  function advance(userId, s, moved) {
    const done = k.db.tx(() => {
      const list = moved.filter(o => o.n >= kinds().get(o.id).goal).map(o => {
        const f = kinds().get(o.id), paid = s.today < PAID_A_DAY;
        s.open.splice(s.open.indexOf(o), 1);
        s.done[f.id] = s.day;
        s.today++;
        const coins = paid ? folk.pay(userId, f.coins ?? 0, `A favour for ${folk.street?.named(f.who)?.name ?? 'the city'}`, `favour:${userId}:${f.id}:${s.day}`) : 0;
        folk.talk?.befriend(userId, f.who, POINTS, 'favour');
        return { f, coins };
      });
      save(userId, s);
      return list;
    });
    for (const { f, coins } of done) {                                   // told when it is safe
      k.net.toUser(userId, MSG.done, { id: f.id, who: f.who, title: f.title, thanks: f.thanks, coins, next: next(userId, f.who) });
      k.bus.emit('folk:quest', { userId, id: f.id });
      f.run?.(userId);
    }
  }

  /** key: what was done. mark: with what, for favours that want different ones each time. */
  function progress(userId, key, n = 1, mark = null) {
    if (!userId || !(n > 0) || !k.users.get(userId)) return;
    const s = load(userId), open = s.open.filter(o => kinds().get(o.id).key === key);
    let changed = false;
    for (const o of open) {
      const f = kinds().get(o.id);
      if (f.each) { if (mark === null || o.seen.includes(mark)) continue; o.seen.push(mark); }
      o.n = Math.min(f.goal, o.n + (f.each ? 1 : n));
      changed = true;
    }
    if (changed) advance(userId, s, open);
  }

  /** The player speaks to somebody. If something was to be brought to them it is handed over now; answers what they say to that, or null. */
  function met(userId, personId) {
    const s = load(userId), brought = s.open.filter(x => x.to.includes(personId));
    if (!brought.length) return null;
    for (const o of brought) { o.to.splice(o.to.indexOf(personId), 1); o.n++; }
    advance(userId, s, brought);
    const f = kinds().get(brought[0].id);
    return folk.talk?.receive?.(personId, f.id) ?? 'For me? Put it there. No, there. Thank you.';
  }

  // ── what counts ─────────────────────────────────────────────────────────
  const { bus } = k, glows = new Map(), grows = new Map();
  const kindOf = num => { if (!glows.has(num)) { const b = k.reg.blocks.all().find(x => x.num === num); glows.set(num, Boolean(b?.light)); grows.set(num, b?.form === 'plant'); } };
  bus.on('edit', ({ userId, cells }) => {
    if (!userId) return;
    let light = 0, plant = 0;
    for (let i = 3; i < cells.length && i < 4000; i += 4) { const num = cells[i] & 1023; if (!num) continue; kindOf(num); if (glows.get(num)) light++; if (grows.get(num)) plant++; }
    progress(userId, 'light', light); progress(userId, 'plant', plant);
  });
  bus.on('prop:place', ({ prop, player }) => {
    const id = player?.id, def = k.reg.props.get(prop.type);
    if (!id || !def) return;
    if (def.light || LAMPS.test(prop.type)) progress(id, 'light');
    if (def.category === 'Nature' && !NO_PLANT.test(prop.type)) progress(id, 'plant');
    if (SIGNS.has(prop.type)) progress(id, 'sign');
    if (prop.type.startsWith('logic:')) progress(id, 'machine');
  });
  bus.on('prop:use', ({ prop, player }) => progress(player?.id, `use:${prop.type}`));
  bus.on('room:join', ({ room, player }) => {
    const { world } = room;
    if (world.system) progress(player.id, `place:${world.slug}`);
    if (strange(player.id, world)) progress(player.id, 'visit', 1, world.id);
    if (!worn.has(player.id)) worn.set(player.id, clothes(k.inventory.equipped(player.id)));      // what somebody arrives in was not put on for a favour
  });
  bus.on('world:create', ({ world }) => progress(world.ownerId, 'world'));
  bus.on('worlds:signed', p => progress(p.userId, 'signed'));
  bus.on('worlds:like', p => {
    const liked = folk.memory(p.userId, 'liked', []);
    if (!liked.includes(p.worldId)) folk.remember(p.userId, 'liked', [...liked, p.worldId].slice(-200));
    progress(p.userId, 'like');
  });
  bus.on('motion:course', p => progress(p.userId, 'course'));
  bus.on('race:finish', p => progress(p.userId, 'race'));
  bus.on('arcade:score', p => progress(p.userId, 'arcade'));
  bus.on('combat:wave', p => { for (const id of idsOf(p.players)) progress(id, 'wave'); });
  function atStall(userId) {
    const player = k.rooms.playerOf(userId);
    return player && folk.isCity(player.room) && player.room.props.all(STALL).some(p => folk.dist(p, player) < STALL_REACH);
  }
  bus.on('economy:buy', ({ userId }) => { if (atStall(userId)) progress(userId, 'buy'); });
  bus.on('economy:sale', p => progress(p.to, 'buy'));
  bus.on('avatars:dye', p => progress(p.userId, 'dye'));
  bus.on('club:drop', p => { for (const id of idsOf(p.room?.players)) progress(id, 'drop'); });
  const worn = new Map();                                               // what somebody wore before: taking off is no dressing up
  const clothes = equipped => new Set(Object.entries(equipped).filter(([slot]) => !['pet', 'held', 'pocket'].includes(slot)).map(([, e]) => e.stack));
  bus.on('item:equip', ({ userId, equipped }) => {
    const now = clothes(equipped), before = worn.get(userId);
    worn.set(userId, now);
    if (before && [...now].some(s => !before.has(s))) progress(userId, 'dress');
  });
  bus.on('user:offline', ({ user }) => { worn.delete(user.id); });

  folk.on('favours', ctx => ({ ...list(ctx.user.id), people: people(ctx.user.id) }));
  folk.on('take', (ctx, { id }) => { const f = kinds().get(id); if (!f || !offer(ctx.user.id, f.who)) k.fail('Nobody asks you for that right now.'); return take(ctx.user.id, id); });
  folk.on('drop', (ctx, { id }) => drop(ctx.user.id, id));
  folk.on('offer', ctx => {
    if (!ctx.room || !folk.isCity(ctx.room)) return { favour: null };
    for (const id of folk.street?.near(ctx.room, ctx.player, 400) ?? []) { const card = offer(ctx.user.id, id); if (card) return { favour: card }; }
    return { favour: null };
  }, { rate: [4, 20] });

  return {
    list, offer, take, drop, progress, met, next,
    /** Another squad brings a favour of its own. It may have able(userId) and run(userId). */
    quest(def) { if (!def?.id || !def.who || !def.key || !(def.goal > 0)) throw new Error('a favour needs id, who, key and goal'); return kinds().add(def); },
  };
}
