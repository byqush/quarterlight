# build

Everything a person needs to change a world: the bar with nine slots, seven tools (other modules add more), the shelf, copy and paste, mirrors, undo that spares friends, blueprints, and the Raising, a building that many hands pour together. The design and the seams between the parts are in `docs/squads/L05.md`.

## What it does

| Part | Files | What is in it |
|---|---|---|
| core | `client/core.js`, `keys.js`, `aim.js`, `edit.js`, `line.js`, `frames.js`, `handles.js`, `bodies.js` | the mode, the slots with their shapes, the broken line, what the crosshair rests on, edits in slices, frames of light, arrows to pull, who stands where |
| place | `client/place` | the bar, the line of keys above it, the Blocks tool, drawing of walls and boxes, the signs of a gamepad, the dialog in worlds where one may not build |
| shelf | `client/shelf`, `shared/search.js` | all blocks and things with search, the Things tool, rows of fences and lamps, the form of a thing |
| select | `client/select`, `shared/transform.js`, `volume.js` | the Select tool, copy, cut, move, turn, mirror, fill, replace, hollow, stack, the stamp, Symmetry |
| plans | `client/plans`, `server/plans`, `shared/raising.js`, `starters.js` | the library of blueprints, Raisings, their finale and the cornerstone |
| company | `client/company`, `server/cursors.js` | Brush, Earth, the history, frames of light where friends are working |

## Keys

B build on and off. Left places, right takes away, the middle button picks up. 1 to 9 and the wheel choose a slot, Q opens the shelf, Z and Shift + Z change the tool, Alt + 1 to 9 take one directly. R turns, X changes the shape, T tips, G is the extra of each tool. Ctrl + Z or U takes back, Ctrl + Y or Shift + U brings back. Ctrl + C, X and V copy, cut and paste. E, held near a Raising, pours.
Gamepad: RT places, LT takes away, Y picks up, LB and RB go through the slots. While LB is held, Y opens the shelf, X takes the next tool, B takes back, A brings back, and the cross upwards is G.
All of them are actions named `build.*` (`client/keys.js`) and can be changed in the settings. The shelf is `panel.build.shelf`.

## Service in the browser: `app.use('build')`

`active`, `start()`, `stop()`, `use(toolId)`, `selected()`, `blueprints`, and for tools of other modules `tool(def)`, `aim`, `frames`, `handles`, `edit`, `things`. Whatever goes through `edit` and `things` can be taken back with Ctrl + Z.

```js
const off = app.tryUse('build')?.tool({
  id: 'wires', title: 'Wires', icon: 'cable', order: 100,
  enter() {}, exit() {}, frame(dt) {},
  pointer(e) {},                       // { button: 'main' | 'alt' | 'pick', down, shift, ctrl, alt, cancelled }
  wheel(step, e) { return false; },    // true: used, the slots stay where they are
  key(name, down) { return false; },   // turn, turnBack, tip, shape, copy, remove, ... see client/keys.js
  hud: () => [{ keys: ['build.main'], text: 'Connect' }],
  keeps: () => false,                  // true: another block in the hand does not put this tool away
  press() {},                          // its button in the bar was pressed, unlike going past it with Z
});
```

A tool without `takes: 'block'` gives way to Blocks as soon as somebody chooses a block, unless `keeps()` says that it is in the middle of something.

Bus: `build:mode { active }`, `build:tool { tool, old }`, `build:tools`, `build:step`, `build:slots { slot }`, `build:style`, `build:selection { box }`, `build:history`, `build:shelf`, `build:refused { why }`, `build:edit { entry, cells, quiet, label }`, `build:thing { entry, step }`, `build:sites`.

## Service on the server: `k.use('build')`

`stamp(room, blueprintId, [x, y, z], { rot = 0, mirror = '', by = null })` puts a blueprint down, lowest corner first, and returns `{ blocks, things }`: how much really changed.

Bus: `build:first { userId, worldId }` once in the life of an account, `build:blueprint { userId, id }`, `build:raised { room, blueprintId, userIds }`.

Prop: `build:cornerstone` with `{ title, names, more, blocks, at }`. It cannot be placed by hand.

## Add a starter blueprint

Any module, in its shared part: `reg.kind('blueprints').add({ id: 'mine:tower', title, group, about, clip: () => packClip(clip) })`.

## Good to know

- A thing that is taken away and brought back by the history has a new id. Whoever keeps ids of props must listen to `prop:add` and `prop:remove`.
- While the sign that the line broke is on the screen nothing can be changed: `client/line.js`, `core.refuse()` is the one door. If the same world is loaded anew afterwards, tool, slot, selection and history are still there. After F5 in the same world building goes on with the same tool, but the history is gone.
- `aim.plant` is the flower or tuft in front of what `aim` rests on. Only the Blocks tool uses it. It needs the option `plants` of `app.physics.ray`; without it plants are looked through.
- A thing with `row: true`, or with one of the tags fence, hedge, border, or of the category Lamps, is set up in rows while the button is held.
- The history lives in the browser and ends with the visit to a world. All steps together hold 4 million cells; the oldest go first.
- Undo leaves alone what somebody else has changed since, and says so.
- The kernel limits blocks per minute by role. Large steps of visitors therefore go in portions.
- A clip never changes after it was saved. The server keeps the last 24 it was asked for; nobody may write into a clip that `library.open()` returns.
- Tests that need to wait for the history call `core.history.quiet()`.

## Tests

`node tools/test.mjs build`. `test/try.mjs` opens a small world with only the modules one needs: `studio(async ({ app, aim, mouse, key, shot, second }) => { ... })`. Aiming is exact in first person. Move players with `player.teleport` on the server; a teleport in the browser alone is corrected.
