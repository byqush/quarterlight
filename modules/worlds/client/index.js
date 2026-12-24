// The browser side of the worlds squad. core/ holds what several parts need, every other import belongs to one worker.
import { createCore } from './core/index.js';
import { setupWish } from './wish/index.js';
import { setupKeep } from './keep/index.js';
import { setupAtlas } from './atlas/index.js';
import { setupAway } from './away.js';
import { setupIgnite } from './ignite/index.js';
import { setupStage } from './stage/index.js';

const STYLES = ['core', 'wish', 'keep', 'atlas', 'ignite', 'stage'];

export default {
  setup(app) {
    for (const name of STYLES) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: app.url(`style/${name}.css`) }));
    const c = createCore(app), { parts } = c;
    parts.wish = setupWish(app, c);
    parts.keep = setupKeep(app, c);
    parts.atlas = setupAtlas(app, c);
    setupAway(app, c);
    parts.ignite = setupIgnite(app, c);
    parts.stage = setupStage(app, c);

    app.provide('worlds', {
      /** Opens the atlas. tab: one of TABS in shared/messages.js, or 'sky'. */
      atlas: tab => parts.atlas.atlas(tab),
      /** Opens the world maker. */
      create: opts => parts.wish.create(opts),
      /** Opens the page of a world. */
      page: worldId => parts.atlas.page(worldId),
      /** Lets the player choose a world: Promise of its card, or null. opts: { title, mine } */
      pick: opts => parts.atlas.pick(opts),
      /** Opens the settings of a world, by default of this one. tab: 'world', 'sky', 'rules', 'people', 'invites', 'states', 'visitors' */
      settings: (worldId, tab) => parts.keep.settings(worldId, tab),
      /** Opens the place where an invitation code is typed. */
      code: () => parts.keep.code(),
      /** The owner of this world as { id, name }, when they are here and I may ask them whether I may build. Otherwise null. */
      host: () => parts.keep.host(),
      /** Asks them. The promise is kept as soon as they have the question, and rejects with a sentence when it could not be asked. */
      askToBuild: () => parts.keep.askToBuild(),
      /** Promise of the address of a 16:9 picture. */
      thumb: ref => c.thumb(ref),
      /** An element that shows this picture; takes a card. */
      picture: (card, attrs) => c.picture(card, attrs),
      mini: c.mini,
    });
  },
};
