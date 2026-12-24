# terrain

The World Engine squad: what the ground is made of, how far one sees, how light spreads. The engine itself lives in the kernel (`shared/voxel.js`, `shared/blocks.js`, `client/kernel/voxels*.js`); this module holds the
parts that are content or tools. The design, the seams and the owners are in `docs/squads/L01.md`.

## What a player gets

- **First Light**, a world of the house (slug `first-light`): a dark city with nine streets of lamps. Three sparks per person wake them, lamp by lamp, and the great clock at the end. In the atlas under "Built by the house".
- **Long Country**, a landscape of the world maker (template `terrain:country`): sea, meadow, forest, moor, desert, snow, rivers, caves, grass and flowers. Same seed, same country.
- **Ground**, a tool in the build bar: paint, roughen and erode the land. It also makes bushes, stones and planted trees follow the ground when the Earth tool shapes it.
- Pages in the handbook: "Shaping the ground", "Long Country", "First Light" and those about blocks, plants and light (`shared/help-*.js`, registered through `reg.kind('help')`).

## Files

| Where | What |
| --- | --- |
| `shared/ids.js` | names, numbers, messages and states |
| `shared/sculpt.js` | the seven ways to change the land, pure |
| `shared/first-light.js` | blocks, props and streets of First Light |
| `server/first-light.js` | the rules of First Light: one `City` per room, every spark and lamp is decided here |
| `server/templates/` | `country.js`, what grows on it in `country-green.js`, and `first-light.js` |
| `client/ground.js`, `client/first-light.js` | the tool with its plate; sparks, sounds, HUD and finale |

## Service, both sides: `use('terrain')`

`sculpt(op, voxels, at, radius, opts) -> cells[]`, pure. `op`: raise, lower, smooth, flatten, paint, roughen, erode. The answer is a flat list `[x, y, z, cell, ...]` for `voxels.edit` or `room.edit`.

## Events on the server bus

- `terrain:street { room, userId, street, awake }`: somebody woke the last lamp of a street. `awake` is the number of streets that are awake.
- `terrain:dawn { room, userIds }`: the whole city is awake. `userIds` are all who woke something.

Whoever helped and is still there gets 20 coins for each street in which a spark of theirs woke a lamp, up to 80, once a day, when the economy is there. The day is the one of this computer, as in the economy.
A share and not the whole prize for one spark: otherwise new names could each set one spark beside somebody who does the work, and all be paid in full.

## Messages and states of First Light

Browser to server: `terrain.light.set { x, y, z }`, `terrain.light.take { x, y, z }`, `terrain.light.sleep {}`. Server to one person: `terrain.light.mine { sparks, own }`. Server to the room: `terrain.light.woke`, `terrain.light.dawn`.
Room state: `terrain.streets`, `terrain.dawn`, `terrain.lamps`, `terrain.sparks`. Public field of a player: `terrainSparks`.

A line that breaks costs nothing: the sparks stay where they are and `mine` tells which are one's own. Leaving the world, which includes loading the page anew, takes them back into the hand. An empty city falls asleep after 20 seconds.

## Keys

| Action | Key | |
| --- | --- | --- |
| `terrain.spark` | Q, right trigger | First Light: set a spark; with empty hands, call the oldest one back |
| `build.main`, `build.alt` | mouse buttons | Ground: do it; pick up the ground as paint, or take the running stroke back |
| `build.extra` | G | Ground: next way |
| Shift and wheel | | Ground: size |

## What the block kernel can do since this squad

- `form: 'plant'` in a block: two crossed pictures. They are drawn by a material and a call of their own, only in pages of the world that hold any, and only up to 95 metres (quality 2). No wall pays for them.
- `opacity: 0` in a block: nothing is drawn, only its light is there. The sparks use it.
- `voxels.emitter(id, at, rgb, { wave })`: light that travels with something, and may be seen spreading.
- No surface shows its picture repeating. Every few metres another stretch of the same picture takes over, from another place and perhaps turned a quarter. `VARIES` in `voxels-vary.js` says for each layer how far
  apart two places must lie to fit on each other, so joints of bricks, tiles and slabs run on. A layer that is not listed stays as it is.
- Pattern `bands`: broad beds of rock (red rock, sandstone, clay). `strata` stays for thin layers: slate, plywood.
- Grass hangs over more than half of a side, and on slabs and stairs it starts at the top of the shape.
- Clear and tinted panes have a pale edge where they meet a wall and slanted streaks of sky that glide as one walks by.
- A block that stands for a lit room (`room: true`, and all glass with the pattern `window`) is a dark pane with a little sky in it by day. Towards evening one room after the other lights up. The light it throws around itself does not follow the hour.
- Beyond the shadow map steps that lie in the shade of their own wall stay dark: fine blocks ask the light volume towards the sun, coarse ones carry a mask for eight directions of the sun (`voxels-lod.js`).
- Beyond the fine world a coarse one is drawn, to 450 metres (300 at quality 0).

## Tests

`node tools/test.mjs terrain`, or one part: `node --test "modules/terrain/test/ground.test.js"`.

- `blocks`: numbers, titles, plants, patterns. `far`: the coarse world. `ground`: sculpting and Long Country. `light`: light and First Light, played on a real server. `speed`: buffers, mesher, and draw calls in a browser. `seen`: clear glass and half steps of grass, counted in real pixels.
- `node modules/terrain/test/speed.mjs [--base folder]` measures what the blocks cost, against older kernel files when asked.
- `node modules/terrain/test/look.mjs` takes pictures of a sample wall.
- `node modules/terrain/test/lands.mjs [--base folder]` takes pictures of every land from its arrival place, at noon and at dusk, and of glass, large walls, a hill and a cliff; with older kernel files beside the new ones when asked.
