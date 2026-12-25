# club

The sound of the whole platform, and The Float: the club inside a globe of glass where gravity lets go on the Drop. Owner: L17. Design: `docs/squads/L17.md`.

## What it does

| Part | For the player | Server | Browser |
|---|---|---|---|
| `float` | Jump on the beat, light the bulbs in the ring, let go. An evening is 64 bars, 128 seconds, and begins again. | gravity, charge, the Drop | `client/float/`: hall, floor, ring, beams, tape machine, the regulars |
| `lanes` | Four songs, three levels, alone or against somebody opposite. | places, runs, scores, pay | `client/lanes/`: table, notes, song, timing page |
| `make` | Note blocks, step sequencer, speakers. In Overglass the suitcase band and the door of the Float. | steps, wires, `make/street.js` | `client/make/` |
| `records` | The record player: the music of a world, or a track only for oneself. | who may choose | `client/records/`: crate, sleeves, the tape of the Float |
| `sound` | Sounds of dialogs. The sound card itself is `client/kernel/audio*.js`. | - | `client/sound.js` |

Every part has `create(club) -> { api?, start? }`, called by `index.js` of its side. Beat lamps, sweeping spotlight, mirror ball and label tape stand in the shelf for every builder.

**One clock.** Every track counts its beats from the same moment on the server clock (`shared/beat.js`), and the evening is a pure function of that clock (`shared/drop.js`). Beat, light and gravity need no messages.

**The regulars.** Twelve people of the house dance in The Float, four of them with a name and a trade on an enamel plate: Lux Moreno, Dez Abara, Fay Winter, Ned Quist. Where each of them is and what they do is a pure function of the clock and of the power of the Drop (`shared/crowd.js`), so every screen shows the same and nothing is sent; how a dance looks is one pose a beat long or longer (`client/float/moves.js`), and `client/float/crowd.js` adds what depends on who is there: a look, an answer to a jump on the beat, a step aside. They have no colliders, light no bulbs and are never counted: the more real people, the fewer of them (`crowdOf`), none from seventeen on. A weak machine draws the first six or eight. With reduced motion they sway.
A new dance: a pose in `moves.js`, its name in `ALONG` and in `own` of somebody. `test/dancers.test.js` then holds it against the metronome.

**Dancing along** (`client/float/along.js`, `server/float/along.js`): `use` beside a regular, who comes over to where one looks, and the own figure does the same steps mirrored. With two or more people a regular stays in their own place. The two who only have eyes for each other stay together: one dances beside them. The server only keeps who dances with whom and where they looked when it began (`player.extra['club.along']`, `['club.along.way']`) and forgets it when they part; after a restart the page tells it again. Moving, pressing again, a gesture from the wheel, the Drop, or a regular who goes to rest, as Ned does with every new evening, ends it; a jump does not. It never touches the movement.

## For other modules

**Service `music`, browser:** `app.use('music')`

- `track(id)` plays a track for this listener only; an empty id goes back to the music of the world.
- `intensity(0..1)` makes the music calmer or fuller, 0.5 is as usual. It ends with the world or with `track('')`.
- `duck(ms)` lowers it for a moment.
- `app.audio.music.now()` says what plays: `{ id, world, own, heat }`. The object is reused.

**The music of a world** is `env.music`, chosen at a record player. Without one: Overglass has `music:dusk`, places by night `music:memory`, other system worlds `music:wander`, worlds of players `music:build`.

**Event, server bus:** `club:drop { room, count }` when gravity lets go; `count` is how many people are in the air.

**Room state:** `club.charge` (0..1), `club.drop { cycle, power, people }`, `club.lanes.<prop id>` (described at the top of `server/lanes.js`).

**Messages and props:** `shared/ids.js` is the only list. **Boards:** `club:<song>-<level>`. **Gadgets for wires:** note block (strike, struck), step sequencer (run, every beat). **Blocks:** 950 to 999.

**Marks.** Float: `club-floor`, `club-air`, `club-deck`, `club-lanes`, `club-exit`. Overglass: `club-door`, `busker`. The band turns to the place where people arrive and steps aside when a lamp would hide it. A city without these marks simply has neither.

## Keys

| Action | Keyboard | Gamepad |
|---|---|---|
| Use a table, the band, a record player, a sequencer; strike a note | E | the usual button |
| `club.lane1` to `club.lane4` | D F J K or the arrows | Left, Right, X, B |
| `club.tune`, `club.tuneDown` in front of a note block | R, Shift + R | RB, LB |

On a phone the lanes are tapped directly.

## Help pages

`club:float` The Float, `club:lanes` The lanes (both under Playing), `club:make` Make music in your world, `club:records` The music of your world (both under Building), `club:sound` What a place sounds like (under Music). The text is in `shared/defs/`.

## Tests

`node tools/test.mjs club` runs everything, one to three minutes. `node tools/check.mjs club` loads the module on both sides.

- `float`, `lanes`, `make`, `music`: rules and refusals on a real server, the same bars in two browsers, how full the music is after a song and after the Float.
- `dancers`: every dance beside the clock, feet on the floor, a whole evening without a jolt, hands that meet, dancing along on a real server.
- `regulars`: the regulars among real people, with dolls for figures: stepping aside, coming over, looks, answers to a jump, how many there are, what one hears.
- `loudness`: every sound of **every** module, with the volume it should have. Real exceptions go into its short list, with a reason.
- `sound`, `space`: one press is one sound; walls, water, rooms.
- Without ears: `node modules/club/test/lab.mjs --help` renders sounds and music, prints loudness, peak, bands and width, and draws them.

## What it costs

Measured at 1600x900, quality 2, one person and all twelve regulars in view: 0.35 ms JavaScript a frame in the Float (0.09 without them), 117 draw calls (103), 86,000 to 89,000 triangles (65,000). In Overglass 0.003 ms. Server: a tick with 30 dancers takes 0.4 ms on average, 0.7 ms at the 95th percentile. Budgets: 0.5 ms, 150 calls, 350,000 triangles, 4 ms.
