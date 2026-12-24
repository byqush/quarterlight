# folk

The people of Overglass, the favours they ask for, small machines that follow you, pigeons and passers-by, and the Collectors of Amalgam. Owner: L19. Design, file list, rules and the proof for journeys: `docs/squads/L19.md`.

| Part | Server | Browser |
| --- | --- | --- |
| The street: where everybody is | `server/street.js` | `client/figures.js`, `client/street.js` |
| The talk: lines, memory, friendship | `server/talk.js`, `server/lines/` | `client/talk.js` |
| Companions | `server/pets.js` | `client/pets.js` |
| Favours | `server/favours.js`, texts in `shared/favours.js` | `client/favours.js` |
| Pigeons, cats, moths, passers-by, and the crack in the pavement Juno tells about | `server/life.js` | `client/life.js` |
| Raids | `server/raid.js` | `client/raid.js` |
| The letters of Sterling Grist, in the tray beside the bell | `server/raid/letters.js`, `server/raid/tray.js` | `client/raid/letter.js` |

A part that breaks is reported and left out, the others carry on. Names that travel or are saved stand only in `shared/ids.js`.

**Nobody sends positions.** A walk is one value, points and a start time, in the state of the room; `shared/walk.js` makes the same place of it on every screen and on the server.

**Service `folk`, server:** `person`, `friendship`, `topic`, `quest`, `progress`, `raid`. **Browser:** `talk`, `favours`, `pets`. They are explained in `server/index.js` and `client/index.js`.

**Events, server bus:** `folk:quest { userId, id }` when a favour is done, `folk:raid { state: 'start' | 'won' | 'gone', world, helpers }`.

**The tray:** the server decides which letters lie in it for one reader, in this order: about a door of their own (a meter hangs on it, or it was freed), about the last visit (held, for half an hour; or covers that still hang), about the bell for whoever has never rung it, and two that always lie there. Every further press gives the next one, and when something has happened it starts at the top again. The prop carries one word, `news`, and its lamp burns for whoever has not read the last letter since that word changed. The rules for writing one stand in `letters.js`.

**State of the room:** `folk.p.<id>` and `folk.c.<no>` (the walk of a person and of a Collector), `folk.raid`, `folk.ways` (the paths of the passers-by).

**Saved** in the store of the module: scope `user:<id>` holds `talk`, `favours`, `pets`, `pet-gift`, `liked`, `office` (has ever rung the bell, and the door of theirs that was freed); scope `global` holds `meters` (hoods that still hang, who has loosened a bolt of them, and whose bolts are not paid yet), `raids` (how many started, were won, were lost), `news`, `model`.

**Props:** `folk:meter`, `folk:bell`, `folk:tray`, `folk:bench`, `folk:crack`, `folk:grain`, `folk:pigeons`, `folk:cat`, `folk:moths`, `folk:passers`; the last four can be placed in a world of one's own. **Items:** `folk:bolt`, `folk:pet-<kind>`, `folk:lost-<thing>`.

**Marks in Overglass:** `folk-<place>` for all fourteen, `amalgam-office`, `portal`, `mirror`, `lookout`. A missing mark means that one person less stands there, or that a favour which needs it is not asked.

**Keys:** the use key for everything that stands in the world, the number keys for an answer in a talk. Two of its own, both on the same key and only while their card is up: `folk.next` (what comes after a favour) and `folk.pet.next` (bring back what the companion has found).

**Help pages:** `folk:people`, `folk:friends`, `folk:pets`, `folk:raid`, `folk:life`.

**What the player decides:** a favour is promised with "I will do it" and not before. Coins, bolts, distances, the needle and every hand-over are judged on the server; payments have a key, so none is made twice, and what they are paid for is noted in the same transaction (`test/power-cut.js` looks at that).

**Cost, measured in the full game on the shared machine:** 0.13 ms per frame and 4 draw calls on the arrival view, 0.27 ms beside people, 0.20 ms in a raid; 0.6 ms of a server tick while ways are being looked for.

**Test:** `node tools/test.mjs folk`, `node tools/check.mjs folk`.
