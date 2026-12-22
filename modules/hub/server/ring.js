// Which world is behind which door of the Glass. The brightest public worlds of players get a door; the rest open into the house copies of
// the starter worlds. A world keeps its door as long as it stays among the brightest, so that people find it again.

const HUB = 'overglass', SHOW = 'show:', SETTLE_MS = 1500;

export function createRing(k) {
  let timer = null;

  /** Every house world somebody could walk into: templates that the wizard offers. */
  const shows = () => k.reg.templates.where(t => !t.hidden && !t.system).map(t => SHOW + t.id);

  /** `now` is what the doors show; the answer has the same length and moves as few doors as possible. */
  function assign(now) {
    const best = k.worlds.list({ visibility: 'public', system: false, sort: 'glow' }).filter(w => w.ownerId).slice(0, now.length).map(w => w.id);
    const fill = shows(), wanted = new Set([...best, ...fill].slice(0, now.length)), taken = new Set();
    const next = now.map(ref => { if (!wanted.has(ref) || taken.has(ref)) return ''; taken.add(ref); return ref; });
    const waiting = [...wanted].filter(ref => !taken.has(ref));
    return next.map(ref => ref || waiting.shift() || '');
  }

  function dress(room) {
    if (room.world.slug !== HUB) return;
    const doors = room.props.all('core:portal').filter(p => !p.by), next = assign(doors.map(p => p.data.world));
    doors.forEach((p, i) => { if (p.data.world !== next[i]) room.props.update(p.id, { data: { world: next[i] } }); });
  }

  function dressAll() {
    timer = null;
    const hub = k.worlds.bySlug(HUB);
    if (hub) for (const room of k.rooms.byWorld(hub.id)) dress(room);
  }

  /** Many worlds can change at once; the doors follow a moment later, all in one go. */
  function changed(world) {
    if (world?.system || timer) return;
    timer = k.after(SETTLE_MS, dressAll);
  }

  return { assign, dress, changed };
}
