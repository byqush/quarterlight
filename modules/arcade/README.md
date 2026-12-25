# The Tuppenny

An amusement hall with eight games of our own. Go up to a cabinet, press the key for using things, and you play. A run costs nothing. The server plays every run again from its keys, so a score is never sent by a browser. How the parts meet and who owns what: `docs/squads/L16.md`.

- **World** `tuppenny` (template `server/worlds.js`), and three cabinets on the pavement in `overglass`.
- **Needs** `core`. Uses `economy` (tickets, the prize counter) and `avatars` (things to wear) when they are there. Without `economy` the tickets go straight into the bag and the counter says that it is closed.

## Games

| id | Title | Ida's line |
| --- | --- | --- |
| `tram` | LAST TRAM | 6,500 |
| `rings` | HOP THE GAP | 26,000 |
| `coin` | THE ONLY COIN | 12,000 |
| `saucers` | SIXTEEN SAUCERS | 5,000 |
| `lamps` | LAMPLIGHTERS, one or two against each other | 3,900 |
| `flaps` | FLIP FLAP | 11,000 |
| `watch` | NIGHT WATCH, one or two together | 6,800 |
| `wires` | WRONG NUMBER | 12,500 |

Rules in `shared/games/<id>.js` (pure, 60 steps a second), pictures and sounds in `client/games/<id>.js`.

The rules of a game stand on the glass until the first press; until then no clock runs, there is no seed, and nothing is counted (`arcade.start`). After "Again" they show for about one second, because somebody has just pressed. A run for two starts by the clock of the server, with a longer count when one of them has never played that game.

A page out of sight stands still, and its run waits: 20 seconds at a time, two minutes in all. After that the house ends it, and what was reached counts (`server/referee.js`).

What to aim for next stands in `shared/defs/goals.js`: three early scores of Ida's for every game, on the way to her line, and one sentence for whoever got nothing. The early scores are only ever `next`, never a line on a table.

Whoever begins at a machine for two asks their party and whoever stands near (`server/cabinets/ring.js`): one key, twenty seconds. Alone one can begin all the same.

## Service `arcade`

| Side | Function | |
| --- | --- | --- |
| server | `records(limit = 10)` | the latest top lines of the house, newest first: `[{ game, title, name, initials, score, at }]`. A run together is one record with both names. Survives a restart |
| server | `lines(game, limit = 10)` | the table of all time of one game, best first, Ida among them: `[{ rank, userId, name, initials, score, at, ida }]`. The board of the city shows it |
| server | `tickets(userId)` | how many tickets somebody has |
| client | `tables(game?)` | opens the tables, at one game if one is named |

## Events on the bus of the server

| Event | |
| --- | --- |
| `arcade:score { userId, cabinet, score, record }` | once for every person and counted run, solo or together. `cabinet` is the game, for example `tram`. `record`: a new top line, above everybody and above Ida. Not for a match against a friend, not for a run that was more than 15 seconds slower than the clock |
| `arcade:run { userId, game, run, score, frames, counts, mode, won, partner, state, room, prop }` | for every run that has ended, counted or not |
| `arcade:mended { userIds }` | the broken cabinet has been mended |

## Messages and state

All names stand in `shared/ids.js`, all shapes in `docs/squads/L16.md`.

| Message | |
| --- | --- |
| `arcade.play`, `arcade.keys`, `arcade.leave`, `arcade.watch` | playing and watching at a cabinet. After a broken line a page asks `arcade.watch { id, run }` for its own run; when the server has none like it, the answer is `{ run: 0, was }` with `was: { score }` if the house has written it down and null if it is lost |
| `arcade.mine` | what somebody has done at the broken cabinet |
| `arcade.tables { game }` | `{ game, ever, today, mine, mineToday, next, tickets }`. `ever` and `today` are at most ten lines `{ rank, userId, name, initials, score, at, ida }`; `mine` and `mineToday` are the own line wherever it stands, or null; `next` is the line above the own best, or an early score of Ida's when that is nearer (then with `when` and `label`), or null. Ida has `ida: true` and no `userId` |
| from the server | `arcade.begin`, `arcade.live`, `arcade.result`, `arcade.next`, `arcade.record` |

Room state: `arcade.cab.<prop id>` what goes on at a machine; `arcade.tops` the top line of every game; `arcade.lines { <game>: n }` counts up when something on the tables of a game has changed, so whoever shows them asks again; `arcade.broken`.

## Tables

- **Of all time:** the scores of the kernel, board `arcade:<game>`, the best run of every player. Ida's line is mixed in when they are read. She is not a user.
- **Today:** table `arcade_runs`, one row for each run and person. It starts afresh at midnight where the server stands. Rows are kept for eight days, records for good.
- Whoever deletes their account takes their lines along. New letters or a new name show on all tables at once.

## Tickets and prizes

The item is `arcade:ticket`. All numbers stand in `PAY` in `shared/defs/prizes.js`: nothing for no points, 1 to 5 below Ida's first early score (`shared/defs/goals.js`), the closer the more; from there on 5 for the run, up to 48 for how close it came to Ida's line (24 when level), 3 for an own best, 60 for a record; a match pays 14 to the winner and 6 to the other. At most 400 a day, and the result says so in words. Paid through `economy.reward` with the key `arcade:<run>:<user>`, so a run never pays twice.

The counter opens the shop `arcade:prizes` of the economy: twelve prizes from 20 to 2,000 tickets.

| Kept | Worn |
| --- | --- |
| `arcade:squeaker` 20, `arcade:last-saucer` 90, `arcade:second-cup` 150, `arcade:moth-lamp` 320, `arcade:tram-bottle` 650, `arcade:small-hall` 1,400 | `arcade:paper-crown` 35, `arcade:rosette` 60, `arcade:headset` 220, `arcade:goldfish` 450, `arcade:backpack-cabinet` 950, `arcade:house-crown` 2,000 |

Models in `client/scores/keepsakes.js`, clothes in `client/scores/clothes.js`. A new prize is one line in `PRIZES`, one shape, and a place on the counter in `client/prizes.js`.

## Props

| Type | |
| --- | --- |
| `arcade:cabinet`, `arcade:double` | data `{ game }`; the wide one is for `lamps` and `watch`. Enlarged ones can be played, too: every distance to a machine grows with it (`growth` in `shared/defs/cabinets.js`) |
| `arcade:table` | a lit board for a wall. Data `{ game }` shows the first five and the best of today, `''` the top line of all eight. Anybody may put one up in a world of their own |
| `arcade:counter` | the prize counter |
| `arcade:broken`, `arcade:part` | the cabinet that is out of order, and what it lacks |
| `arcade:exit` | the way out of the hall. The server says where it ends: on the pavement in front of the Tuppenny, from the marks `arcade-door` and `arcade-front` of the city |
| `arcade:label`, `arcade:bulbs`, `arcade:lustre`, `arcade:settee`, `arcade:broom` | decorations of the hall |

## Keys

Only while a game listens, all of them can be changed in the settings: `arcade.left`, `arcade.right`, `arcade.up`, `arcade.down` (A D W S or the arrows), `arcade.a` (Space or J), `arcade.b` (left Shift or K). Gamepad: the cross or the left stick, A and X. On a phone the glass shows a stick and buttons; a game with one button takes a finger anywhere. In the panel the wheels for the letters take the arrow keys, letters and the mouse wheel.

## Tests

| | |
| --- | --- |
| `node --test modules/arcade/test/scores.test.js` | tables, midnight, records, tickets, the daily limit, the counter, a restart, a deleted account, life without the economy |
| `node --test modules/arcade/test/skeleton.test.js` | the eight games are complete and pure, the referee, a hall that starts |
| `node --test modules/arcade/test/hand.test.js`, `head.test.js` | rules and lengths of the games of the hand and of the head |
| `node --test modules/arcade/test/hall.test.js` | the hall, the same machines after a restart, its way out and the broken cabinet |
| `node --test modules/arcade/test/cabinets.test.js`, `duo.test.js` | coin on the glass, watching, leaving; two at one machine (takes about four minutes) |
| `node modules/arcade/test/lab.mjs play wires` | a game plays itself: scores, lengths, time for a step, rules |
| `node modules/arcade/test/lab.mjs draw wires --at 5,30,60 --out .tmp/x.jpg` | a sheet of pictures, large and as seen from the pavement |
| `node tools/check.mjs arcade` | everything the platform asks of a module |

## How a script does it and proves it

1. **A score.** In `tuppenny` or on the pavement of `overglass`: walk to an `arcade:cabinet`, use it, play, or leave with Escape once there are points. Proof: a row in `scores` with `board = 'arcade:<game>'`, the `user_id` of that person and `score > 0`, and a row in `arcade_runs` with `board = 1`.
2. **Tickets.** After the same run: a row in `stacks` with `item = 'arcade:ticket'`; `arcade_runs.tickets` says how many this run has paid.
3. **A record.** The run is higher than every row of the board and than Ida: `arcade_runs.record = 1`, and the room gets `arcade.record`.
4. **A prize.** With at least 20 tickets: walk to `arcade:counter`, use it, buy the rubber pigeon. Proof: a row in `stacks` with `item = 'arcade:squeaker'` and 20 tickets fewer. From more than eight metres away the same purchase is refused.
5. **The broken cabinet.** Take the three `arcade:part` in the hall, use `arcade:broken` twice (mend, then ride) and stop at all ten stops. Proof: a row in `stacks` with `item = 'arcade:punched'`. Friends who stand at the machine together share what they carry.
6. **Two at one machine.** Ann plays at an `arcade:double`, Bob uses the same one: both get `arcade.begin`. Proof after the match: tickets for both, 14 and 6.
7. **Three letters.** Walk to an `arcade:table`, use it, turn the wheels, press "Put them on the tables". Proof: `users.initials`.
