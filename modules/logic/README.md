# logic

Gadgets, wires and rules: everything needed to make a game without writing code. The design is in `docs/squads/L06.md`.

A **gadget** is a prop with ports. A **wire** leads from an output of one to an input of another and is saved in `prop.data.wires`, so it is copied, turned and undone together with the prop. A **cabinet** (`logic:game`) turns a place into a game: a run against the clock, a round for points, two teams, or all together. A **kit** is a whole game that is put down with one click: `race`, `parkour`, `hunt`, `hold`, `together`.

| Folder | What |
| --- | --- |
| `shared/defs/` | the gadgets: size, settings, ports |
| `shared/kits/`, `shared/kit.js` | the ready-made games, and how a plan is turned and placed |
| `shared/movers.js`, `shared/motion.js` | where a moving part is at a moment: the same function on the server and in the browser |
| `server/engine.js` | the signals: one graph per room, a budget per tick, circles get hot instead of slow |
| `server/rules/` | games: joining, clocks, checkpoints, teams, points, best lists |
| `client/wiring/` | the view of the wires, the shelf, the settings of a machine |
| `client/rules/` | the match on the screen, countdown, ticket, cabinet |

## Service `logic` (server)

| Member | What |
| --- | --- |
| `gadget(type, behaviour)` | the behaviour of a gadget of another module |
| `fire(room, propId, port, value, player)` | sends an output, as if it had happened |
| `feed(room, propId, port, value, player)` | feeds an input. Without a value it is one pulse; with a value it holds a level or a number until the next call |
| `busy(userId)` | is somebody in a game that is running? |

A gadget of another module: `reg.kind('gadgets').add({ id, title, group, icon, blurb, ins: [{ id, label, kind }], outs: [...] })` with the id of the prop type, `kind` = `pulse`, `level` or `number`.

**Lamps** need nothing of that. Every prop type of the category `Lamps` or `Lights` that stands on a shelf is a gadget with one input `light`, whichever module it belongs to (`shared/defs/lamps.js`). Without a wire it shines; with a button it waits in the dark and every press flips it. A dark lamp has `{ off: true }` as its public state, a lit one none (`client/triggers/lamps.js` puts out its glass and its light). A lamp that blinks throws its light into the room at most three times in two seconds and then keeps it until it rests, because every change is work for the light of the whole room (`client/triggers/steady.js`). In the worlds of the house lamps are only lamps.

## Taking a game back

Whoever put a kit down can take it back for 15 minutes, the last one first, then the one before it. Only what the kit itself wrote and nobody has changed since goes back; the answer says how many blocks stay (`kept`), how many games that were put over it (`over`) and how many of its machines (`things`). When a game goes that lies under another one, the upper one takes over the memory of the ground, so that they can go in any order. The machines of a kit go with it, except those that somebody other than its owner has set or moved since. A wire alone does not keep one. All copies of a saved world share one memory of 24 games; the oldest is forgotten first, and all of it when the world closes. Whoever stood free and would be inside something, when a kit comes or goes, is lifted out and told.

In build mode a game is one step among the others: `client/kits.js` pushes it into the history of `build` (`ways('logic.kit', { back, forth })` of that service), so Ctrl + Z takes the game back and not the wall before it. Every game has an `id` for that. Without `ways` only "Take back" in Machines and games knows the game.

Everybody else in the world reads one line with who put down which game. Whoever did it sees the big sign, never over an open window, and a mark on the cabinet until somebody has played it, it is taken back or three minutes are over.

No kit goes over the marquee of the world or over the point where people arrive (`barred` in `shared/kit.js`): the ghost is rose there, and the server refuses it with the reason.

## Taking back a wire

In build mode wires, settings and "Take it away" go through `things` of the service `build`, so Ctrl + Z takes them back like every other step. A new wire is checked by `logic.wire` with `ask: true` first and written down by the history after that. Without build mode the messages `logic.wire` and `logic.unwire` change the wires at once, and nothing takes them back.

A pulse into a level flips it. A gate wants to know more: each wire that brings pulses counts as on after an odd number of them. When the last wire that brought pulses goes, what they had flipped goes with it. Wires to things that were taken away stay in the data of the sender, up to the 24 that may leave one machine, because an undo finds its partner by them; when their place is needed the oldest goes.

## Company

Whoever begins a game at its cabinet rings for company (`server/rules/ring.js`): with at most five people in the world (`FEW`, whoever begins included) everybody there, wherever they stand; with more, people within 15 m and the party, wherever it is in this world. They are asked for twenty seconds and join with one key (`client/rules/ring.js`, on the card of `social`, also above an open menu). When all have answered it starts at once; when only those who are in are ready, it waits eight seconds for the others. A question that ends without an answer says so, and what is still possible. A yes that comes too late counts for the next round, like that of anybody who comes to the cabinet while one is on, and nobody who has said yes is asked again. Nobody is asked who is away, plays already, has blocked the caller or takes no invitations, and whoever said "Not now" is left alone by the same person for a minute, and for five while they are far away. Whoever only let the card run out is asked again in the next round; after three such cards in a row the same holds for them, and from then on after every card without an answer, until they come to a game. Whoever was asked may join from afar: a yes from more than 15 m away, or from the air, brings them to the cabinet, and out of the build mode. The key at the cabinet empties the hands as well, and whoever builds in the middle of a game reads no keys on its panel, because there they belong to the tools.

A game waits until enough people are there. The setting `people` says how many; 0 means two for `together` and `teams` with a lobby, otherwise one. While it waits, a press on "ready" starts it with those who are there, unless `alone` is off. Reaching the goal while it waits counts too.

When the countdown begins, whoever does not have the first goal of the game in view is turned towards it (`client/rules/look.js`).

A hold point (`logic:hold`) scores for the side with more people in its light; without teams everybody is a side of their own. Equal sides at the top are contested (`fight`): nobody scores, CONTESTED stands over the lamp, the panel of the game says that nobody scores (`contested` in its state), and after five seconds (`EVEN_MS` in `server/rules/things.js`) everybody in the light is thrown outwards (`out` counts how often). Whoever could not score, because they fly, are away or are not in the game, does not count for either side.

A round with a goal is about time for whoever reaches the goal, and about points for everybody else. Points stand below every time, on a second board `<board>.short` (`server/rules/best.js`). Until December 2026 such a round wrote the time limit down as a time when nobody reached the goal. Those lines cannot be told from true ones, so the list of a round with a goal began anew once.

Whether a round has teams is settled at GO: a team pad that comes or goes while it runs changes nothing, one that comes or goes in the lobby gives everybody a side or takes it away. Whoever asks for the next round and is more than 40 m from the cabinet and 12 m from every part of the game when it begins is not put into it, and is told.

A round does not survive a restart of the server. Whoever was in it is told so when the connection is back, and whoever lost their place in a round that others still play is told that it went on. F5 leaves a game; the next page says so (`client/rules/offline.js`).

The input `win` of a cabinet ends a game `together` for everybody at once. The input `home` is a finish line for one person: the game ends when the last one has arrived, and from the first arrival on nobody joins any more.

- Browser to server: `logic.join { id }`, `logic.decline { id }`, `logic.quit {}`, `logic.lastkit {} -> { name }`, `logic.kit { kit, at, rot } -> { id, props, cabinet, name, cleared, what }`, `logic.unkit { id? } -> { id, name, kept, over, things }` (an `id` nobody remembers any more: `{ name: null }`), and those of the wires in `server/wiring.js`.
- Server to browser: `logic.ring { game, title, by, kind, waits, seconds }` or `{ game, off: true, why? }`.

People who finish `together` are one line in the best list, with `ids` of everybody on it. People who are brought to the same point stand side by side (`server/spots.js`).

## Events

In the browser the store value `logic.game` is the id of the cabinet you are playing at, or null. Whoever has small talk waits while it is set.

- Server: `logic:win { room, userId, worldId }` for every winner, `logic:kit { room, userId, kit }`.
- Browser: `logic:kit { kit }`, `logic:wired {}` after a wire of your own.

The blocks of a kit are laid by nobody: the `edit` event of a kit has no `userId`, so it earns no badge for building.

## Keys

| When | Keys |
| --- | --- |
| always | N: wires and the shelf of machines |
| the wires are visible | click connects, right click lets go or cuts, E settings, T tries, X cuts, Q shelf |
| something is carried | click puts it down, R turns it, right click or Q puts it away. The bar has a button for each of the three, for fingers |
| something is carried in build mode | the keys of the build mode: it is a hidden tool there (`logic.place`), what is put down can be taken back, right click gives back the tool from before, and Q is the shelf |
| in a game | R ready, start without more people, once more, or the run again; Backspace leaves |

## Limits

4,000 props and 1,500 wires in a world (a kit that would not fit is refused as a whole), a kit can be taken back for 15 minutes, one wire reaches as far as `LIMIT.reach` in `shared/ports.js`. Only who may build in a world may wire, try, or place kits; the server checks each of these.

## Tests

`node tools/check.mjs logic` and `node tools/test.mjs logic` (about two minutes; two files measure time and want a quiet machine). `test/stage.js` gives a world in one call, with a client in Node (`stage()`) or with a browser (`stagePlay()`).
