# ops

Running a Quarterlight server, for somebody who has never seen a terminal: the way in for friends, copies of everything, the tape of every world, the control room, and the pages of the handbook about all that.
Design, owners and shapes: `docs/squads/L20.md`. For players and hosts: `README.md` and `docs/GUIDE.md` of the project.

## What is where

| Part | Server | Browser |
| --- | --- | --- |
| The way in: closed or open doors, address, code to scan | `server/doors.js` | `client/doors.js` |
| Copies of the whole database, and going back to one | `server/vault.js`, `copies.js`, `vault-worker.js` | `client/vault.js` |
| The tape: every world remembers, and runs back | `server/tape.js`, `still.js` | `client/rewind.js` |
| The control room: how the place is doing, in plain words | `server/pulse.js` | `client/console.js`, `console-pages.js` |
| The announcement before the lights go off | `server/closing.js` | `client/closing.js` |
| What the host says to everybody, as a sign with a name | `server/pulse.js` | `client/said.js` |
| Handbook pages, and finding the right one | | `shared/help.js`, `client/handbook.js` |

A part that breaks is reported and left out, the others go on. The same is true for a tab that another squad puts into the control room.

## Service `ops`

In the browser, `app.tryUse('ops')`:

| | |
| --- | --- |
| `tab({ id, title, icon, order, mount(el) })` | a page in the control room. `mount` returns what cleans up. Only admins see it. Returns an Off |
| `stat(name, fn)` | a number of this browser on the page Now. Returns an Off |
| `help(topic)` | opens the handbook: at a page (`'ops:rewind'`, or only `'rewind'`), or at the best page about a few words |
| `rewind(worldId)` | opens the tape of a world |
| `shut()` | true while this device is cut off because the doors were closed. The sign of `net` for a lost line asks |

On the server, `k.tryUse('ops')`: `stat(name, fn)`, a number or a short text. `fn` may be async. It is asked every two seconds while an admin looks, and once a minute if it takes longer than 8 ms.

## Messages and events

All messages, what they answer, and who may send them: `shared/ids.js`. Three are told to everybody without being asked: `ops.closing` (the lights go off at this time; `over: true`: and stay off until somebody opens again), `ops.said` (what the host has just said; the sign waits for the end of a race, a round or a fight, and the words also stand in the chat; whoever was cut off when it came gets it again within five minutes, once) and `ops.rewinding` (the tape of this world runs).

A copy does not know anybody who came after it was made. When the line breaks after an announcement with `back: true`, `client/closing.js` asks `/api/boot` until the server answers; whoever is not known any more reads what happened and gets a button to the title.

While worlds cannot be saved (full disk, another program holds the file) a restart, closing for tonight and a change of the doors are refused, also at the end of the countdown, and the page Now says what to do.
The kernel tells the people in the worlds and the admins by itself, see `SaveWatch` in `server/kernel/room-save.js`.

A moment goes on the tape after five minutes of building, when the last person leaves, and before the first stroke of somebody who had no part in it ("Before Tom began to build").
New is whoever has not built there for ten minutes, or not since the tape last ran back; the owner only when somebody else's work is in the running moment.
Four newcomers within five minutes get a moment each. While more keep coming, whoever begins within a minute after the last of these shares it, so ten people who build together do not fill the tape.
`server/still.js` holds a world still for that: what is saved through a line of its own, and what waits to be saved (`room.keeper`) copied before the stroke.
A rewind and a copy made by hand answer when what they speak of is on the disk. For a rewind the worker thread also makes Windows write it out (`sync`), so a power cut takes nothing of it.
A page whose connection breaks before the answer asks `ops.tape` when it is back: `run` says how the last run of this world went. After a restart of the server there is none, and the page says that the tape may have stopped halfway.
Going back to a copy never gives a lock back: `carryLocks` in `server/copies.js` takes passwords, recovery codes and signed-in browsers of everybody with an account over from the database that is being left. Guests keep the browser the copy knows.
It cannot when that database is damaged, when it is gone, or when somebody lays a copy into the data folder by hand. Then the passwords of that time count again, and the answer and the log of the Front desk say so. After a copy laid in by hand it leaves the locks of a newer copy alone, because those are the newer ones. An account deleted since the copy is back in any case.
Whoever is newer than the copy is not known any more and has done nothing wrong. `ops/past.json` keeps to which moment everything went back and when. For 30 days the sign-in form says it, and a page that was open says it instead of "your session is over" (`client/closing.js`), also when nobody had announced it.
Copies known to be damaged are counted apart when old ones are deleted, so they never push out a good one.

On the server bus: `ops:rewound { world, userId, moment }` and `ops:copied { file, bytes, kind }`.

One address: `GET /api/ops/tape/<world>/<moment>`, a world from above as it was. Only for whoever may manage that world.

Keys: none. Everything is in the menu: *Control room*, *Bring friends*, *Rewind this world*.

## The launcher

`START.bat` runs `tools/lib-start.mjs`, a process of its own, and that one runs the server. A server cannot restart itself or swap its own database, so it writes a wish and the launcher carries it out.
Both talk through small files in `<data>/ops/`, see `server/files.js`. Started without the launcher (`npm start`, tools, tests), the buttons that need it say so.

- The wish `close` ends like a closed window: everything is saved, nothing is started again, and the window closes by itself.
- A held file or a full disk is no fall. The launcher says once what to do, tries again every ten seconds, and offers no copy: nothing is wrong with the worlds.
- While the server runs, the window says once when worlds cannot be saved, with the reason and what helps, and once when they are saved again (`TELL_MS` in `tools/lib-launch.mjs`: a hiccup of a virus scanner is no news).
- A copy that somebody lays into the data folder by hand may have any name (Windows hides `.db`, so it easily becomes `quarterlight.db.db`). When there is no `quarterlight.db`, the launcher does not build a new city over it but asks: Y goes on with that copy (`takeIn` in `server/copies.js` puts it among the others under a proper name, then `swapIn`), N builds a new city, Enter changes nothing. The same when only the folder `backups` is left. `tools/doctor.mjs` names the copy as well.
- Whether one may write in the data folder is found by making a folder in it: Windows says yes when it is only asked.
- `launcher.json` has `want: true` when START-LAN.bat was used and nobody runs the place yet. The first account made on this computer is then asked in the game, with 30 seconds to say no.
- Nothing here opens the network unless a person has just said so, in the window or in the game.
- A copy has the password hashes in it. So it never leaves through the browser; the tab only says where the copies lie.

## What it costs

Nothing per frame: no part is called by the frame loop, and there are no draw calls. The control room asks only while it is open.
On the server, `ops.rewind.ms` is the longest thing: a rewind is cut into steps of at most 3 ms. The first stroke of somebody new costs up to 3 ms, once. Copies are made in a worker thread.

## Tests

```
node tools/test.mjs ops            this module
node tools/test.mjs launch         the launcher, also the real program with a server that is killed three times
node tools/test.mjs tools journeys what we test with
node tools/check.mjs ops
```

No test ever listens on the network. Where a test needs open doors, it changes what the kernel says about itself, or gives the launcher a server that only pretends.
