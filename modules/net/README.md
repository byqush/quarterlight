# net

Being connected: what happens when a line breaks, copies of a full world, watching somebody, and how the line and the server are doing.
The design, the messages and the owners of all files, those of the kernel included, are in `docs/squads/L08.md`.

## Service `net`, server

| Member | What it does |
| --- | --- |
| `gather(userIds, worldId, { instance, at, mark, private })` | moves a group so that it ends in one room. Answers `{ room, moved: [userId], left: [{ id, reason }] }`; nobody is lost silently |
| `copies(worldId)` | the open copies: `[{ instance, number, people, most }]` |
| `watch(watcherId, targetId)`, `unwatch(watcherId)`, `watchers(userId)` | whose eyes are with whom. For arenas and races |
| `health()` | `{ tick: { p50, p95, max }, people, rooms, lines, uptime, memory }` |
| `refused()` | who was turned back by the checks lately: `[{ id, name, what, count, at }]` |

## Service `net`, browser

| Member | What it does |
| --- | --- |
| `copies()` | opens the panel "Copies of this world" |
| `watch({ id, ids, label, onEnd })`, `unwatch()`, `watching()` | look over somebody's shoulder; `ids` are the people the arrow keys go through |
| `line()` | `{ online, ping, jitter, late, in, out, kinds, grade }`, grade is `good`, `fair`, `poor` or `gone` |

## Events

Server bus, from the kernel: `room:lost { room, player, until }`, `room:back { room, player }`, `player:refused { room, player, why }`, `net:strike { user, why }`.
Browser bus, from the kernel: `net:lost { restart }` (`restart`: the server said goodbye itself), `net:back`.

**Public fields of a player:** `extra.lost` (server time until which the place is kept), `extra.watched` (how many are watching), `extra.unwatched` (does not want to be watched).

**While somebody watches**, the store value `mode` is `watch`. A part of the HUD with a list of modes needs `watch` in it to be seen then.

## Keys

| Key | What it does |
| --- | --- |
| U | "Copies of this world". In build mode U takes back the last step |
| F3 | the performance panel, with "Your line" under it |
| Arrow keys, RB and LB | while watching: the next person and the one before |
| Esc, Backspace, B | stop watching |

## A line that breaks

A page that connects with `/ws?asks=1` asks for its place itself: `resume { room, role, size, netId, warp, at, yaw, mode, sums }`, answered with `{ way: 'back' | 'enter' }`. `back` is followed by
`world.back` (like `world.enter`), only the chunks that differ, and `world.ready`. Without `asks=1` the server sends `world.enter` unasked. An edit that is sent again after a break happens once.

A page may wish for a place (`at` in `travel` and `resume`). It gets it only when a body could have walked there: `server/kernel/room-reach.js`.

## For other modules

`players._behind(player)` is how many ms ago somebody was where they are drawn. `players._stats()` is `{ delay, late }`. Both are for effects that ride on other people; nothing in the rules may depend on them.

## Tests and tools

`node tools/test.mjs net` runs everything. In `modules/net/test/`:

| File | What it is for |
| --- | --- |
| `hundred.mjs [people] [seconds]` | a full room: time per tick and bytes per person |
| `bots.mjs` | people who walk, build, travel and lose their line, in a private server or with `--url` and `--worlds` in one that runs |
| `soak.mjs` | the same for a long time, with an eye on memory |
| `hostile.mjs` | a browser that lies, for tests of any module |
| `tree.mjs <id>` | a copy of the platform for work on kernel files; `put` brings finished files back in one step |
