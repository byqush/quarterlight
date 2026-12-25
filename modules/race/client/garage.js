// How carts look, the turntable where one dresses them, the carts on show, and the cart on the plinth in the city. Owner: W14.3.
import { CART, MSG, PROP } from '../shared/ids.js';
import { BODIES, DISPLAY, PLAIN, SHOWN, lookOf, shownLook } from '../shared/defs/carts.js';
import { createModels } from './garage/models.js';
import { createTrails, defineSounds, defineTrails, hornSound } from './garage/horns.js';
import { createBay } from './garage/bay.js';

const INK = '#241a38', PANEL = '#2c2740', EMBER = '#c4501f', PAPER = '#f5ecdd', BULB = '#ffd27a';
const NEAR = 13, ROCK = 7;                   // metres from which the ride on the plinth starts to rock, seconds it goes on

export function create(race) {
  const { app } = race, { props } = app;
  defineSounds(app.audio);
  defineTrails(app.fx);
  const build = createModels(app, createTrails(app));
  /** race.garage.model: lit where it stands, whoever puts it there. */
  function model(look) {
    const m = build(look);
    app.engine.lit(m.object);
    return m;
  }
  /** The same melted into three shapes, for things that only stand there. */
  function statue(kit, look) {
    const m = build(look), out = kit.join(m.object);
    m.dispose();
    return out;
  }

  const garage = {
    /** What the server last said about me. */
    mine: { look: { ...PLAIN }, owned: [] },
    async load() { const d = await race.ask(MSG.garage); if (d) garage.take(d); return !!d; },
    take({ look, owned }) { if (look) garage.mine.look = lookOf(look); if (owned) garage.mine.owned = owned; bay.changed(); },
    model,
  };
  const bay = createBay(race, garage);
  app.bus.on('world:enter', () => { if (race.inChutes()) garage.load(); });

  /** The horn of a driver, heard and seen from their cart. userId: also the id of a driver of the house. */
  function horn(userId) {
    const cart = app.ents.all(CART).find(e => (e.owner ?? e.state.house) === userId);
    if (!cart) return;
    const look = lookOf(cart.state.look), at = [cart.x, cart.y + 0.9, cart.z];
    app.audio.play(hornSound(look.horn), { at });
    app.fx.burst('race:toot', at, { color: look.glow });
  }

  // ── a round stand with a ring of lamps ──────────────────────────────────
  function stand(k, r, h) {
    const lacquer = k.mat({ color: PANEL, rough: 0.35 }), rim = k.mat({ color: EMBER, rough: 0.35 }), lamp = k.mat({ color: BULB, glow: true, glowPower: 1.1 }), out = k.group(k.cyl(r - 0.06, r, h, lacquer, [0, h / 2, 0], 22), k.cyl(r + 0.05, r + 0.05, 0.08, rim, [0, 0.04, 0], 22), k.cyl(r - 0.02, r - 0.02, 0.05, rim, [0, h - 0.025, 0], 22));
    const n = Math.round(r * 13), cube = new k.THREE.BoxGeometry(0.08, 0.08, 0.08);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, bulb = new k.THREE.Mesh(cube, lamp); bulb.position.set(Math.sin(a) * r, h * 0.56, Math.cos(a) * r); bulb.rotation.y = a; out.add(bulb); }
    return out;
  }

  // ── carts on show along the back wall ───────────────────────────────────
  props.model(SHOWN, {
    build(k, data) {
      const part = BODIES.find(b => b.id === data.body) ?? BODIES[0], cart = statue(k, shownLook(part.id)), post = k.mat({ color: INK, rough: 0.35 });
      cart.position.y = 0.36; cart.rotation.y = Math.PI + 0.55;
      const how = part.price === 0 ? 'FREE' : part.price === null ? 'FINISH THE MILE' : `${part.price} COINS`;
      const sign = k.sign(`${part.title.toUpperCase()}\n${how}`, { color: part.price === 0 ? PAPER : BULB, back: INK, size: 0.5 });
      sign.position.set(0, 3.5, -1.2);
      return k.group(stand(k, 1.35, 0.36), cart, sign, k.box(0.09, 3.2, 0.09, post, [-0.8, 1.6, -1.26]), k.box(0.09, 3.2, 0.09, post, [0.8, 1.6, -1.26]));
    },
    use: prop => bay.open({ body: prop.data.body }),
  });

  // ── the plinth in Overglass ─────────────────────────────────────────────
  props.model(PROP.display, {
    build(k) {
      const base = stand(k, 1.45, 0.5), sign = k.sign('TAKE A SEAT', { color: INK, back: BULB, size: 0.36 }), ride = new k.THREE.Group();
      sign.position.set(0, 0.42, 1.62); sign.rotation.x = -0.32;
      base.add(sign, k.box(0.1, 0.34, 0.1, k.mat({ color: PANEL, rough: 0.35 }), [0, 0.17, 1.55]));
      ride.add(statue(k, DISPLAY));
      ride.position.y = 0.5; ride.rotation.set(0, Math.PI + 0.5, 0, 'YXZ');
      const view = k.group(k.join(base), ride);
      view.userData.ride = ride; view.userData.left = 0; view.userData.seen = false;
      return view;
    },
    /** Somebody comes by: it remembers what it was, and rocks for a while. */
    update(view, prop, dt, t) {
      const d = view.userData, near = Math.hypot(app.player.x - prop.x, app.player.z - prop.z) < (d.seen ? NEAR + 5 : NEAR);
      if (near && !d.seen) { d.left = ROCK; app.audio.play('race:garage-ride', { at: [prop.x, prop.y + 1, prop.z] }); }
      d.seen = near;
      if (d.left <= 0) return;
      d.left = Math.max(0, d.left - dt);
      const k = Math.min(1, d.left, (ROCK - d.left) * 2) * (race.calm() ? 0.4 : 1);
      d.ride.rotation.x = Math.sin(t * 4.2) * 0.085 * k;
      d.ride.position.y = 0.5 + Math.abs(Math.sin(t * 4.2)) * 0.05 * k;
    },
    async use(prop) {
      app.audio.play('coin:insert', { at: [prop.x, prop.y + 1, prop.z] });
      app.ui.closeAll();
      await props.use(prop.id);
    },
  });

  // ── the turntable ───────────────────────────────────────────────────────
  props.model(PROP.bay, {
    build(k, data, prop) {
      const dark = k.mat({ color: PANEL, rough: 0.35 }), ember = k.mat({ color: EMBER, rough: 0.35 }), steel = k.mat({ color: '#8b9099', rough: 0.35, metal: 0.5 }), lamp = k.mat({ color: '#ffe2b0', glow: true, glowPower: 1.3 });
      const sign = k.sign('DRESS YOUR CART', { color: PAPER, back: EMBER, size: 0.5 });
      sign.position.set(0, 4.05, 0.2);
      const still = k.group(k.cyl(2.4, 2.5, 0.14, dark, [0, 0.07, 0], 36), sign, k.box(5.3, 0.2, 0.24, dark, [0, 3.72, 0]));
      for (const x of [-2.6, 2.6]) still.add(k.box(0.22, 3.9, 0.3, dark, [x, 1.95, 0]), k.box(0.5, 0.12, 0.7, ember, [x, 0.06, 0]));
      for (const x of [-1.5, 0, 1.5]) still.add(k.box(1.1, 0.08, 0.16, lamp, [x, 3.58, 0], { bevel: 0 }));
      // The post one works it from: a slope with two lamps and a lever.
      still.add(k.box(0.5, 1, 0.4, dark, [2.75, 0.5, 1.5]), k.box(0.56, 0.08, 0.5, ember, [2.75, 1.04, 1.5]), k.cyl(0.03, 0.03, 0.34, steel, [2.88, 1.24, 1.5], 8), k.ball(0.07, ember, [2.88, 1.43, 1.5]), k.box(0.12, 0.05, 0.12, lamp, [2.62, 1.1, 1.55], { bevel: 0 }));
      const platter = new k.THREE.Group(), top = k.group(k.cyl(2.12, 2.12, 0.1, steel, [0, 0.19, 0], 36), k.cyl(1.9, 1.9, 0.02, dark, [0, 0.245, 0], 36));
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, mark = k.box(0.07, 0.02, 0.16, i % 3 ? ember : lamp, [Math.sin(a) * 2, 0.245, Math.cos(a) * 2], { bevel: 0 }); mark.rotation.y = a; top.add(mark); }
      platter.add(k.join(top));
      const view = k.group(k.join(still), platter);
      if (prop) { view.userData.platter = platter; bay.show(view); }
      return view;
    },
    update: (view, prop, dt) => bay.turn(view, prop, dt),
    dispose: view => bay.gone(view),
    use: () => bay.open(),
  });

  return { api: { model, horn, open: data => bay.open(data) } };
}
