// One conversation as a row of scenes: what is said now, and the two to four things that can be answered. Everything is decided here; a browser only names the
// answer it picked, and every pick is checked again as if it had never been offered. SCENE is described in shared/ids.js; beside it a scene may carry
//   note     a line of the game, not of the person: what was promised, what a gift means. Actions in it are written [[like.this]]
//   aside    true: the text tells what happens, nobody speaks it
//   gifts    things of the player that can be handed over, [{ stack, item, title, qty }]; picked as `give:<stack>`
//   up       the new word of the friendship when it has just grown
import { CLOSE, friendWord } from '../../shared/ids.js';
import { personOf } from '../../shared/people.js';
import { CARRIED, FOND, LINES, PARCEL, PLAIN, TASTE, cut, fill, inside } from '../lines/index.js';

const FRIENDS = 35;
const ROOMY = 3;                                 // answers beside "Goodbye"
const GIFT = { liked: 6, plain: 4 };             // points; memory.js lets one gift a day count
const MOST_GIFTS = 24;
const KEPT = new Set(['artifact', 'pet']);       // numbered things and companions are not for giving away in passing
const OPENERS = ['How is the evening?', 'Tell me something.', 'What is on your mind?'];

export function createScenes(folk, { memory, model, topics, added, news }) {
  const { k } = folk;
  let just = null;                               // the favour whose parcel was handed over in this very call

  const bookOf = id => LINES[id] ?? null;
  const first = id => { const n = folk.street?.named(id)?.name ?? 'Somebody'; return /^(Captain|Old|Big) /.test(n) ? n : n.split(' ')[0]; };
  const say = (text, mood = 'plain', more = {}) => ({ text, mood, ...more });

  // ── what can be answered ────────────────────────────────────────────────
  function openTopics(userId, id) {
    return [...topics.values()].filter(t => {
      if (t.who !== id) return false;
      try { return t.when?.(userId) !== false; } catch (err) { k.log.error(`The topic "${t.id}" broke`, err); return false; }
    });
  }

  /** later: things of second rank move up once the talk is under way, so that one evening shows all of them. */
  function menu(s, userId, id, later) {
    const book = bookOf(id), one = memory.look(userId, id), card = s.used.has('later') ? null : folk.favours?.offer(userId, id), out = [];
    const add = (pick, label, kind = 'say') => out.push({ id: pick, label, kind });
    for (const t of openTopics(userId, id).slice(0, card ? 1 : 2)) add(`topic:${t.id}`, t.label);
    if (card) add(`favour:${card.id}`, 'What do you need?', 'favour');
    if (book) {
      const gift = () => { if (!one.gave) add('gift', 'I have something for you', 'gift'); };
      const talk = () => { if (s.talked < book.talk.length) add('talk', OPENERS[s.turn % OPENERS.length]); };
      const secret = one.points >= CLOSE && memory.unheard(one, 'close', 1) ? ['close', 'You wanted to tell me something'] : one.points >= FRIENDS && memory.unheard(one, 'friend', book.friend.length) ? ['friend', 'Tell me about yourself'] : null;
      if (secret) add(...secret); else talk();
      if (!later) gift();
      if (secret) talk();
      if (id === 'fitch' && !s.used.has('news')) add('news', 'What is in the paper?');
      const side = [];
      if (!s.used.has('pal')) side.push(['pal', 'Who are your friends here?']);
      if (!s.used.has('grey')) side.push(['grey', 'What do the Collectors want?']);
      if (s.turn % 2) side.reverse();
      for (const [pick, label] of side) add(pick, label);
      if (later) gift();
    }
    return out.slice(0, ROOMY);
  }
  const bye = { id: 'bye', label: 'Goodbye', kind: 'bye' };

  /** The promise that is still open between the two, as a line of the game. */
  function promised(userId, id) {
    const card = folk.favours?.list?.(userId)?.open.find(c => c.who === id);
    return card ? `You have promised: ${card.title}. ${card.hint}` : '';
  }

  function scene(s, userId, id, a, options = null, from = 'book') {
    s.turn++;
    const answers = options ?? menu(s, userId, id, s.turn > 1);
    return { who: id, text: a.text, mood: a.mood ?? 'plain', friend: memory.look(userId, id).points, options: [...answers, bye], from, ...(a.note ? { note: a.note } : {}), ...(a.aside ? { aside: true } : {}), ...(a.gifts ? { gifts: a.gifts } : {}), ...(a.up ? { up: a.up } : {}) };
  }

  /** Talk, gifts and favours bring people closer. When that changes what they are to each other, it is said at once. */
  function closer(one, id, points, why, a) {
    const before = friendWord(one.points), now = friendWord(memory.add(one, points, why));
    if (now === before) return a;
    const news = one.points >= CLOSE ? `${first(id)} counts you among the closest now. There is something only you may hear.` : one.points >= FRIENDS ? `${first(id)} is a friend now. Friends are told more: ask.` : `${first(id)} knows your name now.`;
    return { ...a, up: now, note: news };
  }

  // ── how a talk begins ───────────────────────────────────────────────────
  function remembered(book, e, name) {
    const line = e.kind === 'favour' ? book?.recall[e.id] ?? book?.done ?? PLAIN.done : book?.recall[e.kind];
    return line ? say(fill(line, { name, what: e.what }), 'glad') : null;
  }

  function hello(ctx, s, id) {
    const { id: userId, name } = ctx.user, book = bookOf(id), def = added.get(id), raid = folk.raid?.now?.();
    just = null;
    const brought = folk.favours?.met(userId, id) ?? null, parcel = just;          // a delivery ends by speaking to somebody. This writes to the memory, too: before edit
    let own = null;
    if (!brought && typeof def?.talk === 'function') try { own = def.talk(ctx); } catch (err) { k.log.error(`The words of "${id}" broke`, err); }

    const a = memory.edit(userId, id, one => {
      let out = null;
      if (brought) {
        out = say(brought, 'glad');
        memory.happened(one, { kind: 'brought', id: parcel ?? '', what: CARRIED[parcel] ?? PARCEL });
      } else if (own) out = typeof own === 'string' ? say(own) : say(String(own.text ?? ''), own.mood);
      else if (book && !one.talks) out = say(book.first[memory.pick(one, 'first', book.first.length)]);
      else {
        const e = memory.recall(one);
        if (e) out = remembered(book, e, name);
        if (!out && book && raid && ['warn', 'on'].includes(raid.phase) && one.raid !== raid.id) { one.raid = raid.id; out = say(book.grey[memory.pick(one, 'grey', book.grey.length)], 'grave', { note: 'The Collectors are in the city right now.' }); }
        if (!out) {
          const lines = book?.greet ?? (def?.lines?.length ? def.lines : PLAIN.greet);
          out = say(fill(lines[book ? memory.greeting(one) : memory.pick(one, 'greet', Math.min(30, lines.length))], { name }), one.points >= FRIENDS ? 'glad' : 'plain');
        }
      }
      const known = one.talks > 0;
      one.talks++; one.at = k.now();
      const closerNow = closer(one, id, 1, 'talk', out);
      return known || brought ? closerNow : out;
    });
    const note = a.note || (brought ? '' : promised(userId, id));
    return scene(s, userId, id, { ...a, note });
  }

  // ── gifts ───────────────────────────────────────────────────────────────
  /** A gift leaves the world: people of the city have no bag. So nothing goes to them of which there is only one, like Ida's coin. */
  function giveable(stack) {
    const def = stack && k.reg.items.get(stack.item);
    return def && def.tradable !== false && def.rarity !== 'unique' && !def.data?.starter && !stack.equipped && !KEPT.has(def.kind) ? def : null;
  }
  function likes(id, def) {
    const words = [...(personOf(id)?.likes ?? []), ...(FOND[id] ?? [])], name = `${def.id} ${def.title}`.toLowerCase();
    return words.some(w => def.kind === w || name.includes(w));
  }
  function gaveToday(userId, id) { if (memory.look(userId, id).gave) k.fail(`${first(id)} has had a gift from you today. Bring the next one tomorrow.`); }
  /** The thing the player holds, checked anew: it may be sold, worn or gone since the list was drawn. */
  function held(userId, stackId) {
    const stack = k.inventory.get(stackId), def = stack?.userId === userId ? giveable(stack) : null;
    if (!def) k.fail('You cannot give that away any more. Choose something else, or take it off first if you are wearing it.');
    return { stack, def };
  }

  const GIFTS = {
    gift(ctx, s, id, book) {
      gaveToday(ctx.user.id, id);
      s.gift = null;
      const gifts = k.inventory.list(ctx.user.id).filter(giveable).reverse().slice(0, MOST_GIFTS).map(x => ({ stack: x.id, item: x.item, title: k.reg.items.get(x.item).title, qty: x.qty }));
      if (!gifts.length) { s.used.add('gift'); return scene(s, ctx.user.id, id, say(book.gift.none, 'plain', { note: 'You own nothing you could give away yet. The stalls at the market sell small things for a few coins.' })); }
      const knows = memory.look(ctx.user.id, id).points >= FRIENDS;
      return scene(s, ctx.user.id, id, say(book.gift.ask, 'glad', { gifts, note: knows ? `As a friend you know: ${first(id)} likes ${TASTE[id]}.` : 'Choose a thing of yours. You are asked once more before it changes hands.' }), [{ id: 'keep', label: 'Nothing, after all', kind: 'say' }]);
    },
    give(ctx, s, id, book, stackId) {
      gaveToday(ctx.user.id, id);
      const { stack, def } = held(ctx.user.id, stackId);
      s.gift = stack.id;
      return scene(s, ctx.user.id, id, say(`You hold out the ${inside(def.title)}.`, 'plain', { aside: true, note: `${stack.qty > 1 ? 'One of them' : 'It'} will belong to ${first(id)} for good. There is no way to get it back.` }),
        [{ id: `gift-yes:${stack.id}`, label: 'Give it away', kind: 'gift' }, { id: 'gift', label: 'Something else', kind: 'say' }, { id: 'keep', label: 'Keep it', kind: 'say' }]);
    },
    'gift-yes'(ctx, s, id, book, stackId) {
      const userId = ctx.user.id;
      gaveToday(userId, id);
      if (s.gift !== stackId) return GIFTS.give(ctx, s, id, book, stackId);           // never without having been asked, whatever a browser sends
      const { stack, def } = held(userId, stackId), liked = likes(id, def);
      s.gift = null;
      const a = k.db.tx(() => {
        if (!k.inventory.remove(userId, stack.item, 1, { from: stack.id })) k.fail('That is no longer in your bag.');
        return memory.edit(userId, id, one => {
          memory.happened(one, { kind: 'gift', id: def.id, what: inside(def.title) });
          return closer(one, id, liked ? GIFT.liked : GIFT.plain, 'gift', say(liked ? book.gift.liked : book.gift.plain, 'glad'));
        });
      });
      return scene(s, userId, id, a);
    },
    keep: (ctx, s, id) => { s.gift = null; return scene(s, ctx.user.id, id, say('You keep your things. Nobody minds.', 'plain', { aside: true })); },
  };

  // ── the answers ─────────────────────────────────────────────────────────
  const reveal = (pool, least, linesOf) => (ctx, s, id, book) => {
    const text = memory.edit(ctx.user.id, id, one => { if (one.points < least) k.fail(`${first(id)} does not know you well enough for that yet.`); const list = linesOf(book); return list[memory.pick(one, pool, list.length)]; });
    return scene(s, ctx.user.id, id, say(text));
  };
  const PICKS = {
    ...GIFTS,
    async talk(ctx, s, id, book) {
      const { id: userId } = ctx.user;
      s.talked++;
      const own = model.on && personOf(id) ? await model.line(personOf(id), friendWord(memory.look(userId, id).points)) : null;
      if (own) return scene(s, userId, id, memory.edit(userId, id, one => closer(one, id, 1, 'talk', say(own))), [{ id: 'talk', label: 'Go on', kind: 'say' }, ...menu(s, userId, id, true).filter(o => o.id !== 'talk').slice(0, ROOMY - 1)], 'model');
      const i = memory.edit(userId, id, one => memory.pick(one, 'talk', book.talk.length));
      s.reply = i;
      return scene(s, userId, id, say(book.talk[i][0]), [{ id: 'reply', label: book.talk[i][1], kind: 'say' }, ...(s.talked < book.talk.length ? [{ id: 'talk', label: 'Tell me something else.', kind: 'say' }] : [])]);
    },
    reply(ctx, s, id, book) {
      const piece = book.talk[s.reply];
      if (!piece) return PICKS.talk(ctx, s, id, book);                                // the server was away in between
      s.reply = null;
      return scene(s, ctx.user.id, id, memory.edit(ctx.user.id, id, one => closer(one, id, 1, 'talk', say(piece[2], 'glad'))));
    },
    friend: reveal('friend', FRIENDS, book => book.friend),
    close: reveal('close', CLOSE, book => [book.close]),
    pal(ctx, s, id, book) { s.used.add('pal'); const list = Object.values(book.pals); return scene(s, ctx.user.id, id, say(list[memory.edit(ctx.user.id, id, one => memory.pick(one, 'pal', list.length))])); },
    grey(ctx, s, id, book) { s.used.add('grey'); return scene(s, ctx.user.id, id, say(book.grey[memory.edit(ctx.user.id, id, one => memory.pick(one, 'grey', book.grey.length))], 'grave')); },
    news(ctx, s, id) { if (id !== 'fitch') k.fail('Ask Fitch about the paper.'); s.used.add('news'); return scene(s, ctx.user.id, id, say(news.read(), 'glad')); },
  };

  const over = id => k.fail(`${first(id)} does not need that right now. Say goodbye and talk again to see what is new.`);
  /** Something is asked. Nothing is promised before the player says so: a goodbye here leaves no debt. */
  function favour(ctx, s, id, arg) {
    const userId = ctx.user.id, card = folk.favours?.offer(userId, id);
    if (!card || card.id !== arg) over(id);
    return scene(s, userId, id, say(card.ask, 'glad', { note: `${card.title}. ${card.hint}${card.coins ? ` ${card.coins} coins.` : card.later ? ' Pays in friendship today: coins come again after midnight.' : ''}` }), [{ id: `promise:${card.id}`, label: 'I will do it', kind: 'favour' }, { id: 'later', label: 'Not today', kind: 'say' }]);
  }

  /** ctx.room is a room in which this person stands within reach; talk.js has made sure of that. Answers a scene or { end, say }. */
  async function choose(ctx, s, id, pick) {
    const at = pick.indexOf(':'), kind = at < 0 ? pick : pick.slice(0, at), arg = at < 0 ? '' : pick.slice(at + 1), book = bookOf(id), userId = ctx.user.id;
    if (kind === 'bye') return { end: true, say: goodbye(userId, id) };
    if (kind === 'favour') return favour(ctx, s, id, arg);
    if (kind === 'promise') {
      if (folk.favours?.offer(userId, id)?.id !== arg) over(id);
      folk.favours.take(userId, arg);
      return { end: true, say: book?.given ?? PLAIN.bye[0] };
    }
    if (kind === 'later') {                                                              // asked again in the next talk, not in this one
      s.used.add('later');
      return scene(s, userId, id, say('You shake your head. Another day, then.', 'plain', { aside: true }));
    }
    if (kind === 'topic') {
      const t = openTopics(userId, id).find(x => x.id === arg);
      if (!t) k.fail('That is settled by now. Say goodbye and talk again to see what is new.');
      const a = await t.run({ userId, player: ctx.player });
      return scene(s, userId, id, say(cut(String(a?.text ?? a ?? ''), 400), a?.mood, a?.note ? { note: String(a.note) } : {}));
    }
    if (!book || !Object.hasOwn(PICKS, kind)) k.fail('There is nothing to say to that any more. Say goodbye and start the talk again.');
    return PICKS[kind](ctx, s, id, book, arg);
  }

  function goodbye(userId, id) {
    const lines = bookOf(id)?.bye ?? PLAIN.bye;
    return lines[memory.edit(userId, id, one => memory.pick(one, 'bye', lines.length))];
  }

  return {
    hello, choose,
    /** What is said when something is brought. */
    receive(id, favourId) { just = favourId; const take = bookOf(id)?.take; return take?.[favourId] ?? take?.other ?? PLAIN.other; },
  };
}
