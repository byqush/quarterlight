// The first ten minutes: which steps a player has taken. Owner: W18.2.
// A step counts whenever it really happens, in any order, also while the guide is switched off. The server sees all of them for itself
// except walking, and the use of things that ask nothing of the server: those a browser reports, because they are worth nothing. Coins are paid once in a lifetime.
//
// TOUR { state: 'on' | 'skipped' | 'finished', done: [stepId], step: the current one or null,
//        steps: [stepId] all that can be taken here, home: { id, name } of the newest own world or null, paid: the reward has been given,
//        lit, seen, hush, novisit: see shared/ids.js }
//
// The last step often comes with a badge and coins of its own: those of the marquee. So the prize waits for the last sign on the screen, and the badge
// for the tour until it is quiet after that. Nobody has to trust the browser for it: whoever never says so gets both a little later, one after the other.
import { MSG, SCHEMA, TOLD } from '../shared/ids.js';
import { NO_FIRST_VISIT, OWN_DOOR, PRIZE, STEPS, nextStep, offered, stepOf } from '../shared/steps.js';

const HUB = 'overglass';
const DOORS = 60;                  // own worlds a browser is told about
const PATIENCE = 90000;            // ms the prize waits for the word of a browser
const HUSH = 12 * 60000;           // ms after the last cabinet of the Hunt in which nobody is taught anything: its scene, her tape, and ten minutes of quiet
const AFTER = 20000;               // ms from there to the badge, and from the moment somebody comes back who has not got it yet

export function create(k) {
  const tours = new Map(), browsers = new Map();       // of the people who are online: user id -> TOUR as saved, user id -> Set of services
  const waits = new Map();                             // user id -> end of the wait for the browser
  const scope = userId => `user:${userId}`;

  // ── what is saved: { state, done, paid, seen, hush: until when, owed: 'all' | 'badge' } ────────────────────────────────
  /** Somebody new to the tour may have done a part of it before this module arrived. */
  function begin(userId) {
    const worlds = k.worlds.list({ owner: userId }), done = [];
    if (k.users.get(userId)?.avatar) done.push('look');
    if (worlds.length) done.push('world');
    if (worlds.some(w => w.visibility === 'public')) done.push('block', 'coin');
    return { state: 'on', done, paid: false };
  }

  function load(userId) {
    let tour = tours.get(userId);
    if (tour) return tour;
    const saved = k.store.get(scope(userId), 'tour', null);
    tour = saved ? { paid: false, ...saved, done: saved.done.filter(stepOf) } : begin(userId);
    if (!saved) save(userId, tour);
    if (k.users.isOnline(userId)) tours.set(userId, tour);
    return tour;
  }

  const save = (userId, tour) => k.store.set(scope(userId), 'tour', tour);

  // ── what can be done here ───────────────────────────────────────────────
  /** Steps this server offers, whatever the browser says about itself. */
  const onServer = () => {
    const running = new Set(k.modules.list().filter(m => m.on && m.client).map(m => m.id));      // a browser service carries the name of its module
    return offered((name, side) => (side === 'server' ? !!k.tryUse(name) : running.has(name)));
  };
  function forBrowser(userId) {
    const has = browsers.get(userId);
    return onServer().filter(s => !has || Object.keys(s.needs?.client ?? {}).every(name => has.has(name)));
  }
  const allDone = (steps, tour) => steps.every(s => tour.done.includes(s.id));

  /** Doors nobody is led to: by their address and by their id, because a door may carry either. */
  const notThere = () => [HUB, ...NO_FIRST_VISIT].flatMap(slug => { const w = k.worlds.bySlug(slug); return w ? [slug, w.id] : slug === HUB ? [slug] : []; });

  function view(userId, tour) {
    const steps = forBrowser(userId), worlds = k.worlds.list({ owner: userId, sort: 'new', limit: DOORS }), [home] = worlds;
    const here = k.rooms.ofUser(userId)?.world, where = here && here.ownerId === userId ? 'home' : '';
    return {
      state: tour.state, done: STEPS.filter(s => tour.done.includes(s.id)).map(s => s.id), step: tour.state === 'on' ? nextStep(steps, tour.done, where)?.id ?? null : null,
      steps: steps.map(s => s.id), home: home ? { id: home.id, name: home.name } : null, paid: tour.paid || (tour.owed === 'all' && allDone(onServer(), tour)),
      seen: !!tour.seen, hush: Math.max(0, (tour.hush ?? 0) - k.now()), lit: worlds.filter(w => w.visibility === 'public').map(w => w.id), novisit: [...notThere(), ...worlds.map(w => w.id)],
    };
  }

  // ── coins ───────────────────────────────────────────────────────────────
  /** Pays once, ever: the note in the store holds even when the economy comes or goes between two starts of the server. */
  function give(userId, what, coins, reason) {
    try {
      return k.db.tx(() => {
        if (!k.store.claim(scope(userId), `paid.${what}`, k.now())) return true;
        const key = `shell:${what}:${userId}`, economy = k.tryUse('economy');
        if (economy?.reward) economy.reward(userId, { coins, once: true }, reason, key); else k.wallet.grant(userId, coins, reason, key);
        return true;
      });
    } catch (err) { k.log.error(`The coins for "${what}" could not be paid, they will be tried again:`, err); return false; }
  }

  /** Everything that follows from the steps done so far. */
  function settle(userId, tour) {
    const all = onServer();
    if (tour.done.includes('world') && !tour.done.includes('coin') && all.some(s => s.id === 'coin') && k.wallet.balance(userId) === 0) give(userId, 'marquee', 1, 'A coin for your marquee');
    const ends = tour.state === 'on' && allDone(forBrowser(userId), tour);
    if (ends) { tour.state = 'finished'; tour.owed = 'all'; wait(userId, PATIENCE); }
    // A browser that hides steps may end its tour early, but the prize waits for everything this server offers.
    if (!tour.owed) prize(userId, tour);
  }

  function prize(userId, tour) { if (tour.state === 'finished' && !tour.paid && allDone(onServer(), tour)) tour.paid = give(userId, 'tour', PRIZE, 'You know your way around'); }

  function wait(userId, ms) {
    waits.get(userId)?.();
    waits.set(userId, k.after(ms, () => { const both = load(userId).owed === 'all'; hand(userId, !both); if (both) wait(userId, AFTER); }));
  }
  /** Gives what is still owed for the whole tour: the prize, and with `rest` the badge too. A second time it does nothing. */
  function hand(userId, rest) {
    const tour = load(userId);
    if (rest) { waits.get(userId)?.(); waits.delete(userId); }
    if (!tour.owed || (tour.owed === 'badge' && !rest)) return;
    prize(userId, tour);
    tour.owed = 'badge';
    if (rest) { delete tour.owed; k.bus.emit('shell:toured', { userId }); }
    save(userId, tour);
  }

  /** Settles, saves and tells the player. */
  function changed(userId, tour) {
    settle(userId, tour);
    save(userId, tour);
    const now = view(userId, tour);
    k.net.toUser(userId, MSG.first, now);
    return now;
  }

  function reach(userId, step) {
    const tour = load(userId);
    if (tour.done.includes(step)) return;
    tour.done = [...tour.done, step];
    changed(userId, tour);
  }

  /** Something worth remembering that is no step. */
  function note(userId, what) {
    const tour = load(userId);
    if (tour[what]) return;
    tour[what] = true;
    changed(userId, tour);
  }

  // ── what really happens ─────────────────────────────────────────────────
  const isDoor = type => { const tags = k.reg.props.get(type)?.tags; return !!tags && (tags.includes('portal') || tags.includes('door')); };
  const worldOf = ref => (typeof ref === 'string' ? k.worlds.get(ref) : ref);
  const own = (ref, userId) => !!userId && worldOf(ref)?.ownerId === userId;
  function places(cells) {
    for (let i = 3; i < cells.length; i += 4) if (cells[i] !== 0) return true;
    return false;
  }

  // A browser with the guide in it tells by itself what was used, because it knows what its sentence asked for: while the telephone rings beside somebody, only that counts.
  k.bus.on('prop:use', ({ prop, player }) => { if (!isDoor(prop.type) && !browsers.has(player.id)) reach(player.id, 'use'); });
  k.bus.on('user:update', ({ user, patch }) => { if (patch.avatar) reach(user.id, 'look'); });
  k.bus.on('room:join', ({ room, player }) => { if (room.world.slug !== HUB && !own(room.world, player.id)) reach(player.id, 'door'); });        // one's own world is no visit
  k.bus.on('world:create', ({ world }) => { if (world.ownerId) reach(world.ownerId, 'world'); });
  k.bus.on('edit', ({ room, userId, cells }) => { if (own(room.world, userId) && !load(userId).done.includes('block') && places(cells)) reach(userId, 'block'); });
  for (const event of ['worlds:ignite', 'worlds:publish']) k.bus.on(event, ({ world, userId }) => { if (own(world, userId)) reach(userId, 'coin'); });
  k.bus.on('hunt:finale', ({ userId }) => { const tour = load(userId); tour.hush = k.now() + HUSH; changed(userId, tour); });
  // The kernel's own word for the same thing, for when a world is opened without the ceremony.
  k.bus.on('world:update', ({ world, patch }) => { if (patch.visibility === 'public' && world.ownerId) reach(world.ownerId, 'coin'); });
  // Read as soon as somebody comes, so that what begin() finds is really older than the first event.
  k.bus.on('user:online', ({ user }) => { if (load(user.id).owed) wait(user.id, AFTER); });
  k.bus.on('user:offline', ({ user }) => {
    hand(user.id, false);                               // the coins are there at once; the badge comes when somebody sees it
    waits.get(user.id)?.();
    waits.delete(user.id); tours.delete(user.id); browsers.delete(user.id);
  });

  // ── what a browser may ask ──────────────────────────────────────────────
  k.net.on(MSG.first, { schema: SCHEMA.first, role: 'guest', rate: [10, 10] }, (ctx, { has }) => {
    const { id } = ctx.user, tour = load(id), before = JSON.stringify(tour);
    if (has) browsers.set(id, new Set(has));
    settle(id, tour);
    if (JSON.stringify(tour) !== before) save(id, tour);
    return view(id, tour);
  });
  k.net.on(MSG.tour, { schema: SCHEMA.tour, role: 'guest', rate: [10, 10] }, (ctx, { on }) => {
    const { id } = ctx.user, tour = load(id);
    if (tour.state === 'finished') return view(id, tour);
    tour.state = on ? 'on' : 'skipped';
    return changed(id, tour);
  });
  k.net.on(MSG.did, { schema: SCHEMA.did, role: 'guest', rate: [10, 10] }, (ctx, { step }) => {
    if (step === OWN_DOOR.id) note(ctx.user.id, 'seen');
    else if (step === TOLD.sign || step === TOLD.rest) hand(ctx.user.id, step === TOLD.rest);
    else if (stepOf(step)?.by === 'client') reach(ctx.user.id, step);
    else k.fail('That step is counted when it really happens.');
    return view(ctx.user.id, load(ctx.user.id));
  });
}
