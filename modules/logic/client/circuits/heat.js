// A gadget that got caught in a circle of wires is hot for some seconds (server/engine.js). This is shown for every gadget,
// whoever made its model: sparks, a little smoke, and for those who can do something about it one sentence.
import { STATE } from '../../shared/ports.js';

const EVERY = 0.7;                               // seconds between two showers of sparks
const NEAR = 40;                                 // metres
const READ = 14;
const SAY_MS = 20000;                            // the sentence is not repeated all the time

export function heat(app) {
  const hot = new Map();                         // prop id -> seconds until the next sparks
  let said = -SAY_MS;

  function note(id, on, first) {
    if (!on) { hot.delete(id); return; }
    if (hot.has(id)) return;
    hot.set(id, 0);
    const prop = app.props.get(id);
    if (first || !prop || !app.player.can('build') || distance(prop) > READ || performance.now() - said < SAY_MS) return;
    said = performance.now();
    app.fx.label('TOO HOT', [prop.x, prop.y + height(prop) + 0.5, prop.z], { color: '#ff7a3d', ms: 2600 });
    app.ui.toast(`${app.reg.props.get(prop.type)?.title ?? 'A machine'} is overheated: its wires run in a circle. Cut one of them, or put a delay in between.`, { kind: 'warn', icon: 'flame', ms: 7000 });
  }
  const height = prop => (app.reg.props.get(prop.type)?.size[1] ?? 1) * (prop.scale || 1);
  const distance = prop => Math.hypot(prop.x - app.player.x, prop.y - app.player.y, prop.z - app.player.z);

  app.bus.on('state', ({ key, value }) => { if (key.startsWith(STATE)) note(key.slice(STATE.length), !!value?.hot, false); });
  app.bus.on('world:enter', () => {
    hot.clear();
    for (const [key, value] of Object.entries(app.store.get('state') ?? {})) if (key.startsWith(STATE) && value?.hot) note(key.slice(STATE.length), true, true);
  });
  app.bus.on('world:leave', () => hot.clear());

  app.engine.onUpdate(dt => {
    if (!hot.size) return;
    for (const [id, left] of hot) {
      if (left > dt) { hot.set(id, left - dt); continue; }
      const prop = app.props.get(id);
      if (!prop) { hot.delete(id); continue; }
      hot.set(id, EVERY * (0.7 + Math.random() * 0.6));
      if (distance(prop) > NEAR) continue;
      const at = [prop.x, prop.y + height(prop) * 0.85, prop.z];
      app.fx.burst('sparks', at, { color: '#ff7a3d', count: 9, dir: [0, 1, 0] });
      app.fx.burst('smoke', at, { count: 2, scale: 0.5 });
      app.audio.play('relay:click', { at, volume: 0.5, rate: 0.7 + Math.random() * 0.3 });
    }
  });
}
