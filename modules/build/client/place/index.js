// W05.1: placing and taking away, the bar, and how building sounds and feels.
//   tool.js   the tool "Blocks"            box.js    its arithmetic
//   bar.js    the bar, strip.js its keys   feel.js   sound, light and the nod of the camera, flash.js its shells of light
//   front.js  where the first block hangs  lesson.js  from the first block to the first house
import { ORDER } from '../../../../shared/constants.js';
import { createBar } from './bar.js';
import { createFeel } from './feel.js';
import { createLesson } from './lesson.js';
import { createBlocks } from './tool.js';

const SAID_MS = 1700;

/** The words right under the crosshair: the size of what is drawn, or why something cannot be done. */
function createTag(app) {
  const { h } = app.ui, size = h('b'), detail = h('span'), el = h('div.build-tag', { hidden: true, role: 'status' }, size, detail);
  let timer = 0;
  app.ui.root.append(el);
  function show(text, more, warn) {
    clearTimeout(timer);
    timer = 0;
    size.textContent = text; detail.textContent = more;
    el.classList.toggle('is-no', warn);
    el.hidden = false;
  }
  const hide = () => { clearTimeout(timer); timer = 0; el.hidden = true; };
  app.bus.on('build:mode', hide);
  return {
    size: (text, more) => show(text, more, false),
    /** A sentence. It stays for its time even when the button was only tapped and the drawing under it is over at once. */
    say(text) { show(text, '', true); timer = setTimeout(hide, SAID_MS); },
    hide() { if (!timer) hide(); },
  };
}

/** B in a place that belongs to somebody else: not an error, but the moment to ask its owner, when they are here, or to offer a world of one's own. */
function offerWorld(app) {
  let open = false;
  app.bus.on('build:refused', async ({ why }) => {
    const worlds = app.tryUse('worlds'), create = worlds?.create;
    let owner = null;
    try { owner = (typeof worlds?.askToBuild === 'function' && worlds.host?.()) || null; } catch (err) { app.log.error('Nobody could say whether the owner is here', err); }
    if ((typeof create !== 'function' && !owner) || !app.store.get('world')) { app.ui.toast(why, { kind: 'warn' }); return; }
    if (open) return;
    open = true;
    try {
      const answer = await app.ui.dialog({
        title: owner ? `Build here with ${owner.name}` : 'Build somewhere of your own',
        body: owner ? `Only builders can change this world. ${owner.name} is here and can make you one with a click. Or you make a world of your own.` : `${why} A world of your own takes a name and a click, and nobody can stop you there.`,
        actions: [{ id: 'later', label: 'Not now' }, ...(typeof create === 'function' ? [{ id: 'create', label: 'Make a world', primary: !owner }] : []), ...(owner ? [{ id: 'ask', label: `Ask ${owner.name}`, primary: true }] : [])],
      });
      if (answer?.action === 'ask') { try { await worlds.askToBuild(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } } else if (answer?.action === 'create') await create();
    } catch (err) { app.log.error('The world maker did not open', err); app.ui.toast('The world maker did not open. Try it again in a moment.', { kind: 'warn' }); } finally { open = false; }
  });
}

export function create(app, core) {
  const tag = createTag(app), feel = createFeel(app, core);
  let bar = null;
  core.say = text => { feel.refuse(); tag.say(text); };
  core.addTool(createBlocks(app, core, { tag, feel, lesson: createLesson(app, core), redraw: () => bar?.redraw() }));
  bar = createBar(app, core);
  offerWorld(app);
  app.engine.onUpdate(() => bar.frame(), ORDER.UI);
}
