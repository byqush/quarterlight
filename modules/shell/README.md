# shell

Everything around the game that says where you are, what you can do and how it went: compass and marks, objective line, party frames, the first steps, hints, big moments, countdown, the board on Tab, captions, colours and phones.
Design, the places on the screen for every squad, and all signatures: `docs/squads/L18.md`.

**Service (browser)** `shell`: `objective`, `marker`, `hint`, `big`, `count`, `column`, `caption`. **Server events emitted:** `shell:toured { userId }`. **Key:** Tab, held (`shell.people`).

Test: `node --test "modules/shell/test/*.test.js"`, `node tools/check.mjs shell`, `node tools/shot.mjs --only core,shell --world overglass --out .tmp/x.png`.
