// The way out of the hall. It looks and works like every other doorway, but it ends on the pavement in front of the Tuppenny, beside the machines there,
// and not on the pad where everybody arrives. Where exactly the server says. Owner: L16.
import { CITY, PROP } from '../../shared/ids.js';

const ACCENT = '#ff4f7b';
const UNKNOWN = { name: 'Overglass', by: '', people: 0, glow: 0, sky: null, line: 'BACK TO THE STREET' };

export function defineExit(arcade) {
  const { app } = arcade, doors = app.use('core.doors');
  let info = UNKNOWN, unmark = null;

  const show = prop => doors.show(prop, { accent: ACCENT, info, go: out });
  async function out(prop) {
    if (app.travel.busy) return;
    const { world, at, yaw } = await app.props.use(prop.id);
    app.audio.play('portal:warp');
    await app.travel.to(world, at ? { at, yaw } : {}).catch(() => {});                  // travel has already said what went wrong
  }
  /** The sky over the city and how many people are there, as on the doors of the city itself. */
  async function learn() {
    try {
      const { door } = await app.net.request('core.door', { world: CITY });
      if (door) info = { ...door, line: door.people ? '' : UNKNOWN.line };
      if (arcade.inHall()) for (const prop of app.props.all(PROP.exit)) show(prop);
    } catch (err) { app.log.debug('The door to the city stays dark', err.message); }
  }

  app.props.model(PROP.exit, {
    build: (kit, data, prop) => (prop ? show(prop) : doors.alone(kit, ACCENT, UNKNOWN)),
    update: (view, prop) => doors.step(prop),
    use: out,
    dispose: (view, prop) => doors.hide(prop),
  });
  app.bus.on('world:enter', () => {
    if (!arcade.inHall()) return;
    learn();
    const [prop] = app.props.all(PROP.exit);
    if (prop) unmark = app.tryUse('shell')?.marker?.({ id: 'arcade.exit', at: [prop.x, prop.y + 4, prop.z], label: 'Overglass', kind: 'door', world: false }) ?? null;
  });
  app.bus.on('world:leave', () => { unmark?.(); unmark = null; });
}
