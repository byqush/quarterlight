// W05.1: placing and taking away, the bar, and how building sounds and feels.
//   tool.js   the tool "Blocks"            box.js    its arithmetic
//   bar.js    the bar, strip.js its keys   feel.js   sound, light and the nod of the camera, flash.js its shells of light
//   gap.js    a window in a hole, for fingers
//   front.js  where the first block hangs  lesson.js  from the first block to the first house
import { ORDER } from '../../../../shared/constants.js';
import { createBar } from './bar.js';
import { createFeel } from './feel.js';
import { createLesson } from './lesson.js';
import { forGlass } from './signs.js';
import { createBlocks } from './tool.js';

const SAID_MS = 1700;

/** The words right under the crosshair: the size of what is drawn, or why something cannot be done. */
function createTag(app, core) {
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
    say(text) { show(forGlass(core, text), '', true); timer = setTimeout(hide, SAID_MS); },
    hide() { if (!timer) hide(); },
  };
}

const OWN_MS = 1500, OWN_MOST = 60;    // so long the question waits for the list of one's own worlds, and so many of them are looked at
/** The world of one's own that somebody would mean: one that is lit before one that is dark, and then the one changed last. Null without any other than this. */
async function ownWorld(app) {
  const here = app.store.get('world')?.id;
  try {
    const { cards } = await app.net.request('worlds.list', { tab: 'mine', limit: OWN_MOST }, { timeout: OWN_MS });
    return cards.filter(c => c.mine && c.id !== here).sort((a, b) => b.lit - a.lit || b.updated - a.updated)[0] ?? null;
  } catch { return null; }                                         // then a new one is offered, as to somebody who has none
}

/** B in a place that belongs to somebody else: not an error, but the moment to ask its owner, when they are here, or to go where one may build. */
export function offerWorld(app) {
  let open = false;
  app.bus.on('build:refused', async ({ why }) => {
    const worlds = app.tryUse('worlds'), create = worlds?.create;
    let owner = null;
    try { owner = (typeof worlds?.askToBuild === 'function' && worlds.host?.()) || null; } catch (err) { app.log.error('Nobody could say whether the owner is here', err); }
    if ((typeof create !== 'function' && !owner) || !app.store.get('world')) { app.ui.toast(why, { kind: 'warn' }); return; }
    if (open) return;
    open = true;
    try {
      const own = await ownWorld(app), make = typeof create === 'function' ? [{ id: 'create', label: own ? 'Make another' : 'Make a world', primary: !owner && !own }] : [], later = { id: 'later', label: 'Not now' };
      const answer = await app.ui.dialog({
        title: owner ? `Build here with ${owner.name}` : own ? 'Build in your own world' : 'Build somewhere of your own',
        body: owner ? `Only builders can change this world. ${owner.name} is here and can make you one with a click. Or you build in a world of your own.` : own ? why : `${why} A world of your own takes a name and a click, and nobody can stop you there.`,
        actions: [later, ...make, ...(own ? [{ id: 'go', label: `Go to ${own.name}`, primary: !owner }] : []), ...(owner ? [{ id: 'ask', label: `Ask ${owner.name}`, primary: true }] : [])],      // the main one last, as in every dialog
      });
      if (answer?.action === 'ask') { try { await worlds.askToBuild(); } catch (err) { app.ui.toast(err.message, { kind: 'warn' }); } } else if (answer?.action === 'go') await app.travel.to(own.id); else if (answer?.action === 'create') await create();
    } catch (err) { app.log.error('The world maker did not open', err); app.ui.toast('"Make a world" did not open. Try it again in a moment.', { kind: 'warn' }); } finally { open = false; }
  });
}

export function create(app, core) {
  const tag = createTag(app, core), feel = createFeel(app, core);
  let bar = null;
  core.say = text => { feel.refuse(); tag.say(text); };
  core.addTool(createBlocks(app, core, { tag, feel, lesson: createLesson(app, core), redraw: () => bar?.redraw() }));
  bar = createBar(app, core);
  offerWorld(app);
  app.engine.onUpdate(() => bar.frame(), ORDER.UI);
}
