# motion

Ways to move, the things that help, and a stairwell that tests them. The plan is in `docs/squads/L03.md`; for players the same is told in F1, Handbook, under Moving and Building.

**What a player finds here**

- *On foot*: hands that pull one over edges up to 2.3 m, three jumps off walls, a slide that lives on the way down.
- *The awning*: hold jump in the air. Looking down buys speed, looking up turns it into height again.
- *The coin line*: hold the right mouse button at anything solid within 32 m and swing. Everybody else sees the line.
- *Rails and zip lines*: fall or jump onto one and ride. Lines whose ends meet pass the rider on.
- *Weightlessness*: a gravity lamp fills a room with any weight from nothing to double.
- *The Proving Stairs* (`proving-stairs`, in the Atlas): four flights with a clock, medals, records and one's own ghost.

**For builders**, on the shelf under Things, Movement: updraft, boost ring, grind rail, zip line, gravity lamp, trampoline. Course gates and tables of records only work in The Proving Stairs.

## Keys

| | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Glide | Space, held in the air | A | Jump |
| Slide, fold the wing, let go of a line | Ctrl or C | B | |
| Coin line | right mouse button or H, held | LT | Line |
| Start the flight again, also after stopping or finishing, within 40 m of its gates | R | RB | Again |
| Stop the run | Backspace | | Stop |
| First or third person; held: the other shoulder | V | Down | View |
| The other shoulder | X | | |
| Look left, right, up, down | `,` `.` `;` `/`, or 4 6 8 2 on the number pad | right stick | one finger |

The coin line is registered with `yields: true` (see `client/kernel/input.js`): any other action that wants the same key right now gets it. `input.wins(id)` says whether a press would arrive.

While somebody builds (`store` mode `build`) Ctrl belongs to the shortcuts: it neither crouches nor sinks, C does (unless somebody gave crouching no other key than Ctrl). A letter pressed together with Ctrl is a shortcut or nothing at all, never what the letter does alone. And flying stops at once, in height and in the plane, so that one ends where one let go.

## For other modules

| | |
| --- | --- |
| server `motion.deny(player, id, ['glide', 'hook'] or null)` | takes a way of moving away for a reason of your own and gives it back; ends when the player leaves the room |
| server `motion.may(player, what)` | whether 'glide' or 'hook' is allowed right now |
| browser `motion.can(what)`, `motion.deny(id, what)` | the same for one's own body |
| server event `motion:course { userId, course, ms, medal }` | a flight was finished; course is `stairs`, `drop`, `wires` or `hollow`, medal `gold`, `silver`, `bronze` or `''` |
| `players.get(id).extra.rope` | where somebody's coin holds, `[x, y, z]` |

The rule `glide: false` of a world takes away the wing and the coin line. While `logic.game` runs, the coin line rests.
While the clock of a flight runs, `#ui` has the class `motion-runs`, and `motion-glides` while the awning is open: whoever wants to show something of their own waits for the first.
The first medal of each kind on each flight pays coins through `economy.reward`, once. Records are the scores `motion:<flight>` of the kernel, ghosts lie in the module's store.

## How it is made

- The body moves in the browser at 60 Hz. The server checks every report: first `server/kernel/room-move.js` (how fast, how high, through walls), then `server/guard.js` (is there a rail, a line, a slope, a place without weight).
  A slide is followed as well (`server/foot.js`): on level ground it runs out, whatever the browser says.
  A claim may look wrong for 0.7 s, then the body is put back. A new way to move needs numbers in `MOVE` (`shared/physics.js`) and a `motion.claim(mode, fn)`.
- Zones, lines and springs of a thing are a pure function of that thing (`shared/defs/*`, `shared/fields.js`), laid the same way on both sides.
- The camera (`client/kernel/camera-boom.js`) feels ahead for walls. What it cannot foresee, a beam that a jump puts in the way, does not cut the picture: the lens flies to its new place in a moment, through the open air only. Looking up from the ground it comes up beside the head.
- What it makes of its room is decided in `client/kernel/camera-room.js` (`test/room.test.js`). When a wall takes the chosen shoulder it looks over the other one and comes back by itself; X still has the last word. With no room behind and a person or a machine right in front, inside of the picture, it rises a little and looks down. On an upright picture it stands farther back, higher and more to the side. The first two rest while somebody builds.
- `physics.ray(..., { plants: true })` also stops at what one walks through, `{ solid: true }` looks through rings and gates (`shared/physics-plants.js`, `test/rays.test.js`).
- `client/air`, `client/lines`, `client/weight`, `client/view`, `client/course` are the five parts. `client/tools.js` is what they share, `client/synth.js` what their sounds are made of.
- The clock of a flight runs on the server (`server/course/runs.js`): gates count in order, and only when the way between two reports passes through the opening. The page notes the flight in the memory of its tab: after F5 it says that the clock has stopped, and R still starts that flight again, also on a server that was restarted.
- The mark of a flight hangs in the next gate, but behind the gates named in `wind` and `gaps` of `FLIGHT` (`shared/defs/course.js`) it first stands in the wind ("Wind", and "Up" once one is in it) or in the gap of the floor (`client/course/way.js`), because the gate itself cannot be reached in a straight line from there. The pilot of `flights.test.js` flies at nothing but this mark, a second late, and must come through the first time.
- The world is `server/world/stairs.js` and `flights.js`. Gates, falls and the ways between them are all in the table `GATES`. Raise `version` after changing it.

## Tests

`node tools/test.mjs motion`, `node tools/check.mjs motion`.

`test/bench.js` runs the real body, the real check and the real claims without a browser, a minute in a fraction of a second. `refused` has to stay empty for honest movement and must not for a cheat. Only somebody who is built in is refused once, and that one time the server lets them out (`test/walled.test.js`).
`test/flights.test.js` flies all four flights with it by pressing keys: run it after every change to physics, modes or the world. `PILOT=1 node --test modules/motion/test/flights.test.js` prints the way and the time at every gate. Gold on Drop lies just above what it needs, so that only a clean flight wins it.

Measured on 2026-12-24 at 1600 x 900, quality 2, all modules loaded: 0.03 ms of script per frame in Overglass and on the landing; about 0.05 ms per tick with 30 people in the stairwell.
