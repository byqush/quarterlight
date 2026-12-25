// Every message a browser may send to this module: what it carries, how often, and who may send it.
// Server files register them with s.on(name, fn), browser files send them with app.net.request(name, data). What the server
// answers and what it sends on its own is listed in docs/squads/L10.md.

export const CHANNELS = ['here', 'party', 'row', 'whisper'];
export const RANKS = ['captain', 'keeper', 'member'];      // of a Row, highest first

export const MOST = {
  chat: 280, friends: 200, asks: 50, party: 8, rowMembers: 100, rowWorlds: 6, letters: 60, letterText: 600, gifts: 3, coins: 1000, voicePeers: 8, elsewhere: 40,
};

export const TIME = {
  invite: 60000,             // how long an invitation to a party or a Row waits for its answer
  partyMove: 6000,           // the breath between the leader arriving somewhere and the others following
  partyWait: 20000,          // the same for somebody who cannot answer yet: they are writing, or on their way
  partyKeep: 180000,         // how long somebody who lost the line keeps the place in the party
  readyCheck: 20000,
  rally: 60000,              // how long a Rally stands
  rallyRest: 180000,         // and how long the Row waits for the next one
  away: 120000,              // whoever was here within this time has not arrived, they are back
};

export const FEW = 8;                                     // people online: with more than that nobody is announced to everybody
export const NEAR = { voice: 24, voiceFull: 4 };           // metres: a voice is gone at `voice` and at full volume within `voiceFull`

const user = 'id', none = {};

export const MESSAGES = {
  // ── chat (W10.1) ──────────────────────────────────────────────────────
  // to: for a whisper the user id; for the party and the Row its id, so that a line written for one never reaches another. The text may start with a command, see server/chat.js.
  'social.say': { schema: { channel: CHANNELS, to: 'id?', text: `string:1..${MOST.chat}` }, rate: [8, 8] },
  'social.history': { schema: none, rate: [6, 10] },

  // ── friends (W10.2) ───────────────────────────────────────────────────
  'social.friends': { schema: none, rate: [10, 10] },
  'social.friend.ask': { schema: { to: user }, rate: [10, 30] },
  'social.friend.answer': { schema: { from: user, yes: 'bool' }, rate: [30, 10] },
  'social.friend.cancel': { schema: { to: user }, rate: [20, 10] },
  'social.friend.drop': { schema: { id: user }, rate: [20, 10] },
  'social.friend.find': { schema: { name: 'string:2..20' }, rate: [10, 10] },
  'social.elsewhere': { schema: none, rate: [10, 10] },                      // who is online in other worlds
  'social.join': { schema: { id: user, yes: 'bool?' }, rate: [6, 10] },      // take me to this friend, party member or Row member. yes: they have asked me to come
  'social.call': { schema: { id: user }, rate: [10, 30] },                   // ask a friend to come here, or a whole party one after the other
  'social.share': { schema: { on: 'bool' }, rate: [10, 10] },                // may friends see which world I am in

  // ── parties (W10.3) ───────────────────────────────────────────────────
  'social.party.get': { schema: none, rate: [10, 10] },
  'social.party.invite': { schema: { to: user }, rate: [12, 30] },
  'social.party.answer': { schema: { party: 'id', yes: 'bool' }, rate: [20, 10] },
  'social.party.leave': { schema: none, rate: [10, 10] },
  'social.party.kick': { schema: { id: user }, rate: [10, 10] },
  'social.party.lead': { schema: { id: user }, rate: [10, 10] },
  'social.party.follow': { schema: { on: 'bool' }, rate: [10, 10] },         // travel along with the leader, on by default
  'social.party.stay': { schema: none, rate: [10, 10] },                     // not this time
  'social.party.go': { schema: none, rate: [10, 10] },                       // at once, without the rest of the six seconds
  'social.party.wait': { schema: none, rate: [10, 10] },                     // my hands are full, give me a moment longer
  'social.party.bring': { schema: { id: user }, rate: [16, 10] },            // the leader: this one of us to me, with the usual six seconds
  'social.party.take': { schema: none, rate: [6, 10] },                      // a member: me to the leader, now
  'social.party.knock': { schema: { to: user }, rate: [6, 30] },             // may I come along with the party this person is in?
  'social.party.let': { schema: { id: user, yes: 'bool' }, rate: [20, 10] }, // the answer of its leader
  'social.party.back': { schema: none, rate: [6, 10] },                    // my place was lost while I was away: back in, or everybody asked again
  'social.party.check': { schema: none, rate: [4, 30] },                     // the leader asks: everybody ready?
  'social.party.ready': { schema: { yes: 'bool' }, rate: [10, 10] },

  // ── Rows (W10.4) ──────────────────────────────────────────────────────
  'social.row.get': { schema: { id: 'id?' }, rate: [20, 10] },               // mine, or the public page of another one
  'social.row.found': { schema: { name: 'string:3..24', tag: 'string:2..4', motto: 'string:0..80', look: 'json:0..400' }, rate: [6, 30], role: 'user' },
  'social.row.change': { schema: { name: 'string:3..24?', tag: 'string:2..4?', motto: 'string:0..80?', look: 'json:0..400?' }, rate: [10, 30] },
  'social.row.invite': { schema: { to: user }, rate: [12, 30] },
  'social.row.answer': { schema: { row: 'id', yes: 'bool' }, rate: [20, 10] },
  'social.row.leave': { schema: none, rate: [6, 10] },
  'social.row.kick': { schema: { id: user }, rate: [10, 10] },
  'social.row.rank': { schema: { id: user, rank: RANKS }, rate: [10, 10] },
  'social.row.link': { schema: { world: 'id', on: 'bool' }, rate: [10, 10] },
  'social.row.go': { schema: { world: 'id' }, rate: [6, 10] },
  'social.rally': { schema: none, rate: [4, 30], room: true },
  'social.rally.go': { schema: { rally: 'id' }, rate: [6, 10] },

  // ── letters and voice (W10.5) ─────────────────────────────────────────
  'social.letters': { schema: none, rate: [10, 10] },
  'social.letter.send': {
    schema: { to: user, text: `text:1..${MOST.letterText}`, coins: `int:0..${MOST.coins}`, gifts: { list: { stack: 'id', qty: 'int:1..999' }, max: MOST.gifts }, key: 'id' },
    rate: [6, 60],
  },
  'social.letter.open': { schema: { id: 'id' }, rate: [30, 10] },
  'social.letter.drop': { schema: { id: 'id' }, rate: [30, 10] },
  'social.voice.on': { schema: { on: 'bool' }, rate: [10, 10], room: true },
  'social.voice.signal': { schema: { to: user, data: 'json:0..12000' }, rate: [240, 10], room: true },
};
