# The guide

Three parts: [playing](#playing), [making things](#making-things), and [looking after a server](#looking-after-a-server). The handbook in the game (**F1**) goes further into everything, and always shows
the keys you really have.

## Playing

### The first ten minutes

You arrive on a terrace over Overglass, in the last quarter of dusk. A line at the top says what you could do next, and a lamp in the world stands where it can be done: walk, use something, choose who
you are, step through a door, make a world, place a block, light your marquee. The order is up to you. If you would rather look around on your own, send the guide away: menu, *First steps*.

A guest has a name and nothing else. With a password (menu, *You and your account*, *Sign-in*) the name stays yours, also on another computer. Write down the recovery code: here there is no mail that could bring
a lost password back.

### Where to go

The fingerpost on the terrace leads down to every part of the city, and a mark hangs over the door until you are there. The atlas (**M**) knows all worlds: type what you feel like, *race* or *quiet*.

| Place | |
| --- | --- |
| The Tuppenny | eight arcade games. Playing is free |
| The Chutes | cart races. When people are missing, drivers of the house get in, each about as quick as you. Hold the drift in a bend and let go when the sparks are white |
| The Breakers | go down into the Pit and break machines, alone or together, or meet somebody in the Ring |
| The Float | a club where gravity lets go. There is nearly always somebody dancing |
| The Repair Shop | Ida's workshop. One lamp is still on. Whoever wants to know why picks up the telephone that rings where one arrives |
| The Proving Stairs | jump, climb and swing through four courses, against the clock |

Three things happen without being asked for:

- **A present a day.** There is a parcel in your bag. It is not for you: go up to somebody and choose *Give your present*. Neither of you knows what is in it.
- **Hoods.** Amalgamated Amusements puts grey hoods over lit doors, sooner or later over yours. Go up to the meter beside the door and press while the needle is in the light: every hit loosens a bolt, and
  without its bolts the meter falls. It is quicker with others.
- **One evening for everybody.** After eight freed doors the bell in the Amalgam office begins it: all lamps of the city go out, and whoever is there brings them back. It can be won alone, too. Whoever
  looks after the server can begin it in the control room.

### Keys

| Key | |
| --- | --- |
| W A S D, mouse | walk, look. The page Keys lists four more keys that turn the view without a mouse |
| Space | jump; held in the air: glide |
| Shift, Ctrl | sprint, crouch and slide. While you build, Ctrl belongs to the tools |
| E | use what you look at. A sign tells you what that would be |
| V | change the view |
| F | fly, where a world allows it |
| B | build |
| N | wires and machines, where you may build |
| M | the atlas: all worlds |
| L | settings of the world you are in |
| K, I | wardrobe, bag |
| G | emotes |
| O | people, friends, letters |
| Enter | talk |
| Tab | hold: who is here |
| P | take pictures |
| Esc | menu, or one step back |
| F1, F3, F8 | help, performance, hide the interface |

Every key can be another one: *Settings*, *Keys*. A gamepad works, and so does a telephone, both tried so far only in a browser that behaves like one: the left thumb walks, the right one looks, and the rest is on the glass.

### People

Go up to somebody and use them: the menu of a person has everything, from a handshake to a trade. A friend in another world is one press away: open *People*, and go to them. In a party you travel together.

Somebody spoils your evening? The same menu mutes, blocks and reports.

### Lost?

The menu has a button *Go home*; in the city it is called *Back to the terrace*. It always works. Falling does no harm, and continuing is free.

## Making things

### A world

Use the cabinet MAKE A WORLD on the terrace, or *Make a world* in the menu. Choose a land, a light and a name. A few seconds later you stand in it.

It is private at first. In its settings (**L**) you decide who sees it, who builds in it, and what a body weighs there. Drop a coin into the dark marquee, and its name goes up over the city for everybody.

### Building

**B** starts. The left mouse button places, the right one takes away. Hold it to draw a wall, a floor or a whole hollow house at once. The bar at the bottom has nine places, and behind it stands a shelf with
everything else. The line above the bar always says what the keys do right now.

Brush, selection, symmetry, blueprints and earthworks are tools of the same bar. Ctrl+Z takes back your own steps, never the work of a friend.

### A game

**N** opens the wires. Put down one of the ready games, a sprint for example, and change it until it is yours. Or connect things yourself: click a button, click a door, done.

### When something went wrong

Menu, *Rewind this world*. The tape recorded by itself while you built. A red mark on it is the moment before somebody new began to build, and it says who. Slide back, look at the world from above, and run it back. How it was a moment before goes on the tape too, so you can always come forward again.

## Looking after a server

### Starting and stopping

`START.bat` starts everything, and a second double-click only opens the browser again. The black window is the launcher. Leave it open. If the server crashes, the launcher starts it again within seconds.

Close the window to stop, or press Ctrl+C in it. Everything is saved first.

For anything more, open a terminal: open the folder of Quarterlight, click into the line at the top that says where you are, type `cmd` and press Enter. In the black window that comes, you can type:

| | |
| --- | --- |
| `.\START.bat --port 2626` | another port |
| `.\START.bat --data D:\worlds` | keep the worlds somewhere else. A folder with a space in its name needs quotation marks |
| `.\START.bat --no-open` | without opening the browser |
| `.\START.bat --help` | the list of these |
| `node tools/doctor.mjs` | looks whether everything is well, changes nothing |
| `node tools/password.mjs` | gives somebody who has forgotten their password a new one |

### Who runs it

The first account made on the computer Quarterlight runs on is the admin. So make yours there. An account made from another device runs nothing. `START-LAN.bat` keeps the doors closed until there is an admin, then says so in the game and opens them.

### A forgotten password

The recovery code opens the door in place of the password. Is that gone too, then a new password is made on the computer Quarterlight runs on, for you or for a friend:

1. Close the window of Quarterlight.
2. Open a terminal, as described [above](#starting-and-stopping), and type `node tools/password.mjs`. If your worlds are somewhere else, add `--data` and that folder, as you do for `START.bat`.
3. Type the name, then Y. The new password appears once. Write it down.

Worlds, coins and friends stay. Every browser of that name is signed out, its owner reads at the next visit that there is a new password, and the log of the Front desk keeps a line.

Whoever sits at this computer can do that for every name. They could also read and change the file with the worlds, with or without this tool. So the real lock of the place is the one on the computer itself.

### The control room

In the menu of an admin.

- **Now** says in one sentence how the place is doing. Below it stand the people, the worlds that are open, and the last five minutes of the machine. Here you speak to everybody, restart the server, or close it for tonight. Everybody is warned first.
- **Front desk** has the reports, and the people who had to be sent away.
- **Copies** has everything as it was an hour, a day or a week ago. Make one before something big.
- **Townsfolk**: whether a language model on this computer may improvise small talk. Off unless you switch it on.
- **Network** opens and closes the doors.
- **Trouble** says what broke, with the last lines of the log.

### Going back

| What happened | What to do |
| --- | --- |
| One world is spoilt | *Rewind this world*. Nobody else notices |
| Many things are wrong at once | *Control room*, *Copies*, *Go back to it*. Everything goes back for everybody, and how it was is kept |
| It does not even start any more | The window offers the newest good copy. Type R and press Enter |
| The computer is gone | Make a folder `data` in a fresh Quarterlight, lay a copy into it, start. The window sees the copy and asks: type Y and press Enter |

### A new version

Your worlds are in the folder `data`. That folder moves, everything else is new.

1. In the control room, under *Copies*, make a copy. The page says in which folder it lies: put it on another disk.
2. Close the window of Quarterlight.
3. Fetch the new version as you fetched the first one ([how](../README.md#get-it)) and unpack it into a new folder, not over the old one.
4. Move the folder `data` out of the old folder into the new one. If you start with `--data`, your worlds are not in there: leave them where they are.
5. Double-click `START.bat` in the new folder. It may ask to fetch the parts it is built from: type Y.

Your worlds are there? Then delete the old folder. Something is wrong? Close the window. Make an empty folder `data` in the old folder, lay the copy from step 1 into it and start there. The window asks whether to go on with that copy: type Y.

### Moving to another computer

Close Quarterlight, copy the whole folder, start it there. The worlds are in `data`.

### What others can see

On your own computer: nobody. With open doors: whoever is in the same network can come in with a name. They see the public worlds, never your files. Passwords are not kept as you typed them, only in a form that nobody can read.
Between the computers everything travels unencrypted: somebody in the same network who knows how could read along. That is one more reason to leave the doors closed in a cafe.

Quarterlight is not made for the internet. Through a tunnel or a proxy on this computer a stranger can look like somebody who sits here: as long as nobody has an account, the first one made that way runs the place. Some tunnels turn the browsers of your friends away, others let in everybody who has the address.

Quarterlight sends nothing to the internet. The one exception is the launcher, and only after you have typed Y: it can fetch Node.js and the parts Quarterlight is built from.
