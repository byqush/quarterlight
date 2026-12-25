# Racing

A cart on a plinth in the north avenue of Overglass, "Take a seat", and one sits in **The Chutes**: a yard, a garage full of runaway shop-front rides, and two tracks.
**Small Change** is a circuit of three laps around the yard. **The Unwinding Mile** is one mile (1,609 m) of chute that unrolls in front of you and winds up behind you, with somebody beside the road who
needs a push. Builders get the same roads for their own worlds. Why it is as it is, and who built what: `docs/squads/L14.md`.

## What a player can do

- **Drive**: hold the drift in a bend, let go when the sparks are white, and it shoves. Lit pads, a pedal pressed exactly on GO and the wake of somebody in front push as well. A wall takes most of the speed for as long as one leans on it, and more the longer that lasts, so a held pedal alone wins no medal. All carts drive exactly alike.
- **Learn the road**: every bend that matters has a name, painted on the road a second before it. Some pads lie beside the middle, where the good line runs. Between a clean first evening and somebody who drifts every bend lie nine seconds on the Mile and twelve on Small Change, and gold asks for the drift. On the first run the panel with the clock says the name as the bend begins; once there is a best run it says at the end of each bend what it has cost ("Spoon +0.41"), and below that how one stands over all. The card at the end says where most was lost: "Most lost in the Spoon: 1.4 s.", against the own best run, or against the medal above when there is none.
- **Race**: use a sign; in a cart it is enough to roll past it slowly. Everybody within 60 m, everybody in this world who sits in a cart, and the whole party, in any world, get a card and join with one key. A "Not now" is a no to that one race. Up to eight. Alone it starts after 4.5 seconds.
- **Somebody to beat**: with fewer than four people on the grid of a house track, drivers of the house fill it up to four carts: Merrin Slate, Tuck Amory, Bo Larkin, Sable Quill and Pim Okoro, each with a cart and a temper. They drive near one's own level: one a little faster, one about equal, one a little slower. In the very first race somebody finishes here the last of them waits for whoever has trouble, and the card says who it was. After that nobody waits long: a better drive is a better place, and whoever stands about or only holds the pedal comes in last. A person who joins takes the place of one of them until 0.35 seconds before GO. Whoever starts a race can send them home on the grid, and that is remembered. Coming in ahead of one of them for the first time, with a medal of any colour, is worth the horn of that cart; the page of the best times shows whose one has.
- **Come back for more**: medals, best times beside the signs, the own ghost from the second race on, coins, and one next thing after every race. A race that ends early (given up, out of time, offline, page loaded anew) says so on the same card, and one stands before its start again. When somebody changes the road under a race, or puts the world back to a saved state, one sentence says that instead: nobody has given up. The way back in stays as a small line for as long as one sits in the cart or is near that start. The card goes with its key, or as soon as one drives on.
- **Stop for Fen**, 764 m down the Mile. Whoever gives cart 13 a push gets a way that others do not have, and hears on it why she drives there every night. A tall lamp with her number stands before her lay-by, and she calls 46 metres ahead, so that a fast cart can stop. The card says that one stopped, and does not count the time as lost. She knows who comes back, and says something else then.
- **Dress the cart** at the turntable in the garage: six shapes, colours, number, trails and horns. Some are free, some cost coins, some are earned.
- **Build a track** in one's own world from the shelf Racing: straight, bend, ramp, loop, jump, booster, start arch, checkpoint, cart stand. The pieces click together, the arch says what is missing.

## How it is put together

`server/index.js` and `client/index.js` load one file per part. A part is `create(race) -> { api?, start? }`; `race` comes from `server/lib.js` and `client/lib.js`. A part that breaks is reported and left out.

| Part | Server | Browser | Shared |
| --- | --- | --- | --- |
| Driving | `carts.js`: seats, placing, what movement is believed | `drive.js`, `drive/`: input, bodies, camera, marks and sparks | `drive.js` one step of a cart, `defs/drive.js` its numbers |
| The Mile and the land | `mile.js`: who has helped, and whom Fen knows; `world/chutes.js` | `mile.js`, `mile/`: unrolling road, obstacles, Fen, scenery, loose boards; `strip.js` the paint of a road, names too | `defs/tracks.js` both tracks, their bends and names, `defs/fen.js` what Fen says |
| Garage | `garage.js`, `world/garage.js` | `garage.js`, `garage/` | `defs/carts.js` parts and prices |
| Race control | `control.js`, `control/races.js`, `control/starts.js` where one stands after a race that ended early, `control/ghosts.js`, `control/limits.js` whether a cart can have driven that | `control.js`, `control/` | `defs/control.js` pay, medals, what comes next, `places.js` where most was lost, `defs/pace.js` what a medal takes in every bend |
| Drivers of the house | `control/drivers.js` who stands on the grid, who makes room, what they say; `control/driver.js` one at the wheel; `control/pace.js` how quick they are tonight | `drive/crew.js` figures, plates and words | `defs/drivers.js` who they are, `pilot.js` hands and eyes, `obstacles.js` what moves on the Mile |
| Builders' kit, HUD, sound | `kit.js` | `kit.js`, `kit/`, `show.js`, `show/` | `defs/kit.js` pieces, joints, circuits |

- `shared/ribbon.js` the shape of a road: `Ribbon` (a middle line with width, bank and curled edges) and `Road` (where am I on it). `shared/track.js` gates, laps, order, medals. All of it runs in Node.
- The drivers of the house are carts without an owner and with `state.house` (`'house:<id>'`), moved by the server with `shared/drive.js` like everybody else's. They live in `g.house` and never in `g.racers`, so whatever counts people counts only people. A race has two places: `place` and `count` among everybody on the road (sign over the road, card, bus, scores, the word "Won"), `among` and `people` among people only (coins). `RULES.full` is the number of carts they fill up to; tests about people set it to 0.
- A driver has a time to finish in and a plan of who is where when. Ahead of it they need less pedal, behind it they drive as well as they can; more speed than a person nobody has. The time comes from the best and the last time of the person beside them (`castOf`), and follows a little how that person is doing until three quarters of the way (`followed`). Beside somebody who has never finished here (`first`) the slow one waits for as long as it takes (`WAITS.first`), and when that is the only reason why they come in behind, `RESULT.kept` names them. In every other race nobody is slower than `TIMES.slowest`, which is quicker than a held pedal, and whoever is better than their last time gets away from them (`test/crew.js`, `drivers.test.js`).
- What a driver says stands over their plate. When they have just been overtaken, or are too near to be seen, the words come in at the lower edge of the picture with their name (`drive/crew.js`); on a phone the thumbs are there, so it stays quiet.
- A name owns the road until the next one, and a gate stands where it begins, so the splits of a run are enough to say where it was slow.
- Small Change has a second way that no help page and no card speaks of: the branch `over` in `defs/tracks.js`, behind loose boards after the Purse. It saves about half a second a lap for whoever hits its pad and costs as much when they do not. Its mouth is the ten metres of edge (x 362 to 352) that people who only want the road do not touch, not even when they slide out of the Purse: `test/keys.js` shows it, so ask it before moving anything there. For the server it is a fork like any other. Whoever takes it for the first time reads one line (`race.found`). Please leave it out of everything a player reads.
- `shared/ids.js` every name, message, schema and number of a race, but for the one question about Fen, `race.fen`, which is in `shared/defs/fen.js`. `shared/site.js` who stands where in The Chutes.
- Fen speaks while people drive: at most a dozen words at a time, each line for as long as it takes to read it (`readMs`), and all of them before the finish. The test counts.
- The world is built again when `VERSION` in `server/world/chutes.js` or `server/world/garage.js` goes up.

## What the server decides

Who sits where, when GO is, every gate, fork, time, place, stop and medal, who has helped, what is paid and what somebody owns. The browser moves its own cart, and the server refuses a movement that is too fast, goes through a wall,
hangs in the air or comes before GO. Its speed limit lies a little above the fastest honest cart, and before a time on a house track is written down and paid, `control/limits.js` compares every stretch of it with the quickest pilot there is. A run no cart can drive ends as `odd`: no time, no coins, no place, a card that says so, a line in the log and the number `race.odd`.
The limit is wide on purpose, because refusing one honest run is worse than letting a forged one pass. Whoever starts like a cart and then keeps the boost speed all the way still counts. After a change to the step or the roads `limits.test.js` prints what belongs into `FASTEST`.

## Services

- Server `race`: `vehicle(room, type, at, owner)` puts a cart into any world (`type`: `'cart'` or a shape such as `'tub'`), `tracks()` lists the house tracks as `{ id, title, length, laps, medals }`, `busy(userId)` says whether somebody is in a race now.
- A yes that takes somebody elsewhere (a party, a ride, a question from another person) leaves the cart behind: the kernel says `player:pushed` with the reason, and `carts.js` lets go of whoever is `TAKEN`.

## Events

- Server: `race:finish { userId, track, ms, place, count }` for every person who crosses the line (among everybody on the road, drivers of the house included, as soon as two people race; somebody alone is 1 of 1), `race:mile { userId, ms, place, helped, stops }` for the Mile in addition. On roads of builders only from 200 m on. `stops`: how often somebody stood still after GO.
- Inside the module, server: `run:fork { room, player, run, branch }` when somebody has taken a branch.
- While one waits on the grid or drives, `#ui` has the class `is-racing` and the objective line of `shell` is taken (`race.edge`, priority 38): the upper edge belongs to the race.
- Browser: `race:seat { on }`, `race:run { run, why, track }`, `race:done RESULT`, `race:push { why, seconds }`, `race:bump { kind, hard }`, `race:layout {}`. `race:probe` fills the object it is given with what tests want to know.

## Saved

Scores `race:change` and `race:mile` (ms, `meta { place, count, medal }`). In the store of the module: under `user:<id>` the keys `look`, `parts` (whoever has the part `horn:<id>` of a driver of the house has beaten them), `alone` (races without them), `last:<track>` (the last time, for their pace), `run:<track>`, `way:<track>` (the ghost), `medal:<track>:<medal>`, `found:<branch>` and `fen` (how often somebody has driven behind her down the service chute), and from the grid to the end of a race `racing` (`{ world, track, slot }`: whoever comes back with it was cut off); under `world:<id>` the keys `times:<track>`; under `global` the keys `layout:<track>`, the road the times were driven on. When a house track has changed, its times move to the board `race:<track>:until-<ms>` at the next start: nobody loses them, and none of them stands on the table as if driven on the new road. Whoever has such a time reads on the card and on the page of best times where it went. Ghosts of the old road are not shown any more. Medals stay won.

## Coins

Coming in 10 (Small Change) or 12 (the Mile), 5 for each of up to three people beaten (nothing for drivers of the house; as soon as two people race, the line about the coins names the same place as the card, "2nd of 4 on Small Change"), at most 150 a day through `economy.reward`. Medals once: gold 40, silver 25, bronze 15, and a better one brings the lesser ones with it.

## Keys

W A S D or the stick drive, hold Space (RB) to drift, R (Y) back onto the road, E (X) get out, Q horn. N on the grid sends the drivers of the house home or asks them back. Y answers a card, says "ready" on the grid, does the next thing on the card after a race, and in the small line starts that race again. N puts that card away. In a race E asks once more before it gives up, and says that Y starts the race again; the second press is good for as long as the question can be read. Whoever stands still for two seconds on the road reads both ways out: back onto the road, and give up. Within 46 metres of Fen, until she has had her push, E is hers: there only the first way is named, and nobody who rolls back to her is told that it is the wrong way.

## Settings it listens to

"Calm camera" (`camera.comfort`) and reduced motion: no shake, no roll, no widening. `shell.flashes` off: steady lamps.

## Testing

    node --test "modules/race/test/*.test.js"
    node tools/check.mjs race
    node tools/drive.mjs open me --as Ann --world chutes --only core,race,shell

`test/crew.js` drives whole races of a person against the drivers of the house in Node; after a change to the step, the roads or the medals run `drivers.test.js` as well. `test/pilot.js` drives any track in Node with the real step, `test/keys.js` does it with keys that are full on or off and hands that are late. The medals are set from it: after a change to `shared/drive.js`, `defs/drive.js` or `defs/tracks.js` run `drive.test.js`, `mile.test.js` and `places.test.js`. The last one also prints the lines for `defs/pace.js` when they are not true any more.
How a script plays each part and where the proof lies: `docs/squads/L14.md` and `W14.1.md` to `W14.5.md`.
