// Where everybody was last, per player in this browser, so that CONTINUE after F5 leads back to the same spot. The server checks the spot again,
// so nothing here is a right: a door that has closed meanwhile stays closed.

const KEY = 'ql.last';
const MOST = 12;                 // players one browser remembers
const EVERY = 3000;              // ms between two notes while somebody plays; a page that is closed properly writes a last one
const HOME = 'overglass';
const OPEN = /^main(-\d+)?$/;    // copies of a world that anybody may enter. A private round is over when one comes back

const number = n => (Number.isFinite(n) ? n : null);
const round = n => Math.round(n * 100) / 100;

function readAll(storage) {
  try { const all = JSON.parse(storage.getItem(KEY) ?? '{}'); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch { return {}; }
}

/** { world, name, city, instance, at: [x, y, z] or null, yaw, pitch } of this player, or null. Whatever is broken counts as unknown. */
export function readLast(storage, userId) {
  const all = readAll(storage), e = userId && Object.hasOwn(all, userId) ? all[userId] : null;
  if (!e || typeof e.world !== 'string' || !e.world || typeof e.name !== 'string') return null;
  const at = Array.isArray(e.at) && e.at.length === 3 && e.at.every(Number.isFinite) ? e.at : null;
  return { world: e.world, name: e.name, city: e.city === true, instance: OPEN.test(e.instance ?? '') ? e.instance : null, at, yaw: number(e.yaw), pitch: number(e.pitch) };
}

/** Keeps the latest MOST players. A full or forbidden storage only means that CONTINUE leads to the city. */
export function writeLast(storage, userId, place) {
  const all = readAll(storage);
  delete all[userId];
  const list = [...Object.entries(all), [userId, place]].slice(-MOST);
  try { storage.setItem(KEY, JSON.stringify(Object.fromEntries(list))); } catch { /* see above */ }
}

/** Takes notes while somebody plays. */
export function watchLast(app, storage = window.localStorage) {
  let world = null, instance = null, last = '';

  function note() {
    const me = app.store.get('me'), { player } = app;
    // Another tab has taken over, or this one was sent away: what it knows is old.
    if (!world || !me || document.getElementById('ql-halt')) return;
    const place = { world: world.id, name: world.name, city: world.slug === HOME, instance, at: [round(player.x), round(player.y), round(player.z)], yaw: round(player.yaw), pitch: round(player.pitch) };
    const text = `${me.id}${JSON.stringify(place)}`;
    if (text === last) return;
    last = text;
    writeLast(storage, me.id, place);
  }

  app.net.on('world.enter', d => { const key = String(d.room ?? ''), copy = key.slice(key.lastIndexOf(':') + 1); instance = OPEN.test(copy) ? copy : null; });
  app.bus.on('world:enter', e => { world = e.world; note(); });
  app.bus.on('world:leave', () => { world = null; });
  setInterval(note, EVERY);
  window.addEventListener('pagehide', note);
  document.addEventListener('visibilitychange', () => { if (document.hidden) note(); });        // a phone may never come back from there
}
