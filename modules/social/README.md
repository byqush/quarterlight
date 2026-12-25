# social

Talking, friends, parties, Rows, the Rally, letters and voice. The design, the messages and the owners of all files are in `docs/squads/L10.md`.

## Service `social`, server

| Member | What it does |
| --- | --- |
| `friends(userId)` | ids of the friends |
| `party(userId)` | `{ id, leader, members: [userId] }` or null |
| `coming(userId)` | id of the world the party takes this person to within the next seconds, or null. Whoever asks people into a world leaves them out: nobody is asked twice for the same journey |
| `beside(room, player)` | `[x, y, z, yaw]`: the nearest place next to them where nobody stands. For everybody who is brought to somebody |
| `takes(hostId, guestId)` | id of the party this guest would join by coming to the host, or null: no party, a full one, the guest has their own, or a block stands in between |
| `along(hostId, guestId, partyId)` | the guest has said yes and stands beside the host: they join that party without a second journey. If it does not take them any more, they are told, and stay beside the host |
| `follows(userId)` | whether this person travels along with a party |
| `row(userId)` | `{ id, name, tag, color }` or null |
| `shows(viewerId, userId)` | whether this person lets the viewer know where they are. The one answer for every list of the platform |
| `system(target, text)` | a line in the chat without a speaker. target: a room, a user id or `'all'` |
| `letter(userId, { from, name, text, coins, items: [{ item, qty, meta }], key })` | a letter from the house or a townsperson, with gifts. The same key never posts twice. Returns null when the box is full of unread letters; the key is not used up then, so try again later |

## Service `social`, browser

| Member | What it does |
| --- | --- |
| `say(text)`, `whisper(userId)`, `invite(userId)`, `write(userId)` | speak here, open a whisper, invite into the party, open an empty letter |
| `isFriend(userId)`, `inParty()`, `inParty(userId)` | for others in the browser: is this person on my list, am I in a party, are they in mine; the bus event `social:friends { ids }` tells when the list changes |
| `people(tab)` | opens the People panel: `friends`, `here`, `party`, `row` or `letters`. Without a tab it opens at what waits for an answer, else on Party in a party, on Here without friends and on Friends otherwise. The page it was left on comes back as long as that has not changed |
| `ask({ id, icon, title, text, tone, yes, no, seconds, urgent, onYes, onNo, onGone })` | a question card at the right edge, answered with Y or N. For every squad that lets one player ask another something. `urgent: true` when something happens by itself as it runs out: then it also stands above an open panel |

The card that runs out first is on top and owns the keys. For 450 ms after another card came to the top the keys do nothing, so nobody answers a question they have not seen. On a phone only the card on top is there, the next one comes after it. Where it stands on a small screen says `modules/shell/client/style/small.css`: under the top bar. With a gamepad the cross answers, right is yes and left is no.
An invitation to a party and "would like to come along" also stand on the page Party, because an open panel hides the card. One answer is enough for both.

## Events on the server bus

| Event | When |
| --- | --- |
| `social:friend { a, b }`, `social:unfriend { a, b }` | a friendship begins or ends |
| `social:gift { from, to }` | somebody sent a letter with coins or things |
| `social:share { userId, on }` | somebody switched "Friends may see where I am" |
| `social:party { id, leader, members, left }` | after every change of a party. leader is null when it is over |
| `social:trip { userId, worldId }` | a journey with the party has been offered and begins in six seconds. Cards that ask the same person into the same world go away |
| `social:row { rowId, userId, joined }` | somebody joined or left a Row |
| `social:rally { rowId, userId, worldId }` | a Rally was called |

**Public fields of a player:** `extra.row = { id, tag, color }`, `extra.voice = true` while voice is on.

## Who sees where you are

One function decides: `s.shows(viewer, id)` in `server/common.js`. Friends see it if the switch on the page Friends and the privacy page of the account allow it; people in the same party or Row see it too, unless the switch is off.
Blocked people never do, and a world that is closed to the viewer is never named. The id of the world is not part of `s.person`.
Where no world can be named, `place.why` says the reason (`s.whereIs`), and `c.kit.whereText(place)` puts it into words: on the way, in a private world, the place is not shown.
The page Here also lists who is online in other worlds (`social.elsewhere`, asked every five seconds while the page is open): friends, party and Row always, others only if they let everybody know where they are. The rest is only counted.
A leader who hides their place is still followed by the party. That is what a party is for.

## Who has come

Whoever comes to this server after more than two minutes away is news for everybody who is online in another world: one line, `social.arrived` (`server/arrivals.js`), only while at most eight people are online and only for those who may see where they are. Friends read "is online" instead, and in the same world the avatars module says it. The line waits, for ten minutes at most, while one is in the middle of something. Building is no reason to wait: people build for an hour.

## Through every door together

- Six seconds after the leader has arrived somewhere the others follow, unless they stay. A private world opens for them when the leader may build there: `s.refusal(host, guest, world)` in
  `server/common.js` asks `bring` of the service `worlds`, and without that module the roles of the world. The same rule holds for a call to a friend (it goes through `worlds.call`, unless the yes joins a party too) and for a Rally.
- One yes for both: whoever is asked to come by somebody in a party joins that party as they arrive, and the card says so before. Whoever travels with others already stays with them.
  Only the yes on the card counts (`yes` in `social.join`), and only for the party the card spoke of.
- Whoever says yes to a party is brought to its leader with the same six seconds (`fetch` in `server/party.js`), also into the leader's private world. A closed world, a private round, a race or a broken line: both
  sides read it at once, and whoever waits for the leader follows when the round is over or the leader is back. Whether somebody is in a race, a fight or a game is what `core.busy` says; without it only private rounds are noticed. They stay behind, both sides read why, and "Go now" on the card is still a yes.
- Whoever goes somewhere else on their own while the six seconds run has answered: they stay where they went, and the leader hears it. It does not count when they only come back to the same world after a broken line, or end up in the world the leader is in.
- Whoever cannot answer, because they are writing or on their way, gets twenty seconds instead of six, once for each journey (`social.party.wait`, `TIME.partyWait`): the browser asks for it before it shows the card. The card stands at the lower left of an open panel, on a phone at the top: there it covers no main button.
- On the page Party the leader has "Bring here" (`social.party.bring`, an offer of six seconds; refused for a minute after a "Stay", and for those who do not follow), a member "Take me to Ada" (`social.party.take`, at once).
- Whoever invites somebody who is in a party already may ask to come along (`server/party-knock.js`). Its leader gets one yes or no; the question moves to a new leader and ends with the party, or when the one who asks says yes to somebody else. An invitation from that party meanwhile is the yes.
  When two parties ask each other, the first yes answers both questions. A member who asked for somebody else of the other party still waits for that answer.
- No question stands there whose yes a block would refuse: when somebody joins or leads who has blocked the one who asks or is asked, or the other way round, the card goes away, and it ends like a question without an answer.
  An invitation goes with whoever sent it when they leave the party, so nobody says yes to Ann and gets the others.
- Whoever cannot come along reads why, without the name of a closed world. The leader gets `social.party.behind { who, text, call: [userId], join: userId or null }`: one card for everybody who
  stayed at the same door, with the one button that helps, "Ask them to come" or "Back to Bob".
- `server/party-keep.js` writes every party down. After a restart it stands again, and each member has `TIME.partyKeep` to return; whoever stood beside the leader and wakes up elsewhere is brought back.
  A server that was away for more than ten minutes begins without parties. Whoever loses their place while they are away hears it once (`social.party.over { text, going, who }`), with "Go back in" or
  "Form it again" (`social.party.back`). Whoever was sent out of the party meanwhile reads that instead, and no way leads back in without an invitation.
- A block ends the shared party: the leader stays and the other one is out, anybody else who blocks leaves. The word is never said.

## Mute for me

`client/mutes.js`: a list in this browser (`social.muted`), nothing on the server, so nobody can find out. Lines of a muted person wait hidden in the log and are back when the mute is taken back; no sign above the head, no sound, no voice.
Friendship, party, questions and letters go on. The way back is in the same menu, and beside their name on the pages Friends and Here. The mute of the accounts module is another thing: it stops somebody from writing to anybody.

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
| `social.yes`, `social.no` | Y, N, on a gamepad right and left on the cross, only while a question is open |
| `social.talk` | T, held. On a phone the round button Talk, while voice is on and the browser can open a microphone |
| `social.talk.build` | the key left of 1, held, because T tries a machine while building |
| `social.rally.call` | none until the player chooses one |

## Registries

Prop `social:banner` (it takes the banner of the Row of whoever hangs it), six handbook pages in `shared/help.js`: chat, friends, parties, Rows, the Rally, letters and voice.

## Cost

Measured with all modules and 24 people around: 0.10 ms per frame while all of them speak, below 0.01 ms when nobody does; 9 more draw calls for the signs in sight. A Rally adds 2 draw calls for its minute.
Server: nothing runs per tick apart from timers. One line said to 30 people takes about 1 ms.

## Tests

`node tools/test.mjs social` and `node tools/check.mjs social`. One file per part, `party-keep.test.js` for the restart, `party-yes.test.js` for everybody who says yes and every place they may be in, `together.test.js` for coming to each other (free places, one yes for both, who is elsewhere), `words.test.js` for one real browser that writes, loses its line and comes back (addressees, letters, voice, focus), `voice-sound.test.js` for two real browsers that hear each other (a made-up microphone, no sound from the loudspeaker), and `house.test.js` for the rules that hold between the parts: places, the switch, muted people.

## Limits

Voice connects browsers directly and uses no STUN or TURN server, so it works on one computer or in one local network. Browsers give the microphone only to `localhost` or `https`.
