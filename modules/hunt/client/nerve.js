// Nerve in the browser: the hatch in The Chutes and the shut chute behind it. It shows what the server says and decides nothing. Owner: W13.2.
import { PROP, SLUG } from '../shared/ids.js';
import { LAMPS, NERVE, SITE, THING } from '../shared/defs/nerve.js';
import { clockModel, exitModel, hatchModel } from './nerve/models.js';
import { createHall, meterModel } from './nerve/hall.js';
import { createDark, createPlates } from './nerve/walk.js';
import { defineSounds, sound } from './nerve/sounds.js';

const CHUTES = 'chutes', PATIENCE = 20000;                // ms the news about the lamp waits for a free moment

export function create(hunt) {
  const { app } = hunt, lamp = { on: false }, hall = createHall(hunt);
  let place = null, known = false;

  defineSounds(app);
  app.props.model(PROP.hatch, hatchModel(hunt, lamp));
  app.props.model(THING.clock, clockModel(hunt));
  app.props.model(THING.exit, exitModel(hunt));
  app.props.model(THING.meter, meterModel(hall));

  // ── the hatch ───────────────────────────────────────────────────────────
  /** One celebration at a time: said when nobody is racing, reading or being cheered. */
  function whenFree(fn, until = performance.now() + PATIENCE) {
    const { root } = app.ui, busy = root.classList.contains('has-banner') || root.classList.contains('cinema') || app.player.mode === 'seat' || app.ui.anyOpen();
    if (busy && performance.now() < until) setTimeout(() => whenFree(fn, until), 500); else if (hunt.inWorld(CHUTES)) fn();
  }
  function ask() {
    if (!hunt.inWorld(CHUTES)) return;
    app.net.request(NERVE.lamp, {}).then(({ on }) => {
      const news = on && !lamp.on && known;
      lamp.on = on; known = true;
      if (!news) return;
      const prop = app.props.all(PROP.hatch)[0];
      if (prop) app.audio.play(sound('bulb'), { at: [prop.x, prop.y + 2.8, prop.z] });
      whenFree(() => app.ui.toast('Somewhere by the garage a lamp has come on.', { icon: 'lightbulb', ms: 7000 }));
    }, err => app.log.warn('The lamp at the hatch could not be asked about:', err.message));
  }
  app.net.on(NERVE.lid, ({ id }) => {
    const prop = app.props.get(id), view = app.props.view(id);
    if (!prop || !view?.userData.lid) return;
    view.userData.swing = performance.now();
    app.audio.play(sound('lid'), { at: [prop.x, prop.y + 2, prop.z] });
  });

  // ── the shut chute ──────────────────────────────────────────────────────
  function enter() {
    const { THREE } = app.engine, group = new THREE.Group();
    app.engine.scene.add(group);
    const clock = app.audio.loop(sound('hurry'), { at: [SITE.shaft.x + SITE.shaft.r, SITE.walkY + 5, 90.5], volume: 0.8 });
    const plates = createPlates(hunt, group), dark = createDark(hunt, group);
    hall.hang(group);
    app.player.deny('hunt.nerve', ['glide', 'hook']);
    app.ui.root.classList.add('hunt-nerve-inside');
    place = {
      update(dt) { plates.update(app.net.now()); dark.update(dt); if (dark.lit > LAMPS.length - 3) hall.wake(true); },
      dispose() { clock.stop(200); plates.dispose(); dark.dispose(); hall.forget(); app.player.deny('hunt.nerve', null); app.ui.root.classList.remove('hunt-nerve-inside'); app.engine.dispose(group); },
    };
  }
  function leave() { place?.dispose(); place = null; known = false; }

  app.net.on(NERVE.words, ({ text }) => hunt.say(text));
  app.net.on(NERVE.told, ({ text }) => app.ui.toast(text, { icon: 'info', ms: 9000 }));
  app.engine.onUpdate(dt => place?.update(dt), 350);
  app.bus.on('world:leave', leave);
  app.bus.on('world:enter', () => { if (place) return; if (hunt.inWorld(SLUG.chute)) enter(); else ask(); });

  return { start() { hunt.onPage(ask); } };
}
