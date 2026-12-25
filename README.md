# Quarterlight

> **You've got next.** What would you build?

A universe of worlds, made by whoever walks up to it. It runs on your computer and in your browser: you arrive in the city of Overglass, become somebody, make a world, and build in it
together with friends, block by block. There is no account with any company, nothing to pay, and nothing leaves your network.

![The first evening: the title, the mirror, the city, a world of one's own, its first block, and the coin that lights it](docs/pictures/first-evening.jpg)

![Things to do: a race in The Chutes, the Pit in The Breakers, a machine in The Tuppenny, the wardrobe](docs/pictures/places.jpg)

## Play

1. Double-click **`START.bat`**. A window says what it is doing, and the browser opens.
2. Press start, give yourself a name, and go.

Leave the window open while you play. To stop, close it: every world is saved. Is somebody still playing? *Close for tonight* in the control room warns them first.

The window tells you if something is missing, and asks before it installs or fetches anything. The first start takes a little longer, because the city has to be built.

**The first account made on this computer runs this place.** Give your name a password (menu, *You and your account*), and you find the *Control room* in the menu.

## Friends

Everybody in the same network can play, with a computer or a telephone. Open the menu and choose **Bring friends**: the first time it asks you to give your name a password, because then you
look after this place. Or start with **`START-LAN.bat`** instead of `START.bat`.
You get an address and a code to scan. A name is enough to join.

Do that at home, not on public Wi-Fi: whoever is in the network can come in. Windows may ask whether Node.js may be reached. Allow it for private networks. The next `START.bat` begins with closed doors.

## Your worlds are safe

- Everything is in the folder `data`. Take that folder along and you take everything along.
- While you play, Quarterlight copies it once an hour into `data/backups`. In the control room, under *Copies*, you make one yourself or go back to one.
- Every world has a tape as well: menu, *Rewind this world*. Slide back, look, and run it back.
- A new version of Quarterlight goes into a new folder, and `data` moves there: [five steps](docs/GUIDE.md#a-new-version).

A copy beside the original does not help when the computer breaks. Put one on another disk now and then, and show it to nobody: the locked passwords are inside.

## Something is wrong

Double-click `START.bat` again and read what the window says. For more, open this folder, click into the line at the top that says where you are, type `cmd` and press Enter. In the black window type:

```
node tools/doctor.mjs
```

It looks at everything, changes nothing, and names one thing to do.

| | |
| --- | --- |
| The picture stutters | Menu, *Settings*, and there the graphics. **F3** shows how fast your computer draws |
| A friend cannot get in | Both devices in the same network? Has Windows allowed Node.js for *private* networks? Is your home network marked as private? |
| You have forgotten your password | The recovery code works in its place. Without one: close Quarterlight, and type `node tools/password.mjs` in the same black window. It gives you a new one |
| Another program has the port | The window offers another one. Or choose one: `.\START.bat --port 2626` |
| The server crashed | It starts again by itself. After three crashes in five minutes it stops and offers the newest good copy |
| It cannot save | The game and the window say why: the disk is full, or another program holds the file with the worlds. Put that right, and leave the server running until it says that it saves again |

You need Windows 10 or 11, [Node.js](https://nodejs.org) 22.16 or newer, and a current Edge, Chrome or Firefox. The graphics of an ordinary laptop are enough. The page takes two to three gigabytes of memory: with 8 GB, close what you do not need.

**[The guide](docs/GUIDE.md)** explains playing, building and looking after a server. In the game, **F1** has all keys and a handbook.

## For people who build Quarterlight itself

Plain JavaScript on Node, three.js in the browser, one SQLite file. There is no build step: change a file and start again.

```
npm start                        the server alone, on port 2525
npm test                         all tests
npm run check                    loads every module on both sides and looks for mistakes
npm run bench                    frame times, server load, traffic, saving
node tools/drive.mjs             play from the command line, step by step
node tools/journeys.mjs          six journeys, played like people play
node tools/report.mjs            one page with everything that was measured
```

| Folder | |
| --- | --- |
| `server`, `client`, `shared` | the kernel: rooms, blocks, bodies, saving, drawing |
| `modules` | everything else, one folder each with its own `README.md` |
| `tools`, `tests` | how we find out whether it works |
| `docs` | [the idea](docs/BIBLE.md), [the rules](docs/CONTRACT.md), [who does what](docs/SQUADS.md), [the organisation of agents that made it](docs/organisation/README.md), [how it is measured](docs/BENCHMARKS.md), [the order of work](docs/DIRECTOR.md), [what others made that we use](docs/CREDITS.md). [The story](docs/STORY.md) gives the Hunt away: read it last |
| `types/kernel.d.ts` | what a module can use |

A new part is a new folder in `modules`. Read `docs/CONTRACT.md` first, then look at `modules/core`.
