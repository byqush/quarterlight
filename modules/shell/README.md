# shell

Everything around the game that says where you are, what you can do and how it went. Design, places on the screen for every squad and all signatures: `docs/squads/L18.md`.

| Folder | What a player gets |
| --- | --- |
| `client/hud` | compass, marks in the world and at the edge of the picture, the line that says what to do next, the frames of the party |
| `client/first`, `server/first.js` | the first steps: seven of them (`shared/steps.js`), in any order, 25 coins at the end, then the way to one's own door, a panel in the menu, and a way to send the guide away |
| `client/tonight`, `server/tonight.js` | "Tonight": the punch card with nine fields (`shared/tonight.js`), the way to each of them, its back, and what a full one is worth |
| `client/floor.js` | keeps count of who has spoken last, so that the guide, the hints and the card do not talk at once |
| `client/moments` | hints, the big lit sign, 3-2-1-GO, the board on Tab |
| `client/comfort` | captions, colours for colour-blind eyes, less flashing, everything reachable from the keyboard |
| `client/small` | the dock (a finger that begins on it and moves turns the view), a faint stick until the first walk, and the layout for phones |
| `server/company.js` | tells everybody who is in their party and which friends they have, when it changes |

Every folder is one part, `create(shell) -> { api?, start? }`. A part that breaks is reported and left out; the others carry on.

## Tonight

- The fields lie on the card as the places lie in the city, north on top, the coin in the middle. A field whose modules do not run is not printed (`needs`), and with fewer than three fields there is no card.
- The server punches, by the events of the other squads, from the first minute on, whether the card has been seen or not: `worlds:like`, `race:mile`, `folk:quest`, `club:drop`, `hunt:clue`, `arcade:score`, `arcade:run` (played to its end, also without a point), `combat:wave`, `logic:kit`, `prop:place` (a game in one's own world, and one that stands there already is found on entering). The own door is found by where somebody stands; a door of the ring with the player's own world behind it counts as well, and so does running through it. The field in the middle has no word anywhere, and that is meant.
- The browser reports only that the card has been shown, put away, or is having its big moment (`shell.card`). None of it is worth anything: it only decides when a full card is paid, and after 90 seconds, or when the player leaves, it is paid anyway.
- A full card: 100 coins, the badge `shell:regular` 16 seconds later, when the moment is over, and `shell:punch-card` around the neck. Once in a lifetime, each with its own claim in the store.
- The card never lies on anything: it waits until the player has stood still for 1.2 seconds and there is no panel, sign, game, fight, seat, countdown or voice (`taken` and `idle` in `client/tonight/index.js`). Another module that needs the whole screen puts `cinema` on the root, sets `logic.game`, gives its players `extra.hp`, or holds the line (see `objective`). The very first time it also leaves six seconds after the last sentence of anybody, and only the small card comes out, with the way to the big one. It counts as shown when it has hung there to its end or somebody has taken it: a jump that sends it away brings it back later. In a low window the big card gives up its air, then a little of its size (`fit` in `client/tonight/panel.js`), and where that is not enough "More" stands above the foot.
- The browser remembers which holes it has shown. Whoever presses F5 before the big moment is paid by then, and sees the moment after loading, once. Another computer stays quiet.
- "Show me" sets one goal (`client/tonight/goal.js`): points before a thing, found by the marks of the city. For a favour it is one person by name, somebody who has something to ask if there is one: the mark walks with them (`folk.p.<id>` in the state of the room), and the way ends when the use key offers to talk to them. It takes the marks of the fingerpost and of the journal away (`WAYS` in `shared/ids.js`), and those take this one: one way at a time. For nine seconds its sentence stands above a raid, because somebody has just asked for it; after that the raid has the word again. A house has two of them, before its entrance and before its door. A new field needs an entry in `FIELDS`, a punch in `server/tonight.js` and, if it stands in the city, a mark. If it has a hall of its own, `inside` says what to look for there: behind the door the mark goes on without a word, and "Show me" in the hall says one sentence.
- A heart goes to the worlds of people first; `house` on the card lists those of the house. A world without a marquee has its heart on its page only, so the key of the atlas opens that page, once, while the heart is the goal.

## Service `shell` (browser)

`app.tryUse('shell')`: `objective`, `marker`, `hint`, `big`, `count`, `column`, `caption`. When the part behind one is missing, the call does nothing. What to know before using it:

- `at` in `marker` and `objective` is the exact point the tip of the sign touches. Add the height yourself, for example `y + 2.2` above a person.
- Marks are gone within 4 metres and whole from 7: whoever stands before a thing wants to see the thing. `near: [1.6, 2.4]` in `marker` sets other metres, for a thing somebody stands close to and has to notice. The mark of the guide goes at 7 already when a use sign is on the screen.
- In Overglass the mark of an objective, and a `marker` of the kind `goal` at a fixed point, lead along the street (`client/hud/streets.js`): while the goal is behind a house the mark stands at the next corner, inside a house at the way out, and the number is the way that is left. The corners are found in the blocks. From the terrace and the roofs it points straight. On a touch screen a mark that waits at the right edge ends before the column of keys, and none lies under the round keys of the thumb.
- Kinds of marks are in `MARKS` (`shared/ids.js`), and each needs a rank in `client/hud/marks.js`. `favour` (a round seal) and `lost` (a small square with a dot) lead like a `goal`: along the street at a fixed point, never off the compass, with their name at the edge (`LEADS`). The orange diamond stays the goal's.
- A mark in the picture steps aside for the name or the words of a person (`PLATES`, `asideOf`), and drops its own name where there is no room. Marks that wait at the edge leave the crosshair free, and those at the right and the top make room for those at the left (`stack`, `waiting`). For the plate of a new module add its selector there.
- `objective(text, { step: [n, of], form, short })`: `form` is `'full'`, `'short'` (one low line with the words of `short`) or `'dots'` (only the lamps). The same text in another form makes no sound. On a touch screen a tap on a folded line shows the whole sentence again for a moment. A race or a fight takes the upper edge of the screen with `form: 'dots'`, no `step` and a `priority` of 30 or more: until it lets go there is neither line nor compass, and the guide, the hints of the shell and the card are silent. A hint of the module that has taken it still appears.
- Marks and objectives are cleared on `world:leave`. Set them again on `world:enter`.
- Texts of `hint` and of handbook pages accept `[[action.id]]`. It becomes a key cap, the button of a gamepad, or on touch the word that stands on the button. Where the device has nothing to press, a line of `objective` names the way ("Menu, then World settings") and a hint is not shown: `signOf` in `client/lib.js`, made in the kernel's `ui-signs.js`.
- On a small screen one sentence at a time hangs under the top bar: a hint (`shell.hint.small`), otherwise the next step, and a question of another player before both. A notice comes before a hint too, unless the hint helps at once. A caption without a speaker is left out while the next step stands there in full, and a hint whose `still()` is false goes at once. The offer of the full screen comes after the first walk only, in a pause with nothing else to read (`goodMoment` in `client/small/index.js`). Nothing of it reaches the crosshair.
- Whoever plays with a gamepad and has not touched the size of the text is told once where it can be made larger (`shell.sofa`). The size itself stays as it is.
- `home()` gives the newest world of the player as `{ id, name }`, or null. The menu has a button that leads there.
- `learning()` is true while the first steps are still being told: whoever has something to say about what comes next holds it back until then.
- While a sentence of the guide names a thing, the use key means that thing as soon as it is within reach (`app.interact.prefer`): what the crosshair really lies on still comes before it, a stranger who walks past does not.
- While somebody of the party travels, their frame says "on the way" (`client/hud/party.js`).
- `big` waits in the same line as banners and badges, so they never cover each other.
- `count(3, { until })` takes the server time of GO, so everybody sees it together.
- A sound definition may carry `caption: 'A door opens'`. A player's `extra.hp` (0 to 100, or null) appears in the party frames.
- Keep light steady when the setting `shell.flashes` is false, and use colour tokens, never hex values: the colour settings override the tokens.
- A scene that must not be talked over puts the class `cinema` on `app.ui.root` and takes it off again. Until then the HUD is hidden, banners wait and the guide is silent.

## Events, messages, keys, settings

- Server bus, emitted: `shell:toured { userId }`, once, after somebody has taken all first steps. The last step often has a badge and coins of its own, so one of the two waits: the prize for the last sign on the screen (`sign`), the event and with it the badge until it has been quiet for 8 seconds after that (`rest`). Without a word from the browser the coins come after 90 seconds and the badge 20 seconds later; whoever leaves has the coins at once and gets the badge after coming back.
- Server bus, listened to: `prop:use`, `prop:place`, `user:update`, `room:join`, `world:create`, `edit`, `worlds:ignite`, `worlds:publish`, `world:update`, `hunt:finale`, and those of the card (see Tonight).
- Messages: `shell.company`, `shell.first`, `shell.tour`, `shell.did`, `shell.tonight`, `shell.card` (`shared/ids.js`). A browser may report only the steps `walk` and `use`, which earn nothing by themselves, and that it stood before its own door (`own`, worth nothing), and at the end `sign` and `rest` (they only decide when something that is owed already is handed over); the server sees all the others for itself and pays.
- Which step comes next follows where somebody stands (`nextStep` in `shared/steps.js`): in a world of their own the block and the coin, after a first door or a first world the rest of that road, and what they walked past only at the end. The guide speaks in Overglass and in the player's own world, and nowhere else: a hall says itself what happens in it, and a world of somebody else belongs to its owner. Each step is said at most twice in an evening (`TWICE`, `EVENING_MS` in `client/first/index.js`), and for 12 minutes after the end of the Hunt (`hunt:finale`) the guide and the small card are silent. In the Repair Shop, which no mark leads to but the fingerpost offers, it says one sentence (`VISIT_SHOP`) and is silent after that: the house belongs to the Hunt.
- One's own world does not count as a visit for the step `door`, so the mark never points at a door that leads there or to Overglass. The first door leads to a place where one key starts something (`PLAY` in `shared/steps.js`), and the quiet worlds of the ring come after those: they are passed on the way. The sentence and the mark carry the name of that house (`named`), the mark hangs before its entrance (`front`) until the door can be seen, and on the way there it does not jump over to the other one.
- After the coin the mark stands on the player's own door under the coin (mark `own-door`, prop `hub:own-door`) until they were within 6 metres of it, once in a lifetime (`OWN_DOOR`). A door of the ring with the same world behind it counts too, but has no mark. As long as `modules/worlds` shows its own mark `worlds:door`, the guide is silent: one mark for one door.
- While the telephone on the terrace rings (mark `hunt.ringing`) or a voice speaks (`caption` with `who`), the guide does not begin a sentence. Two exceptions: somebody who has not walked yet reads at once how to get to it (`ring` of the step `walk`; people arrive 4 metres away from it, and reaching it counts as having walked), and whoever lets it ring for 12 seconds and does not stand before it (3 metres) reads the same once more (`ring` of the step `use`). As long as it rings within 14 metres only picking it up ticks the step `use`: a browser with the guide in it says what was used, and the server counts `prop:use` only for a page without one.
- A step with a badge of its own (`pin`) gets no second praise.
- In Overglass a hint of any module waits until nobody has said anything for 10 seconds. In the rounds of the Hunt (`ROUNDS` in `client/moments/hints.js`) the shell says nothing about walking.
- Services used when they are there: `social` and `economy` on the server, `avatars`, `worlds`, `build` and `social` in the browser. A step whose service is missing is not offered.
- Key: Tab, held (`shell.people`; View on a gamepad). F1, Esc and the panels belong to the kernel's `client/kernel/ui*.js`, which this squad also looks after.
- Settings: `shell.compass`, `shell.hints`, `shell.captions`, `shell.captionSize`, `shell.colours`, `shell.flashes`.
- Handbook pages: `shell:start`, `shell:first`, `shell:screen`, `shell:compass`, `shell:comfort`, `shell:tonight` (`shared/index.js`).

## Cost

Budget: 0.5 ms per frame and no draw calls. `app.engine.stats().owners` shows what it takes now. The DOM is written only when a value changed. On the server there is one round every 250 ms over a quarter of the people online.

## Tests

- `node tools/test.mjs shell`: the logic of all parts, and the server parts on a real server.
- `node tools/check.mjs shell`: rules, server and browser.
- `node modules/shell/test/review.mjs`: opens every registered panel of the platform on a desktop and on a phone, both ways up, and lists what is cut off, too small, unnamed or hard to read. `--panel settings` looks at one.
