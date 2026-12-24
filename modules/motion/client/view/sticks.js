// One sentence for each pair of hands, at the moment it helps: the other shoulder, the stick that runs, the thumb that steers. Owner: W03.4.

const LOOK = 0.5;                // seconds between two looks at what is going on

// The thumb waits until the first sentence about gliding has had its time.
/** What is worth saying now: { id, text, keys } or null. s: { device, mode, view, side, tight, walked, air, room }. */
export function advice(s) {
  if (s.device === 'touch') {
    return s.mode === 'glide' && s.air > 8 ? { id: 'thumb', text: 'Keep your thumb on Jump and move it: you steer where you look.', keys: [] } : null;
  }
  if (s.device === 'pad' && s.mode === 'walk' && s.walked > 6) return { id: 'stick', text: 'Push the left stick in once and you run until you stop.', keys: [] };
  // Squeezed against a wall on the side of the camera: that is when somebody wants the other shoulder.
  if (s.view === 'third' && s.tight > 1.5 && s.room && s.device === 'keys') return { id: 'shoulder', text: 'A wall in the way? [[shoulder]] looks over the other shoulder.', keys: [] };
  return null;
}

export function sticks(app, motion) {
  const s = { device: 'keys', mode: 'walk', view: 'third', side: 1, tight: 0, walked: 0, been: 0, air: 0, room: false }, told = new Set();
  let wait = 0;
  /** Whether there is a metre of air beside the head on the side the camera is not told to use. */
  function otherSide() {
    const { player: p } = app, k = app.settings.get('camera.shoulder') === 'left' ? 1 : -1;
    return !app.physics.ray([p.x, p.y + p._eyeHeight, p.z], [Math.cos(p.yaw) * k, 0, -Math.sin(p.yaw) * k], 1.1);
  }
  // Whoever has just arrived has not walked into a wall: the camera is still finding its place, and which device it is nobody knows before the first key or touch.
  app.bus.on('world:enter', () => { s.been = s.tight = 0; });
  app.engine.onUpdate(dt => {
    if ((wait += dt) < LOOK) return;
    const past = wait;
    wait = 0;
    if (app.store.get('mode') !== 'play') return;
    const { player: p, camera, input } = app;
    s.device = input.device; s.mode = p.mode; s.view = camera.mode; s.side = camera.side;
    const moving = Math.hypot(p.vx, p.vz) > 2, wished = app.settings.get('camera.shoulder') !== 'middle';
    s.walked = p.mode === 'walk' && moving && !p.sprinting ? s.walked + past : 0;
    if (moving) s.been += past;
    s.tight = p.mode === 'walk' && s.been > 2 && wished && s.side === 0 ? s.tight + past : 0;
    s.air = p.mode === 'glide' ? s.air + past : 0;
    s.room = s.tight > 1.5 && !told.has('shoulder') && otherSide();
    const say = advice(s);
    if (!say || told.has(say.id)) return;
    told.add(say.id);
    motion.hint(say.id, say.text, { keys: say.keys, once: true });
  });
}
