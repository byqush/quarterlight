# build

Everything a person needs to change a world: the bar with nine slots, seven tools (other modules add more), the shelf, copy and paste, mirrors, undo that spares friends, blueprints, and the Raising, a building that many hands pour together. The design and the seams between the parts are in `docs/squads/L05.md`.

## What it does

| Part | Files | What is in it |
|---|---|---|
| core | `client/core.js`, `keys.js`, `aim.js`, `edit.js`, `line.js`, `frames.js`, `handles.js`, `bodies.js`, `pace.js` | the mode, the slots with their shapes, the broken line, what the crosshair rests on, edits in slices, frames of light, arrows to pull, who stands where, how much the server takes at a time |
| place | `client/place` | the bar, the line of keys above it, the Blocks tool, drawing of walls and boxes, the signs of a gamepad, the first block of a visit (`front.js`), the four sentences up to the first house (`lesson.js`), the dialog in worlds where one may not build |
| shelf | `client/shelf`, `shared/search.js` | all blocks and things with search, the Things tool, rows of fences and lamps, things that click on to the next one (`join.js`), the form of a thing |
| select | `client/select`, `shared/transform.js`, `volume.js` | the Select tool, copy, cut, move, turn, mirror, fill, replace, hollow, stack, the stamp, Symmetry |
| plans | `client/plans`, `server/plans`, `shared/raising.js`, `starters.js` | the library of blueprints, Raisings, their finale and the cornerstone |
| company | `client/company`, `server/cursors.js` | Brush, Earth, the history, frames of light where friends are working |

## Keys

B build on and off. Left places, right takes away, the middle button picks up. 1 to 9 and the wheel choose a slot, Q opens the shelf, Z and Shift + Z change the tool, Alt + 1 to 9 take one directly. R turns, X changes the shape, T tips, G is the extra of each tool. The wheel with Shift is the size of the brush, of the earth and of a thing in the hand. Ctrl + Z or U takes back, Ctrl + Y or Shift + U brings back. Ctrl + C, X and V copy, cut and paste. E, held near a Raising, pours.
Gamepad: RT places, LT takes away, Y picks up, LB and RB go through the slots. While LB is held, Y opens the shelf, X takes the next tool, B takes back, A brings back, the cross upwards is G, and the cross to the left and right is the size, held for more. A tool has a size while its `hud()` shows `['Shift', 'Wheel']`; without that the two buttons do nothing special and no sign speaks of them. With Things it is also the size of the standing thing in the crosshair, which is then selected.
A list beside the view (`core.menu`, used by Select) is gone through with the cross; A or RT does it, B goes back. Never open such a list with `input.capture` on a gamepad: a capture takes every button and only Start leads out. An entry of `hud()` whose action has no button is left out on a gamepad.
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

An entry of `hud()` with `on: true` or `on: false` is one of several to choose from, and `on` marks the one that counts now (`aria-pressed`; the wires ask that way which of two ways was meant). On a small screen the prompt and USE step aside while such entries stand, because the same finger would do both.

Bus: `build:mode { active }`, `build:tool { tool, old }`, `build:tools`, `build:step`, `build:slots { slot }`, `build:style`, `build:selection { box }`, `build:history`, `build:shelf`, `build:refused { why }`, `build:edit { entry, cells, quiet, label }`, `build:thing { entry, step }`, `build:sites`.

`take(blockId, { slot } = {})` puts a block into the hand: into the slot named (0 to 8), else where the bar holds it already, else into the current slot. It starts building, takes the tool Blocks and returns true when the player holds the block. It is lent for this visit only: a corner of the slot is teal, the shelf does not remember it, and when the player leaves the world the own block is back with its shape. F5 and a broken line are no end of a visit. When the player puts something else into that slot, that choice stays.

`signs(keys)` says what to print for the keys of an entry on the device in use, for plates of other tools: `signs(['Shift', 'Wheel'])` is `['LB', 'D-pad left / right']` on a gamepad.

## Things that click on: `snap` on a prop definition

```js
// at: { type, data, scale, x, y, z, yaw, spin }, where it would stand freely. spin: how far the player has turned it, in radians.
// props: everything that stands in the world, only for reading. size: that of the definition.
snap: (at, props, size) => ({ x, z, yaw, y, joint: [x, y, z] }),     // or null: it stands freely
```

Without `y` it stands on the ground of its new place; at `joint` a small light shows where the two meet. It is asked when the ghost or a thing has moved, not in every frame, and only in the browser: the server checks the place as it does any other. Things with one of the tags fence, border, shelf, or with `row: true`, have such a hook without asking: they go on end to end, thin ones around a corner too, and turned by one step they make a curve. Moving on by a good metre, or the half-metre grid, sets a thing down freely.

## Service on the server: `k.use('build')`

`stamp(room, blueprintId, [x, y, z], { rot = 0, mirror = '', by = null })` puts a blueprint down, lowest corner first, and returns `{ blocks, things }`: how much really changed.

Bus: `build:first { userId, worldId }` once in the life of an account, `build:blueprint { userId, id }`, `build:raised { room, blueprintId, userIds }`.

Prop: `build:cornerstone` with `{ title, names, more, blocks, at }`. It cannot be placed by hand.

## Add a starter blueprint

Any module, in its shared part: `reg.kind('blueprints').add({ id: 'mine:tower', title, group, about, clip: () => packClip(clip) })`.

## Good to know

- A thing that is taken away and brought back by the history has a new id. Whoever keeps ids of props must listen to `prop:add` and `prop:remove`. The history follows it, also when the server lost the thing in a power cut and the kernel put it back.
- Until something has been built in a visit, Blocks shows its block on the ground a few steps ahead when nothing is within reach. Afterwards only the crosshair counts.
- The sentences of `lesson.js` go through `hint` of the service `shell`. Each is said at most twice, only to somebody who has not done it yet, and never in worlds of the house. What somebody has learned lies in this browser, `ql.build.lesson.<id>`.
- While the sign that the line broke is on the screen nothing can be changed: `client/line.js`, `core.refuse()` is the one door. If the same world is loaded anew afterwards, tool, slot, selection and history are still there. After F5 in the same world building goes on with the same tool, but the history is gone.
- `aim.plant` is the flower or tuft in front of what `aim` rests on. Only the Blocks tool uses it. It needs the option `plants` of `app.physics.ray`; without it plants are looked through.
- A thing with `row: true`, or with one of the tags fence, hedge, border, or of the category Lamps, is set up in rows while the button is held.
- The history lives in the browser and ends with the visit to a world. All steps together hold 4 million cells; the oldest go first.
- Undo leaves alone what somebody else has changed since, and says so.
- The kernel limits blocks per minute by role, and things per ten seconds. `client/pace.js` counts both once for the whole page, so everything that asks through `edit` and `things` waits its turn instead of being refused. Large steps of visitors therefore go in portions, and taking back stops one that is not finished.
- Something carried (move, turn, mirror) names its new place first and clears the old one last (`carryCells`), and `edit(cells, { careful: true })` clears nothing before the server has answered for what came before. Where the two places overlap, a block is named before the one that takes its old place. Whoever leaves in the middle finds blocks twice, never not at all. The history takes the same care on the way back (`entry.careful`): when the place it goes back to is refused, all of it stays where it is.
- No block closes around anybody (`client/bodies.js`). What is new leaves room, what is carried waits. Inside something solid that room has no way out (`shared/hollow.js`): the builder is told, and so is whoever stands in it. They hold the key for jumping and the server sets them on top (`server/shut.js`, messages `build.shut` and `build.out`). It does so only when somebody else has closed that room around them, so nobody climbs out of the maze of a game.
- A prop that is `hidden`, such as the cornerstone, cannot be placed by hand. Whoever removed one can place the same type in the same spot again for half a day, once, and the server puts back what was written on it. It keeps this in memory only, so a restart ends it.
- A Raising pours with the right of whoever called for it, or of the one who pours. Without either it rests until it is called off or the right is back.
- A clip never changes after it was saved. The server keeps the last 24 it was asked for; nobody may write into a clip that `library.open()` returns.
- Tests that need to wait for the history call `core.history.quiet()`.

## Tests

`node tools/test.mjs build`. `test/try.mjs` opens a small world with only the modules one needs: `studio(async ({ app, aim, mouse, key, shot, second }) => { ... })`. Aiming is exact in first person. Move players with `player.teleport` on the server; a teleport in the browser alone is corrected.
