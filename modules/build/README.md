# build

Everything a person needs to change a world: the bar with nine slots, seven tools (other modules add more), the shelf, copy and paste, mirrors, undo that spares friends, blueprints, and the Raising, a building that many hands pour together. The design and the seams between the parts are in `docs/squads/L05.md`.

## What it does

| Part | Files | What is in it |
|---|---|---|
| core | `client/core.js`, `keys.js`, `aim.js`, `edit.js`, `line.js`, `frames.js`, `handles.js`, `bodies.js`, `pace.js` | the mode, the slots with their shapes, the broken line, what the crosshair rests on, edits in slices, frames of light, arrows to pull, who stands where, how much the server takes at a time |
| place | `client/place` | the bar, the line of keys above it, the Blocks tool, drawing of walls and boxes, the signs of a gamepad, the first block of a visit (`front.js`), the four sentences up to the first house (`lesson.js`), the dialog in worlds where one may not build |
| shelf | `client/shelf`, `shared/search.js` | all blocks and things with search, the Things tool, rows of fences and lamps, things that click on to the next one (`join.js`), the form of a thing |
| ground | `shared/ground.js` | hills are half a block high in places: what is filled there so that a block sits, and what counts as soil |
| select | `client/select`, `shared/transform.js`, `volume.js` | the Select tool, copy, cut, move, turn, mirror, fill, replace, hollow, stack, the stamp, Symmetry |
| plans | `client/plans`, `server/plans`, `shared/raising.js`, `starters.js` | the library of blueprints, Raisings, their finale and the cornerstone |
| company | `client/company`, `server/cursors.js` | Brush, Earth, the history, frames of light where friends are working |
| thumbs | `client/thumbs`, `client/style/thumbs.css`, `client/place/gap.js` | building on a phone: where a finger builds, the buttons around the thumbs, a window in a hole |

## Keys

B build on and off. Left places, right takes away, the middle button picks up. 1 to 9 and the wheel choose a slot, Q opens the shelf, Z and Shift + Z change the tool, Alt + 1 to 9 take one directly. Without a mouse `[` places, `]` takes away, `\` picks up, `=` and `-` do what the wheel does (`BARE` in `keys.js`); the line above the bar shows them to whoever has not touched the mouse (`hands.js`), also before the first touch. A number chooses the material and keeps the tool, the same number twice goes back to Blocks. R turns, X changes the shape, T tips, G is the extra of each tool. The wheel with Shift is the size of the brush, of the earth and of a thing in the hand, and pushes what hangs at the crosshair away or pulls it near. While somebody flies, the line above the bar also names their keys for up and down. It stays one line: a tool with more than six entries leaves out how to reach the others, because that key stands in the bar as well. Ctrl + Z or U takes back, Ctrl + Y or Shift + U brings back. Ctrl + C, X and V copy, cut and paste. E, held near a Raising, pours.
Gamepad: RT places, LT takes away, Y picks up, LB and RB go through the slots. While LB is held, Y opens the shelf, X takes the next tool, B takes back, A brings back, the cross upwards is G, and the cross to the left and right is the size, held for more. A tool has a size while its `hud()` shows `['Shift', 'Wheel']`; without that the two buttons do nothing special and no sign speaks of them. With Things it is also the size of the standing thing in the crosshair, which is then selected.
A list beside the view (`core.menu`, used by Select) is gone through with the cross; A or RT does it, B goes back. Never open such a list with `input.capture` on a gamepad: a capture takes every button and only Start leads out. An entry of `hud()` whose action has no button is left out on a gamepad.
All of them are actions named `build.*` (`client/keys.js`) and can be changed in the settings. The shelf is `panel.build.shelf`.

## Fingers

As soon as a finger has touched the picture, `core.glass` is true and `#ui` has the class `build-glass`; a mouse, a key or a gamepad ends it. With `build-glass` the bar and its plates are away and `client/thumbs/deck.js` shows its own buttons: Take back, Bring back and Done at the top, below them Tools, Shape and Material, and one switch between placing and taking away (`core.way`: `main`, `alt`, `pick`). Everything else waits in a tray over the lower edge. Nothing in `style/thumbs.css` may apply without `build-glass`.

| What a finger does | What it means | Where |
|---|---|---|
| moves 12 px or more before the ring is full | walking or looking around, as the kernel does it | `reading.js` |
| goes up where it came down | builds there: the ray goes through the finger, not through the crosshair | `fingers.js`, `aim.rayAt` |
| holds still for 0.42 s | the ring is full, and from there it draws, paints or carries. The picture stands still, a second finger looks around and presses buttons | `fingers.js` |
| comes down on an arrow or a ring | takes it at once | `handles.js` |
| begins on a button and glides off | looks around, the button is not pressed | `deck.js` |
| holds still on something out of reach | nothing, and that is said while the player stands still, at most every four seconds | `reading.js` ('far') |

Held sideways no button of the row moves when the tool changes: Shape or Options, which come and go, stand on the left, and the place of the switch stays free when a tool has only one way. A thumb that knows where Tools is would build something otherwise. A tool that loses its second way while the switch is on it falls back to the first.

In the lower left corner, where the stick is, only a quick tap builds, and whoever holds there is told so. A thumb that has rested on the picture for 1.7 s without drawing builds nothing. A long press was tried for taking away: it needs no switch, but five blocks took 5.5 s and not 4.1 s, and drawing had no gesture left.

The last four blocks taken singly out of a wall stay targets for the next tap with "Place" (`place/gap.js`), because the ray of a finger goes through a hole and would build behind it.

A tool says in `glass` what fingers do with it, everything optional (`client/thumbs/index.js` says more): `ways` the two words of the switch, `hold` one of `press`, `draw`, `carry`, `tells(way)` one sentence, `confirm` a button puts it down and not the tap, `once` the second way is a choice (the paint of Ground), and after one tap the first is back, `turns` the tool looks through the crosshair itself, so a tap turns the view there first. Without `glass` a tap is a click, holding is a button held down, and the words of the switch come from `hud()`.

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
  shelf: () => null,                   // or { title, text, icon, action, open() }: a shelf of its own under the same key, for the button in the bar
  glass: { hold: 'draw' },             // what fingers do with it, see "Fingers"
});
```

A tool without `takes: 'block'` gives way to Blocks as soon as somebody chooses a block, unless `keeps()` says that it is in the middle of something.

An entry of `hud()` with `on: true` or `on: false` is one of several to choose from, and `on` marks the one that counts now (`aria-pressed`; the wires ask that way which of two ways was meant). On a small screen the prompt and USE step aside while such entries stand, because the same finger would do both.

Bus: `build:mode { active }`, `build:tool { tool, old }`, `build:tools`, `build:slots { slot }`, `build:style`, `build:selection { box }`, `build:history`, `build:shelf`, `build:refused { why }`, `build:edit { entry, cells, quiet, label }`, `build:thing { entry, step }`, `build:sites`, `build:way { way }` (what a finger does).

`take(blockId, { slot } = {})` puts a block into the hand: into the slot named (0 to 8), else where the bar holds it already, else into the current slot. It starts building, takes the tool Blocks and returns true when the player holds the block. It is lent for this visit only: a corner of the slot is teal, the shelf does not remember it, and when the player leaves the world the own block is back with its shape. F5 and a broken line are no end of a visit. When the player puts something else into that slot, that choice stays.

`say(text)` puts a short sentence at the crosshair, for a click that could do nothing.

A tool with `through: true` looks through everything one can walk through, such as bushes and boxes nobody sees (`aim.js`). Tools that point at things leave it out. For a click there is `aim.seen()`: the bush or the wall lamp one looks at all the same, so that taking away and picking up mean it and not the wall behind; never call it in every frame.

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

Bus: `build:first { userId, worldId }` once in the life of an account, for a block that was laid (not for digging and not for earthworks), `build:blueprint { userId, id }`, `build:raised { room, blueprintId, userIds }`.

Prop: `build:cornerstone` with `{ title, names, more, blocks, at }`. It cannot be placed by hand.

## Add a starter blueprint

Any module, in its shared part: `reg.kind('blueprints').add({ id: 'mine:tower', title, group, about, clip: () => packClip(clip) })`.

## Good to know

- A step of another module (a whole game) goes into the history with `ways(kind, { back, forth })` of the service `build`: `push(label, data)` when it has happened, `drop(fits)` when it was taken back elsewhere. `back` and `forth` get the data, return false when there is no way any more and have said so, and throw a sentence when it is refused for now. The data is plain, because it outlives F5.
- A thing that is taken away and brought back by the history has a new id. Whoever keeps ids of props must listen to `prop:add` and `prop:remove`. The history follows it, also when the server lost the thing in a power cut and the kernel put it back.
- Until something has been built in a visit, Blocks shows its block on the ground a few steps ahead when nothing is within reach. Afterwards only the crosshair counts.
- The sentences of `lesson.js` go through `hint` of the service `shell`. Each is said at most twice, only to somebody who has not done it yet, and never in worlds of the house. What somebody has learned lies in this browser, `ql.build.lesson.<id>`.
- While the sign that the line broke is on the screen nothing can be changed: `client/line.js`, `core.refuse()` is the one door. If the same world is loaded anew afterwards, tool, slot, selection and history are still there. After F5 in the same world building goes on with the same tool, and the last steps can still be taken back.
- A block stands on a grid, and natural ground may be half a block high. Where something new is put on such a half, the half becomes a whole one in the same step (`groundUnder`). The same happens to a floor or a pavement of slabs that somebody has laid on level ground, or in the middle of more of its kind; a slab in a wall, on a table or in a shelf is never touched. A Raising and what is carried leave the ground as it is.
- `aim.plant` is the flower or tuft in front of what `aim` rests on. Only the Blocks tool uses it: it takes the flower's place only when one looks at its foot or at nothing else within reach. It needs the option `plants` of `app.physics.ray`; without it plants are looked through.
- A thing with `row: true`, or with one of the tags fence, hedge, border, or of the category Lamps, is set up in rows while the button is held.
- The history lives in the browser and ends with the visit to a world. All steps together hold 4 million cells; the oldest go first. For F5 the last 40 lie in the `sessionStorage` of the tab, `ql.build.steps`, at most 900,000 characters (`company/remember.js`); they count only for the same person in the same world, and what has changed since is left alone like in any other step.
- Nothing large goes over the marquee: `shared/keepout.js` knows how much room it needs, `client/marquee.js` has the sentences.
- Undo leaves alone what somebody else has changed since, and says so.
- The kernel limits blocks per minute by role, and things per ten seconds. `client/pace.js` counts both once for the whole page, so everything that asks through `edit` and `things` waits its turn instead of being refused. Large steps of visitors therefore go in portions, and taking back stops one that is not finished.
- Something carried (move, turn, mirror) names its new place first and clears the old one last (`carryCells`), and `edit(cells, { careful: true })` clears nothing before the server has answered for what came before. Where the two places overlap, a block is named before the one that takes its old place. Whoever leaves in the middle finds blocks twice, never not at all. The history takes the same care on the way back (`entry.careful`): when the place it goes back to is refused, all of it stays where it is.
- No block closes around anybody (`client/bodies.js`). What is new leaves room, what is carried waits. Inside something solid that room has no way out (`shared/hollow.js`): the builder is told, and so is whoever stands in it. They hold the key for jumping and the server sets them on top (`server/shut.js`, messages `build.shut` and `build.out`). It does so only when somebody else has closed that room around them, so nobody climbs out of the maze of a game.
- A prop that is `hidden`, such as the cornerstone, cannot be placed by hand. Whoever removed one can place the same type in the same spot again for half a day, once, and the server puts back what was written on it. It keeps this in memory only, so a restart ends it.
- Whoever holds the key at a Raising while somebody stands in the last places goes on by themselves as soon as they have stepped aside.
- A Raising pours with the right of whoever called for it, or of the one who pours. Without either it rests until it is called off or the right is back.
- The row of a Raising is written with every pour, the blocks about once a second. So the row also lists the pours whose blocks may not be on the disk yet (`fresh`), and after a power cut those are taken off the names again.
- A clip never changes after it was saved. The server keeps the last 24 it was asked for; nobody may write into a clip that `library.open()` returns.
- Tests that need to wait for the history call `core.history.quiet()`.

## Tests

`node tools/test.mjs build`. `test/try.mjs` opens a small world with only the modules one needs: `studio(async ({ app, aim, mouse, key, shot, second }) => { ... })`. Aiming is exact in first person. `studio(fn, { touch: true })` leaves the mouse alone, and `test/thumbs.test.js` shows how to make fingers; `PICTURES=1` saves what it sees. Move players with `player.teleport` on the server; a teleport in the browser alone is corrected.
