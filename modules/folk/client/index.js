// Seven parts, each a file with one entry: create(folk) -> its own small API, with start() if it needs one. A part that breaks is reported and left out,
// the others carry on: ask for another part as folk.<name>?.<call>?.() and only at run time. What every part gets is described in lib.js.
import { createTools, loadStyles } from './lib.js';

const PARTS = {
  figures: () => import('./figures.js'),       // W19.1 bodies near and far, plates, bubbles
  street: () => import('./street.js'),         // W19.1 the people of the city as the server places them
  talk: () => import('./talk.js'),             // W19.2 the conversation
  pets: () => import('./pets.js'),             // W19.3 companions
  life: () => import('./life.js'),             // W19.4 pigeons, cats, moths, passers-by
  favours: () => import('./favours.js'),       // W19.4 the list of favours, and being asked for one
  raid: () => import('./raid.js'),             // W19.5 the Collectors
};
const STYLES = ['street', 'talk', 'pets', 'favours', 'raid'];

export default {
  async setup(app) {
    const names = Object.keys(PARTS), styles = loadStyles(app, STYLES), files = await Promise.allSettled(names.map(name => PARTS[name]()));
    await styles;
    app.ui.occupies('raid', () => app.ui.root.classList.contains('folk-called'));
    const folk = this.folk = createTools(app);
    app.ui.occupies('evening', () => folk.evening());                       // the first steps are read beside a raid, but not beside this
    names.forEach((name, i) => {
      try {
        if (files[i].status === 'rejected') throw files[i].reason;
        folk[name] = files[i].value.create(folk) ?? {};
      } catch (err) { folk[name] = null; app.log.error(`The part "${name}" could not be set up`, err); }
    });
    app.provide('folk', {
      /** Opens the conversation with somebody who stands near. */
      talk: id => folk.talk?.open?.(id),
      /** Opens the list of favours. */
      favours: () => folk.favours?.open?.(),
      /** Opens the small machines of Wren Tully. */
      pets: () => folk.pets?.open?.(),
    });
  },
  /** Everything of every module is registered now, services exist. */
  start(app) {
    for (const name of Object.keys(PARTS)) try { this.folk[name]?.start?.(); } catch (err) { app.log.error(`The part "${name}" could not start`, err); }
  },
};
