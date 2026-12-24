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

A gadget of another module: `reg.kind('gadgets').add({ id, title, group, icon, blurb, ins: [{ id, label, kind }], outs: [...] })` with the id of the prop type, `kind` = `pulse`, `level` or `number`.

## Company

Whoever begins a game at its cabinet rings for company (`server/rules/ring.js`): people within 15 m and the party, wherever it is in this world, are asked for eight seconds and join with one key (`client/rules/ring.js`, on the card of `social`). Nobody is asked who is away, plays already, has blocked the caller or takes no invitations, and nobody is asked twice within a minute by the same person. Whoever was asked may join from afar and is brought to the cabinet.

A game waits until enough people are there. The setting `people` says how many; 0 means two for `together` and `teams` with a lobby, otherwise one. While it waits, a press on "ready" starts it with those who are there, unless `alone` is off. Reaching the goal while it waits counts too.

The input `win` of a cabinet ends a game `together` for everybody at once. The input `home` is a finish line for one person: the game ends when the last one has arrived, and from the first arrival on nobody joins any more.

- Browser to server: `logic.join { id }`, `logic.decline { id }`, `logic.quit {}`, `logic.lastkit {} -> { name }`.
- Server to browser: `logic.ring { game, title, by, kind, waits, seconds }` or `{ game, off: true }`.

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
| in a game | R ready, start without more people, once more, or the run again; Backspace leaves |

## Limits

4,000 props and 1,500 wires in a world (a kit that would not fit is refused as a whole), a kit can be taken back for 15 minutes, one wire reaches as far as `LIMIT.reach` in `shared/ports.js`. Only who may build in a world may wire, try, or place kits; the server checks each of these.

## Tests

`node tools/check.mjs logic` and `node tools/test.mjs logic` (about two minutes; two files measure time and want a quiet machine). `test/stage.js` gives a world in one call, with a client in Node (`stage()`) or with a browser (`stagePlay()`).
