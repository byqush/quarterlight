# The guide

Three parts: [playing](#playing), [making things](#making-things), and [looking after a server](#looking-after-a-server). The handbook in the game (**F1**) goes further into everything, and always shows
the keys you really have.

## Playing

### The first ten minutes

You arrive on a terrace over Overglass, in the last quarter of dusk. A line at the top says what you could do next, and a lamp in the world stands where it can be done: walk, use something, choose who
you are, step through a door, make a world, place a block, light your marquee. The order is up to you. If you would rather look around on your own, send the guide away: menu, *First steps*.

A guest has a name and nothing else. With a password (menu, *You and your account*) the name stays yours, also on another computer. Write down the recovery code: here there is no mail that could bring
a lost password back.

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

Every key can be another one: *Settings*, *Keys*. A gamepad works, and so does a telephone: the left thumb walks, the right one looks, and the rest is on the glass.

### People

Go up to somebody and use them: the menu of a person has everything, from a handshake to a trade. A friend in another world is one press away: open *People*, and go to them. In a party you travel together.

Somebody spoils your evening? The same menu mutes, blocks and reports.

### Lost?

The menu has a button *Go home*. It always works. Falling does no harm, and continuing is free.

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

Menu, *Rewind this world*. The tape recorded by itself while you built. Slide back, look at the world from above, and run it back. How it was a moment before goes on the tape too, so you can always come forward again.

## Looking after a server

### Starting and stopping

`START.bat` starts everything, and a second double-click only opens the browser again. The black window is the launcher. Leave it open. If the server crashes, the launcher starts it again within seconds.

Close the window to stop, or press Ctrl+C in it. Everything is saved first.

| | |
| --- | --- |
| `START.bat --port 2626` | another port |
| `START.bat --data D:\worlds` | keep the worlds somewhere else |
| `START.bat --no-open` | without opening the browser |
| `node tools/doctor.mjs` | looks whether everything is well, changes nothing |

### Who runs it

The first account made on the computer Quarterlight runs on is the admin. So make yours there. An account made from another device runs nothing. `START-LAN.bat` keeps the doors closed until there is an admin, then says so in the game and opens them.

### The control room

In the menu of an admin.

- **Now** says in one sentence how the place is doing. Below it stand the people, the worlds that are open, and the last five minutes of the machine. Here you speak to everybody, and restart the server. Everybody is warned first.
- **Front desk** has the reports, and the people who had to be sent away.
- **Copies** has everything as it was an hour, a day or a week ago. Make one before something big.
- **Network** opens and closes the doors.
- **Trouble** says what broke, with the last lines of the log.

### Going back

| What happened | What to do |
| --- | --- |
| One world is spoilt | *Rewind this world*. Nobody else notices |
| Many things are wrong at once | *Control room*, *Copies*, *Go back to it*. Everything goes back for everybody, and how it was is kept |
| It does not even start any more | The window offers the newest good copy. Type R and press Enter |
| The computer is gone | Put a copy into a fresh Quarterlight: name it `quarterlight.db`, lay it into the folder `data`, start |

### Moving to another computer

Close Quarterlight, copy the whole folder, start it there. The worlds are in `data`.

### What others can see

On your own computer: nobody. With open doors: whoever is in the same network can come in with a name. They see the public worlds, never your files. Passwords are not kept as you typed them, only in a form that nobody can read.
Between the computers everything travels unencrypted: somebody in the same network who knows how could read along. That is one more reason to leave the doors closed in a cafe.

Quarterlight sends nothing to the internet. The one exception is the launcher, and only after you have typed Y: it can fetch Node.js and the parts Quarterlight is built from.
