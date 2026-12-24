# atmos: the sky is the mood

Skies and the sky editor, weather, water, spectacles that every world sees at once, fireworks, photo mode. The image pipeline itself lives in `client/kernel/engine*.js` and `client/kernel/fx*.js`.
Design, owners and data flow: `docs/squads/L02.md`.

**Service on the server** `k.tryUse('atmos')`

| | |
| --- | --- |
| `spectacle(kind, { color, name, text })` | `quarter`, `ignite`, `finale`, `grey` or `fireworks`, seen in every world. True when it will be shown, false when it came too soon after the last one |
| `now()` | the spectacle that is running, or null |

**Service in the browser** `app.tryUse('atmos')`

| | |
| --- | --- |
| `skies()` | `[{ id, title, line, env }]`, also in `reg.kind('skies')` |
| `skyEditor(el, env, onChange)` | the editor inside an element of yours, returns what takes it away |
| `paintSky()` | the editor as a panel, for the world one stands in |
| `photo()` | starts or ends photo mode |
| `weather()` | `{ kind, amount, roof }` where the player stands |
| `ripple(x, z, strength)` | a ring on the water |

**Kernel**: `app.engine.flash(color, power, ms)` lights the whole sky for a moment, at most three times a second. Inside this module take `a.flash` and ask `a.steady()` (`client/core.js`): with Flashing light off in the settings (`shell.flashes`) lightning and rockets only glow, slowly and faintly, and no bolt is drawn.

**Light, for whoever paints a sky** (`client/kernel/engine-env.js`): a bright day is held back so that snow keeps its shape (`holdSky`, `holdGround`, `holdFog`, and `uPale` for pale ground in `qlLight`), a dark night is lifted so that
ground, walls and people can be seen without a lamp (`liftNight`). Between the two, at dusk, nothing is changed. Windows light up one after the other as open ground gets darker (`lampsOut`), so a storm at noon lights them too. Presets need no tricks of their own.

**Messages**, server to browser: `atmos.show` (a spectacle over every world) and `atmos.rockets` (a battery was lit in this room). Fields in `shared/messages.js`.

**Events** on the bus of the browser: `atmos:show { show }` when a spectacle begins, `atmos:photo { on }` when photo mode begins or ends.

**Thing to put down**: `atmos:battery`, a battery of rockets. It is also a gadget with the input `light`, so a wire can light it.

**Keys**: P photo mode. In it: Enter takes the picture, H folds the controls, Tab reaches them, WASD with Space and C flies, the wheel is the lens, a click makes sharp, P or Escape ends it.

**For the other squads**

- `spectacle()` shows `name` and `text` to everybody in every world. It cuts them and drops control characters, nothing more. Give it only names that `accounts` has accepted.
- Things that float or fall into water call `ripple(x, z, strength)`. Swimmers do it by themselves.
- The order of layers over the sky and the `renderOrder` of everything that is drawn stand in `shared/messages.js` (`LAYER`, `DRAW`). Do not write such a number anywhere else.

**Pages in the handbook**: `shared/help.js`, group "Sky and pictures".

**Tests**

| | |
| --- | --- |
| `node tools/check.mjs atmos` | does it load, does it keep the rules |
| `node tools/test.mjs atmos` | everything that needs no browser |
| `node modules/atmos/test/photo.mjs` | photo mode and the sky editor, with a visitor |
| `node modules/atmos/test/weather.mjs` | roofs, lightning on two screens, cost of each kind of weather, sounds |
| `node modules/atmos/test/water.mjs` | shores, rings, diving, cost |
| `node modules/atmos/test/shows.mjs` | the same spectacle in two worlds, batteries, cost of the densest moment, about two minutes |
| `node modules/atmos/test/picture.mjs` | one page with the picture at many hours, to look at |
