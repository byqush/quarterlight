import { createAsks } from './asks.js';
import { createChat } from './chat.js';
import { createFriends } from './friends.js';
import { createKit, loadStyles } from './kit.js';
import { createLetters } from './letters.js';
import { createMutes } from './mutes.js';
import { createParty } from './party.js';
import { createPeople } from './people.js';
import { createRows } from './rows.js';
import { createVoice } from './voice.js';

export default {
  async setup(app) {
    await loadStyles(app, ['kit', 'chat', 'friends', 'party', 'rows', 'letters']);

    // c is shared by all parts. Use each other only inside handlers, never while loading: the later parts do not exist yet.
    const kit = createKit(app), c = { app, kit, ask: createAsks(app, kit), people: createPeople(app, () => (c.party.get() ? 'party' : c.friends.list().length ? 'friends' : 'here')) };
    c.mutes = createMutes(c);
    c.chat = createChat(c);
    c.friends = createFriends(c);
    c.party = createParty(c);
    c.rows = createRows(c);
    c.letters = createLetters(c);
    c.voice = createVoice(c);

    app.provide('social', {
      say: text => c.chat.say(text),
      whisper: userId => c.chat.whisper(userId),
      invite: userId => c.party.invite(userId),
      people: tab => c.people.open(tab),
      write: userId => c.letters.write(userId),
      ask: c.ask,
      /** Is this person on my list? The bus event 'social:friends' { ids } tells when the list changes. */
      isFriend: userId => c.friends.is(userId),
      /** Am I in a party? With a person: are they in mine? This page knows it, and a question to the server would bring back every card that waits. */
      inParty: userId => (userId === undefined ? Boolean(c.party.get()) : c.party.has(userId)),
      /** How many people are online in other worlds. A promise. */
      elsewhere: () => c.friends.elsewhere().then(d => d.people.length + d.more),
    });
  },
};
