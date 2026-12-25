import { loadCss } from './parts.js';
import { createWear } from './wear/index.js';
import { createMirror } from './mirror/index.js';
import { createEmotes } from './emotes/index.js';
import { createPortraits } from './faces/portraits.js';
import { createPlates } from './faces/plates.js';
import { createArrivals } from './faces/arrivals.js';
import { createNews } from './faces/news.js';
import { createDyes } from './dyes/index.js';
import { createGear } from './gear/index.js';

export default {
  setup(app) {
    for (const file of ['avatars', 'mirror', 'emotes', 'faces', 'dyes']) loadCss(app, `${file}.css`);
    const parts = {};                                // the parts of this module find each other here, at the moment they need each other
    parts.wear = createWear(app);
    parts.dyes = createDyes(app);
    parts.gear = createGear(app);
    parts.portraits = createPortraits(app);
    parts.emotes = createEmotes(app, parts);
    parts.mirror = createMirror(app, parts);
    parts.plates = createPlates(app, parts);
    parts.arrivals = createArrivals(app);
    createNews(app);

    app.provide('avatars', {
      portrait: parts.portraits.portrait,            // (look, size, { name }) -> Promise<url>
      picture: parts.portraits.picture,              // (itemId, size, { c, f }) -> Promise<url>, a wearable on a dark mannequin
      wardrobe: parts.mirror.wardrobe,               // ({ tab }) opens the mirror room
      editor: parts.mirror.editor,                   // (el, { recipe, onChange }) -> Off, the plain parts of a look, for townsfolk and other tools
      emote: parts.emotes.play,                      // (id) does it, as if chosen in the wheel
      plates: parts.plates,                          // { tag(userId, { text, color }) } a small label behind a name; null takes it away
    });
  },
};
