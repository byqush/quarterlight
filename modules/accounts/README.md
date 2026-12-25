# accounts

Names, passwords, recovery codes, cards, badges, reports, blocking, and the Front desk of the people who look after a server.
Design, files and data flow: `docs/squads/L09.md`. The kernel files `server/kernel/users.js`, `users-secrets.js` and `http.js` belong to the same squad.

## What a player finds

| Where | What |
| --- | --- |
| Esc, **You and your account** | tabs *Your card*, *Badges*, *Privacy*, *Sign-in* (password, recovery code, browsers, deleting the account) |
| E on a person | *Look at the card*, *Block*, *Report*; for staff also *Look up at the Front desk* |
| Esc, **Front desk** (staff only) | *Reports*, *People*, *Running*, *Log* |
| F1, Handbook | five pages: names, cards and badges, blocking, reporting, looking after a place |

**Who looks after the place:** the first account made on the computer the server runs on (its own address, see `accountRole` in `server/kernel/users.js`). A card tells that person once what it means.
Accounts made over the network never get the role by themselves; the server window then says once how the owner of the computer takes it.

**Keys:** none of its own.

## Service `accounts`

**Server:** `award(userId, badgeId)` true when new, `badges(userId)` -> `[{ id, at }]`, `shaping(userId)` true while a tool for earthworks is in the hand (what it moves is no block somebody has placed), `clean(text, { strict })` -> `{ text, ok, reason }` for every text others can read,
`muted(userId)` -> false or `{ until, reason, say }` (`say` is a finished sentence for that person), `allows(to, what, from)` with `whisper`, `invite`, `trade` or `where`,
`blocked(a, b)` either way. `blocked` is false when the blocked person is staff, so that they can do their work; whispers and letters between the two are stopped by `allows`.

**Browser:** `profile(userId)` opens the card, `you(tab)` opens your own panel (`card`, `badges`, `privacy`, `account`), `report({ kind: 'user' or 'world', id, name })`,
`isBlocked(userId)`, `block(userId, on)`, `badge(id, size)` a pin as an element.

**A badge of your own**, in `shared/index.js`: `reg.kind('badges').add({ id, title, blurb, icon, tone, group, order, goal, key, needs })`. The fields are explained in `docs/squads/L09.md`.

## Events on the server bus

| Event | When |
| --- | --- |
| `accounts:badge { userId, badge }` | somebody earned a badge |
| `accounts:met { a, b }` | two people stood together for three seconds; again after they parted |
| `accounts:place { userId, mark, n }` | somebody arrived at a known place of Overglass |
| `accounts:block { userId, otherId, on }` | a block was set or taken back. Never tell `otherId` |
| `accounts:punished { userId, kind, reason, until }` | warn, mute, kick or ban |
| `accounts:lifted { userId, kind }` | a mute or ban is over |
| `user:remove { user }` (from the kernel) | an account is being deleted: delete what you keep about this person |

Every message with its schema, role and limit stands in `shared/messages.js`.

## Good to know

- A mute holds for every new word others can read. Things in the world are looked at by their schema, so a new kind of sign needs no line. A new message that carries a name or a title
  belongs into `MESSAGES` of `server/quiet.js`; `test/security.test.js` looks through every module and finds it when it was forgotten. Moving things, and undoing, go on.
- A ban of the address also ends the lines of everybody else who is there from it, except staff, and is asked again at the first message of every new line. With IPv6 the whole line is closed, not one of its many addresses.
  Addresses are kept in memory only, apart from those that are banned.
- One person has one open report about somebody. What they tell later is added to it, and staff hear of it.
- Two names that look the same are the same name: `users._fold(text)` in the kernel says how a text looks, without invisible characters and with Latin letters for their twins in other alphabets.
  A capital I counts as a small l besides, and a single 0 as an o, so nobody becomes "PauI" beside Paul or "B0ss" beside Boss. Spaces, dashes, underscores and accents make no difference either: "An n" and "Änn" are Ann. Two such names from before both stay, and signing in still wants the name as it is written.
  An account goes before a guest who is not here: that guest gets a number and reads why at the next visit.
- Wrong passwords are counted per person and address. An open browser has a count of its own, so nobody else can use it up; what is guessed there counts at the sign-in too.
- A new password ends the printed recovery code and all other browsers.
- In the browser a button that asks the server goes through `parts.attempt`: it brings the focus back to the button, or to the place where it stood, and never to the next button.
- A message that reaches one person belongs into the table of `server/gate.js`: then blocks and privacy settings hold for it without another line of code.
- Reports quote only what the server heard: twelve lines for each audience, ten minutes, in memory. Nobody can invent a quote.
- Nobody sees, counts, settles or hears of a report about themselves or a world they made, whatever their role: `sees()` in `server/safety.js` decides it for the desk, the count, the news and the log.
  `accounts.readers` tells the form when nobody else could read a report, so that it can say so before sending.
- The log of staff can only grow. The database refuses changes, and an entry keeps the name also after the account was deleted. Going back to an earlier copy takes the later lines away:
  `server/turned.js` notices it at the next start, by a number that stands in the database and in `accounts-clock.json` beside it, and writes a line that says so.
- Nobody can send a forgotten password, so the way back is offered once, after the first success: a password to a guest who has lit a world, a recovery code to an account with a badge (`server/way.js`, `client/way.js`).
  It is a small card with two keys in the lane of questions (`client/note.js`, the card of the social module) and opens nothing by itself. It waits for a quiet moment without a prompt, an invitation or a game, keeps away where N opens the wires,
  and steps aside as soon as something else begins. Unanswered it comes back once, twelve hours later at the earliest. The card of the host uses the same lane for everybody who comes back.
  Whoever looks after the place reads it on their card instead. If that is lost too, `newPassword(dataDir, name, password, users)` in `server/forgotten.js` sets a new one while the server is stopped; its owner reads that in the city, and a card leads to a password of their own.
- Badges of modules that are not running are hidden, also from people who have them, and return with the module.
- The sign for a new badge waits until `app.ui.occupied()` says that nothing is going on: no panel, no game, and the build bar is closed.
- What the tools Earth and Ground move counts for no badge: the page says when one of them is in the hand (`accounts.earth`). Earth that comes back where a stroke has been, because it was taken back, counts for nothing either;
  a floor laid there by hand does.

## Tests

```
node tools/test.mjs accounts
node tools/check.mjs accounts
QL_SECURITY=race node --test modules/accounts/test/security.test.js      attacks one module, and names the guilty line
```

`security.test.js` attacks every module of the platform as a guest: roles, schemas, sizes, markup, floods. A failure there usually belongs to the module it names.
