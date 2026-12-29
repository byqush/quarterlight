# Seams: how the kernel parts call each other

For kernel authors only. Modules use `types/kernel.d.ts` and never touch names that start with `_`.
Every part is a file with one create function. It may keep `app` or `kernel`, but may only *use* parts created before it while it is being created;
everything else is looked up at call time.

## Server (`server/kernel/`)

`server/main.js` reads flags (`--port 2525 --host 127.0.0.1 --data data --only core,race --open --quiet --dev`), calls `createKernel(opts)` from `index.js`, prints
`READY http://127.0.0.1:<port>/` and stops cleanly on Ctrl+C, SIGTERM, or when its stdin closes while `--watch-parent` is set. The word `back` on stdin before that means that it is started again at once: then the pages say "restarting" and not "closed". `--port 0` picks a free port.

`export async function createKernel(opts) -> kernel` in `index.js`. opts: `port, host, dataDir, only, quiet, dev, modulesDir`. In this order:

1. `log.js createLog()`, `Bus`, `db.js createDb`, `metrics.js`, `kv.js` (store), `users.js createUsers`, `http.js createHttp`, `net.js createNet`, `wallet.js`, `inventory.js`,
   `scores.js`, `ents.js createEnts`, `props.js createProps`, `worlds.js createWorlds`, `rooms.js createRooms`, `modules.js createModules`. Each `createX(kernel)` returns the public part,
   which `index.js` assigns to `kernel.x`.
2. `kernel.reg = new Registries()`; the default export of `shared/blocks.js` fills `reg.blocks`; then each module's `shared/index.js`, then each `server/worlds.js`.
3. `kernel.blockInfo = buildBlockInfo(kernel.reg)` from `shared/voxel.js`.
4. every module's `setup(k)`, then every module's `start(k)`, one after another, in dependency order. `k` is `Object.create(kernel)` with `id`, `log`, `db.migrate`, `store` bound to that module.
   While a module runs setup or start, `kernel.owner` is its id, so registrations know whom to blame.
5. `await kernel.worlds._ready()` creates or rebuilds the system worlds. 6. `kernel.http._listen()`, then bus event `server:ready`.

`kernel.close()` in reverse: bus `server:stop`, `rooms._close()` (saves everything), `net._close()`, `http._close()`, modules' `stop`, db close. It must also work halfway through a failed start.

| Hook | Given by | Used by |
| --- | --- | --- |
| `http._server` (node http.Server) | http.js | net.js attaches the socket on `/ws` |
| `users._fromRequest(req) -> { user, sessionId } or null` | users.js | http.js, net.js |
| `users._online(userId, delta)` | users.js counts sockets, emits `user:online` / `user:offline` | net.js |
| `net._userSockets(userId)`, `net._sendRaw(player, buffer, { drop })` | net.js | rooms.js; `drop: true` skips the frame when that client is more than 512 kB behind |
| `net._setRoom(userId, room)` | net.js | rooms.js |
| `rooms._disconnected(userId)`, `rooms._reconnected(userId)` | rooms.js | net.js: a lost player keeps its place for 30 s and is let in again as soon as the line is back |
| `modules._content() -> [{ id, shared, worlds }]` files of the modules that really run | modules.js | worlds.js, for the generator thread |
| `worlds._load(worldId) -> { world, voxels, props }`, `worlds._saveChunks(worldId, [{ cx, cy, cz, cells }])`, `worlds._saveProps(worldId, props)` | worlds.js | rooms.js |
| `generator.js generate({ template, seed, size, name }) -> { chunks: [{ cx, cy, cz, pairs }], props, spawn, marks }` | one worker thread, queue | worlds.js |

`rooms.js` is split: `rooms-line.js` (lost and found again), `rooms-travel.js` (which copy, and where in it), `room-reach.js` (is there a way from here to there). `net._traffic` on the server and `net._meter` in the browser count frames and bytes by kind.
`worlds._why()` is the sentence of the guard that just refused, for whoever has to tell it.

A user has one body: a second browser tab of the same user takes over and the first is told `kicked { reason }`.

## Browser (`client/`)

`client/index.html` loads the import map (`three`, `three/addons/`), the styles and `client/main.js`. `client/main.js`: `await createApp()` from `kernel/app.js`, then `await app.boot()`.
`window.app` is always set (tools and curious wrights use it).

`app.js` creates in this order and assigns to `app`: `log, bus, reg` (blocks filled), `store.js createStore`, `settings.js createSettings`, `http.js createHttp`, `net.js createNet`, `engine.js createEngine`,
`audio.js createAudio`, `ui.js createUi`, `input.js createInput`, `physics.js createPhysics`, `voxels.js createVoxels`, `fx.js createFx`, `camera.js createCamera`, `player.js createPlayer`,
`interact.js createInteract`, `avatars.js createAvatars`, `players.js createPlayers`, `ents.js createEnts`, `props.js createProps`, `travel.js createTravel`, `title.js createTitle`, `modules.js createModules`.

`app.boot()`: `GET /api/boot`; `engine._start()`; the title begins (`title._run(boot)`, which resolves once somebody is signed in and has pressed start) and beside it: module shared entries, `buildBlockInfo`, module `setup`, module `start`. A module must not count on being set up before the title is seen. In Firefox the files of the modules are
asked for only when the title stands (`TITLE_FIRST` in `app.js`), and its graphics driver is asked by a fence whether a program is built (`askByFence` in `engine-programs.js`). With `?auto=` the sign-in still comes after the modules. When both are done:
`net._connect()`; `travel.to(<?world or 'overglass'>)`; bus `ready`.

**Address parameters for tools and tests:** `?auto=Ann` skips the title and signs in as guest Ann when nobody is signed in with this browser yet, `&world=<slug>`, `&at=x,y,z,yaw,pitch`, `&q=0..3` fixed quality, `&hud=0` hides the interface, `&mute`, `&still=1` freezes the
clock-driven sky and disables adaptive quality. When everything is on screen, `window.QL_READY = true` (set by travel.js, three frames after the arrival effect).

| Hook | Given by | Used by |
| --- | --- | --- |
| `voxels._enter(world)`, `_chunk(decodedChunk)`, `_edits(decodedEdits)`, `_reject(opId, reason)`, `_leave()` | voxels.js | travel.js, net frames |
| `voxels._settled(x, y, z, radius) -> Promise` resolves when the chunks there are drawn | voxels.js | travel.js |
| `voxels._setInfo(blockInfo)`, `voxels.info` | app.js / voxels.js | physics, player |
| `player._enter(you, world, role)`, `_warp(d)`, `_leave()` | player.js | travel.js |
| `player` sends its own PSTATE frames through `net.sendBinary` | player.js | |
| `players._enter(list)`, `_join(P)`, `_leaveOne(id, reason)`, `_patch(id, patch)`, `_snap(list, serverTime)`, `_clear()` | players.js | travel.js, net frames |
| `ents._enter(list)`, `_add`, `_state`, `_owner`, `_remove`, `_snap(list, serverTime)`, `_clear()` | ents.js | same |
| `props._enter(list)`, `_add`, `_patch`, `_remove`, `_clear()`; they set colliders (`physics.colliders`) and lamps (`voxels.emitter`) | props.js | same |
| `engine._start()`, `engine._env(env, instant)`; `engine.uniforms` exist from creation | engine.js | app.js, travel.js, voxels.js |
| `engine._later([things or functions that make one])` orders their shaders one after the other while the title stands; `_order(thing) -> () => ready`; `_warm()` resolves when everything in the scene can be drawn | engine.js | title.js, modules |
| `engine._curtain(on)`: while it hangs the world is not drawn. `engine._rehearse(pictures) -> Promise` draws the first pictures of a world behind whatever still covers it, and resolves when the graphics card has done them | engine.js | travel.js |
| `players.js` creates every avatar, the local one included, and sets `player.avatar`; `camera.js` hides it in first person | | |
| `input._poll()` runs first in the frame; `input` ignores game keys while `ui.anyOpen()` or a text field has focus | input.js | engine order INPUT |
| `ui._mode(mode)` follows `store 'mode'`: `title`, `travel`, `play`, `build` or a module's own | ui.js | |
| `ui._warp(end)`, `_cover`, `_panelOpen()`, `_calm()`, `_sound(id)`, `_settings` | ui.js | title.js, travel, player, audio |
| `props._settled(x, y, z, radius) -> Promise`, `physics._space` (the Space of shared/physics.js) | props.js, physics.js | travel.js, player.js |
| `net._hold(level)` keeps messages back while travelling, `travel._resume()` after a broken line | net.js, travel.js | travel.js, net.js |
| `app._report(owner, err, where)` logs a mistake once and sends it as `client.error`, `app._halt(title, text)` the last screen | app.js | every part |

What stands between the lens and the player steps out of the picture (`camera-fade.js`): it thins out with a pattern of dots, so nothing has to be sorted. `players.js` hands in every body, a module its own figures with `app.camera.thins(avatar)`.
A friend beside the camera stays a person, a stranger or somebody of the house thins out sooner.

`app.input.mouse` is false until a mouse has moved or been pressed on this page. Whoever names a control asks it first and says a key as long as it is false. A touch button with `place` 0 to 3 always sits in the same spot; the others fill
the spots that are left, and step aside.

Remote bodies are drawn 120 ms in the past, interpolated between snapshots, and carried forward by velocity for at most 200 ms when snapshots are late.

`client/kernel/engine-glsl.js` holds the shared lighting model. The chunk material and `engine.material()` both use it with `engine.uniforms`, so blocks, props and people match. The shaders of the blocks exist twice: with the define DAY for worlds in which the hour can change, without it for Overglass, where it is always dusk. `voxels.js` chooses on arrival (`looks.setDay`), and both are built while the title stands (`engine._samples`).

No picture waits for a shader (`engine-programs.js`). What a world will surely need is ordered while the title stands: the kernel lists its own in `engine-samples.js`, a module hands its own to `engine._later`. What was put into the world with `world:enter` is built before the curtain opens. Whatever joins later with a shader nobody ordered is left out of the picture until the card has built it, for ten seconds at most, and the shadow map is drawn anew when it can be in it. Previews, portraits and photographs are drawn once, so they wait.
