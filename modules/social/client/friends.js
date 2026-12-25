// Friends, requests and the people around you: what the server says about them, and what can be done. The two pages are in friends-pages.js. Owner: W10.2.
//
// createFriends(c) returns
//   list()        the friends as the server described them last, each a person with place: { state, world, join, seen }
//   is(userId)    true for a friend
//   ask(userId)   sends a friend request. Returns a promise
//   call(userId, name)   asks a friend or somebody of the party to come here. Returns a promise
//   join(userId)  goes to a friend, somebody of the party or of the Row, and clears the screen. Returns a promise
import { createFriendPages } from './friends-pages.js';
import { notes } from './tones.js';

const QUIET = 10 * 60000;                // ms between two notes about the same friend
const CARD = 45, CALL = 50;              // seconds a card waits; the server keeps the way to a caller open a little longer
const TOASTS = 'social.friendsOnline';
const LOOK = 700, STALE = 600000;        // ms between two looks for a good moment, and after which an arrival is no news any more: longer than a race or a round

/** Two soft tines, like the bell of a small shop. list: [seconds, Hz, volume]. */
const chime = list => notes(list.map(n => [...n, 0.9]), [[1, 1], [2.76, 0.22, 0.28]]);

export function createFriends(c) {
  const { app, kit } = c, { net, ui } = app;
  const watchers = new Set(), cards = new Map(), noted = new Map();
  let friends = new Map(), asks = new Map(), sent = new Map(), share = true, loaded = false;

  app.settings.define(TOASTS, { label: 'Say when somebody comes online', group: 'People', type: 'toggle', default: true, help: 'A short note, at most once in ten minutes for each person.' });
  app.audio.define('social:request', { bus: 'ui', volume: 0.45, seconds: 1.2, make: chime([[0, 587.33, 0.3], [0.13, 880, 0.26]]) });
  app.audio.define('social:friend', { bus: 'ui', volume: 0.55, seconds: 1.5, make: chime([[0, 587.33, 0.26], [0.1, 739.99, 0.26], [0.2, 880, 0.26], [0.34, 1174.66, 0.3]]) });
  app.audio.define('social:called', { bus: 'ui', volume: 0.5, seconds: 1.5, make: chime([[0, 880, 0.28], [0.16, 880, 0.24], [0.36, 1174.66, 0.3]]) });

  const tellPages = () => { for (const fn of [...watchers]) fn(); };
  const byId = people => new Map((people ?? []).map(p => [p.id, p]));
  const nameOf = id => (friends.get(id) ?? asks.get(id) ?? sent.get(id) ?? app.players.get(id))?.name ?? 'That person';

  // ── what the server says ────────────────────────────────────────────────
  function apply(d) {
    const before = { friends, asks, sent };
    friends = byId(d.friends); asks = byId(d.asks); sent = byId(d.sent); share = d.share !== false;
    if (loaded) {
      for (const p of friends.values()) if (!before.friends.has(p.id) && (before.sent.has(p.id) || before.asks.has(p.id))) welcome(p);
      for (const a of asks.values()) if (before.asks.get(a.id)?.at !== a.at) card(a);
    } else if (asks.size) {
      const [first] = asks.values();
      ui.toast(`${asks.size === 1 ? `${first.name} wants to be friends.` : `${asks.size} people want to be friends.`} ${kit.toPeople('answer')}`, { icon: 'heart-handshake', ms: 7000 });
    }
    loaded = true;
    for (const [id, close] of cards) if (!asks.has(id)) { cards.delete(id); close(); }      // answered somewhere else, or taken back
    c.people.badge('friends', asks.size);
    if (friends.size !== before.friends.size || [...friends.keys()].some(id => !before.friends.has(id))) app.bus.emit('social:friends', { ids: [...friends.keys()] });
    tellPages();
  }

  /** Two people have become friends: said once, and seen where the other one stands. */
  function welcome(p) {
    noted.set(p.id, net.now());
    ui.toast(`${p.name} and you are friends now.`, { kind: 'good', icon: 'heart-handshake' });
    app.audio.play('social:friend');
    const there = app.players.get(p.id);
    if (there) app.fx.burst('heal', [there.x, there.y + 1.1, there.z], { color: '#38d6c4' });
  }

  function card(a) {
    if (c.people.isOpen('friends')) { app.audio.play('social:request'); return; }           // it is on the page in front of you
    cards.set(a.id, c.ask({
      id: `friend:${a.id}`, face: kit.face(a, 44), title: `${a.name} wants to be friends`, tone: 'teal', yes: 'Accept', no: 'No thanks', seconds: CARD, sound: 'social:request',
      onYes: () => { cards.delete(a.id); return answer(a.id, true); },
      onNo: () => { cards.delete(a.id); return answer(a.id, false); },
      onGone: () => { cards.delete(a.id); },                                               // it stays on the Friends page
    }));
  }

  function moved({ id, place, person }) {
    const p = friends.get(id);
    if (!p) return;
    const was = p.place.state;
    friends.set(id, { ...p, ...person, place, online: place.state !== 'offline' });
    if (was === 'offline' && place.state !== 'offline') cameOnline(friends.get(id));
    tellPages();
  }
  function cameOnline(p) {
    const now = net.now();
    if (now - (noted.get(p.id) ?? -Infinity) < QUIET) return;
    noted.set(p.id, now);
    if (!app.settings.get(TOASTS)) return;
    ui.toast(p.place.state === 'here' ? `${p.name} has just arrived here.` : p.place.world ? `${p.name} is online, in ${p.place.world.name}.` : `${p.name} is online.`, { icon: 'heart-handshake' });
  }

  // Somebody who is no friend has come to this server, and I am in another world. The line waits until there is a moment for it, and says what is true then.
  let arrivals = [], looking = 0;                      // [{ id, at }]
  net.on('social.arrived', ({ id }) => {
    arrivals = [...arrivals.filter(a => a.id !== id), { id, at: performance.now() }];
    looking ||= setInterval(arrive, LOOK);
    arrive();
  });
  function arrive() {
    arrivals = arrivals.filter(a => performance.now() - a.at < STALE);
    if (!arrivals.length) { clearInterval(looking); looking = 0; return; }
    if (ui.occupied('build')) return;                  // whoever builds for an hour reads it as well, as they do when somebody comes into their world
    const { id } = arrivals.shift(), now = net.now();
    if (!app.settings.get(TOASTS) || friends.has(id) || now - (noted.get(id) ?? -Infinity) < QUIET) return;
    elsewhere().then(({ people }) => {
      const p = people.find(one => one.id === id);     // not in it: gone again, or standing here by now
      if (!p) return;
      noted.set(id, now);
      ui.toast(p.place.world ? `${p.name} has come to ${p.place.world.name}.` : `${p.name} is online.`, { icon: 'users' });
    }, err => app.log.debug('Who has come could not be asked:', err.message));
  }

  const calls = new Map();                             // who asks -> { world, close }
  function called({ from, world, party }) {
    const here = app.store.get('world')?.id === world.id, done = () => { calls.delete(from.id); };
    const close = c.ask({
      id: `call:${from.id}`, face: kit.face(from, 44), title: `${from.name} asks you to come${party ? ' and join the party' : ''}`, text: here ? 'They are in another room of this world.' : `They are in ${world.name}.`,
      tone: 'bulb', yes: 'Go', no: 'Not now', seconds: CALL, sound: 'social:called', onYes: () => { done(); return join(from.id, true); }, onNo: done, onGone: done,
    });
    calls.set(from.id, { world: world.id, close });
  }
  /** They are there, or the party takes them there anyway: nobody is asked twice for the same journey. */
  function answered(world) { for (const [id, one] of calls) if (one.world === world) { calls.delete(id); one.close(); } }
  net.on('social.party.move', d => { if (d.world) answered(d.world.id); });
  app.bus.on('world:enter', ({ world }) => answered(world.id));

  net.on('social.friends', apply);
  net.on('social.presence', moved);
  net.on('social.called', called);
  kit.whenOnline(async () => apply(await net.request('social.friends')));

  // ── what can be done ────────────────────────────────────────────────────
  async function ask(to) {
    const name = nameOf(to), { state } = await net.request('social.friend.ask', { to });
    if (state === 'sent') ui.toast(`${name === 'That person' ? 'Your request is on its way.' : `${name} has your request.`}`, { icon: 'heart-handshake' });
    return state;
  }
  const answer = (from, yes) => net.request('social.friend.answer', { from, yes });
  const cancel = to => net.request('social.friend.cancel', { to });
  async function drop(id) {
    const name = nameOf(id);
    if (!await ui.confirm(`End the friendship with ${name}?\nYou will not see where ${name} is any more. You can ask again whenever you like.`, { yes: 'End it', no: 'Stay friends', danger: true })) return;
    await net.request('social.friend.drop', { id });
    ui.toast(`${name} is no longer on your list.`);
  }
  /** yes: the answer to somebody who has asked me to come. */
  async function join(id, yes = false) {
    await net.request('social.join', { id, yes }, { timeout: 45000 });                          // a sleeping world has to be woken first
    ui.closeAll();
  }
  async function call(id, name = nameOf(id)) {
    await net.request('social.call', { id });
    ui.toast(`${name} has been asked to come here.`, { icon: 'megaphone' });
  }

  ui.playerMenu({ id: 'social.unfriend', icon: 'user-minus', order: 20, group: 'more', label: 'End friendship', when: p => friends.has(p.id), run: p => drop(p.id) });
  ui.playerMenu({
    id: 'social.friend', icon: 'heart-handshake', order: 20, when: p => !friends.has(p.id),
    label: p => (asks.has(p.id) ? 'Accept friend request' : sent.has(p.id) ? 'Take back friend request' : 'Add friend'),
    run: p => (asks.has(p.id) ? answer(p.id, true) : sent.has(p.id) ? cancel(p.id) : ask(p.id)),
  });

  const elsewhere = () => net.request('social.elsewhere');
  createFriendPages(c, {
    friends: () => [...friends.values()], asks: () => [...asks.values()], sent: () => [...sent.values()],
    /** 'friend', 'asks' (they asked me), 'sent' (I asked them) or null. */
    bond: id => (friends.has(id) ? 'friend' : asks.has(id) ? 'asks' : sent.has(id) ? 'sent' : null),
    loaded: () => loaded,
    share: () => share,
    async setShare(on) { share = (await net.request('social.share', { on })).share; },
    find: async name => (await net.request('social.friend.find', { name })).person,
    ask, answer, cancel, drop, join, call, elsewhere,
    /** Runs fn after every change until the returned function is called. */
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
  });

  c.mutes.watch(tellPages);

  return { list: () => [...friends.values()], is: id => friends.has(id), ask, call, join, elsewhere };
}
