// Doorways. A door stores only where it leads: a world id, a slug, or 'show:<template id>' for the house copy of a
// starter template, which is built the first time somebody walks through. What a door shows (name, glow, sky) is
// looked up here and pushed to the room, so names are never typed into a door and never go stale.
import { DEFAULT_ENV } from '../../../shared/constants.js';

const SHOW = 'show:';
const REFRESH_MS = 3000;
const SEED = 7;                    // every house copy looks the same on every server: this is the one we chose

const skyOf = env => {
  const e = { ...DEFAULT_ENV, ...env };
  return { zenith: e.zenith, horizon: e.horizon, ground: e.ground, sun: e.sun, stars: e.stars };
};

export function createDoors(k) {
  const building = new Map();      // template id -> promise of the world being generated

  const templateOf = ref => (ref.startsWith(SHOW) ? k.reg.templates.get(ref.slice(SHOW.length)) ?? null : null);
  /** What the wizard does not offer has no house copy either: the worlds of the Hunt and of the city exist once. */
  const single = template => !!template && (!!template.hidden || !!template.system);
  const showTemplate = ref => { const template = templateOf(ref); return single(template) ? null : template; };

  function find(ref) {
    if (!ref) return null;
    if (!ref.startsWith(SHOW)) return k.worlds.get(ref) ?? k.worlds.bySlug(ref);
    const id = single(templateOf(ref)) ? null : k.store.get('global', ref);
    return id ? k.worlds.get(id) : null;
  }

  /** What a door shows of the world behind it; null when there is none. inside: also the light of a private world, for somebody who may go in. */
  function info(ref, inside = false) {
    const world = find(ref);
    if (world) {
      const hidden = world.visibility === 'private', dark = hidden && !inside;      // its glow says how much goes on in there, its sky how it looks
      let people = 0;
      if (!hidden) for (const room of k.rooms.byWorld(world.id)) people += room.players.size;
      return {
        name: hidden ? 'Private world' : world.name, by: hidden ? '' : world.ownerName ?? '',
        glow: dark ? 0 : Math.round((world.glow ?? 0) * 50) / 50, people, sky: skyOf(dark ? null : world.env),
      };
    }
    const template = showTemplate(ref);
    return template ? { name: template.title, by: '', glow: 0, people: 0, sky: skyOf(template.env) } : null;
  }

  async function open(ref) {
    const world = find(ref);
    if (world) return world;
    const template = showTemplate(ref);
    if (!template) return null;
    if (!building.has(template.id)) {
      const job = k.worlds.create({
        name: template.title, template: template.id, ownerId: null, blurb: template.blurb, seed: SEED,
        visibility: 'public', rules: { build: 'none' }, tags: ['show'],
      }).then(made => { k.store.set('global', ref, made.id); return made; })
        .finally(() => building.delete(template.id));
      building.set(template.id, job);
    }
    return building.get(template.id);
  }

  async function use(room, prop, player) {
    const ref = prop.data?.world;
    if (!ref) k.fail('This door leads nowhere yet.');
    const world = await open(ref);
    if (!world) k.fail('The world behind this door is gone.');
    if (!k.worlds.can(player.user, world, 'visit')) k.fail(k.worlds._why?.() || 'That world is private. Its wright can invite you.');
    if (world.id === room.world.id) { player.respawn('door'); return { here: true }; }
    return { world: world.id };
  }

  const refsIn = room => new Set(room.props.all('core:portal').map(p => p.data?.world).filter(Boolean));

  /** Sends what changed since the last look; `sent` remembers the last text per door. */
  function refresh(room, sent) {
    if (!room.players.size) return;
    const doors = {};
    for (const ref of refsIn(room)) {
      const now = info(ref), text = JSON.stringify(now);
      if (sent.get(ref) !== text) { sent.set(ref, text); doors[ref] = now; }
    }
    if (Object.keys(doors).length) room.send('core.doors', { doors });
  }

  function watch(room) {
    const sent = new Map();
    room.every(REFRESH_MS, () => refresh(room, sent));
  }

  function greet(room, player) {
    const doors = {};
    for (const ref of refsIn(room)) doors[ref] = info(ref);
    if (Object.keys(doors).length) player.send('core.doors', { doors });
  }

  return { info, open, use, watch, greet };
}
