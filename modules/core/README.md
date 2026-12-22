# core

The things every world needs: doorways, lamps, signs, furniture, plants, and the eight starter worlds.

**Props** (`shared/`): `core:portal`, `core:marquee`, `core:neon`, `core:notice-board`, `core:clock`, `core:arch`, `core:spawn-pad`, four lamps (`lamp-street`, `lamp-globe`, `lamp-low`, `lamp-wall`), `bench`, `chair`, `table`, `crate`, `barrel`, `planter`, `fence`, `awning`, `vending`, `telescope`, `flag`, `fountain`, four trees (`tree-plane`, `tree-pine`, `tree-birch`, `tree-cherry`), `bush`, `bush-flower`, `rock`. The front of a prop looks towards +Z. Signs with `mount: 'wall'` have their back at z = 0. A telescope looks where its visitor looks: its `yaw` is the yaw of the player.

**Starter worlds** (`server/worlds.js`, `server/templates/`): `core:studio`, `meadow`, `islands`, `harbour`, `canyon`, `snow`, `desert`, `void`. Any seed gives a safe spawn with the intended view.

**Doorways.** `data.world` is a world id, a slug, or `show:<template id>`: the house copy of a starter world, built the first time somebody goes through. Name, glow, visitors and sky are looked up by the server, never stored in the door.

**Sitting.** Any prop definition with `seats: [[x, y, z, yaw], ...]` can be sat on. The definition needs a `use` label; on the browser side pass `core.seats.sit` as the model's `use`.

| Service | Where | Members |
| --- | --- | --- |
| `core.doors` | server | `info(ref)` what anybody may know about the world behind a door, `open(ref)` the world itself, built if needed |
| `core.seats` | browser | `sit(prop)` |

Events: none of its own. Messages: `core.door` (request), `core.doors`, `core.drink`. Keys: only E through the kernel; the telescope takes mouse, wheel and keys while you look through it, any key lets go.

Test: `node --test "modules/core/test/*.test.js"`, `node tools/check.mjs core`.
