# social

Talking, friends, parties, Rows, the Rally, letters and voice. The design, the messages and the owners of all files are in `docs/squads/L10.md`.

## Service `social`, server

| Member | What it does |
| --- | --- |
| `friends(userId)` | ids of the friends |
| `party(userId)` | `{ id, leader, members: [userId] }` or null |
| `row(userId)` | `{ id, name, tag, color }` or null |
| `shows(viewerId, userId)` | whether this person lets the viewer know where they are. The one answer for every list of the platform |
| `system(target, text)` | a line in the chat without a speaker. target: a room, a user id or `'all'` |
| `letter(userId, { from, name, text, coins, items: [{ item, qty, meta }], key })` | a letter from the house or a townsperson, with gifts. The same key never posts twice. Returns null when the box is full of unread letters; the key is not used up then, so try again later |

## Service `social`, browser

| Member | What it does |
| --- | --- |
| `say(text)`, `whisper(userId)`, `invite(userId)`, `write(userId)` | speak here, open a whisper, invite into the party, open an empty letter |
| `isFriend(userId)`, `inParty()` | for others in the browser; the bus event `social:friends { ids }` tells when the list changes |
| `people(tab)` | opens the People panel: `friends`, `here`, `party`, `row` or `letters`. Without a tab it opens at what waits for an answer, else where it was left |
| `ask({ id, icon, title, text, tone, yes, no, seconds, onYes, onNo, onGone })` | a question card at the right edge, answered with Y or N. For every squad that lets one player ask another something |

The card that runs out first is on top and owns the keys. For 450 ms after another card came to the top the keys do nothing, so nobody answers a question they have not seen. On a phone only the card on top is there, the next one comes after it. Held sideways it stands left of the dock, below the messages, and the line of the next step makes room (`client/styles/kit.css`). There a `text` of about 200 characters fits above its buttons, no more.

## Events on the server bus

| Event | When |
| --- | --- |
| `social:friend { a, b }`, `social:unfriend { a, b }` | a friendship begins or ends |
| `social:gift { from, to }` | somebody sent a letter with coins or things |
| `social:share { userId, on }` | somebody switched "Friends may see where I am" |
| `social:party { id, leader, members, left }` | after every change of a party. leader is null when it is over |
| `social:row { rowId, userId, joined }` | somebody joined or left a Row |
| `social:rally { rowId, userId, worldId }` | a Rally was called |

**Public fields of a player:** `extra.row = { id, tag, color }`, `extra.voice = true` while voice is on.

## Who sees where you are

One function decides: `s.shows(viewer, id)` in `server/common.js`. Friends see it if the switch on the page Friends and the privacy page of the account allow it; people in the same party or Row see it too, unless the switch is off.
Blocked people never do, and a world that is closed to the viewer is never named. The id of the world is not part of `s.person`.
A leader who hides their place is still followed by the party. That is what a party is for.

## Through every door together

- Six seconds after the leader has arrived somewhere the others follow, unless they stay. A private world opens for them when the leader may build there: `s.refusal(host, guest, world)` in
  `server/common.js` asks `bring` of the service `worlds`, and without that module the roles of the world. The same rule holds for a call to a friend (it goes through `worlds.call`) and for a Rally.
- Whoever cannot come along reads why, without the name of a closed world. The leader gets `social.party.behind { who, text, call: [userId], join: userId or null }`: one card for everybody who
  stayed at the same door, with the one button that helps, "Ask them to come" or "Back to Bob".
- `server/party-keep.js` writes every party down. After a restart it stands again, and each member has `TIME.partyKeep` to return; whoever stood beside the leader and wakes up elsewhere is brought back.
  A server that was away for more than ten minutes begins without parties. Whoever loses their place while they are away hears it once (`social.party.over { text, going, who }`), with "Go back in" or
  "Form it again" (`social.party.back`). Whoever was sent out of the party meanwhile reads that instead, and no way leads back in without an invitation.
- A block ends the shared party: the leader stays and the other one is out, anybody else who blocks leaves. The word is never said.

## Words keep their addressee

- A line or a letter that waits keeps the people it was written for: a person, the party, the Row. It comes back with them or not at all; only the writer turns it to somebody else, with Tab, the sign in front of
  the line, or "Change" on a letter. The party and the Row travel along as `to` in `social.say`, so a line for one party is refused in the next one.
  An empty line after a whisper goes on with the same person, also when somebody else has whispered meanwhile; Tab turns it to that one first.
- A letter that was begun waits under its own name. "Go on writing to Bob" opens it, "Another letter" begins one beside it.
- A letter has a key until the server has answered. A repeat hears `{ again: true, same, to }`: only the very same letter counts as delivered. For another one the page says that the first had arrived, and Send sends this one too.
- After a broken line voice asks for its mark again (`net:back`), because the server may have a new body for us.

## Names of Rows

`server/names.js` compares names and tags by what they look like: without invisible characters, with look-alike letters folded. Words that sound like the people who look after the place are refused, in tags too, with or without a number (MOD2).
No list of look-alikes is complete, so one word may not mix two alphabets; signs of Chinese, Japanese and Korean may stand beside any other.
A Row that has such a name already keeps it. In the chat and in lists `kit.office(role)` draws a lit badge beside moderators and admins; no name and no tag can contain it. `from.role` in a line is there only for them.

Lists of people in this world take `kit.around()`, never `players.all()`: blocked people are hidden far below the world and must not appear in them.

## Keys

| Action | Key |
| --- | --- |
| `social.chat` | Enter |
| `panel.social.people` | O |
| `social.yes`, `social.no` | Y, N, only while a question is open |
| `social.talk` | T, held. On a phone the round button Talk, while voice is on and the browser can open a microphone |
| `social.talk.build` | the key left of 1, held, because T tries a machine while building |
| `social.rally.call` | none until the player chooses one |

## Registries

Prop `social:banner` (it takes the banner of the Row of whoever hangs it), six handbook pages in `shared/help.js`: chat, friends, parties, Rows, the Rally, letters and voice.

## Cost

Measured with all modules and 24 people around: 0.10 ms per frame while all of them speak, below 0.01 ms when nobody does; 9 more draw calls for the signs in sight. A Rally adds 2 draw calls for its minute.
Server: nothing runs per tick apart from timers. One line said to 30 people takes about 1 ms.

## Tests

`node tools/test.mjs social` and `node tools/check.mjs social`. One file per part, `party-keep.test.js` for the restart, `words.test.js` for one real browser that writes, loses its line and comes back (addressees, letters, voice, focus), `voice-sound.test.js` for two real browsers that hear each other (a made-up microphone, no sound from the loudspeaker), and `house.test.js` for the rules that hold between the parts: places, the switch, muted people.

## Limits

Voice connects browsers directly and uses no STUN or TURN server, so it works on one computer or in one local network. Browsers give the microphone only to `localhost` or `https`.
