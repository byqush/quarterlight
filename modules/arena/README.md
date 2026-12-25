# arena

The Breakers: the yard where old arcades are broken up, and everything that is a fight. Owner: L15. Design, file list and journeys: `docs/squads/L15.md`.

Every part has `create(arena) -> { api?, start? }`, called by `index.js` of its side. A part that throws is reported and left out.

| Part | For the player | Server | Browser |
|---|---|---|---|
| `fight` | health, shield, lying down, being lifted, what ended it | `fight.js` | `fight.js`, `signs.js`, `yard.js` |
| `pots` | stakes, and coins of the crowd | `pots.js` | in `fight.js` |
| `news` | how a fight ended, for whoever was not there to hear it | `news.js` | notices |
| `arms`, `shots` | what the hands do, the rack, the dummies | `arms.js`, `shots.js` | the same |
| `foes`, `pit` | machines, and waves of them | `foes.js`, `pit.js`, `pit/night.js` (the best of tonight) | the same |
| the yard | boards, crane, and what one sees first from the door | `world/yard.js` | `yard.js`, `yard/arrival.js` |
| `rings` | the Ring and the Lot | `rings.js` | `rings.js` |
| `bosses`, `kit` | the Magnet, the Press, things for builders | `bosses.js`, `kit.js` | the same |
| `street` | the door in Overglass, and the board on the pavement before the gate | `street.js` | - |

## For other modules

**Service `combat`, server:** `k.use('combat')`

- `enable(room, { teams, mend, kind, on })` makes a whole room a fight; `teams(player) -> side`, friends have the same side. `enable(room, null)` ends it.
- `hp(player)` is a number, or null when no fight is on. `down(player)`.
- `hurt(room, target, amount, { by, kind, push, name })` and `heal(room, target, amount)`; target is a player, a user id or the id of a machine. Nobody outside of a fight can be hurt.
- `busy(userId)` whether somebody is in a fight that has something at stake: the Pit, the Press, the Ring or the Lot. A party does not take them along. The yard, and a world that fights all the time, are no reason to stay.

**Events, server bus:** `combat:kill { room, by, target, kind }` (`by` is a user id; `kind` is `player` or the kind of machine), `combat:wave { room, wave, players }` when a wave is cleared.

**Public fields of a player:** `extra.hp` 0 to 100 while a fight is on, else missing.

**Boards:** `arena:wave`, `arena:duel`, `arena:press`.

**Names shared by the parts but not in `shared/ids.js`:** `WIND` (an arm is drawn back), `KIT` (the three arms of a person) and `DUMMY` in `shared/arms.js`.

**A call through the yard:** `arena.fight.call(room, player, text)` tells everybody who is free that something has begun which they can join. The Pit, the Ring, the Lot and the Press use it.

**Come along:** whoever pulls the lever of the Pit asks the party and whoever stands near (`server/ring.js`, `arena.ask`): one key, twenty seconds. Whoever has the card of their last visit open reads it there instead. Who was asked does not get the call as well.

**Out of the Pit:** walking out over a lit plate pays the whole take. Whoever is carried out gets half of what they had when the plate was lit last, before the first plate half of the take. So staying after wave 3 costs something when it goes wrong. Every wave somebody has stood through pays `WAVES.pay` coins on top, which no defeat halves.

**The first times down:** as long as only people are there who have never cleared wave 2, the machines of wave 1 come one by one and those of wave 2 two by two (`GENTLE` in `server/pit.js`).

**Alone with a panel open:** the machines of the Pit wait, two minutes in one wave at most (`Run.read` in `server/pit.js`). Even the shortest look costs five seconds of that, so the menu is no shield.

**One fight at a time:** whoever is in a match of the Ring or the Lot cannot go down into the Pit before it is decided, neither by its lever nor by a card. Two questions never listen to the same key: the younger one waits.

**At the posts of the Ring and the Lot:** whoever has a post behind the crosshair means the post, not the person who stands before it. An offer of theirs moves beside the open card of a person and keeps its keys; where there is no room, as on a phone, it is back when the card closes (`client/rings.js`).

**A place of one's own:** `freeSpot(room, mark)` in `server/spot.js` gives the nearest free place beside a mark, 1.2 m from everybody. Whoever comes out of a fight is put there.

**A reload is no defeat:** a seat in a fight is kept for 15 seconds after a page has gone or a connection has broken, and the same person gets the same fighter back. Whoever travels away has left at once. A fight the server could not finish is told to everybody who was in it, as soon as they are back.

**While somebody fights** the objective line of `shell` is taken (`arena.fight`, priority 38, in the Ring `arena.ring`, 40), so the guide waits. It is given back when the fight is over. Meanwhile `#ui` has the class `arena-fights`, and `arena-asks` while a question of the Ring or the Lot can be answered: whoever wants to show something of their own waits for both.

**Coins at stake** can go to somebody else, so they take what every gift takes: the Ring and the Lot ask `economy.mayGive` (a password and 100 coins earned here; coins from friends, likes, visitors and a given quarter do not count). The page asks before anybody chooses (`arena.ring`, `do: 'terms'`), so a stake one may not set is not offered. Fighting for nothing is open to everybody. No match begins while the line of somebody on the list is broken.

**Builders** are left alone by the light of an arena post while their tools are out, if they may build there (`idle` of `fight.open`).

## Keys

All of them can be changed in the settings, group "Fighting".

| Action | Key | Gamepad | Phone |
|---|---|---|---|
| `arena.strike`: strike or throw, held for the heavy one | left mouse button | RT | Strike |
| `arena.guard`: shield | right mouse button | LT | Shield |
| `arena.bare.strike`, `arena.bare.guard`: the same without a mouse. Signs name them until a mouse has moved, after that whatever struck last decides (`arena.arms.sign`) | [, ] | - | - |
| `arena.swap`: the other arm | Q | Y | Swap |
| `arena.first`, `arena.second`: one of the two arms | 1, 2 | - | - |
| `arena.skip`: next wave now | R | RB | Next |
| `arena.drop`: lying down, give up | R | Y | on the card |
| `arena.ring.yes`, `arena.ring.no`: answer in the Ring or the Lot | Y, N | right, left | Yes, No |
| `arena.ring.again`, `arena.ring.leave` | R, Backspace | RB, - | Again, Leave |
| `interact.use` (kernel): lever, posts, bell, rack; held: lift a friend | E | X | tap, or hold |

## Handbook pages

`arena:start`, `arena:arms`, `arena:pit`, `arena:ring`, `arena:bosses`, `arena:kit` (`shared/defs/`).

## Cost

Measured on 24 December 2026 at 1280x720 and 1600x900, quality 2: 0.06 ms per frame and 4 draw calls more in the arrival view of Overglass; 0.08 ms in the yard; 0.54 ms with 23 machines around two people. On the server 1.7 ms per tick with 24 machines and 8 people.

## Tests

`node tools/check.mjs arena` and `node tools/test.mjs arena`, or `node --test "modules/arena/test/*.test.js"`. `test/stage.js` gives a yard with two people in it.
