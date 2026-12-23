# shell

Everything around the game that says where you are, what you can do and how it went. Design, places on the screen for every squad and all signatures: `docs/squads/L18.md`.

| Folder | What a player gets |
| --- | --- |
| `client/hud` | compass, marks in the world and at the edge of the picture, the line that says what to do next, the frames of the party |
| `client/first`, `server/first.js` | the first steps: seven of them (`shared/steps.js`), in any order, 25 coins at the end, a panel in the menu, and a way to send the guide away |
| `client/moments` | hints, the big lit sign, 3-2-1-GO, the board on Tab |
| `client/comfort` | captions, colours for colour-blind eyes, less flashing, everything reachable from the keyboard |
| `client/small` | the dock and the layout for phones |
| `server/company.js` | tells everybody who is in their party and which friends they have, when it changes |

Every folder is one part, `create(shell) -> { api?, start? }`. A part that breaks is reported and left out; the others carry on.

## Service `shell` (browser)

`app.tryUse('shell')`: `objective`, `marker`, `hint`, `big`, `count`, `column`, `caption`. When the part behind one is missing, the call does nothing. What to know before using it:

- `at` in `marker` and `objective` is the exact point the tip of the sign touches. Add the height yourself, for example `y + 2.2` above a person.
- Marks and objectives are cleared on `world:leave`. Set them again on `world:enter`.
- Texts of `hint` and of handbook pages accept `[[action.id]]`. It becomes a key cap, the button of a gamepad, or on touch the word that stands on the button.
- `big` waits in the same line as banners and badges, so they never cover each other.
- `count(3, { until })` takes the server time of GO, so everybody sees it together.
- A sound definition may carry `caption: 'A door opens'`. A player's `extra.hp` (0 to 100, or null) appears in the party frames.
- Keep light steady when the setting `shell.flashes` is false, and use colour tokens, never hex values: the colour settings override the tokens.
- A scene that must not be talked over puts the class `cinema` on `app.ui.root` and takes it off again. Until then the HUD is hidden, banners wait and the guide is silent.

## Events, messages, keys, settings

- Server bus, emitted: `shell:toured { userId }`, once, when somebody has taken all first steps.
- Server bus, listened to: `prop:use`, `user:update`, `room:join`, `world:create`, `edit`, `worlds:ignite`, `worlds:publish`.
- Messages: `shell.company`, `shell.first`, `shell.tour`, `shell.did` (`shared/ids.js`). A browser may report only the step `walk`; the server sees all the others for itself and pays.
- One's own world does not count as a visit for the step `door`.
- Services used when they are there: `social` and `economy` on the server, `avatars`, `worlds`, `build` and `social` in the browser. A step whose service is missing is not offered.
- Key: Tab, held (`shell.people`; View on a gamepad). F1, Esc and the panels belong to the kernel's `client/kernel/ui*.js`, which this squad also looks after.
- Settings: `shell.compass`, `shell.hints`, `shell.captions`, `shell.captionSize`, `shell.colours`, `shell.flashes`.
- Handbook pages: `shell:start`, `shell:first`, `shell:screen`, `shell:compass`, `shell:comfort` (`shared/index.js`).

## Cost

Budget: 0.5 ms per frame and no draw calls. `app.engine.stats().owners` shows what it takes now. The DOM is written only when a value changed. On the server there is one round every 250 ms over a quarter of the people online.

## Tests

- `node tools/test.mjs shell`: the logic of all parts, and the server parts on a real server.
- `node tools/check.mjs shell`: rules, server and browser.
- `node modules/shell/test/review.mjs`: opens every registered panel of the platform on a desktop and on a phone, both ways up, and lists what is cut off, too small, unnamed or hard to read. `--panel settings` looks at one.
