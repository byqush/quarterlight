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
| something is carried | click puts it down, R turns it, right click or Q puts it away |
| in a game | R ready, or the run again, Backspace leaves |

## Limits

4,000 props and 1,500 wires in a world (a kit that would not fit is refused as a whole), a kit can be taken back for 15 minutes, one wire reaches as far as `LIMIT.reach` in `shared/ports.js`. Only who may build in a world may wire, try, or place kits; the server checks each of these.

## Tests

`node tools/check.mjs logic` and `node tools/test.mjs logic` (about two minutes; two files measure time and want a quiet machine). `test/stage.js` gives a world in one call, with a client in Node (`stage()`) or with a browser (`stagePlay()`).
