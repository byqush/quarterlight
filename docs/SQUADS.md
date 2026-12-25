# Squads: who builds what, and how it fits together

One director, twenty leads (L01 to L20), one hundred workers (W01.1 to W20.5). Folders are listed in `docs/CONTRACT.md`. This file fixes the seams *between* squads.
Use another squad's service with `tryUse(name)` inside an event or a click, never at load time, and stay useful when it is missing.

## The loop everything serves

Arrive in Overglass, meet someone, see a world you like, make your own, drop a coin in it, watch your marquee ignite over the city, get visitors, earn coins, dress up,
race, fight, dance, play, look for Ida. Whatever you build, ask: does it send people into each other's worlds, or help them make a better one?

## Services

Server (`k.provide` / `k.tryUse`) and browser (`app.provide` / `app.tryUse`). S = server, C = browser.

| Name | Squad | Members |
| --- | --- | --- |
| `accounts` S | L09 | `award(userId, badgeId)` true when new, `badges(userId)`, `clean(text) -> { text, ok, reason }` for every text others can read, `muted(userId)`, `blocked(a, b)` either way |
| `accounts` C | L09 | `profile(userId)` opens the card |
| `avatars` C | L04 | `portrait(recipe, size) -> Promise<url>` cached head-and-shoulders picture, `wardrobe()` opens it, `editor(el, { recipe, onChange })` |
| `atmos` S | L02 | `spectacle(kind, { color, name, text })` seen in every world: `quarter`, `ignite`, `finale`, `grey`, `fireworks` |
| `atmos` C | L02 | `skies()` presets `{ id, title, env }`, `skyEditor(el, env, onChange)` |
| `terrain` S C | L01 | `sculpt(op, voxels, at, radius, opts) -> cells[]` with `raise, lower, smooth, flatten, paint, roughen, erode` |
| `build` C | L05 | `active`, `start()`, `stop()`, `tool({ id, title, icon, order, enter, exit, pointer, wheel, key, hud })` adds a tool to the build bar, `selected()`, `blueprints`, `symmetry([x, y, z])` the place and its reflections as a flat list of fours |
| `build` S | L05 | `stamp(room, blueprintId, at, { rot, by })` |
| `logic` S | L06 | `gadget(propType, { ins, outs, setup, input, tick })`, `fire(room, propId, port, value, player)`, `busy(userId)`; gadget definitions live in `reg.kind('gadgets')` |
| `worlds` C | L07 | `atlas(tab)`, `create()`, `page(worldId)`, `thumb(worldId) -> url` |
| `worlds` S | L07 | `featured(n)`, `friendsIn(worldId, userId)` |
| `social` S | L10 | `friends(userId)`, `party(userId) -> { id, leader, members }`, `row(userId) -> { id, name, tag, color }`, `system(target, text)` target = room, user id or 'all', `shows(viewerId, userId)` whether somebody may see where that person is |
| `social` C | L10 | `say(text)`, `whisper(userId)`, `invite(userId)`, `people()` |
| `economy` S | L11 | `reward(userId, { coins, items }, reason, key)` with daily caps, `shop(def)`, `open(player, shopId)` |
| `economy` C | L11 | `bag()`, `shop(id)`, `itemIcon(itemId, size) -> url`, `trade(userId)` |
| `net` S | L08 | `gather(userIds, worldId, { instance, at, mark, private })` moves a group into one room, `copies(worldId)`, `watch(watcherId, targetId)`, `unwatch`, `watchers(userId)`, `health()`, `refused()` |
| `net` C | L08 | `copies()` opens the panel, `watch({ id, ids, label, onEnd })`, `unwatch()`, `watching()`, `line()` how the line is doing |
| `hunt` S | L13 | `quarters(userId)`, `clue(userId, clueId)` true when new, `leaders(n)` |
| `hunt` C | L13 | `journal()` |
| `race` S | L14 | `vehicle(room, type, at, owner)`, `tracks()`, `busy(userId)` |
| `combat` S | L15 | `enable(room, rules)`, `hp(player)`, `hurt(room, target, amount, { by, kind, push })`, `heal`, `down(player)`, `busy(userId)` |
| `arcade` S | L16 | `records()` latest records for the city, `tickets(userId)`, `busy(userId)` |
| `core.busy` S | L12 | `of(userId)` asks all of them: `'round'`, `'race'`, `'fight'`, `'game'` or null. Whoever takes people along asks here first |
| `music` C | L17 | `track(id)`, `intensity(0..1)`, `duck(ms)` |
| `shell` C | L18 | `hint(id, text, { keys, once })`, `objective(text or null, { id })`, `big(title, sub)`, `count(n)` for countdowns. Whoever takes the upper edge of the screen for a race or a fight sets `objective('Race', { id, priority: 38, sound: null, form: 'dots' })`, without `step` and with a priority of 30 or more: until the returned function is called there is neither line nor compass, and the first steps, the hints and the card are silent. `modules/race` also puts `is-racing` on `#ui`, and a player in a fight has a finite `extra.hp` |
| `folk` S | L19 | `person(def)` adds a townsperson `{ id, name, recipe, world, mark, lines, wants }`, `friendship(userId, personId)`, `quest(def)`, `progress(userId, key, n)` |
| `ops` C S | L20 | `tab({ id, title, mount })` in the admin console, `help(topic)` in the handbook, `stat(name, fn)` |

Registries of your own: `badges` (L09), `skies` (L02), `gadgets` (L06), `wearables` are items with `kind: 'wearable'` (L04), `blueprints` (L05), `cabinets` (L16), `quests` (L19), `help` (L20: `{ id, title, group, body }`; every squad registers its own help page).

## Events between squads (server bus)

`race:finish { userId, track, ms, place, count }`, `race:mile { userId, ms, place, helped, stops }`, `arcade:score { userId, cabinet, score, record }`, `combat:kill { room, by, target, kind }`, `combat:wave { room, wave, players }`,
`social:friend { a, b }`, `social:row { rowId, userId, joined }`, `build:first { userId, worldId }`, `build:blueprint { userId, id }`, `logic:win { room, userId, worldId }`, `worlds:publish { world, userId }`, `worlds:ignite { world, userId }`,
`worlds:like { worldId, userId }`, `economy:sale { itemId, price, from, to }`, `economy:buy { userId, item, qty, coins }` (a shop sold something), `hunt:clue { userId, id }`, `hunt:quarter { userId, quarter, first }`, `hunt:given { from, to }`, `hunt:finale { userId }`, `folk:quest { userId, id }`, `folk:raid { state, world }`, `club:drop { room, count }`, `motion:course { userId, course, ms, medal }`.

## Rules that the squads learned from each other

- **A message that reaches one person** (an invitation, a challenge, a gift) stands in the table of `modules/accounts/server/gate.js`, with its name and the field that holds the person. Otherwise somebody who has blocked the sender still gets it.
- **A prize behind a door**: the server knows walls of blocks only. A door does not stop a changed browser, so ask on the server as well.
- **Items of your own** are drawn with `app.use('economy').look(itemId, build)`, otherwise they are shown as a parcel. An item in the slot `pocket` goes before the thing in the hand on the key Q; every action on Q needs a `when`.
- **Whoever moves bodies on the server** along the ring street of Overglass (49.4 to 52.6 m from the middle) calls `meet(body, ms)` of `modules/hub/shared/tram.js` after the step, or stays off the rails.
- **Nobody is pulled out of something that counts at its end.** A module in which that happens gives `busy(userId)` in its service and adds its word in `modules/core/server/busy.js`; whoever takes somebody to another world on their own accord asks `core.busy`.
- **The answers of the Hunt** stand only under `modules/hunt/server`. The journeys import them while they run.

## System worlds

| Slug | Name | Squad | What it is |
| --- | --- | --- | --- |
| `overglass` | Overglass | L12 | the city |
| `underglass` | Underglass | L12 | the machine below, unlisted, found by exploring |
| `chutes` | The Chutes | L14 | the Unwinding Mile and the garage |
| `breakers` | The Breakers | L15 | the breaker yard: training ground, arenas |
| `tuppenny` | The Tuppenny | L16 | the arcade hall |
| `float` | The Float | L17 | the club |
| `repair-shop` | The Repair Shop | L13 | Ida's workshop and her memories |
| `unfinished` | The Unfinished World | L13 | the third trial, private instances |
| `proving-stairs` | The Proving Stairs | L03 | movement course with medals |
| `first-light` | First Light | L01 | a dark ruined city that appears as you light it |
| six showcase worlds | see L07 | L07 | small, beautiful, labelled "Built by the house" |

## Marks in Overglass

L12 builds the streets and shells and sets these marks; the other squads place their props there when the room opens (`room:open`, `room.props.add(..., { save: false })`), and only there. If a mark is missing, skip quietly.
`board` (High Board, 24 m wide wall face, L13), `coin-plaque` (L13), `arcade-door`, `arcade-front` x3 (cabinets on the pavement, L16), `club-door` (L17), `arena-door` (L15), `race-door`, `race-display` (one vehicle on a plinth, L14), `repair-door` (L13), `repair-front` (before the open front of that house, for marks that lead there),
`market-stall` x6 (4x3 m, facing the street, L11), `portal` x12 (featured worlds, L12 and L07), `create-door` (make your own world, L07), `mirror` (wardrobe, L04), `notice` x3, `folk-<name>` x14 (L19), `busker` (L17), `lookout`, `amalgam-office` (L19), `tram-stop` x4 (L12).

## The squads

**L01 World Engine.** Worlds appear fast, reach far and glow. .1 terrain service with sculpting plus a large mixed-biome template with rivers and caves. .2 far view: coarse meshes so skylines and mountains stay visible to 450 m. .3 First Light: light spreads as a visible wave from a new lamp; the dark world `first-light`. .4 speed of meshing, light and streaming, with a repeatable benchmark. .5 beauty pass on materials and at least 40 more blocks.

**L02 Atmosphere.** The sky is the mood. .1 twelve sky presets and the sky editor. .2 weather that stops under roofs, with puddles and lightning. .3 water and liquids: shore foam, ripples, the view from below. .4 spectacle: events every world sees at once, fireworks, a richer effect library. .5 photo mode (P) with free camera, lenses, filters, time of day and saving a picture, plus tuning of the image pipeline.

**L03 Movement.** Moving is play in itself. .1 glider with dive, flare and updrafts, and its wing. .2 mantle, wall jump, slide, rail grinding. .3 grapple hook, zero gravity with push-off, low-gravity zones. .4 camera modes, gamepad and touch until they feel native. .5 movement props (jump pad, boost ring, zip line, trampoline, lift) and the course `proving-stairs` with ghosts of nobody but yourself, medals and records.

**L04 Avatars.** Be anyone. .1 sixty wearables with models. .2 the mirror room: creator screen for the first visit and key K. .3 emote wheel, 24 emotes, four for two people with consent. .4 portraits, nameplates, the arrival effect. .5 dyes, held gear, crowds of sixty at full speed.

**L05 Build Tools.** The heart of the platform: placing one block must feel wonderful, and building a cathedral with friends must be possible. .1 build mode, placement, shapes, brushes. .2 selection, copy, rotate, mirror, symmetry. .3 palette, search, hotbar, eyedropper, prop placing and gizmo, prop editing. .4 blueprints and the Raising. .5 undo that respects friends, builder cursors, terrain sculpting tool on top of `terrain`.

**L06 Logic.** Anyone can make a game. .1 signal engine. .2 wiring tool. .3 triggers and sensors. .4 movers, doors, lifts. .5 rules (score, timer, checkpoints, teams, win) and five ready kits.

**L07 Worlds.** Forty-five seconds from idea to standing in it. .1 create-world wizard with live preview. .2 world settings (L), permissions, invitations, publishing, history and restore. .3 the atlas (M): a night sky in which every world is a light, plus list, search, tabs. .4 portals, igniting a marquee with a coin, the travel effect. .5 likes, guest books, visitor numbers for owners, featured worlds, and the six showcase worlds.

**L08 Realtime.** It must simply hold. .1 snapshots and interest at 100 people. .2 reconnect, echoes, server restart without losing anyone. .3 hostile clients: fuzzing and cheat tests for every kernel message. .4 instances, moving a group together, following a friend, spectating. .5 load bots, a network panel in F3, soak tests.

**L09 Accounts.** Safe and kind. .1 account panel: name, password, recovery code, devices, delete. .2 profile cards. .3 badges with at least 50 honest ones, listening to events. .4 reports, mute, kick, ban, audit log, text filter. .5 blocking and privacy, security tests across all modules.

**L10 Social.** Winning by helping each other. .1 chat with channels and speech bubbles. .2 friends and presence. .3 parties that travel together. .4 Rows: banners, ranks, linked worlds, the Rally. .5 letters with gifts, and voice between nearby players.

**L11 Economy.** Honest, whole numbers, no loopholes. .1 bag (I) and generated item pictures. .2 market stalls in the city, shop prop for any world, daily stock. .3 workbench with recipes. .4 trading face to face and a marketplace. .5 twelve artifacts with powers, numbered, with a history of owners.

**L12 Overglass.** The place people remember. .1 the city plan: streets, canal, districts, skyline at night. .2 portal ring with live worlds and ignited marquees. .3 landmarks and the arrival: the city lights up towards you, your name on the tower. .4 trams, birds, steam, shop windows, crowds of light. .5 secrets, rooftops and Underglass.

**L13 The Hunt.** A mystery that respects people. .1 engine, journal (J), High Board, the gift of the fourth quarter. .2 Nerve: uses `race:mile`; the answer is known to the server only. .3 the Repair Shop and Memory. .4 the Unfinished World and Craft. .5 Ida's traces across all worlds (notes, tapes, labels), the last cabinet and the finale.

**L14 Racing.** Fast, readable, funny. .1 driving model and vehicles. .2 the Unwinding Mile: a race through folding chutes that can be won, and a stranded racer who can be helped. .3 garage. .4 race control: lobby, countdown, checkpoints, results, ghosts, records. .5 track pieces for builders, race HUD and sounds.

**L15 The Breakers.** Clear, weighty fights. .1 combat rules, health, stakes. .2 gear: melee, ranged, shields. .3 waves of Collectors' machines, together. .4 player against player: duel, teams, hold the lamp. .5 two bosses and the arena kit for builders.

**L16 The Tuppenny.** Real little games. .1 cabinet system, watching others play, two-player link. .2 three reflex games. .3 three puzzle or versus games. .4 scores, tickets, prizes, two more games. .5 the hall, record light show, the broken cabinet.

**L17 Sound and The Float.** .1 sound polish for every squad's events, surfaces, reverb by room size, muffling behind walls. .2 music: eight tracks, intensity, per-world choice. .3 The Float: the club where gravity lets go, lights on the beat, the shared Drop. .4 rhythm game. .5 note blocks, step sequencer and speakers for builders, the busker.

**L18 Interface.** Nobody needs a manual. .1 HUD: compass with friends and doors, objective line, party frames, tidy layout in every mode. .2 the first ten minutes, step by step, skippable, detecting real actions. .3 help overlay, contextual hints, big moments, scoreboard on Tab. .4 settings, accessibility: text size, colour-blind safety, captions, reduced motion, full keyboard and gamepad use. .5 small screens and touch, consistency review of every panel in the platform.

**L19 Living World.** .1 townsfolk: bodies, walking, schedules. .2 fourteen characters with wants, memory and written dialogue; a local Ollama model only when an admin switches it on. .3 companions that follow you. .4 crowds, birds, creatures, drawn cheaply. .5 Amalgam: Collector raids that dim marquees and are beaten together, daily favours.

**L20 Operations.** .1 launcher and doctor, LAN sharing with a QR code. .2 backups, crash recovery, world history. .3 admin console. .4 in-game handbook, `README.md`, `docs/GUIDE.md`. .5 end-to-end journeys, benchmarks, a report page.
