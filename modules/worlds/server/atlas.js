// W07.3: the lists and the night sky of the atlas.
// One rule stands above everything else here: a world that is not public is shown to its owner and its builders and to nobody else, not even as a number.
//
// A light of the sky is a small record; whatever is false, empty or zero is left out:
//   { id, name, by, owner, glow, lit, people, friends: [name], mine, builds (one is a builder there), house, hub, slug (only a place named in shared/house.js),
//     closed: 'private' | 'unlisted' (only where one owns or builds) }
import { fits, houseOf, means } from '../shared/house.js';
import { HUB, MOST } from '../shared/messages.js';

const SKY_FRESH = 3000;                                        // ms the common part of the sky is good for
const NAMES = 3;                                               // friends named with a light, the rest is a number on the page
const ASIDE = new Set('a an and any are can do find for get go how i in is lets me my of on play please show some take the there to want we what whats where wheres with'.split(' '));      // "where is the race" looks for the race

export function createAtlas(k, w) {
  let open = null, common = null, commonAt = 0;                // open: every public world. common: their lights, the same for everybody

  // Forgotten at the very moment something changes, so a world that closes its door is gone with the next answer.
  const forget = () => { open = null; common = null; };
  for (const event of ['world:create', 'world:update', 'world:remove', 'server:ready']) k.bus.on(event, forget);

  const isOpen = world => world.visibility === 'public';
  const allOpen = () => (open ??= k.worlds.list({ visibility: 'public' })).filter(isOpen);
  /** Nobody is shown a door that will not open for them. */
  const mayGo = (world, user) => k.worlds.role(user.id, world.id) !== 'banned';
  /** Worlds of others in which this person is a builder. */
  const buildsAt = userId => k.db.all("SELECT world_id FROM world_members WHERE user_id = ? AND role = 'editor'", userId).map(r => k.worlds.get(r.world_id)).filter(x => x?.ownerId && x.ownerId !== userId);
  const tagsOf = world => houseOf(world)?.tags ?? world.tags;

  // ── lists ───────────────────────────────────────────────────────────────
  /** What a tab holds, in the order that is natural for it. */
  function shelf(tab, user) {
    switch (tab) {
      case 'mine': return [...k.worlds.list({ owner: user.id }), ...buildsAt(user.id)];
      case 'liked': return w.life.likedBy(user.id).map(id => k.worlds.get(id)).filter(x => x && isOpen(x) && mayGo(x, user));
      case 'house': return allOpen().filter(x => !x.ownerId && mayGo(x, user));
      case 'new': return allOpen().filter(x => x.ownerId && mayGo(x, user));
      case 'friends': {
        const there = new Map();
        for (const id of w.cards.placesOf(user.id)) { const world = k.rooms.ofUser(id)?.world; if (world) there.set(world.id, (there.get(world.id) ?? 0) + 1); }
        return allOpen().filter(x => there.has(x.id) && mayGo(x, user)).sort((a, b) => there.get(b.id) - there.get(a.id) || b.glow - a.glow);
      }
      default: return allOpen().filter(x => mayGo(x, user));
    }
  }
  const NATURAL = { bright: 'glow', new: 'new', mine: 'new', house: 'glow' };               // friends and liked bring their own order
  const later = (a, b) => b.created - a.created || (a.id < b.id ? -1 : 1);
  const burns = world => !world.ownerId || !!w.life.lit(world.id);
  const ORDER = {
    glow: (a, b) => b.glow - a.glow || burns(b) - burns(a) || b.visits - a.visits || later(a, b),                                      // a dark sign is not brighter than a lit one nobody has visited yet
    new: later,
    likes: (a, b) => w.life.likes(b.id) - w.life.likes(a.id) || later(a, b),
    visits: (a, b) => b.visits - a.visits || later(a, b),
    name: (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true }) || later(a, b),
  };

  /** The words that count in what somebody typed: without the marks around them, and without the small ones as long as another is left. */
  function wordsIn(search) {
    const typed = search.toLowerCase().split(/\s+/).filter(Boolean).map(word => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || word), telling = typed.filter(word => !ASIDE.has(word.replace(/['’]/g, '')));
    return telling.length ? telling : typed;
  }
  /**
   * What comes before everything else when nobody asked for an order, as a number, small first: the places of the house whose word was typed, the best fitting one
   * before the others, then a world that is called exactly this; without a search the five halls on the first shelf, and all places on their own.
   */
  function lead(world, tab, words, whole) {
    const place = houseOf(world);
    if (words.length) {
      const best = place ? Math.min(...words.map(word => fits(place, word)).filter(n => n >= 0)) : Infinity;
      return best < Infinity ? best + place.rank / 100 : world.name.toLowerCase() === whole ? 1000 : Infinity;
    }
    return place && (tab === 'house' || (tab === 'bright' && place.hall)) ? place.rank : Infinity;
  }

  w.on('list', { rate: [40, 10] }, (ctx, { tab, search = '', tag, sort, offset = 0, limit = MOST.page }) => {
    const words = wordsIn(search), wanted = tag?.toLowerCase(), order = ORDER[sort ?? NATURAL[tab]];
    let found = shelf(tab, ctx.user);
    if (wanted) found = found.filter(x => tagsOf(x).includes(wanted));
    if (words.length) {
      found = found.filter(x => {
        const text = `${x.name} ${x.blurb} ${x.ownerName} ${tagsOf(x).join(' ')}`.toLowerCase(), place = houseOf(x);
        return words.every(word => text.includes(word) || (place && means(place, word)));
      });
    }
    if (order) found.sort(order);
    if (!sort) {
      const whole = search.trim().toLowerCase(), first = new Map(found.map(x => [x, lead(x, tab, words, whole)]));
      found.sort((a, b) => (first.get(a) === first.get(b) ? 0 : first.get(a) - first.get(b)));
    }
    if (tab === 'mine' && !sort) found.sort((a, b) => (b.ownerId === ctx.user.id) - (a.ownerId === ctx.user.id));      // one's own come first
    return { cards: found.slice(offset, offset + limit).map(x => w.card(x, ctx.user)), total: found.length };
  });

  // ── the sky ─────────────────────────────────────────────────────────────
  function lightOf(world, people) {
    const light = { id: world.id, name: world.name, glow: Math.round(world.glow * 100) / 100 };
    if (world.ownerId) { light.by = world.ownerName; light.owner = world.ownerId; } else light.house = true;
    if (!world.ownerId || w.life.lit(world.id)) light.lit = true;
    if (people) light.people = people;
    if (world.slug === HUB) light.hub = true;
    else if (houseOf(world)) light.slug = world.slug;
    return light;
  }
  /** People by world, counted once for all lights. */
  function crowd() {
    const n = new Map();
    for (const room of k.rooms.all()) if (room.players.size) n.set(room.world.id, (n.get(room.world.id) ?? 0) + room.players.size);
    return n;
  }
  function commonSky() {
    if (common && k.now() - commonAt < SKY_FRESH) return common;
    const people = crowd();
    // When there are more worlds than room in the sky: the city, then wherever somebody is, then the brightest.
    const rank = x => (x.slug === HUB ? 4 : 0) + (people.has(x.id) ? 2 : 0) + x.glow;
    common = allOpen().sort((a, b) => rank(b) - rank(a) || later(a, b)).map(x => lightOf(x, people.get(x.id)));
    commonAt = k.now();
    return common;
  }

  w.on('sky', { rate: [12, 10] }, ctx => {
    const me = ctx.user.id, sky = commonSky(), people = crowd(), friends = new Map();
    for (const id of w.cards.placesOf(me)) {
      const world = k.rooms.ofUser(id)?.world, name = world && k.users.get(id)?.name;
      if (!name) continue;
      if (friends.has(world.id)) friends.get(world.id).push(name); else friends.set(world.id, [name]);
    }
    const lights = k.worlds.list({ owner: me }).map(x => {
      const light = { ...lightOf(x, people.get(x.id)), mine: true };
      if (!isOpen(x)) light.closed = x.visibility;
      return light;
    });
    const known = new Set();
    for (const x of buildsAt(me)) {
      known.add(x.id);
      lights.push({ ...lightOf(x, people.get(x.id)), builds: true, ...(!isOpen(x) && { closed: x.visibility }) });
    }
    for (const light of sky) {
      if (lights.length >= MOST.lights) break;
      if (light.owner !== me && !known.has(light.id) && mayGo(light, ctx.user)) lights.push(light);
    }
    return { lights: lights.map(l => (friends.has(l.id) ? { ...l, friends: friends.get(l.id).slice(0, NAMES) } : l)), at: k.now() };
  });
}
