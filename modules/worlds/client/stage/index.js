// The browser side of the six worlds of the house. A set is a function that gets a stage `s` when its world is entered. Whatever it
// puts there through `s` is taken down again when the world is left, so nothing of a set can follow anybody into the next world.
import { ORDER } from '../../../../shared/constants.js';
import { STAGE } from '../../shared/stage.js';
import { pictureHouse, roundTheClock, desireLines, lightLibrary, defineSounds } from './sets.js';
import { modelRoom } from './model-room.js';
import { nightBus } from './night-bus.js';
import { rng } from '../../../../shared/rng.js';

const SETS = {
  'picture-house': pictureHouse, 'round-the-clock': roundTheClock, 'model-room': modelRoom,
  'desire-lines': desireLines, 'night-bus': nightBus, 'light-library': lightLibrary,
};
const BRASS = '#b98a45', IRON = '#23252f', WALNUT = '#4d3226';

// ── props ─────────────────────────────────────────────────────────────────
function seat(kit, data) {
  const plush = kit.mat({ color: data.color, rough: 0.95, rim: 0.5 }), dark = kit.mat({ color: '#4a2f33', rough: 0.8 }), brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.8 });
  const back = kit.box(0.6, 0.66, 0.13, plush, [0, 0.76, -0.3], { bevel: 0.05 }), roll = kit.box(0.5, 0.13, 0.08, plush, [0, 0.99, -0.23], { bevel: 0.035 });
  back.rotation.x = roll.rotation.x = -0.12;
  const arm = x => [kit.box(0.09, 0.4, 0.52, dark, [x, 0.34, -0.03], { bevel: 0.02 }), kit.box(0.11, 0.07, 0.56, plush, [x, 0.58, -0.02], { bevel: 0.03 })];
  return kit.group(
    kit.box(0.56, 0.17, 0.56, plush, [0, 0.4, 0.02], { bevel: 0.05 }), kit.box(0.54, 0.1, 0.5, dark, [0, 0.28, 0]), back, roll,
    kit.box(0.64, 0.74, 0.04, dark, [0, 0.74, -0.385], { bevel: 0.015 }), arm(-0.325), arm(0.325),
    kit.box(0.5, 0.04, 0.4, dark, [0, 0.02, -0.02]), kit.box(0.08, 0.2, 0.3, dark, [0, 0.14, -0.02]), kit.ball(0.026, brass, [0, 0.93, -0.41]),
  );
}

function bookcase(kit, data) {
  const { THREE } = kit, wood = kit.mat({ color: WALNUT, rough: 0.8 }), random = rng(`case ${data.color}`), base = new THREE.Color(data.color), hsl = {};
  base.getHSL(hsl);
  const inks = [0, 0.04, -0.05, 0.5, 0.09].map((turn, i) => kit.mat({ color: `#${new THREE.Color().setHSL((hsl.h + turn + 1) % 1, hsl.s * (i === 3 ? 0.5 : 0.9), Math.min(0.62, Math.max(0.2, hsl.l + (i - 2) * 0.05))).getHexString()}`, rough: 0.75 }));
  const paper = kit.mat({ color: '#e6d9bf', rough: 0.9 }), parts = [
    kit.box(2, 0.12, 0.44, wood, [0, 0.06, 0]), kit.box(2.04, 0.1, 0.48, wood, [0, 2.83, 0]), kit.box(1.92, 2.7, 0.04, wood, [0, 1.45, -0.19]),
    ...[-0.97, 0.97].map(x => kit.box(0.06, 2.72, 0.42, wood, [x, 1.44, 0])),
  ];
  for (let row = 0; row < 5; row++) {
    const y = 0.14 + row * 0.53;
    if (row) parts.push(kit.box(1.9, 0.04, 0.4, wood, [0, y - 0.02, 0], { bevel: 0 }));
    for (let x = -0.92; x < 0.84;) {                                               // books come in groups, and now and then a gap or a pile
      const wide = Math.round(random.range(2, 5)) * 0.06, high = Math.round(random.range(6, 9)) * 0.05, deep = 0.28;
      if (random() < 0.12) { parts.push(kit.box(0.26, 0.07, 0.3, random.pick(inks), [x + 0.15, y + 0.036, 0.02], { bevel: 0 }), kit.box(0.22, 0.06, 0.26, paper, [x + 0.15, y + 0.1, 0.02], { bevel: 0 })); x += 0.34; continue; }
      if (x + wide > 0.93) break;
      parts.push(kit.box(wide - 0.008, high, deep, random.pick(inks), [x + wide / 2, y + high / 2, 0.02], { bevel: 0 }));
      x += wide;
    }
  }
  return kit.group(parts);
}

function readingLamp(kit, data) {
  const brass = kit.mat({ color: BRASS, rough: 0.35, metal: 0.8 }), shade = kit.mat({ color: data.color, glow: data.color, glowPower: 0.5, rough: 0.3 });
  const hood = kit.cyl(0.07, 0.15, 0.36, shade, [0, 0.46, 0.05]);
  hood.rotation.z = Math.PI / 2;
  hood.scale.set(0.75, 1, 1);
  return kit.group(
    kit.lathe([[0, 0], [0.13, 0], [0.13, 0.02], [0.03, 0.05], [0.018, 0.12], [0.018, 0.42], [0, 0.42]], brass), hood,
    kit.box(0.26, 0.03, 0.09, kit.mat({ color: '#fff0cf', glow: '#ffdf9f', glowPower: 1.8 }), [0, 0.385, 0.07], { bevel: 0.01 }),
  );
}

function modelTable(kit) {
  const top = kit.mat({ color: '#4a2f23', rough: 0.45 }), edge = kit.mat({ color: BRASS, rough: 0.35, metal: 0.8 }), foot = kit.mat({ color: IRON, rough: 0.5 });
  const legs = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) legs.push(kit.box(0.16, 0.8, 0.16, top, [x * 1.95, 0.4, z * 1.95]), kit.box(0.2, 0.05, 0.2, edge, [x * 1.95, 0.025, z * 1.95]));
  return kit.group(kit.box(4.5, 0.1, 4.5, top, [0, 0.9, 0]), kit.box(4.54, 0.03, 4.54, edge, [0, 0.845, 0]), kit.box(4.1, 0.12, 4.1, top, [0, 0.78, 0]), kit.box(1.3, 0.74, 1.3, foot, [0, 0.37, 0]), legs);
}

// ── the stage ─────────────────────────────────────────────────────────────
function openStage(app, c, world) {
  const ends = [], { engine } = app;
  let sky = null;
  const s = {
    app, c, world, THREE: engine.THREE, people: app.players.all(),
    calm: () => app.ui.root.classList.contains('calm'),
    /** Remembers how to undo something. */
    end(fn) { ends.push(fn); return fn; },
    add(object, { lit = false } = {}) {
      engine.scene.add(object);
      if (lit) engine.lit(object);
      ends.push(() => engine.dispose(object));
      return object;
    },
    update(fn, order = ORDER.FX) { ends.push(engine.onUpdate(fn, order)); },
    pass(def) { ends.push(engine.pass(def)); },
    on(event, fn) { ends.push(app.bus.on(event, fn)); },
    loop(id, opts) { const l = app.audio.loop(id, opts); ends.push(() => l?.stop(300)); return l; },
    glow(id, at, rgb) { app.voxels.emitter(`worlds-stage-${id}`, at, rgb); ends.push(() => app.voxels.emitter(`worlds-stage-${id}`, null)); },
    zone(id, box, how) { app.physics.colliders.zone(id, box, how); ends.push(() => app.physics.colliders.remove(id)); },
    /** The sky of this browser only. Calling it again changes it. */
    env(patch, opts) { sky = engine.env.override('worlds-stage', patch, opts); },
    close() {
      while (ends.length) { const end = ends.pop(); try { end(); } catch (err) { app.log.error(`worlds: something of ${world.slug} did not go away`, err); } }
      sky?.();
      sky = null;
    },
  };
  s.on('player:join', () => { s.people = app.players.all(); });
  s.on('player:leave', ({ player }) => { s.people = app.players.all().filter(p => p !== player); });
  return s;
}

export function setupStage(app, c) {
  const { props } = app, slugs = new Set(STAGE.map(x => x.slug));
  props.model('worlds:seat', { build: seat, use: prop => app.tryUse('core.seats')?.sit(prop) });
  props.model('worlds:bookcase', { build: bookcase });
  props.model('worlds:reading-lamp', { build: readingLamp });
  props.model('worlds:model-table', { build: modelTable });
  defineSounds(app);

  let stage = null;
  const clear = () => { const s = stage; stage = null; s?.close(); };
  app.bus.on('world:enter', ({ world }) => {
    clear();
    if (!world.system || !slugs.has(world.slug)) return;
    stage = openStage(app, c, world);
    try { SETS[world.slug](stage); } catch (err) { clear(); throw err; }
  });
  app.bus.on('world:leave', clear);

  return {
    /** The set that is standing right now, or null. For tests. */
    get now() { return stage; },
  };
}
