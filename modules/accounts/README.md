# accounts

Names, passwords, cards, badges, reports, blocking. Design, files and data flow: `docs/squads/L09.md`.

**Service `accounts`, server:** `award(userId, badgeId)` true when new, `badges(userId)`, `clean(text, { strict })` -> `{ text, ok, reason }`, `muted(userId)` -> false or `{ until, reason, say }`, `blocked(a, b)` either way, `allows(to, what, from)` for `whisper`, `invite`, `trade`, `where`.

**Service `accounts`, browser:** `profile(userId)` opens the card, `you(tab)` opens your own panel (`card`, `badges`, `privacy`, `account`), `report({ kind, id, name })`, `isBlocked(userId)`, `block(userId, on)`, `badge(id, size)` a pin as an element.

**Events (server):** `accounts:badge`, `accounts:block`, `accounts:punished`, `accounts:lifted`; the kernel emits `user:remove`.

**Keys:** none of its own. The panel is in the Esc menu, the card opens with E on a person.

**Test:** `node --test "modules/accounts/test/*.test.js"`, `node tools/check.mjs accounts`.
