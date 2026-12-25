# hub

Overglass, the city in which everybody arrives (system world `overglass`, 384 x 160 x 384 blocks, always dusk), and Underglass, the machine below it (system world `underglass`, unlisted).
Design, owners, build order, marks, budget: `docs/squads/L12.md`.

`server/worlds.js` puts the city together from the files in `server/city/`. Raise the `VERSION` in a file there after a change, or running servers keep the old city. Street level is y = 40, the terrace y = 56, the centre of the Glass 192 / 192. The coin shows its face to the terrace, in the east.

**Doorways.** `server/ring.js` asks the service `worlds` (`featured`) which worlds stand behind the twelve doors, and without that module takes the brightest public ones of players and the starter worlds. A world keeps its door while it is among the brightest. Only `core:portal` things without `by` belong to the ring: whoever places a door in the city writes the id of their module into `by`.

**Marks.** All marks of `docs/SQUADS.md`; their data is `{ w, h, d, yaw }`: free space, and the yaw of a prop that faces visitors. `test/marks.js` lists every coordinate, and none of them moves (`arcade`, `arcade-door`, `club` and `club-door` did once, towards the street, when their halls became foyers: ask for a mark by its name, never write down where it is). `shop-lamps`, `shop-records`, `shop-trains`, `shop-books` and `foyer-cabinet` belong to `server/rooms.js` and go where the houses go. `folk-*` are named after the place, not the person: `lamplighter`, `flower-seller`, `map-seller`, `ferryman`, `clockmaker`, `night-nurse`, `pigeon-keeper`, `tailor`, `noodle-cook`, `old-champion`, `newspaper-boy`, `violin-maker`, `signwriter`, `mechanic`. The middle of each hall is marked too: `arcade`, `club`, `arena`, `race`, `repair-shop`, `market`; `repair-front` is the pavement before the open front of the Repair Shop, for whoever leads people there (`repair-door` lies inside, and from behind the house nobody gets in); also `glass` and `underglass`. `*-door` marks in the halls stand in front of a curtain at the back. `board` is the lower middle of a slate 24 x 10 m; the name IDA is chalked on it in blocks, a prop in front of the wall covers it.

## What a player finds here

- **The arrival**: on the first visit the light runs from the horizon to the pad, with the own name on the great sign. Any key, button or tap makes it short. `client/voice/arrival.js`.
- **Behind the arrival pad** (`server/city/garden.js`): two beds with cherries and benches, a hedge with lamps, and on the axis of the arch the stall DAWN TEA, shut for tonight, under a window like the one of the coin. The ways to MAKE A WORLD and to the mirror stay open; `test/overglass.test.js` walks them.
- **The city speaks**: great sign, screens, two paper tapes. Only what really happened, only public worlds. Kept over a restart. `server/voice/`, `client/voice/`.
- **Doors**: twelve lit worlds around the Glass (`server/ring.js`), and right under the coin `hub:own-door`, on which everybody reads their own world; without one it opens the world maker.
- **The fingerpost** `hub:fingerpost`, right of the view of the coin: seven boards for the Tuppenny, the Breakers, First Light, the Chutes, the Proving Stairs, the Float and the Repair Shop, each on the side of its stairs. Used, it hangs a mark over the door that was chosen until one stands there. The list is `WAYS` in `shared/defs/post.js`, the only place to change it; `client/post.js` draws it. A world of the house that gets a door in the city (`PLACES` in `server/doors.js`) needs a board too; a test says so.
- **The ring line**: three trams, a round in 104 s, a pure function of the server clock (`shared/tram.js`). `meet()` is called after each step of the own body; the outer side stays chained, the side towards the Glass opens at the stops.
- **Five shops to walk into**: LAMPS, RECORDS, MODEL TRAINS, BOOKS and the SECOND SUN CAFE (`server/city/rooms.js`, one function per room). Hester Lamb, Suki Brandt, Mo Calloway and Abel Nye stand behind the tills (`server/keepers.js`, through the service `folk`); in the cafe one helps oneself, from a machine beside the bar. The three cars on Mo Calloway's table are where the real ones are. All other shops have a lit window and a card on the door. To open another shop, add a room under its name and door and window follow; `test/rooms.test.js` then asks for the word in the knock line and for a picture on the walls.
- **Two foyers** (`server/city/halls.js`): six machines and rows of bulbs lead to the door of The Tuppenny; in The Float three frames of light beat with the drum behind the door, worked out from the server clock, and stay steady for whoever wants no flashes.
- **The ends of the avenues** (`server/city/ends.js`): in the south THE OPEN AIR, a screen with benches that shows the worlds of players, in the north LOOK BACK, a lit ring over a deck with two telescopes. The west ends at the canal, the east at the terrace.
- **Painted walls** `hub:mural` (`client/doors/mural.js`): a poster for each of the five shops on every bare side wall.
- **Goods, front doors, steam**: `client/life/`, welded into two shapes per eighth of the city. What lies in windows is drawn in `goods.js`, what stands in rooms in `fittings.js`; what moves in rooms is `client/life/rooms.js`.
- **Front doors that stay shut** answer a knock with one line, never the same twice in a row; the first of a visit says which doors do open. Under the marquee of a cabinet house that carries the name of a game, the answer is where the game stands, and the mark of the fingerpost hangs there, unless somebody already follows another one. All words are in `shared/knock.js`; `client/life/knock.js` is one target for all doors, with the lowest priority there is.
- **Roofs and the coinway**: THE WAY UP on the corner of the south avenue, 14 linked roofs, two brass chutes that carry people (`server/city/roofs.js`, `coinway.js`). Their brass gives way in front of the lens and between the lens and the own figure (`client/below/clear.js`).
- **Loose change**: twelve coins, each hint leads to the next. Places and hints stay on the server (`server/below/places.js`); a browser hears of a coin within 14 m. 15 coins each, 250 for the last, once per person, and the badge `hub:all-twelve`.
- **Underglass**: hatch at the foot of the great shaft, lifts, carrying wheels, the lever. It lets the coins run for a minute and rests for three.

## For other modules

**Service `hub`, server**: `news(text)`, at most 64 letters, and `say({ text, sub, ms })` for the great sign; both answer false when `accounts` does not accept the words. `ownDoorTo(room, userId, worldId)`: the door under the coin, if it leads this person to this world now, else null; `worlds` asks it for "Show me my door".
**Events, server**: `hub:machine { userId, users, until }` (users: everybody who stood at the lever), `hub:change { userId, got, of }`.
**State of the room, messages, props**: `shared/ids.js`. No message goes from person to person. **Blocks**: 800 to 849. **Keys**: none of its own; everything is done with the use key.
**Saved** in the store of the module: `global/news`, `user:<id>/arrived`, `user:<id>/change`.
**Registered**: props and blocks in `shared/defs/`, five help pages (four in the group Overglass, one in Playing), one badge.
Whoever moves bodies on the server along the ring street calls `meet(body, ms)` of `shared/tram.js` after the step, or stays off the rails (49.4 to 52.6 m from the middle).

## Cost

All modules on, quality 2, 1600x900, one person. The time is that of this module alone, median and highest of twelve samples.

| | Draw calls | Triangles | JavaScript per frame |
| --- | --- | --- | --- |
| Arrival view from the terrace | 251 to 262 | 635,000 to 657,000 | 0.18 ms, one sample |
| Turned round on the arrival pad | 119 | 273,000 | 0.11 ms, one sample |
| Ring street | 137 | 372,000 | 0.13 ms, 0.16 at most |
| Terrace while the coins run | 245 | 607,000 | 0.37 ms, 0.47 at most |

The last two rows are older than the garden behind the pad and the windows of the towers. The numbers of the arrival view move by about 25,000 triangles with whoever walks and rides by: compare several samples. Rooms and foyers cost nothing from there: goods are drawn within 46 m, machines within 130 m, and a sign within a house needs `inside: true` in its data, or it is drawn from everywhere.

On the server the module does nothing per tick: it answers events and has three slow timers (coins near by, doors, tables). Look again with `tools/drive.mjs` and `js JSON.stringify(app.engine.stats())`.

## Tests

`node tools/test.mjs hub`, `node tools/check.mjs hub`, `HUB_FULL_ROUND=1` for a whole round in the tram, `node tools/shot.mjs --only core,hub --world overglass --out .tmp/x.png`. The browser tests queue for one of three places: on a busy machine add `--timeout 560`.
How a script plays and proves the parts of this module: "Proof for a journey" in `docs/squads/L12.md`.
