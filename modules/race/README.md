# Racing

A cart on a plinth in the north avenue of Overglass, "Take a seat", and one sits in **The Chutes**: a yard, a garage full of runaway shop-front rides, and two tracks.
**Small Change** is a circuit of three laps around the yard. **The Unwinding Mile** is one mile (1,609 m) of chute that unrolls in front of you and winds up behind you, with somebody beside the road who
needs a push. Builders get the same roads for their own worlds. Why it is as it is, and who built what: `docs/squads/L14.md`.

## What a player can do

- **Drive**: hold the drift in a bend, let go when the sparks are white, and it shoves. Lit pads, a pedal pressed exactly on GO and the wake of somebody in front push as well. All carts drive exactly alike.
- **Race**: use a sign; in a cart it is enough to roll past it slowly. Everybody within 60 m, everybody in this world who sits in a cart, and the whole party, in any world, get a card and join with one key. A "Not now" is a no to that one race. Up to eight. Alone it starts after 4.5 seconds.
- **Come back for more**: medals, best times beside the signs, the own ghost from the second race on, coins, and one next thing after every race.
- **Stop for Fen**, 806 m down the Mile. Whoever gives cart 13 a push gets a way that others do not have, and hears on it why she drives there every night. She knows who comes back, and says something else then.
- **Dress the cart** at the turntable in the garage: six shapes, colours, number, trails and horns. Some are free, some cost coins, some are earned.
- **Build a track** in one's own world from the shelf Racing: straight, bend, ramp, loop, jump, booster, start arch, checkpoint, cart stand. The pieces click together, the arch says what is missing.

## How it is put together

`server/index.js` and `client/index.js` load one file per part. A part is `create(race) -> { api?, start? }`; `race` comes from `server/lib.js` and `client/lib.js`. A part that breaks is reported and left out.

| Part | Server | Browser | Shared |
| --- | --- | --- | --- |
| Driving | `carts.js`: seats, placing, what movement is believed | `drive.js`, `drive/`: input, bodies, camera, marks and sparks | `drive.js` one step of a cart, `defs/drive.js` its numbers |
| The Mile and the land | `mile.js`: who has helped, and whom Fen knows; `world/chutes.js` | `mile.js`, `mile/`: unrolling road, obstacles, Fen, scenery; `strip.js` the paint of a road | `defs/tracks.js` both tracks, `defs/fen.js` what Fen says |
| Garage | `garage.js`, `world/garage.js` | `garage.js`, `garage/` | `defs/carts.js` parts and prices |
| Race control | `control.js`, `control/races.js`, `control/ghosts.js` | `control.js`, `control/` | `defs/control.js` pay, medals, what comes next |
| Builders' kit, HUD, sound | `kit.js` | `kit.js`, `kit/`, `show.js`, `show/` | `defs/kit.js` pieces, joints, circuits |

- `shared/ribbon.js` the shape of a road: `Ribbon` (a middle line with width, bank and curled edges) and `Road` (where am I on it). `shared/track.js` gates, laps, order, medals. All of it runs in Node.
- `shared/ids.js` every name, message, schema and number of a race, but for the one question about Fen, `race.fen`, which is in `shared/defs/fen.js`. `shared/site.js` who stands where in The Chutes.
- Fen speaks while people drive: at most a dozen words at a time, each line for as long as it takes to read it (`readMs`), and all of them before the finish. The test counts.
- The world is built again when `VERSION` in `server/world/chutes.js` or `server/world/garage.js` goes up.

## What the server decides

Who sits where, when GO is, every gate, fork, time, place, stop and medal, who has helped, what is paid and what somebody owns. The browser moves its own cart, and the server refuses a movement that is too fast, goes through a wall,
hangs in the air or comes before GO. Its speed limit lies a little above the fastest honest cart, so somebody with a changed browser could still drive at the boost speed all the way; such a run counts.

## Services

- Server `race`: `vehicle(room, type, at, owner)` puts a cart into any world (`type`: `'cart'` or a shape such as `'tub'`), `tracks()` lists the house tracks as `{ id, title, length, laps, medals }`.

## Events

- Server: `race:finish { userId, track, ms, place, count }` for everybody who crosses the line, `race:mile { userId, ms, place, helped, stops }` for the Mile in addition. On roads of builders only from 200 m on. `stops`: how often somebody stood still after GO.
- While one waits on the grid or drives, `#ui` has the class `is-racing` and the objective line of `shell` is taken (`race.edge`, priority 38): the upper edge belongs to the race.
- Browser: `race:seat { on }`, `race:run { run, why }`, `race:done RESULT`, `race:push { why, seconds }`, `race:bump { kind, hard }`, `race:layout {}`. `race:probe` fills the object it is given with what tests want to know.

## Saved

Scores `race:change` and `race:mile` (ms, `meta { place, count, medal }`). In the store of the module: under `user:<id>` the keys `look`, `parts`, `run:<track>`, `way:<track>` (the ghost), `medal:<track>:<medal>` and `fen` (how often somebody has driven behind her down the service chute); under `world:<id>` the keys `times:<track>`.

## Coins

Coming in 10 (Small Change) or 12 (the Mile), 5 for each of up to three people beaten, at most 150 a day through `economy.reward`. Medals once: gold 40, silver 25, bronze 15, and a better one brings the lesser ones with it.

## Keys

W A S D or the stick drive, hold Space (RB) to drift, R (Y) back onto the road, E (X) get out, Q horn. Y answers a card, says "ready" on the grid and does the next thing after a race.

## Settings it listens to

"Calm camera" (`camera.comfort`) and reduced motion: no shake, no roll, no widening. `shell.flashes` off: steady lamps.

## Testing

    node --test "modules/race/test/*.test.js"
    node tools/check.mjs race
    node tools/drive.mjs open me --as Ann --world chutes --only core,race,shell

`test/pilot.js` drives any track in Node with the real step. The medals are set from it: after a change to `shared/drive.js`, `defs/drive.js` or `defs/tracks.js` run `drive.test.js` and `mile.test.js`.
How a script plays each part and where the proof lies: `docs/squads/L14.md` and `W14.1.md` to `W14.5.md`.
