import * as lamps from './models/lamps.js';
import * as nature from './models/nature.js';
import * as street from './models/street.js';
import * as signs from './models/signs.js';
import { spawnPad, movePad } from './models/coin.js';
import { createDoors } from './doors.js';
import { createSeats } from './seats.js';
import { createTelescope } from './telescope.js';
import { createDrinks } from './drinks.js';
import { Parts, batchOf, lightOf } from './parts.js';
import { blobOf } from './pictures.js';
import { ORDER } from '../../../shared/constants.js';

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

    // Clocks, signs and arches are drawn all together (parts.js). A model without a prop is an icon or a ghost and stands for itself.
    const batch = batchOf(app), hands = lamps.createHands(app);
    const together = (id, parts, more = {}) => props.model(`core:${id}`, {
      build(kit, data, prop) {
        if (!prop) return parts(kit, data).build();
        more.shine?.({ ...prop, data });
        return batch.put(prop, () => parts(kit, data), `${id}|${JSON.stringify(data)}`);
      },
      dispose(view, prop) { batch.drop(prop.id); more.dark?.(prop); },
    });
    together('marquee', signs.marquee);
    together('arch', signs.arch);
    together('neon', signs.neon, neonLight(app));
    props.model('core:clock', {
      build(kit, data, prop) { if (!prop) return lamps.clockAlone(kit); hands.show(prop); return batch.put(prop, () => lamps.clock(kit), 'clock'); },
      dispose(view, prop) { batch.drop(prop.id); hands.hide(prop.id); },
    });
    app.bus.on('prop:update', ({ prop }) => { if (prop.type === 'core:clock') hands.touch(prop.id); });
    app.engine.onUpdate(() => hands.work(app.engine.env.hour()), ORDER.FX + 1);
    props.model('core:spawn-pad', { build: spawnPad, update: (view, prop, dt, t) => movePad(view, t) });
    const eye = new app.engine.THREE.Vector3();
    props.model('core:fountain', { build: street.fountain, update: (view, prop, dt, t) => street.moveFountain(view, t, view.worldToLocal(eye.copy(app.engine.camera.position))) });
    props.model('core:flag', {
      build: street.flag,
      update(view, prop, dt, t) { const wind = app.engine.uniforms.uWind.value; street.waveFlag(view, t + prop.x, Math.hypot(wind.x, wind.y)); },
    });

    const doors = createDoors(app), seats = createSeats(app), telescope = createTelescope(app), drinks = createDrinks(app);
    props.model('core:portal', doors.model);
    props.model('core:bench', { build: street.bench, use: seats.sit });
    props.model('core:chair', { build: street.chair, use: seats.sit });
    props.model('core:telescope', { build: street.telescope, use(prop) { telescope.look(prop); return app.props.use(prop.id); } });
    props.model('core:vending', { build: street.vending, use: drinks.take });
    app.provide('core.seats', { sit: seats.sit });
    app.provide('core.doors', doors.service);
    app.provide('core.pictures', { blob: blobOf });
    app.provide('core.batch', { put: batch.put, drop: batch.drop, stats: batch.stats, parts: kit => new Parts(kit), lightOf });
  },
};

/** Neon throws light in its own colour, which a fixed lamp in the definition could not. */
function neonLight(app) {
  const id = prop => `core.neon:${prop.id}`;
  const shine = prop => app.voxels.emitter(id(prop), [prop.x + Math.sin(prop.yaw) * 0.7, prop.y + 0.5 * prop.scale, prop.z + Math.cos(prop.yaw) * 0.7], lightOf(prop.data.color, 13));
  app.bus.on('prop:update', ({ prop, patch }) => { if (prop.type === 'core:neon' && !patch.data) shine(prop); });
  return { shine, dark: prop => app.voxels.emitter(id(prop), null) };
}
