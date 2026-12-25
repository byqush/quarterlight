// The browser side of accounts and safety: puts the parts together and offers the service every other squad uses.
import { createPanel } from './panel.js';
import { createParts } from './parts.js';
import { createAccount } from './account.js';
import { createBadges } from './badges.js';
import { createCards } from './cards.js';
import { createNote } from './note.js';
import { createPrivacy } from './privacy.js';
import { createSafety } from './safety.js';
import { createWay } from './way.js';

const STYLES = ['shared', 'account', 'badges', 'cards', 'privacy', 'safety'];

export default {
  setup(app) {
    for (const name of STYLES) document.head.append(app.ui.h('link', { rel: 'stylesheet', href: app.url(`style/${name}.css`) }));

    const a = { app, parts: createParts(app) };
    a.panel = createPanel(a);
    a.note = createNote(a);
    a.badges = createBadges(a);
    a.cards = createCards(a);
    a.privacy = createPrivacy(a);
    a.safety = createSafety(a);
    a.way = createWay(a);
    a.account = createAccount(a);

    app.provide('accounts', {
      profile: userId => a.cards.open(userId),
      you: tab => a.panel.open(tab),
      report: target => a.safety.report(target),
      isBlocked: userId => a.privacy.isBlocked(userId),
      block: (userId, on = true) => a.privacy.block(userId, on),
      badge: (id, size) => a.badges.icon(id, size),
    });
  },
};
