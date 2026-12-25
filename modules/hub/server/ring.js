// Which world is behind which door of the Glass. The worlds of players that "worlds" recommends come first, then the brightest other public ones.
// A door is part of the ring when it stands on a mark `portal` and nobody has signed it with `by`: whatever another module puts up is not touched.
// A third of the doors belongs to the showcase worlds of the house, and what is left opens into house copies of the starter worlds. A world keeps its door as long as it stays among the brightest, so that people find it again.

const HUB = 'overglass', SHOW = 'show:', SETTLE_MS = 1500, STEP = 1.5;       // metres a door may stand beside its mark
const KEPT = 'ring';                   // which world stood behind which door: after a restart everybody finds a door where it was, and so do the hoods of the Collectors

export function createRing(k) {
  let timer = null;

  /** Every house world somebody could walk into: templates that the wizard offers. */
  const shows = () => k.reg.templates.where(t => !t.hidden && !t.system).map(t => SHOW + t.id);

  /** `now` is what the doors show; the answer has the same length and moves as few doors as possible. */
  function assign(now) {
    const n = now.length, cards = k.tryUse('worlds')?.featured?.(n) ?? [], house = cards.filter(c => c.house).map(c => c.id);
    const bright = k.worlds.list({ visibility: 'public', system: false, sort: 'glow' }).filter(w => w.ownerId).slice(0, n).map(w => w.id);
    const best = [...new Set([...cards.filter(c => !c.house).map(c => c.id), ...bright])], most = Math.max(n - house.length, Math.ceil(n * 2 / 3));
    const wanted = new Set([...new Set([...best.slice(0, most), ...house, ...shows()])].slice(0, n)), taken = new Set();
    const next = now.map(ref => { if (!wanted.has(ref) || taken.has(ref)) return ''; taken.add(ref); return ref; });
    const waiting = [...wanted].filter(ref => !taken.has(ref));
    return next.map(ref => ref || waiting.shift() || '');
  }

  function doorsOf(room) {
    const places = room.world.marks.portal ?? [];
    return room.props.all('core:portal').filter(p => !p.by && places.some(m => Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z) < STEP));
  }

  function dress(room) {
    if (room.world.slug !== HUB) return;
    const doors = doorsOf(room), shown = doors.map(p => p.data.world ?? ''), kept = k.store.get('global', KEPT, []);
    const next = assign(shown.some(Boolean) ? shown : shown.map((_, i) => kept[i] ?? ''));        // a city that has just opened shows nothing yet
    doors.forEach((p, i) => { if (p.data.world !== next[i]) room.props.update(p.id, { data: { world: next[i] } }); });
    if (room.instance === 'main' && next.some((ref, i) => ref !== kept[i])) k.store.set('global', KEPT, next);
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

  return { assign, doorsOf, dress, changed };
}
