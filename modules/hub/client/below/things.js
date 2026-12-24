// The hatch, the lever and the slate of the loose change, and what one hears and reads when the machine is let loose. Owner: W12.5.
import { PROP, STATE } from '../../shared/ids.js';
import { lightOf, pointOf } from '../lib.js';
import { noise, tone } from './synth.js';

const BRASS = '#d9a552', IRON = '#34313f', EMBER = '#ff7a3d', BULB = '#ffd27a', TEAL = '#38d6c4';
const RUN_MS = 60000, REST_MS = 180000, SWING = 350, BACK = 1800;          // ms
const UP = 0.7, DOWN = -0.75;                                               // radians of the lever

const SOUNDS = {
  'lever': [{ volume: 0.9, seconds: 1.8, far: 60, caption: 'the lever gives way' }, (ctx, out, at) => {
    for (let i = 0; i < 5; i++) noise(ctx, out, at + i * 0.055, { f: 1800, to: 900, gain: 0.4, d: 0.03, q: 1.4 });
    tone(ctx, out, at + 0.32, { f: 92, to: 41, gain: 0.9, d: 0.7 });
    noise(ctx, out, at + 0.32, { f: 900, to: 160, gain: 0.8, d: 0.3, q: 0.6 });
    for (const [f, g] of [[311, 0.3], [858, 0.18], [1680, 0.1]]) tone(ctx, out, at + 0.33, { f, gain: g, d: 1.3 });
  }],
  'hatch': [{ volume: 0.7, seconds: 1.2, far: 30, caption: 'an iron lid' }, (ctx, out, at) => {
    noise(ctx, out, at, { f: 500, to: 1300, gain: 0.5, a: 0.3, d: 0.2, q: 2 });
    tone(ctx, out, at + 0.5, { f: 120, to: 58, gain: 0.8, d: 0.45 });
    for (const [f, g] of [[402, 0.25], [1110, 0.12]]) tone(ctx, out, at + 0.5, { f, gain: g, d: 0.6 });
  }],
  'coins-run': [{ volume: 0.55, seconds: 2.4, loop: true, near: 5, far: 45, caption: 'coins rattle by' }, (ctx, out, at) => {
    for (let i = 0; i < 74; i++) { const t = at + i * 0.0335 + Math.random() * 0.02, f = 2400 + Math.random() * 3600; tone(ctx, out, t, { f, gain: 0.05 + Math.random() * 0.09, d: 0.05 + Math.random() * 0.12, a: 0.001 }); if (i % 3 === 0) noise(ctx, out, t, { f: 1500 + Math.random() * 1500, gain: 0.12, d: 0.035, q: 1.2 }); }
  }],
};

export function createThings({ app, inCity, inBelow, state, now }, change) {
  const { THREE } = app.engine;
  let last = null;                       // the last time the lever was pulled, as far as this browser saw it
  for (const [name, [d, make]] of Object.entries(SOUNDS)) app.audio.define(`hub:${name}`, { bus: 'sfx', ...d, make });

  // ── the hatch ───────────────────────────────────────────────────────────
  app.props.model(PROP.hatch, {
    build(kit) {
      const iron = kit.mat({ color: IRON, metal: 0.8, rough: 0.45 }), brass = kit.mat({ color: BRASS, metal: 0.85, rough: 0.3 }), glow = kit.mat({ color: EMBER, glow: true, glowPower: 1.1 }), g = new THREE.Group();
      g.add(kit.box(2.4, 0.16, 2.4, iron, [0, 0.08, 0], { bevel: 0.03 }), kit.cyl(1.02, 1.02, 0.04, glow, [0, 0.165, 0], 28), kit.cyl(0.96, 1.0, 0.1, brass, [0, 0.21, 0], 28), kit.cyl(0.62, 0.66, 0.05, iron, [0, 0.28, 0], 24));
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 28), brass);
      wheel.rotation.x = Math.PI / 2; wheel.position.y = 0.52;
      g.add(wheel, kit.cyl(0.07, 0.07, 0.3, brass, [0, 0.4, 0]), kit.box(0.8, 0.05, 0.07, brass, [0, 0.52, 0]), kit.box(0.07, 0.05, 0.8, brass, [0, 0.52, 0]));
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(kit.cyl(0.08, 0.1, 0.08, brass, [x * 1.04, 0.2, z * 1.04], 8));
      return kit.join(g);
    },
    async use(prop) {
      if (app.travel.busy) return;
      const { world } = await app.props.use(prop.id);
      app.audio.play('hub:hatch', { at: [prop.x, prop.y, prop.z] });
      await app.travel.to(world).catch(() => {});                                   // travel has already said what went wrong
    },
  });

  // ── the lever ───────────────────────────────────────────────────────────
  /** -> how far the lever is down (0..1), and whether it can be pulled. */
  function lever() {
    if (!last) return { down: 0, ready: true };
    const t = now(), pulled = last.until - RUN_MS;
    const down = t < last.until ? Math.min(1, (t - pulled) / SWING) : Math.max(0, 1 - (t - last.until) / BACK);
    return { down: down * down * (3 - 2 * down), ready: t > pulled + REST_MS };
  }
  app.props.model(PROP.lever, {
    build(kit, data, prop) {
      const iron = kit.mat({ color: IRON, metal: 0.8, rough: 0.4 }), brass = kit.mat({ color: BRASS, metal: 0.85, rough: 0.28 }), red = kit.mat({ color: '#ff4f7b', rough: 0.3, glow: true, glowPower: 0.35 }), still = new THREE.Group(), arm = new THREE.Group();
      still.add(kit.box(1.15, 0.22, 1.15, iron, [0, 0.11, 0], { bevel: 0.04 }), kit.box(0.24, 0.8, 0.9, brass, [-0.24, 0.6, 0], { bevel: 0.05 }), kit.box(0.24, 0.8, 0.9, brass, [0.24, 0.6, 0], { bevel: 0.05 }));
      const axle = kit.cyl(0.13, 0.13, 0.9, iron, [0, 0.72, 0], 14);
      axle.rotation.z = Math.PI / 2;
      still.add(axle);
      arm.add(kit.cyl(0.055, 0.075, 1.35, iron, [0, 0.68, 0], 12), kit.ball(0.17, red, [0, 1.42, 0]), kit.cyl(0.1, 0.1, 0.1, brass, [0, 1.24, 0], 12));
      const moving = kit.join(arm), lamp = kit.ball(0.09, kit.mat({ own: true, color: TEAL, glow: true, glowPower: 1.6 }), [0, 1.06, 0.36]);
      moving.position.y = 0.72; moving.rotation.x = UP;
      const view = kit.group(kit.join(still), moving, lamp);
      view.userData.arm = moving; view.userData.lamp = lamp;
      if (prop) app.voxels.emitter(`hub.lever:${prop.id}`, pointOf(prop, [0, 2.2, 0]), lightOf(BULB, 12));
      return view;
    },
    update(view) {
      const { down, ready } = lever(), { arm, lamp } = view.userData;
      arm.rotation.x = UP + (DOWN - UP) * down;
      if (lamp.userData.ready !== ready) { lamp.userData.ready = ready; lamp.material.color.set(ready ? TEAL : EMBER); }
    },
    dispose(_, prop) { app.voxels.emitter(`hub.lever:${prop.id}`, null); },
    async use(prop) { await app.props.use(prop.id); },
  });

  // ── the slate ───────────────────────────────────────────────────────────
  app.props.model('hub:tally', {
    build(kit) {
      const slate = kit.mat({ color: '#1b1430', rough: 0.85 }), wood = kit.mat({ color: '#8a5a3a', rough: 0.6 }), slot = kit.mat({ color: '#0d0a18', rough: 0.9 }), g = new THREE.Group();
      g.add(kit.box(2.6, 1.9, 0.08, wood, [0, 0.95, 0.04], { bevel: 0.03 }), kit.box(2.4, 1.7, 0.06, slate, [0, 0.95, 0.07]));
      const spots = Array.from({ length: 12 }, (_, i) => [(i % 6 - 2.5) * 0.37, i < 6 ? 0.92 : 0.46, 0.105]);
      for (const [x, y] of spots) { const ring = kit.cyl(0.145, 0.145, 0.02, slot, [x, y, 0.1], 18); ring.rotation.x = Math.PI / 2; g.add(ring); }
      const title = kit.sign('LOOSE CHANGE', { color: BULB, size: 0.3, glow: 0.5 }), disc = kit.cyl(0.125, 0.125, 0.04, null, [0, 0, 0], 18).geometry.clone();
      title.position.set(0, 1.46, 0.112);
      disc.rotateX(Math.PI / 2);
      const coins = new THREE.InstancedMesh(disc, kit.mat({ own: true, color: '#ffc24d', metal: 0.6, rough: 0.3, glow: '#ffb03a', glowPower: 0.5 }), 12), m = new THREE.Matrix4();
      spots.forEach(([x, y, z], i) => coins.setMatrixAt(i, m.makeTranslation(x, y, z + 0.01)));
      coins.count = change.tally.got; coins.frustumCulled = false;
      const view = kit.group(kit.join(g), title, coins);
      view.userData.coins = coins;
      return view;
    },
    update(view) { view.userData.coins.count = change.tally.got; view.userData.coins.visible = change.tally.got > 0; },
    async use(prop) {
      const { got, of, hint } = await app.props.use(prop.id);
      app.audio.play('tape:click', { at: [prop.x, prop.y + 1, prop.z] });
      app.ui.banner(got === of ? 'All twelve' : got ? `${got} of ${of}` : 'Loose change', { sub: hint || 'Every slot is filled. Nobody owes you anything.', tone: 'bulb', ms: 9000 });
    },
  });

  // ── the machine runs ────────────────────────────────────────────────────
  const shell = () => app.tryUse('shell');
  function goal() {
    const m = app.store.get('world')?.marks?.lever?.[0];
    if (!m || !inBelow()) return;
    if (last && now() < last.until - RUN_MS + REST_MS) shell()?.objective('Go up and see the coins run', { id: 'hub.below', at: [m.x, m.y + 3.4, m.z + 6.4], label: 'To the city' });
    else shell()?.objective('Climb to the lever', { id: 'hub.below', at: [m.x, m.y + 2.4, m.z], label: 'Lever' });
  }
  function pulled(value, fresh) {
    if (!value || last?.until === value.until) return;
    last = value;
    if (!fresh && now() > value.until - 4000) return;
    const mine = value.ids?.includes(app.store.get('me')?.id) === true;
    if (inBelow()) {
      const m = app.store.get('world').marks.lever[0], at = [m.x, m.y + 1, m.z];
      if (fresh) { app.audio.play('hub:lever', { at }); app.fx.burst('sparks', at); app.fx.burst('coin', at, { scale: 2 }); app.camera.shake?.(0.3); }
      app.ui.banner('The coins are running', { sub: mine ? 'The whole city reads your name. The door behind the lever leads up there, the chute back down.' : `${value.by} pulled the lever.`, tone: 'ember', ms: 4800 });      // short: whoever hurries up to the city reads the next one there
      goal();
    } else if (inCity()) app.ui.banner('The coins are running', { sub: mine ? 'You did that. Ride along on the coinway, the brass chute at the southern end of the terrace.' : `${value.by} pulled the lever below the Glass. Ride along on the coinway, the brass chute at the southern end of the terrace.`, tone: 'ember', ms: 8000 });
  }
  app.store.on('state', () => { if (inCity() || inBelow()) pulled(state(STATE.rush), true); });
  app.bus.on('world:enter', () => {
    const value = state(STATE.rush);
    if (last?.until === value?.until && inCity() && value) { last = null; }                 // whoever comes up from the lever reads it once more, now with the coins before the eyes
    pulled(value, false);
    goal();
  });
}
