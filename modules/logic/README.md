# logic

Gadgets, wires and rules: everything needed to make a game without writing code. The design is in `docs/squads/L06.md`.

**Gadgets** are props with ports (`shared/defs/`): triggers, answers, movers, circuits and games. **Kits** are ready-made games (`shared/kits/`): `race`, `parkour`, `hunt`, `hold`, `together`.

| Service | Where | Members |
| --- | --- | --- |
| `logic` | server | `gadget(type, behaviour)`, `fire(room, propId, port, value, player)`, `feed(room, propId, port, value, player)` |

Registry: `reg.kind('gadgets')`, one entry per prop type: `{ id, title, group, icon, blurb, ins: [{ id, label, kind }], outs: [...] }`, kind = `pulse`, `level` or `number`.

Events, server: `logic:win { room, userId, worldId }`, `logic:kit { room, userId, kit }`. Browser: `logic:kit { kit }`, `logic:wired {}`.

Keys: N (wires and the shelf of machines). Only while a machine is carried or the wires are visible: left and right click, R, Q, E, T, X.

Test: `node --test "modules/logic/test/*.test.js"`, `node tools/check.mjs logic`.
