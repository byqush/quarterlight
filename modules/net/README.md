# net

Being connected: what happens when a line breaks, the rooms of a full world (called copies in the code), watching somebody, and how the line and the server are doing.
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
| `copies()` | opens the panel "Rooms of this world" |
| `watch({ id, ids, label, onEnd })`, `unwatch()`, `watching()` | look over somebody's shoulder; `ids` are the people the arrow keys go through |
| `line()` | `{ online, ping, jitter, late, in, out, kinds, grade }`, grade is `good`, `fair`, `poor` or `gone` |

## Events

Server bus, from the kernel: `room:lost { room, player, until }`, `room:back { room, player }`, `player:refused { room, player, why, built }` (`built`: blocks had been put around them, and they were let out), `net:strike { user, why }`.
Browser bus, from the kernel: `net:lost { restart, closed, unsaved }` (`restart`: the server said goodbye itself; `closed`: and nobody starts it again right away; `unsaved`: it could not save, and nobody knows whether it starts again), `net:back`.

**Public fields of a player:** `extra.lost` (server time until which the place is kept), `extra.watched` (how many are watching), `extra.unwatched` (does not want to be watched).

**While somebody watches**, the store value `mode` is `watch`. A part of the HUD with a list of modes needs `watch` in it to be seen then.

## Keys

| Key | What it does |
| --- | --- |
| U | "Rooms of this world". In build mode U takes back the last step |
| F3 | the performance panel, with "Your connection" under it |
| Arrow keys, RB and LB | while watching: the next person and the one before |
| Esc, Backspace, B | stop watching |

## A line that breaks

A page that connects with `/ws?asks=1` asks for its place itself: `resume { room, role, size, netId, warp, at, yaw, mode, sums }`, answered with `{ way: 'back' | 'enter' }`. `back` is followed by
`world.back` (like `world.enter`), only the chunks that differ, and `world.ready`. Without `asks=1` the server sends `world.enter` unasked.
The answer has `gone: true` when the world was taken down meanwhile: the page says "That world is gone."
A journey that loses the server goes on by itself when it is back, however long that takes: only time with a connection counts against its 45 seconds.
When another tab takes the game over, the page keeps everything and only lets go of the connection. "Continue here" asks for the place in the same way.

A page may wish for a place (`at` in `travel` and `resume`). It gets it only when a body could have walked there: `server/kernel/room-reach.js`.

### What was built meanwhile

`client/kernel/net.js` keeps every block edit until the server has answered it, however long that takes and also when the world has to be loaded anew. Then it is sent again, once.

- **Theirs stays.** Each edit says what stood in its cells when it was made. When it comes late, `server/kernel/room-edits.js` leaves out the cells that hold something else by now.
- **A server that is cut off** loses about its last second. `hello` carries `run`, another one after every start. If it changed without a goodbye (close code 1001 or 1012), the page asks once more for the blocks and things
  that were answered in the last ten seconds, or since the server said that it cannot save (`world.saving`), and still stand as this person left them.
- **What does not make it is said**, once and with its number: "3 blocks did not make it." and why. `net._missed` counts, `settleUp` speaks.
- **What is too far away for a visitor** (240 m) waits in the page until they are within 140 m of it, and that is said once.
- **Edits of a world one is no longer in** wait until one is there again, and that is said too. They survive F5 in `sessionStorage` (`ql.waiting`).
- At most 600 edits or 16 MB wait. What is beyond that is refused at once, in words.
- A thing (`props.place`) is a request: it stands there only when the server has said so. If the line broke before the answer came, `place` looks whether it has arrived and asks again if not, for twelve seconds.

The frame: `EDITS` as in `shared/protocol.js`, with its second byte 1 (sent after a break) or 2 (sent for the first time, with the low 16 bits of the server time in bytes 2 and 3), and behind it two bytes per cell.
0 is a frame without them. The server passes on only the usual form.

## For other modules

`app.interact.add({ ..., box: { c, h, yaw } })`: middle, half size and turn of a thing. What the line under the crosshair meets, or passes within half a metre, gets the use key, whatever stands beside it.
Somebody who is really under the crosshair wins over a thing the line only passes beside, or between the legs of. Whoever covers a machine leaves it to the one behind them.
Without `box` the thing counts as a narrow post around `at`. Things from `props.define` have theirs already.

`players._behind(player)` is how many ms ago somebody was where they are drawn. `players._stats()` is `{ delay, late }`. Both are for effects that ride on other people; nothing in the rules may depend on them.

## Tests and tools

`node tools/test.mjs net` runs everything. In `modules/net/test/`:

| File | What it is for |
| --- | --- |
| `looked-at.test.js` | the use key takes what is under the crosshair: real neighbours from the house worlds, from ten sides each |
| `sign.test.js` | the sign for a lost connection is there on the way to another world as well |
| `kept.test.js` | in a real browser: the server is killed in the middle of building, and a friend builds on the same cells while the line is gone |
| `hundred.mjs [people] [seconds]` | a full room: time per tick and bytes per person |
| `bots.mjs` | people who walk, build, travel and lose their line, in a private server or with `--url` and `--worlds` in one that runs |
| `soak.mjs` | the same for a long time, with an eye on memory |
| `hostile.mjs` | a browser that lies, for tests of any module |
| `tree.mjs <id>` | a copy of the platform for work on kernel files; `put` brings finished files back in one step |
