import * as lamps from './models/lamps.js';
import * as nature from './models/nature.js';
import * as street from './models/street.js';
import * as signs from './models/signs.js';
import { spawnPad, movePad } from './models/coin.js';
import { createDoors } from './doors.js';
import { createSeats } from './seats.js';
import { createTelescope } from './telescope.js';
import { createDrinks } from './drinks.js';
import { lightOf, showSides } from './parts.js';

export default {
  setup(app) {
    const { props } = app, still = (id, build) => props.model(`core:${id}`, { build });

    still('lamp-street', lamps.lampStreet);
    still('lamp-globe', lamps.lampGlobe);
    still('lamp-low', lamps.lampLow);
    still('lamp-wall', lamps.lampWall);
    still('tree-plane', nature.treePlane);
    still('tree-pine', nature.treePine);
    still('tree-birch', nature.treeBirch);
    still('tree-cherry', nature.treeCherry);
    still('bush', nature.bush);
    still('bush-flower', nature.bushFlower);
    still('rock', nature.rock);
    still('table', street.table);
    still('crate', street.crate);
    still('barrel', street.barrel);
    still('planter', street.planter);
    still('fence', street.fence);
    still('awning', street.awning);
    still('notice-board', signs.noticeBoard);

    props.model('core:clock', {
      build: lamps.clock,
      update(view, prop) { lamps.setClock(view, app.engine.env.hour()); showSides(view, view.userData.sides, prop, app.engine.camera); },
    });
    props.model('core:marquee', { build: signs.marquee, update: (view, prop, dt, t) => view.userData.bulbs.turn(Math.floor(t * 2.4)) });
    props.model('core:arch', {
      build: signs.arch,
      update(view, prop, dt, t) { view.userData.bulbs.turn(Math.floor(t * 1.8)); showSides(view, view.userData.sides, prop, app.engine.camera); },
    });
    props.model('core:neon', neon(app));
    props.model('core:spawn-pad', { build: spawnPad, update: (view, prop, dt, t) => movePad(view, t) });
    props.model('core:fountain', { build: street.fountain, update: (view, prop, dt, t) => street.moveFountain(view, t) });
    props.model('core:flag', {
      build: street.flag,
      update(view, prop, dt, t) { const wind = app.engine.uniforms.uWind.value; street.waveFlag(view, t + prop.x, Math.hypot(wind.x, wind.y)); },
    });

    const doors = createDoors(app), seats = createSeats(app), telescope = createTelescope(app), drinks = createDrinks(app);
    props.model('core:portal', doors);
    props.model('core:bench', { build: street.bench, use: seats.sit });
    props.model('core:chair', { build: street.chair, use: seats.sit });
    props.model('core:telescope', { build: street.telescope, use(prop) { telescope.look(prop); return app.props.use(prop.id); } });
    props.model('core:vending', { build: street.vending, use: drinks.take });
    app.provide('core.seats', { sit: seats.sit });
  },
};

/** Neon throws light in its own colour, which a fixed lamp in the definition could not. */
function neon(app) {
  const id = prop => `core.neon:${prop.id}`;
  const shine = prop => app.voxels.emitter(id(prop), [prop.x + Math.sin(prop.yaw) * 0.7, prop.y + 0.5 * prop.scale, prop.z + Math.cos(prop.yaw) * 0.7], lightOf(prop.data.color, 13));
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === 'core:neon' && !patch.data) shine(prop); });
  return {
    build(kit, data, prop) {
      if (prop) shine({ ...prop, data });
      return signs.neon(kit, data);
    },
    dispose(view, prop) { app.voxels.emitter(id(prop), null); },
  };
}
