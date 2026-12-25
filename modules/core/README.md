# core

The things every world needs: doorways, lamps, signs, furniture, plants, and the eight starter worlds.

**Props** (`shared/`): `core:portal`, `core:marquee`, `core:neon`, `core:notice-board`, `core:clock`, `core:arch`, `core:spawn-pad`, four lamps (`lamp-street`, `lamp-globe`, `lamp-low`, `lamp-wall`), `bench`, `chair`, `table`, `crate`, `barrel`, `planter`, `fence`, `awning`, `vending`, `telescope`, `flag`, `fountain`, four trees (`tree-plane`, `tree-pine`, `tree-birch`, `tree-cherry`), `bush`, `bush-flower`, `rock`. The front of a prop looks towards +Z. Signs with `mount: 'wall'` have their back at z = 0. A telescope looks where its visitor looks: its `yaw` is the yaw of the player.

**Starter worlds** (`server/worlds.js`, `server/templates/`): `core:studio`, `meadow`, `islands`, `harbour`, `canyon`, `snow`, `desert`, `void`. Any seed gives a safe spawn with the intended view.

**Doorways.** `data.world` is a world id, a slug, or `show:<template id>`: the house copy of a starter world, built the first time somebody goes through (only of those the wizard offers, never of a hidden or system template). Name, glow, visitors and sky are looked up by the server, never stored in the door. A door to a private world says only that: no name, no glow, no visitors, the sky every new world has.

**Drawn together.** Every `core:portal`, `core:marquee`, `core:neon`, `core:clock` and `core:arch` of a world is part of one picture (`client/parts.js`): bodies are merged per square of 128 m, all letters stand on one mesh with one sheet of drawn text, all windows of doors and all hands of clocks are one mesh each. The view of such a prop is an empty group; only icons, ghosts and pictures have a body of their own. Adding, moving, changing and removing work as with any prop. Letters throw no shadow.
Another module joins with the service `core.batch`:

```js
build(kit, data, prop) {
  const parts = () => { const p = app.use('core.batch').parts(kit); p.box(2, 1, 0.1, '#ff4f7b', [0, 0.5, 0.05]); p.words('OPEN', 1.8, 0.8, [0, 0.5, 0.11]); return p; };
  return prop ? app.use('core.batch').put(prop, parts, 'open|pink') : parts().build();       // the key names the shape: equal keys share it
},
dispose: (view, prop) => app.use('core.batch').drop(prop.id),
```

**A door of another kind.** The browser service `core.doors` gives a prop of any type the front, window, light, hum and threshold of a doorway: `show(prop, { accent, info, go })` in `build` and `data`, `step(prop)` in `update`, `hide(prop)` in `dispose`. `info` is `{ name, by, people, glow, sky }`, and may have `line` (the small print), `glass` (words in the window) and `asks` (nothing behind it yet, but it wants you to come). `go(prop)` is called when somebody walks through; `enter(prop)` asks the server and travels. See `hub:own-door`.

**Sitting.** Any prop definition with `seats: [[x, y, z, yaw], ...]` can be sat on. The definition needs a `use` label; on the browser side pass `core.seats.sit` as the model's `use`.

| Service | Where | Members |
| --- | --- | --- |
| `core.doors` | server | `info(ref)` what a door shows of the world behind it. Of a private world without its name, but with its glow and its sky: tell them only to somebody who may go in; `open(ref)` the world itself, built if needed |
| `core.busy` | server | `of(userId)` is somebody in the middle of something that counts at its end? `'round'` in a private round, `'race'`, `'fight'`, `'game'` (a run at a machine, a game that somebody has built), or null. It asks `busy(userId)` of the services `race`, `combat`, `arcade` and `logic` |
| `core.doors` | browser | `show`, `step`, `hide`, `enter` (see above), `alone(kit, accent, info)` a door as an object of its own, `dark` the info of a door that leads nowhere |
| `core.batch` | browser | `put(prop, parts, key)`, `drop(id)`, `stats()`, `parts(kit)` an empty body to fill with `box`, `cyl`, `tube`, `lathe`, `ball`, `bulbs`, `words`; `lightOf(hex, power)` the light of a lamp in that colour |
| `core.seats` | browser | `sit(prop)` |
| `core.pictures` | browser | `blob(canvas, type, quality)` a Promise of what `canvas.toBlob` gives, without stopping the page: use it for every picture that is made while somebody plays |

Events: none of its own. The water of a fountain is one instanced mesh of thin drops along their flight; it gets the place of the camera, because a drop close to the eye would fill the picture. Messages: `core.door` (request), `core.doors`, `core.drink`. Keys: only E through the kernel; the telescope takes mouse, wheel and keys while you look through it, any key lets go.

Test: `node --test "modules/core/test/*.test.js"`, `node tools/check.mjs core`.
