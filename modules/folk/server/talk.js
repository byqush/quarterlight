// Conversations: what people say, what they remember, how they become friends. Owner: W19.2.
//   talk/memory.js  friendship and what was said, saved per player        talk/scenes.js  one talk as a row of scenes
//   talk/model.js   a language model of this computer, off by default     lines/          everything they can say
// This file keeps the messages, who is talking to whom right now, and the paper of Fitch.
import { PEOPLE, personOf } from '../shared/people.js';
import { TALK_REACH } from '../shared/ids.js';
import { cut } from './lines/index.js';
import { createMemory } from './talk/memory.js';
import { createModel } from './talk/model.js';
import { createScenes } from './talk/scenes.js';

const HOLD_MS = 2000, LEASH = 2;               // how often somebody is held in place, and metres a player may be pushed away before the talk is over
const SILENCE = 4 * 60000;                     // whoever says nothing for so long is reading something else: the other one walks on

// ── the paper ─────────────────────────────────────────────────────────────
// Fitch prints what the bus of this server has said, nothing else. An entry keeps who and which world, never a finished sentence: names are asked for and
// cleaned when it is read out, and a world that is not public any more is not named.
const EDITION = 12;                            // entries kept, over restarts as well
const FRESH = 15 * 60000, ALARM = 60000;       // how long something is worth shouting, and how long a warning is
const BREATH = 25000, EARSHOT = 22, SHOUT_MS = 6500;
const SAME = 10 * 60000;                       // the same feat of the same person within this time is one piece of news

export function duration(ms) {
  const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60);
  return m ? `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s.toFixed(1)} seconds`;
}
function ago(ms) {
  const m = Math.round(ms / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} minute${m > 1 ? 's' : ''} ago` : m < 2880 ? `${Math.round(m / 60)} hour${m < 90 ? '' : 's'} ago` : `${Math.round(m / 1440)} days ago`;
}

function createPaper(folk) {
  const { k } = folk, heard = new WeakMap();   // room -> { at: last shout, seen: Set of entries }
  const load = () => k.store.get('global', 'news', []);
  const clean = text => { const r = k.tryUse('accounts')?.clean?.(String(text)); return r ? (r.ok ? r.text : null) : String(text); };
  const who = id => { const u = id && k.users.get(id); return u ? clean(u.name) ?? 'SOMEBODY' : null; };

  function add(kind, userId, more = {}) {
    const list = load().filter(e => kind !== 'raid' || e.state !== 'start'), same = list.findIndex(e => e.kind === kind && e.user === userId && e.world === more.world && k.now() - e.at < SAME);
    if (same >= 0) list.splice(same, 1);
    list.unshift({ id: k.uid('news'), kind, user: userId ?? null, at: k.now(), ...more });
    k.store.set('global', 'news', list.slice(0, EDITION));
  }

  /** The headline of an entry, or null when nobody may read it any more. */
  function headline(e) {
    const name = e.user ? who(e.user) : null;
    if (e.user && !name) return null;
    if (e.kind === 'ignite') {
      const world = k.worlds.get(e.world), title = world?.visibility === 'public' ? clean(world.name) : null;
      return title ? `EXTRA! MARQUEE LIT! It says "${title.slice(0, 40)}"! By ${name}! By one coin! As usual!` : null;
    }
    if (e.kind === 'record') return `NEW TOP LINE! ${name}, ${e.score} points on ${k.reg.kind('cabinets').get(e.cabinet)?.title ?? 'a cabinet'}! I counted the zeros! Twice!`;
    if (e.kind === 'course') return `${name} RUNS THE STAIRS IN ${duration(e.ms)}!${e.medal ? ` Medal: ${e.medal}!` : ' Correction: no medal! Still ran!'}`;
    if (e.kind === 'race') return e.count > 1 ? `RACE FINISHED! ${name} comes in ${e.place} of ${e.count}! Time: ${duration(e.ms)}!` : `${name} FINISHES A RACE! Time: ${duration(e.ms)}! Correction: drove alone! Still finished!`;
    if (e.kind === 'quarter') return `QUARTER FOUND! ${name} holds a piece of the Hunt!${e.first ? ' Nobody had that one before!' : ''}`;
    if (e.kind === 'raid') {
      if (e.state === 'start') return 'COLLECTORS IN THE CITY! No correction! Watch your marquees!';
      if (e.state === 'gone') return 'COLLECTORS WENT HOME BY THEMSELVES! Correction: nobody won!';
      const names = e.helpers.map(who).filter(Boolean), rest = names.length - 2;
      return `COLLECTORS BEATEN!${names.length ? ` By ${names.slice(0, 2).join(' and ')}${rest > 0 ? ` and ${rest} more` : ''}!` : ''} All doors lit! I checked!`;
    }
    return null;
  }

  const { bus } = k, guard = fn => p => { try { fn(p); } catch (err) { k.log.error('A piece of news got lost', err); } };
  bus.on('worlds:ignite', guard(({ world, userId }) => { const w = typeof world === 'string' ? k.worlds.get(world) : world; if (w?.visibility === 'public') add('ignite', userId, { world: w.id }); }));
  bus.on('arcade:score', guard(p => { if (p.record) add('record', p.userId, { cabinet: p.cabinet, score: p.score }); }));
  bus.on('motion:course', guard(p => add('course', p.userId, { ms: p.ms, medal: p.medal || '' })));
  bus.on('race:finish', guard(p => add('race', p.userId, { ms: p.ms, place: p.place, count: p.count })));
  bus.on('hunt:quarter', guard(p => add('quarter', p.userId, { first: p.first === true })));
  bus.on('folk:raid', guard(p => add('raid', null, { state: p.state, helpers: [...(p.helpers ?? [])].slice(0, 12) })));

  /** News wait until somebody stands within earshot: whoever comes home from the stairs hears it, too. */
  function shout() {
    let list = null;                           // read once, and only when somebody could hear it
    for (const room of folk.cities()) {
      if (!room.players.size) continue;
      const at = folk.street?.where(room, 'fitch');
      if (!at) continue;
      const h = heard.get(room) ?? { at: 0, seen: new Set() };
      heard.set(room, h);
      if (k.now() - h.at < BREATH) continue;
      let near = false;
      for (const p of room.players.values()) if (folk.dist(p, at) < EARSHOT) { near = true; break; }
      if (!near) continue;
      list ??= load();
      const e = list.find(x => !h.seen.has(x.id) && k.now() - x.at < (x.state === 'start' ? ALARM : FRESH)), text = e && headline(e);
      if (e) h.seen.add(e.id);
      if (!text) continue;
      h.at = k.now();
      folk.street.say(room, 'fitch', cut(text), SHOUT_MS, 'wave');
    }
  }

  return {
    shout,
    /** The newest true thing, for whoever asks. */
    read() {
      for (const e of load()) { if (e.state === 'start') continue; const text = headline(e); if (text) return cut(`${text} That was ${ago(k.now() - e.at)}!`); }
      return 'NOTHING HAPPENED! Correction: nothing I could check! Light a marquee, win a race! I will be standing right here!';
    },
  };
}

export function create(folk) {
  const { k } = folk, topics = new Map(), added = new Map(), talks = new Map();          // talks: user id -> { room, who, last, turn, talked, used, reply, gift }
  const memory = createMemory(folk), model = createModel(folk), news = createPaper(folk);
  const scenes = createScenes(folk, { memory, model, topics, added, news });

  const friendship = (userId, id) => Math.floor(memory.look(userId, id).points);

  function beside(ctx, id) {
    const at = ctx.room && folk.street?.where(ctx.room, id);
    if (!at) k.fail('Nobody of that name is here.');
    if (folk.dist(at, ctx.player) > TALK_REACH) k.fail('Too far away to talk. Go a little closer.');
  }
  function end(userId, who = null) {
    const s = talks.get(userId);
    if (!s || (who && s.who !== who)) return;
    talks.delete(userId);
    folk.street?.release(s.room, s.who, userId);
  }
  function begin(ctx, who) {
    end(ctx.user.id);
    const s = { room: ctx.room, who, last: k.now(), turn: 0, talked: 0, used: new Set(), reply: null, gift: null };
    talks.set(ctx.user.id, s);
    folk.street.hold(ctx.room, who, ctx.player);
    return s;
  }

  folk.on('talk', (ctx, { who }) => { beside(ctx, who); return scenes.hello(ctx, begin(ctx, who), who); }, { room: true });
  folk.on('choose', async (ctx, { who, pick }) => {
    beside(ctx, who);
    const now = talks.get(ctx.user.id), s = now?.who === who && now.room === ctx.room ? now : begin(ctx, who);
    s.last = k.now();
    const answer = await scenes.choose(ctx, s, who, pick);
    if (answer.end) end(ctx.user.id, who);
    return answer;
  }, { room: true });
  folk.on('bye', (ctx, { who }) => { end(ctx.user.id, who); return {}; });

  /** Whoever is spoken to stays, as long as the other one does. */
  function holdAll() {
    for (const [userId, s] of talks) {
      const player = s.room.players.get(userId), at = player && folk.street?.where(s.room, s.who);
      if (!at || folk.dist(at, player) > TALK_REACH + LEASH || k.now() - s.last > SILENCE) end(userId);
      else folk.street.hold(s.room, s.who, player);
    }
  }
  k.bus.on('room:leave', ({ player }) => end(player.id));
  k.bus.on('folk:quest', ({ userId, id }) => {
    const f = k.reg.kind('quests').get(id);
    if (f && k.users.get(userId)) memory.edit(userId, f.who, one => memory.happened(one, { kind: 'favour', id, what: f.title }));
  });

  return {
    start() { k.every(HOLD_MS, () => { holdAll(); news.shout(); }); },
    friendship,
    /** Something happened that brings two people closer. why: 'favour', 'gift', 'talk', 'raid'. All but favours have a limit per day, see talk/memory.js. */
    befriend: (userId, id, points, why = 'other') => memory.edit(userId, id, one => memory.add(one, points, why)),
    receive: scenes.receive,
    /** Somebody of another squad: { id, name, trade, recipe, world, mark or at, lines: [text], talk(ctx) -> text, { text, mood } or null }. Returns an Off. */
    person(def) {
      if (def.recipe && !def.recipe.kind) def = { ...def, recipe: { ...def.recipe, kind: 'human' } };
      const off = folk.street.add(def);
      added.set(def.id, def);
      return () => { off(); added.delete(def.id); };
    },
    /** One more thing somebody can be asked: { id, who, label, when(userId), run({ userId, player }) }. Returns an Off. */
    topic(def) {
      if (!def?.id || !def.who || !def.label || typeof def.run !== 'function') throw new Error('a topic needs id, who, label and run');
      if (!personOf(def.who) && !added.has(def.who)) k.log.warn(`The topic "${def.id}" is for "${def.who}", who is not here yet. Known: ${PEOPLE.map(p => p.id).join(', ')}`);
      topics.set(def.id, def);
      return () => { if (topics.get(def.id) === def) topics.delete(def.id); };
    },
  };
}
