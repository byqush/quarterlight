# build

The build mode: bar, tools, shelf, selection, blueprints, the Raising, undo, cursors. The design and the seams between the parts are in `docs/squads/L05.md`.

## Add a tool from another module

```js
const off = app.tryUse('build')?.tool({
  id: 'wires', title: 'Wires', icon: 'cable', order: 100,
  enter() {}, exit() {}, frame(dt) {},
  pointer(e) {},                       // { button: 'main' | 'alt' | 'pick', down, shift, ctrl, alt, cancelled }
  wheel(step, e) { return false; },    // true: used, the slots stay where they are
  key(name, down) { return false; },   // turn, turnBack, tip, shape, copy, remove, ... see client/keys.js
  hud: () => [{ keys: ['build.main'], text: 'Connect' }],
});
```

`app.use('build')` also offers `aim`, `frames`, `handles`, `edit`, `things`: use these and the player can take the step back with Ctrl + Z.

## On the server

`k.use('build').stamp(room, 'build:gate', [x, y, z], { rot, by })` puts a blueprint down, lowest corner first. Events: `build:first`, `build:blueprint`, `build:raised`.

## Add a starter blueprint

Any module: `reg.kind('blueprints').add({ id: 'mine:tower', title, group, about, clip: () => packClip(clip) })` in its shared part.
