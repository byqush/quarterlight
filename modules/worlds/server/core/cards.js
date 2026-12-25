// A card is what a browser may know about a world without being in it. Lists, pages, doors and the sky of the atlas all use the same one.
import { DEFAULT_ENV } from '../../../../shared/constants.js';
import { houseOf } from '../../shared/house.js';
import { stageOf, STAGE } from '../../shared/stage.js';

const DAY = 86400000;
const SKY = ['time', 'zenith', 'horizon', 'ground', 'sun', 'sunPower', 'ambient', 'fog', 'fogDensity', 'stars', 'clouds', 'weather'];

export function createCards(k, w) {
  const skyOf = env => Object.fromEntries(SKY.map(key => [key, env?.[key] ?? DEFAULT_ENV[key]]));

  function peopleIn(worldId) {
    let n = 0;
    for (const room of k.rooms.byWorld(worldId)) n += room.players.size;
    return n;
  }
  /** Ids of the friends of somebody, whatever shape the social squad gives them. */
  function friendsOf(userId) {
    const list = userId ? k.tryUse('social')?.friends?.(userId) : null;
    return list ? [...list].map(f => (typeof f === 'string' ? f : f?.id)).filter(Boolean) : [];
  }
  /** The same without those who do not want to be found. A friend may keep to themselves where they are, and then no card and no light gives it away. */
  function placesOf(userId) {
    const accounts = k.tryUse('accounts');
    return friendsOf(userId).filter(id => accounts?.allows?.(id, 'where', userId) !== false);
  }
  /** Friends of userId who are in this world right now, as far as userId may know: [user id]. */
  function friendsIn(worldId, userId) {
    const rooms = k.rooms.byWorld(worldId);
    return rooms.some(r => r.players.size) ? placesOf(userId).filter(id => rooms.some(r => r.players.has(id))) : [];
  }

  /**
   * { id, slug, name, blurb, by, ownerId, mine, role, house, system, stage, visibility, tags, glow, lit, visits, likes, liked, people, friends: [name],
   *   created, updated, cover (0 or a number that changes with the picture), sky: {time, zenith, horizon, ...} }
   */
  function card(world, user = null) {
    const id = world.id;
    return {
      id, slug: world.slug, name: world.name, blurb: world.blurb, by: world.ownerName || '', ownerId: world.ownerId, mine: !!user && world.ownerId === user.id,
      role: user ? k.worlds.role(user.id, id) : 'visitor', house: !world.ownerId, system: world.system, stage: !!stageOf(world.template),
      visibility: world.visibility, tags: houseOf(world)?.tags ?? world.tags.filter(t => t !== 'show'), glow: world.glow, lit: !!w.life.lit(id) || !world.ownerId, visits: world.visits,
      likes: w.life.likes(id), liked: w.life.liked(id, user?.id), people: peopleIn(id), friends: friendsIn(id, user?.id).map(f => k.users.get(f)?.name).filter(Boolean),
      created: world.created, updated: world.updated, cover: w.pictures.coverOf(id), sky: skyOf(world.env),
    };
  }

  /**
   * Worlds worth a door in the city: the brightest and best liked open worlds of players first, then the showcase worlds, a different one in front every day.
   * At least a third of the places goes to the house while there are few worlds, so nobody lands on an empty plot.
   */
  function featured(n = 6) {
    const score = world => world.glow + Math.min(1, w.life.fresh(world.id, 14) / 10) * 0.6;
    const players = k.worlds.list({ visibility: 'public', system: false }).filter(x => x.ownerId && w.life.lit(x.id)).map(x => [score(x), x]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    const turn = Math.floor(k.now() / DAY) % STAGE.length, house = [...STAGE.slice(turn), ...STAGE.slice(0, turn)].map(s => k.worlds.bySlug(s.slug)).filter(x => x?.system);
    const mine = players.slice(0, Math.max(n - house.length, Math.ceil(n * 2 / 3)));
    const out = [...mine, ...house].slice(0, n);
    for (const x of players.slice(mine.length)) { if (out.length >= n) break; out.push(x); }
    return out.map(x => card(x));
  }

  return { card, peopleIn, friendsOf, placesOf, friendsIn, featured, skyOf };
}
