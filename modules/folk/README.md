# folk

The people of Overglass, the favours they ask for, small machines that follow you, pigeons and passers-by, and the Collectors of Amalgam. Owner: L19. Design, file list, rules and the proof for journeys: `docs/squads/L19.md`.

| Part | Server | Browser |
| --- | --- | --- |
| The street: where everybody is | `server/street.js` | `client/figures.js`, `client/street.js` |
| The talk: lines, memory, friendship | `server/talk.js`, `server/lines/` | `client/talk.js` |
| Companions | `server/pets.js` | `client/pets.js` |
| Favours | `server/favours.js`, texts in `shared/favours.js` | `client/favours.js` |
| Pigeons, cats, moths, passers-by, and the crack in the pavement Juno tells about | `server/life.js` | `client/life.js` |
| People without a name: how they look, stand and make room, the scenes on the terrace and in the streets, what they say | `server/terrace/` | `client/terrace/` |
| Raids | `server/raid.js` | `client/raid.js` |
| The first visit of a player's life | `server/raid/first.js` | `client/grey/first.js` |
| The grey: ash around a hooded door, and the wave when the colour comes back | | `client/grey/ash.js` |
| The letters of Sterling Grist, in the tray beside the bell | `server/raid/letters.js`, `server/raid/tray.js` | `client/raid/letter.js` |
| Every lamp at once, the evening everybody wins together. Rules, places, clock: `shared/great.js` | `server/great/` | `client/great/` |

A part that breaks is reported and left out, the others carry on. Names that travel or are saved stand only in `shared/ids.js`.

**Nobody sends positions.** A walk is one value, points and a start time, in the state of the room; `shared/walk.js` makes the same place of it on every screen and on the server.

**Service `folk`, server:** `person`, `friendship`, `topic`, `quest`, `progress`, `raid`. **Browser:** `talk`, `favours`, `pets`. They are explained in `server/index.js` and `client/index.js`.

**Events, server bus:** `folk:quest { userId, id }` when a favour is done, `folk:raid { state: 'start' | 'won' | 'gone', world, helpers }`.

**The tray:** the server decides which letters lie in it for one reader, in this order: about a door of their own (a meter hangs on it, or it was freed), about the last visit (held, for half an hour; or covers that still hang), about the bell for whoever has never rung it, and two that always lie there. Every further press gives the next one, and when something has happened it starts at the top again. The prop carries one word, `news`, and its lamp burns for whoever has not read the last letter since that word changed. The rules for writing one stand in `letters.js`.

**State of the room:** `folk.p.<id>` and `folk.c.<no>` (the walk of a person and of a Collector), `folk.raid`, `folk.ways` (the paths of the passers-by), `folk.visits` (from a door to every place where somebody stays), `folk.cue` (who jumps off the terrace, and when), `folk.full` (since when real players fill the terrace, or no longer do).

**People without a name.** Who they are, where and when follows from the clock of the server and from numbers, so every screen shows the same and nobody has to be there from the beginning. The files in `client/terrace/`:

- `bodies.js` draws all of them in at most three draw calls: near ones with a face, far ones, and the things they carry. `looks.js` makes the outline and the colours out of one number: never grey, a hat or a bag for one in three. `moves.js` holds the poses.
- `stage.js` is what all have in common: they step aside, look up and nod once, are left out where the camera does not look, and one at a time can be spoken to. A scene only says who should be where. `plays.js` has the scenes of the terrace, `town.js` those of the streets, `../life/passers.js` those who walk from door to door.
- `words.js` holds what they say. A line about a place has to be true, and the comment beside it names the file its fact comes from: whoever changes that file looks here. "Say hello" has rank -140, so low that it loses to anything else within reach, also when one looks straight at the stranger.
- `neighbours.js` holds the timetable of the ring line and the lengths of the band's tunes once more, because modules do not import from each other; `test/life.test.js` compares both with the originals.
- Two things are for the server to decide: the jump from the terrace, because it should be seen by whoever has just arrived (`folk.looks`, then `folk.cue`), and whether real players need the room. The way to a new place goes into `server/terrace/places.js`; whoever changes it raises `FORM` in `server/life.js`.

**A meter and its door:** the meter stands beside the right post, its dial 1.2 m from the opening, and is the only solid thing of Amalgam. Within `REACH.work` the use key belongs to it whichever way one looks (`atMeter` in `shared/raid.js`), its mark hangs over the meter and not over the door, and for `TIME.work` after a press, also one that came too late to count, the server does not let whoever pressed through that door, on foot or with the key. Everybody else walks in as always. Whoever was refused on foot has to be 2.2 m away from the door once before it takes them again (`core.doors`); the refusal says so. On an upright phone the dial stays above the prompt (`fit` in `client/raid/needle.js`). The small meter of a first visit has the key within `REACH.bolt` whichever way one looks, also right before the opening and behind it: a newcomer walks up to the door, and there the same key would carry them away.

**The grey:** `ash.js` keeps a circle for every hood (14 m) and a small one for every Collector at work (5 m), and one pass over the picture (`folk.ash`, order 210) asks the depth what lies in them. It runs only while a circle is in the picture. `hood(id, [x, y, z], fresh)`, `man(id, place)`, `drop(id, wave)`; with `wave` the colour runs back out of the door in under a second, always at the same pace, so that one sees it go by. With less movement or without flashing light it only fades. Whoever stands in the ash hears `folk:hush` instead of the city.

**The first visit:** `worlds:ignite` of somebody's first world writes the note `first`. Back in the city the browser waits until nobody else has spoken for a while and then sends `folk.raid.first { ready: true }`; from there on the server decides. One man without a bag, one meter with two bolts, a slower needle (`of` in `shared/raid.js`), no clock. His state has `first` (the player), `door` and `name`, the meter has `first` and `of`. The door is the one in the ring that leads to that world. When the ring is full he takes the nearest neighbour's, and whoever calls says so; while the world is private he waits. When the player is gone for two minutes Odile Wick takes the hood off, and they hear about it once. After a crash the hood hangs again with the bolts that were left if they are back within ten minutes, otherwise it is over; it hangs on the door that leads to the same world (`behind` in the note), because the ring deals its places anew. The browser asks again after every broken line, and a hood that is gone by then falls without a wave: nobody has won anything. Whoever goes up to him can ask what he wants (`folk.raid.why`). While somebody has their visit, the marks of the office and of other people's first meters rest, and for a quarter of a minute after the win nobody is sent to another one. The bell and the other visits do not touch it, and nobody sets out for the first time during a raid. While it lasts the root of the interface has the class `folk-called`: whoever can wait, waits.

**Every lamp at once:** `server/great/index.js` counts the doors that players free (`folk.great.count`) and begins the evening: by the bell, by a host (service `folk.great`: `start({ by })` answers a sentence, `now()`, `left()`), or by itself. `evening.js` runs one evening as `folk.great` in the state of the room: gather, dark, cables, meter, light, or lost. The small meters are the ones of a raid with `great` on them (`post` in their data: no hood). `crew.js` brings out the people who know a player, `book.js` is everything that outlives it, one transaction per step. Nothing in the city is ever switched off: the dark is one pass in the browser (`night.js`, order 32) that runs only while that state is there, so a crash, F5 or the end of the evening give every lamp back. A bolt of the Great Meter needs half of those who have pressed lately, and one hand less after every third round. After the last bolt nothing is decided any more: `SHOW` is the clock for pictures, sounds and words on every screen. In the browser `great/index.js` writes down what an act has in store whenever the server sends news (`prepare`), and every frame only looks at the next entry; a bolt that jumps out, and how crooked the meter hangs after it, is `scene.js`. A sign (`sign`) may wait behind another one and is dropped when it is no longer true. Whoever was away when they were paid hears about it when they are back (`owed` in `server/great/index.js`, forgotten when the server stops). Event on the server bus: `folk:great { state: 'won' | 'lost', n, world, helpers }`.

**Saved** in the store of the module: scope `user:<id>` holds `talk`, `favours`, `pets`, `pet-gift`, `liked`, `first` (the first visit: due, out or done), `office` (has ever rung the bell, and the door of theirs that was freed); scope `global` holds `meters` (hoods that still hang, who has loosened a bolt of them, and whose bolts are not paid yet), `raids` (how many started, were won, were lost), `great` (evenings, doors counted since), `great-run` (an evening that is not over), `great-due` (won and not paid yet), `great:<n>` (the names on the plaque), `news`, `model`, `ways` (what was found for the passers-by last time, shown until it has been looked for again).

**Props:** `folk:meter`, `folk:bell`, `folk:tray`, `folk:plaque`, `folk:bench`, `folk:crack`, `folk:grain`, `folk:pigeons`, `folk:cat`, `folk:moths`, `folk:passers`; the last four can be placed in a world of one's own. **Items:** `folk:bolt`, `folk:sixty` (the small lamp of a great evening, worn at the neck), `folk:pet-<kind>`, `folk:lost-<thing>`.

**Marks in Overglass:** `folk-<place>` for all fourteen, `amalgam-office`, `portal`, `mirror`, `lookout`. A missing mark means that one person less stands there, or that a favour which needs it is not asked.

**Keys:** the use key for everything that stands in the world, the number keys for an answer in a talk. Two of its own, both on the same key and only while their card is up: `folk.next` (what comes after a favour) and `folk.pet.next` (bring back what the companion has found).

**Help pages:** `folk:people`, `folk:friends`, `folk:pets`, `folk:raid`, `folk:great`, `folk:life`.

**What the player decides:** a favour is promised with "I will do it" and not before. Coins, bolts, distances, the needle and every hand-over are judged on the server; payments have a key, so none is made twice, and what they are paid for is noted in the same transaction (`test/power-cut.js` looks at that).

**Cost, measured in the full game on the shared machine (quality 2, 1600x900):** 0.3 to 0.4 ms per frame on the arrival view, 0.5 ms in the ring street among the most people, 0.4 ms at Big Tam's. The people without a name took it there from 0.14, 0.31 and 0.39 ms; on the arrival view they are about 14,000 triangles in three draw calls. 0.20 ms more in a raid. The grey takes 0.23 ms of the graphics chip with three hoods in the picture, and nothing without one. 0.6 ms of a server tick while ways are being looked for, and now and then one tick of 20 to 50 ms while the machine is busy.

**Test:** `node tools/test.mjs folk`, `node tools/check.mjs folk`.
