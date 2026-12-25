import { createCommon } from './common.js';
import { createChat } from './chat.js';
import { createFriends } from './friends.js';
import { createArrivals } from './arrivals.js';
import { createParty } from './party.js';
import { createRows } from './rows.js';
import { createLetters } from './letters.js';
import { createVoice } from './voice.js';

export default {
  setup(k) {
    // Steps already in this list never change: a step runs once per database. New steps go to the end.
    k.db.migrate([
      `CREATE TABLE social_friends (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) STRICT, WITHOUT ROWID`,
      `CREATE TABLE social_asks (from_id TEXT NOT NULL, to_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (from_id, to_id)) STRICT, WITHOUT ROWID`,
      'CREATE INDEX social_asks_to ON social_asks (to_id)',
      `CREATE TABLE social_rows (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, tag TEXT NOT NULL UNIQUE, motto TEXT NOT NULL DEFAULT '',
        look TEXT NOT NULL, created INTEGER NOT NULL) STRICT`,
      `CREATE TABLE social_row_members (user_id TEXT PRIMARY KEY, row_id TEXT NOT NULL REFERENCES social_rows (id) ON DELETE CASCADE, rank TEXT NOT NULL, since INTEGER NOT NULL) STRICT`,
      'CREATE INDEX social_row_members_row ON social_row_members (row_id)',
      `CREATE TABLE social_row_worlds (row_id TEXT NOT NULL REFERENCES social_rows (id) ON DELETE CASCADE, world_id TEXT NOT NULL, by_id TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (row_id, world_id)) STRICT, WITHOUT ROWID`,
      `CREATE TABLE social_letters (id TEXT PRIMARY KEY, to_id TEXT NOT NULL, from_id TEXT, from_name TEXT NOT NULL, text TEXT NOT NULL, coins INTEGER NOT NULL DEFAULT 0,
        gifts TEXT NOT NULL DEFAULT '[]', world TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, opened INTEGER NOT NULL DEFAULT 0, once TEXT UNIQUE) STRICT`,
      'CREATE INDEX social_letters_to ON social_letters (to_id, at)',
    ]);

    const s = createCommon(k);
    s.chat = createChat(s);
    s.friends = createFriends(s);
    s.party = createParty(s);
    s.rows = createRows(s);
    s.letters = createLetters(s);
    s.voice = createVoice(s);
    createArrivals(s);

    k.provide('social', {
      friends: userId => s.friends.list(userId),
      party: userId => s.party.of(userId),
      follows: userId => s.party.follows(userId),
      coming: userId => s.party.coming(userId)?.world.id ?? null,
      beside: (room, player) => s.beside(room, player),
      takes: (hostId, guestId) => s.party.takes(hostId, guestId),
      along: (hostId, guestId, partyId) => s.party.along(hostId, guestId, partyId),
      row: userId => s.rows.of(userId),
      system: (target, text) => s.chat.system(target, text),
      shows: (viewerId, id) => s.shows(viewerId, id),
      letter: (userId, letter) => s.letters.post(userId, letter),
    });
  },
};
