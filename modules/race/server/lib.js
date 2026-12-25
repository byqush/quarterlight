// What every part of the server gets, as `race`. index.js adds race.carts, race.garage, race.control, race.mile and race.kit: call them at run time, never while loading,
// and with ?. where the thing can do without them. Owner: L14, frozen.
import { SLUG } from '../shared/ids.js';
import { Road } from '../shared/ribbon.js';
import { houseTracks } from '../shared/defs/tracks.js';
import { builtTracks, isTrackPart, ribbonOf } from '../shared/defs/kit.js';

const EMPTY = { tracks: new Map(), road: null, problems: [] };

export function createTools(k) {
  const listeners = new Map();
  const race = {
    k, carts: {}, garage: {}, control: {}, mile: {}, kit: {},
    inChutes: room => room.world.system && room.world.slug === SLUG,

    /**
     * News between the parts, at once and in order:
     * 'cart:move' { room, player, cart, from: {x,y,z}, to: {x,y,z}, since, now, speed }   a believed movement of a driver, since and now in ms of the server, speed in m/s as the browser says it
     * 'cart:sit'  { room, player, cart }, 'cart:leave' { room, player, cart, why: 'out' | 'gone' | 'other' | 'lost' | 'taken' }
     * 'cart:back' { room, player, cart }   a driver asks to be put back on the road; a listener that has done it returns true
     * 'run:start' { room, player, run }, 'run:fork' { room, player, run, branch }, 'run:end' { room, player, run, why: 'finish' | 'quit' | 'time' | 'gone' | 'road' }
     */
    on(name, fn) { if (!listeners.has(name)) listeners.set(name, []); listeners.get(name).push(fn); },
    emit(name, e) {
      let done = false;
      for (const fn of listeners.get(name) ?? []) try { if (fn(e) === true) done = true; } catch (err) { k.log.error(`race, on ${name}:`, err); }
      return done;
    },

    /** The roads and tracks of a room: { tracks: Map id -> Track, road: Road or null, problems }. Kept until a piece of road or an arch changes. */
    layout(room) {
      if (race.inChutes(room)) return houseTracks();
      const own = room.data.race ??= {};
      if (own.layout) return own.layout;
      const props = room.props.all().filter(p => isTrackPart(p.type));
      if (!props.length) return own.layout = EMPTY;
      const ribbons = props.map(ribbonOf).filter(Boolean), { tracks, problems } = builtTracks(props);
      return own.layout = { tracks: new Map(tracks.map(t => [t.id, t])), road: ribbons.length ? new Road(ribbons) : null, problems };
    },
    /** The roads or arches of a room are different now. Placing, changing and removing props says so by itself. */
    changed(room) { if (room.data.race) room.data.race.layout = null; },
    track: (room, id) => race.layout(room).tracks.get(id) ?? null,
    houseTracks: () => [...houseTracks().tracks.values()].map(({ id, title, length, laps, medals }) => ({ id, title, length: Math.round(length), laps, medals })),
  };
  houseTracks();                                       // built now (some 20 ms), not in the first tick of a room
  const changed = ({ room, prop }) => { if (isTrackPart(prop.type)) race.changed(room); };
  for (const name of ['prop:place', 'prop:update', 'prop:remove']) k.bus.on(name, changed, { order: -50 });
  return race;
}
