// Which world is behind which door of the Glass. The worlds of players that "worlds" recommends come first, then the brightest other public ones;
// a third of the doors belongs to the showcase worlds of the house, and what is left opens into house copies of the starter worlds. A world keeps its door as long as it stays among the brightest, so that people find it again.

const HUB = 'overglass', SHOW = 'show:', SETTLE_MS = 1500;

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
