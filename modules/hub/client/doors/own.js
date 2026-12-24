// The door under the coin. Everybody sees their own world on it: the server tells each person about theirs (hub.own), nobody about another's.
// Whoever has none yet reads that their world goes here, and walks through into the world maker.
const EMPTY = {
  name: 'Your world goes here', by: '', people: 0, glow: 0, sky: null, asks: true, line: '', glass: ['WHAT WOULD', 'YOU BUILD?'],
};
const UNKNOWN = { name: 'Your own door', by: '', people: 0, glow: 0, sky: null, line: '' };

/** What stands on the front. Always one next thing: a dark world wants its coin. */
export function frontOf(world) {
  if (world === undefined) return UNKNOWN;
  if (!world) return EMPTY;
  const inside = world.people === 1 ? ', 1 INSIDE' : world.people ? `, ${world.people} INSIDE` : '';
  return { name: world.name, by: '', people: world.people, glow: world.glow, sky: world.sky, line: world.lit === false ? 'YOURS. ONE COIN LIGHTS ITS NAME' : `YOUR WORLD${inside}` };
}

export function createOwnDoor(app) {
  const doors = app.use('core.doors');
  let mine;                                                    // undefined: not told yet, null: there is none

  const show = (prop, data = prop.data) => doors.show(prop, { accent: data.accent, info: frontOf(mine), go: open });

  async function open(prop) {
    const answer = await doors.enter(prop);
    if (!answer?.create) return;
    const worlds = app.tryUse('worlds');
    if (typeof worlds?.create !== 'function') { app.ui.toast('The world maker is not here right now. Your door waits for you, come back a little later.', { kind: 'warn', icon: 'door-closed', ms: 4500 }); return; }
    app.ui.closeAll();
    worlds.create();
  }

  app.net.on('hub.own', ({ door }) => {
    mine = door;
    for (const prop of app.props.all('hub:own-door')) show(prop);
  });
  app.props.model('hub:own-door', {
    build: (kit, data, prop) => (prop ? show(prop, data) : doors.alone(kit, data.accent, EMPTY)),
    data: (view, prop) => show(prop),
    update: (view, prop) => doors.step(prop),
    use: open,
    dispose: (view, prop) => doors.hide(prop),
  });
}
