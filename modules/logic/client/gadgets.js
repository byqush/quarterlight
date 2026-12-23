// What every gadget model in the browser shares: a holder that is rebuilt only when its settings change (wires do not count),
// and one place that tells a model what the server says about it.
//
//   gadgets.model('logic:lamp', {
//     build(kit, data, prop) { return object; },        prop is null for pictures and ghosts. Keep moving parts in object.userData
//     show(body, prop, state, first) {},                the public state (g.show on the server), {} at the beginning. first: no sounds, it was like that when we came
//     place(body, prop) {},                             after building and after the prop was moved: colliders, emitters
//     update(body, prop, state, dt, t) {},              per frame, less often when far away
//     use(prop) {},                                     E, instead of asking the server
//     dispose(body, prop) {},                           undo what place() and show() did outside the object
//   });
import { STATE, stateKey } from '../shared/ports.js';

const EMPTY = Object.freeze({});

export function createGadgets(app) {
  const views = new Map();                 // prop id -> holder, only while it has a body
  const models = new Map();

  const states = () => app.store.get('state') ?? EMPTY;
  const stateOf = id => states()[stateKey(id)] ?? EMPTY;
  const lookOf = data => JSON.stringify({ ...data, wires: undefined });

  function dress(holder, prop, first) {
    const { kit, model } = holder.userData;
    const body = model.build(kit, prop.data, prop);
    holder.add(body);
    holder.userData.body = body;
    holder.userData.look = lookOf(prop.data);
    model.place?.(body, prop);
    model.show?.(body, prop, stateOf(prop.id), first);
    return body;
  }

  function model(type, m) {
    models.set(type, m);
    app.props.model(type, {
      build(kit, data, prop) {
        if (!prop) { const body = m.build(kit, { ...app.reg.props.get(type)?.data, ...data }, null); m.show?.(body, null, EMPTY, true); return body; }
        const holder = kit.group();
        holder.userData = { kit, model: m, body: null, look: '' };
        dress(holder, { ...prop, data }, true);
        views.set(prop.id, holder);
        return holder;
      },
      data(holder, prop) {
        if (holder.userData.look === lookOf(prop.data)) return;
        m.dispose?.(holder.userData.body, prop);
        app.engine.dispose(holder.userData.body);
        app.engine.lit(dress(holder, prop, true));
      },
      update: m.update && ((holder, prop, dt, t) => m.update(holder.userData.body, prop, stateOf(prop.id), dt, t)),
      ...(m.use && { use: m.use }),
      dispose(holder, prop) { views.delete(prop.id); m.dispose?.(holder.userData.body, prop); },
    });
  }

  app.bus.on('state', ({ key, value }) => {
    if (!key.startsWith(STATE)) return;
    const id = key.slice(STATE.length), holder = views.get(id), prop = holder && app.props.get(id);
    if (prop) holder.userData.model.show?.(holder.userData.body, prop, value ?? EMPTY, false);
  });
  app.bus.on('prop:update', ({ prop, patch }) => {
    const holder = views.get(prop.id);
    if (holder && !('data' in patch)) holder.userData.model.place?.(holder.userData.body, prop);
  });

  return {
    model, stateOf,
    /** The object a model built for a prop, or null while it has none. */
    body: id => views.get(id)?.userData.body ?? null,
    /** Title, icon, blurb, ins and outs of a prop type, or null when it is no gadget. */
    def: type => app.reg.kind('gadgets').get(type),
    all: () => app.props.all().filter(p => app.reg.kind('gadgets').has(p.type)),
  };
}

/** Where a point of a prop is in the world. */
export function pointOf(prop, [x, y, z]) {
  const c = Math.cos(prop.yaw), s = Math.sin(prop.yaw), k = prop.scale || 1;
  return [prop.x + (x * c + z * s) * k, prop.y + y * k, prop.z + (z * c - x * s) * k];
}

/** '#rrggbb' as block light, its strongest channel at `power` (0..15). For app.voxels.emitter. */
export function lightOf(hex, power) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(...c, 0.01);
  return c.map(v => Math.round(Math.pow(v / top, 1.4) * power));
}

/** A material that belongs to one gadget alone and can shine or go dark: glow(mat, 0..3). */
export const lampMat = (kit, color, power = 0) => kit.mat({ color, glow: color, glowPower: power, own: true });

/** Loads the style sheets of this module. */
export function styles(app, names) {
  for (const name of names) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = app.url(`style/${name}.css`);
    document.head.append(link);
  }
}
