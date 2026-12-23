// W05.4: blueprints and Raisings.
//   panel.js     the library               picture.js   its drawings              stone.js    the cornerstone
//   sites.js     ghosts and pouring        plate.js     how far a Raising is      finale.js   the building rises in light
import { LIMIT, MSG } from '../../shared/ids.js';
import { countCells, cutClip, packClip } from '../../shared/clip.js';
import { createFinale } from './finale.js';
import { createPanel } from './panel.js';
import { createPictures } from './picture.js';
import { createPlate } from './plate.js';
import { createSites } from './sites.js';
import { defineSounds } from './sounds.js';
import { defineStone } from './stone.js';

export function create(app, core) {
  const starters = () => app.reg.kind('blueprints').all();
  defineSounds(app.audio);
  defineStone(app);
  const finale = createFinale(app), sites = createSites(app, core, finale);
  createPlate(app, sites);
  const panel = createPanel(app, core, { pictures: createPictures(app), sites, starters, save });
  const say = text => { app.ui.toast(text, { kind: 'warn' }); app.audio.play('ui:error'); };

  /** Asks for a name and keeps what stands in a box of the world, blocks and things. Returns the new card, or null. */
  async function save(box = core.selection) {
    const world = app.voxels.world;
    if (!world || !box) { say('Select something first. Then it can become a blueprint.'); return null; }
    const clip = cutClip(world, box, app.props.all().filter(p => app.reg.props.get(p.type)?.hidden !== true)), blocks = countCells(clip);
    if (!blocks && !clip.props.length) { say('There is nothing in there to keep.'); return null; }
    if (clip.size.some(n => n > LIMIT.side) || clip.cells.length > LIMIT.volume) { say(`A blueprint can be up to ${LIMIT.side} m long. Keep this in several parts.`); return null; }
    if (clip.props.length > LIMIT.clipProps) { say(`More than ${LIMIT.clipProps} things stand in there. Keep it in two parts.`); return null; }
    const packed = packClip(clip);
    if (packed.cells.length > LIMIT.clipText) { say('This has too many details for one blueprint. Keep it in two parts.'); return null; }
    const answer = await app.ui.dialog({
      title: 'Keep as blueprint', body: 'You can put it down again in every world where you may build.',
      fields: [{ key: 'title', label: 'What is it?', type: 'text', max: LIMIT.title, placeholder: 'My little house' }, { key: 'shared', label: 'Everybody may use it', type: 'toggle', value: false }],
      actions: [{ id: 'no', label: 'Not now' }, { id: 'ok', label: 'Keep it', primary: true }],
    });
    if (answer?.action !== 'ok') return null;
    try {
      const { card } = await app.net.request(MSG.SAVE, { title: answer.values.title.trim() || 'My little house', clip: packed, shared: answer.values.shared }, { timeout: 20000 });
      app.audio.play('ui:confirm');
      app.ui.toast(`"${card.title}" is in your drawer.`, { kind: 'good', icon: 'drafting-compass' });
      if (panel.isOpen) panel.open({ tab: 'mine', id: card.id });
      return card;
    } catch (err) { say(err.message); return null; }
  }

  let arriving = false;                                  // building was just switched on, with this tool still in the hand from last time
  app.bus.on('build:mode', ({ active }) => { arriving = active; if (active) queueMicrotask(() => { arriving = false; }); });
  core.addTool({
    id: 'plans', title: 'Blueprints', icon: 'drafting-compass', order: 50,
    enter() { if (!arriving) panel.open(); },
    exit() { panel.close(); },
    pointer(e) { if (e.down && e.button === 'main') panel.open(); },
    hud: () => [{ keys: ['build.main'], text: 'Choose a blueprint', press: 'build.main' }],
  });

  core.blueprints = { starters, open: data => panel.open(data), save };
}
