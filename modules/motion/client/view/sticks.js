// One sentence for each pair of hands, at the moment it helps: the stick that runs, the thumb that steers. Owner: W03.4.

const LOOK = 0.5;                // seconds between two looks at what is going on

// The thumb waits until the first sentence about gliding has had its time.
/** What is worth saying now: { id, text, keys } or null. s: { device, mode, walked, air }. */
export function advice(s) {
  if (s.device === 'touch') {
    return s.mode === 'glide' && s.air > 8 ? { id: 'thumb', text: 'Keep your thumb on Jump and move it: you steer where you look.', keys: [] } : null;
  }
  if (s.device === 'pad' && s.mode === 'walk' && s.walked > 6) return { id: 'stick', text: 'Push the left stick in once and you run until you stop.', keys: [] };
  return null;
}

export function sticks(app, motion) {
  const s = { device: 'keys', mode: 'walk', walked: 0, air: 0 }, told = new Set();
  let wait = 0;
  app.engine.onUpdate(dt => {
    if ((wait += dt) < LOOK) return;
    const past = wait;
    wait = 0;
    if (app.store.get('mode') !== 'play') return;
    const { player: p, input } = app;
    s.device = input.device; s.mode = p.mode;
    const moving = Math.hypot(p.vx, p.vz) > 2;
    s.walked = p.mode === 'walk' && moving && !p.sprinting ? s.walked + past : 0;
    s.air = p.mode === 'glide' ? s.air + past : 0;
    const say = advice(s);
    if (!say || p.building || told.has(say.id)) return;
    told.add(say.id);
    motion.hint(say.id, say.text, { keys: say.keys, once: true });
  });
}
