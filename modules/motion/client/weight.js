// The coin line, weightlessness and gravity lamps in the browser. Parts in client/weight/. Owner: W03.3.
import { ORDER } from '../../../shared/constants.js';
import { MSG } from '../shared/ids.js';
import { createLine, ropeable } from './weight/rope.js';
import { zeroMode } from './weight/zero.js';
import { createDraw } from './weight/draw.js';
import { createLamps } from './weight/lamp.js';
import { defineSounds } from './weight/sounds.js';

const ID = 'motion.hook';
const LOOK = 0.15;                       // seconds between two looks whether the coin would hold
const LEARN = 20, ROOF = 16;             // seconds of play in a world before somebody is told about the line, and metres above the head that have to be free then

export function weight(app, motion) {
  const { input, store, player, ui } = app;
  defineSounds(app);
  createLamps(app);
  const line = createLine(app, motion);
  motion.modes.set('hook', line.mode);
  motion.modes.set('zero', zeroMode(app, motion));
  app.engine.onFixed(line.step, ORDER.SIM);
  createDraw(app, motion, line);
  app.net.on(MSG.rope, ({ at }) => { if (!at) line.drop(); });              // the server lets go when nothing holds any more

  // ── the key ───────────────────────────────────────────────────────────
  // It yields: as soon as another action wants the same key it goes there, for building, wires, whatever comes with a vehicle or a fight.
  const may = () => store.get('mode') === 'play' && ropeable(player.mode) && motion.can('hook');
  input.action(ID, { label: 'Coin line, hold to swing', group: 'Moving', keys: ['Mouse2', 'KeyH'], pad: 'LT', yields: true, touch: { label: 'Line', order: 1 }, when: may }, {
    down: () => line.throw(),
    up: () => line.release(),
  });

  // ── what one sees of it ───────────────────────────────────────────────
  // In the air there is no time to try: a brass ring around the crosshair says that the coin would hold.
  const mark = ui.h('div.motion-weight-mark', { 'aria-hidden': 'true' });
  ui.root.append(mark);
  let wait = 0, here = 0, shown = false, told = false;
  const show = on => { if (on !== shown) { shown = on; mark.classList.toggle('is-on', on); } };
  const roofed = () => !!app.voxels.world.raycast([player.x, player.y + 1.7, player.z], [0, 1, 0], ROOF);      // in a room the sentence would speak of the ceiling
  app.bus.on('world:enter', () => { here = 0; });
  app.bus.on('world:leave', () => show(false));

  app.engine.onUpdate(dt => {
    here += dt;
    if ((wait -= dt) > 0) return;
    wait = LOOK;
    const flying = player.mode === 'air' || player.mode === 'glide', early = !told && here > LEARN && player.mode === 'walk' && !player.building && !ui.anyOpen();       // whoever builds is told afterwards
    if (!(flying || early) || line.phase === 'held' || line.phase === 'out' || !may()) { show(false); return; }
    const near = line.inReach() && input.wins(ID);
    show(flying && near);
    if (near && early && !roofed()) { told = true; motion.hint('line', 'Something high up? Hold [[motion.hook]] and swing from it.'); }
  }, ORDER.UI);
}
