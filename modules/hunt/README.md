# hunt

The Hunt: what Ida left behind, three trials, a fourth quarter that can only be given, and the last cabinet. Owner: L13. Design, places, and how a script plays it: `docs/squads/L13.md`. No answers are written here or anywhere a browser can load.

## What a player does

1. A machine rings on the terrace of Overglass. Whoever listens has begun, and gets the journal.
2. The journal names one next thing: the Repair Shop below the terrace (Memory), the Unfinished World behind its small door (Craft), The Chutes (Nerve). Any order, alone or together.
3. The fourth quarter comes from another person, or from a townsperson who has become a close friend.
4. Four quarters wake the last cabinet at the foot of the great coin. The answer to its question becomes a world.

**The coin.** There is one. The first who answers gets it, and it can change hands. When its holder deletes the account it goes to the earliest finisher who is left, or back on the glass for the next one. **Places** only grow: nobody inherits the place of somebody who has left. **Memory** belongs to everybody who had a hand in it, also while they are out or have not seen all rooms yet (note `memory.owed`). What is written and what is paid for it is one transaction (`engine.js`). Whoever is out when a quarter becomes theirs gets the sign for it after the next arrival (note `engine.unheard`).

| Part | Server | Browser |
| --- | --- | --- |
| engine: who found, earned, gave what | `server/engine.js`, `page.js`, `rounds.js` | `client/lib.js`, `coin.js`, `label.js`, `rounds.js` |
| journal, High Board, the gift | `server/journal*` | `client/journal*` |
| Nerve | `server/nerve*` | `client/nerve*` |
| the Repair Shop, Memory | `server/memory*` | `client/memory*` |
| the Unfinished World, Craft | `server/craft*` | `client/craft*` |
| traces, plaque, last cabinet | `server/traces*`, `server/finale*` | `client/traces*`, `client/finale*` |

## For other modules

**Service `hunt`, server:** `quarters(userId)` ids of `nerve`, `memory`, `craft`, `fourth`; `clue(userId, id)` true when new; `leaders(n)`; `gift(userId, { id, name }, line)` a townsperson gives theirs; `wants(userId)` whether that would help.
**Service `hunt`, browser:** `journal(page)`.

**Events, server bus:** `hunt:clue { userId, id }`, `hunt:quarter { userId, quarter, first }`, `hunt:given { from, to }` (between players only), `hunt:finale { userId }`. **Listens to:** `race:mile { userId, ms, place, helped, stops }`.

**Used when there:** `economy`, `atmos`, `accounts`, `social`, `shell`, `folk`, `build`, `race`. What is missing is said in the journal, never offered.

## Names

**Worlds:** `repair-shop` (public; Ida's room behind the grey shutter is a private round), `unfinished` and `shut-chute` (private rounds). A template is built anew only when its `version` goes up. **Blocks:** 850 to 899.
**Keys:** J journal, N take your quarter back while you hold it out, E skips a scene. All can be changed in the settings.
**Messages:** `shared/ids.js`, those of one part in `shared/defs/<part>.js`. **Tables:** `hunt_traces`, `hunt_quarters`, `hunt_given`, `hunt_finale`; small progress is kept as notes, see `engine.note`.
**Help pages:** `hunt:journal`, `hunt:gift`, `hunt:board`, `hunt:traces`, `hunt:plaque`, `hunt:nerve`, `hunt:craft`, `hunt:repair-shop`.

## Tests

`node tools/test.mjs hunt` and `node tools/check.mjs hunt`. They also make sure that no file a browser can load and no message holds an answer. The solutions for tests lie in `server/memory/answers.js`, `server/craft/answer.js` and `server/nerve/route.js`.
