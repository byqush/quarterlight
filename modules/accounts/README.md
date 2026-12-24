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

**Server:** `award(userId, badgeId)` true when new, `badges(userId)` -> `[{ id, at }]`, `clean(text, { strict })` -> `{ text, ok, reason }` for every text others can read,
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

- A message that reaches one person belongs into the table of `server/gate.js`: then blocks and privacy settings hold for it without another line of code.
- Reports quote only what the server heard: twelve lines for each audience, ten minutes, in memory. Nobody can invent a quote.
- Nobody sees, counts, settles or hears of a report about themselves or a world they made, whatever their role: `sees()` in `server/safety.js` decides it for the desk, the count, the news and the log.
  `accounts.readers` tells the form when nobody else could read a report, so that it can say so before sending.
- The log of staff can only grow. The database refuses changes, and an entry keeps the name also after the account was deleted.
- Badges of modules that are not running are hidden, also from people who have them, and return with the module.
- The sign for a new badge waits until no panel is open.

## Tests

```
node tools/test.mjs accounts
node tools/check.mjs accounts
QL_SECURITY=race node --test modules/accounts/test/security.test.js      attacks one module, and names the guilty line
```

`security.test.js` attacks every module of the platform as a guest: roles, schemas, sizes, markup, floods. A failure there usually belongs to the module it names.
