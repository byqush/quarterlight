// W05.1: placing and taking away, the bar, and how building sounds and feels.
//   tool.js   the tool "Blocks"            box.js    its arithmetic
//   bar.js    the bar, strip.js its keys   feel.js   sound, light and the nod of the camera, flash.js its shells of light
import { ORDER } from '../../../../shared/constants.js';
import { createBar } from './bar.js';
import { createFeel } from './feel.js';
import { createBlocks } from './tool.js';

const SAID_MS = 1700;

/** The words right under the crosshair: the size of what is drawn, or why something cannot be done. */
function createTag(app) {
  const { h } = app.ui, size = h('b'), detail = h('span'), el = h('div.build-tag', { hidden: true, role: 'status' }, size, detail);
  let timer = 0;
  app.ui.root.append(el);
  function show(text, more, warn) {
    clearTimeout(timer);
    size.textContent = text; detail.textContent = more;
    el.classList.toggle('is-no', warn);
    el.hidden = false;
  }
  const hide = () => { clearTimeout(timer); el.hidden = true; };
  app.bus.on('build:mode', hide);
  return { size: (text, more) => show(text, more, false), say(text) { show(text, '', true); timer = setTimeout(hide, SAID_MS); }, hide };
}

/** B in a place that belongs to somebody else: not an error, but the moment to offer a world of one's own. */
function offerWorld(app) {
  let open = false;
  app.bus.on('build:refused', async ({ why }) => {
    const create = app.tryUse('worlds')?.create;
    if (typeof create !== 'function' || !app.store.get('world')) { app.ui.toast(why, { kind: 'warn' }); return; }
    if (open) return;
    open = true;
    try {
      const answer = await app.ui.dialog({
        title: 'Build somewhere of your own', body: `${why} A world of your own takes a name and a click, and nobody can stop you there.`,
        actions: [{ id: 'later', label: 'Not now' }, { id: 'create', label: 'Make a world', primary: true }],
      });
      if (answer?.action === 'create') await create();
    } catch (err) { app.log.error('The world maker did not open', err); app.ui.toast('The world maker did not open. Try it again in a moment.', { kind: 'warn' }); } finally { open = false; }
  });
}

export function create(app, core) {
  const tag = createTag(app), feel = createFeel(app, core);
  let bar = null;
  core.addTool(createBlocks(app, core, { tag, feel, redraw: () => bar?.redraw() }));
  bar = createBar(app, core);
  offerWorld(app);
  app.engine.onUpdate(() => bar.frame(), ORDER.UI);
}
