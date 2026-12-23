# social

Talking, friends, parties, Rows, the Rally, letters and voice. The design, the messages and the owners of all files are in `docs/squads/L10.md`.

**Service `social`, server**

| Member | What it does |
| --- | --- |
| `friends(userId)` | ids of the friends |
| `party(userId)` | `{ id, leader, members: [userId] }` or null |
| `row(userId)` | `{ id, name, tag, color }` or null |
| `system(target, text)` | a line in the chat without a speaker. target: a room, a user id or `'all'` |
| `letter(userId, { from, name, text, coins, items: [{ item, qty, meta }], key })` | a letter from the house or a townsperson, with gifts. The same key never posts twice |

**Service `social`, browser**

| Member | What it does |
| --- | --- |
| `say(text)`, `whisper(userId)`, `invite(userId)`, `write(userId)` | speak here, open a whisper, invite into the party, open an empty letter |
| `people(tab)` | opens the People panel: `friends`, `here`, `party`, `row` or `letters` |
| `ask({ id, icon, title, text, tone, yes, no, seconds, onYes, onNo, onGone })` | a question card at the right edge, answered with Y or N. For every squad that lets one player ask another something |

**Events on the server bus:** `social:friend { a, b }`, `social:unfriend { a, b }`, `social:party { id, leader, members, left }` after every change of a party, `social:row { rowId, userId, joined }`, `social:rally { rowId, userId, worldId }`.

**Public fields of a player:** `extra.row = { id, tag, color }`, `extra.voice = true` while voice is on.

**Registries:** prop `social:banner`, five pages for the handbook.

**Keys:** Enter chat, O people, Y and N answer a question, T held to talk.

**Tests:** `node --test "modules/social/test/*.test.js"`, `node tools/check.mjs social`.
