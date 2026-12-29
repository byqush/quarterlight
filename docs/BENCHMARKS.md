# How Quarterlight measures itself

The yardstick was written before the product, so the results cannot shape it. Results are added below by date, bad ones included.
In the files of `tests/results` the runs up to 25 December 2026 name only their day: all of them say 12:00.

## A. Machine numbers

Target laptop: Ryzen 9 7940HS, Radeon 780M (integrated graphics), 1600x900. `node tools/bench.mjs`.

| Measure | Target |
| --- | --- |
| Frame time in Overglass, quality 2, median / 95th percentile | under 16.7 / 22 ms |
| Frame time in Overglass, quality 3 | under 25 ms |
| Draw calls / triangles in view, quality 2 | under 450 / 900,000 |
| Double-click to title screen, installed | under 6 s |
| Press start to standing in Overglass | under 6 s |
| New world from a template to standing in it | under 6 s |
| One block placed: visible to me / to a friend | under 50 / 150 ms |
| Server tick with 40 bots in one room, 95th percentile | under 8 ms |
| Traffic to one client in that room | under 60 kB/s |
| Memory of the page after ten world changes | under 1.3 times the first |
| Blocks lost when the server is stopped normally / killed | 0 / at most the last 2 s |

## B. Journeys

Scripted, in a real browser, from an empty database. Each one passes or fails and is timed.

1. **Newcomer**: title, name, arrival, first steps, first world, first block, marquee ignited.
2. **Two friends**: meet, become friends, travel together, build in one world, undo without destroying each other's work, talk.
3. **Game maker**: wire a button to a door, set up a timed course, a friend plays it and lands on the board.
4. **Player**: win a race, survive waves, beat an arcade score, spend the coins, wear the purchase.
5. **Seeker**: find a trace of Ida, open the journal, solve all three trials, be given the fourth quarter, start the last cabinet.
6. **Trouble**: connection cut in the middle of things, server restarted, bad password, full world, thrown out, banned.

## C. Judges

The judges are AI agents, not people, and each plays a part. None of them built the thing. They play it and look at it. Same questions every round, 0 to 10, with the reasons written down. 5 is "an ordinary web demo", 8 is "I would send this to a friend", 10 is "best I have seen in a browser".

| Question |
| --- |
| First impression: title and arrival |
| Beauty of the city and the worlds |
| Joy of moving |
| Joy of building |
| Things to do: race, fight, arcade, club, hunt |
| Company: does it feel shared and alive |
| Clarity: could a newcomer manage without help |
| Interface: legible, consistent, handsome |
| Originality: a universe of its own, with the spirit of the great stories about virtual worlds and nothing copied from them |
| Trust: safe, robust, honest |

## D. Decisions we tested

| Decision | How it was tested | Result |
| --- | --- | --- |
| Name and concept | 20 leads proposed; 14 of them independently proposed "Lanternfall", which the originality judge read as a warning. The director proposed Quarterlight; three judges compared five finalists blind and in different order | Quarterlight 8.8, 8.5 and 9.0; next best 5.2, 6.5 and 7.0 |
| No build step, no native packages | Windows blocks freshly compiled programs on some computers (Smart App Control) | plain ES modules, `node:sqlite`, nothing to compile |
| Testing 3D pages in a hidden browser | 20,000 lit cubes at 1600x900 on the real graphics chip and on the software renderer | 59 frames per second against 4: all tests use the real chip |

## Results

(newest first)

### 2026-12-25, the finished state after the last look, measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 8.5 | 10.8 | 3.6 | 5.3 | 242 | 582,000 |
| quality 2, ahead | 8.5 | 10.6 | 3.6 | 5.5 | 246 | 646,000 |
| quality 2, left | 11.0 | 12.3 | 3.0 | 6.8 | 178 | 437,000 |
| quality 2, behind | 9.0 | 10.6 | 2.7 | 5.3 | 111 | 268,000 |
| quality 2, right | 10.0 | 11.8 | 2.6 | 6.3 | 141 | 387,000 |
| quality 2, above | 7.4 | 9.0 | 3.1 | 4.7 | 219 | 593,000 |
| quality 3, ahead | 8.6 | 10.3 | 3.8 | 5.6 | 247 | 650,000 |

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 1.05 ms | 8 ms |
| Traffic to one client | 14.8 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 1.7 / 3.7 / 2.5 s | 6 s each |
| Block placed: to me / to a friend, median | 16.1 / 13.1 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.04 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 60 / 5 of 60, the oldest 0.4 s old | 0 / the last 2 s |
| Journeys complete | 6 of 6, 43 steps | 6 |
| Tests | 2,557 of 2,557 in 269 files, 596 s | all |

### 2026-12-25, after the last repairs, measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 8.8 | 10.0 | 3.3 | 5.7 | 242 | 581,000 |
| quality 2, ahead | 8.5 | 10.7 | 3.4 | 6.0 | 246 | 646,000 |
| quality 2, left | 11.3 | 12.1 | 3.1 | 6.9 | 179 | 439,000 |
| quality 2, behind | 9.1 | 10.1 | 2.7 | 5.2 | 112 | 285,000 |
| quality 2, right | 10.8 | 12.0 | 2.9 | 6.9 | 143 | 388,000 |
| quality 2, above | 7.7 | 8.8 | 3.3 | 5.2 | 218 | 605,000 |
| quality 3, ahead | 8.8 | 9.6 | 3.7 | 5.8 | 371 | 1,051,000 |

The garden behind the arrival pad, the people with real clothes and the round rim of the Glass cost half a millisecond to one and a half, depending on where one looks. The budget is 16.6. The last row was measured in a picture in which the shadows of
the whole city were drawn anew, which happens now and then and is why it has more calls than usual.

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 0.76 ms | 8 ms |
| Traffic to one client | 14.9 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 1.7 / 3.9 / 2.5 s | 6 s each |
| Block placed: to me / to a friend, median | 17.3 / 15.2 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.03 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 60 / 5 of 60, the oldest 0.4 s old | 0 / the last 2 s |

One squad had seen single steps of the server of 29 to 139 ms in The Breakers while eight others were at work on the same machine. Alone, with all modules and two people fighting in the Pit for two and a half minutes, no step took more than 4.2 ms.

### 2026-12-25, after "Alone is not empty" (21 modules), measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 8.2 | 9.7 | 3.1 | 5.1 | 237 | 539,000 |
| quality 2, ahead | 8.0 | 9.6 | 3.1 | 5.0 | 241 | 595,000 |
| quality 2, left | 10.4 | 12.0 | 2.8 | 6.6 | 170 | 379,000 |
| quality 2, behind | 8.4 | 10.0 | 2.4 | 5.0 | 92 | 219,000 |
| quality 2, right | 9.5 | 11.3 | 2.6 | 6.1 | 130 | 330,000 |
| quality 2, above | 7.8 | 9.2 | 3.2 | 5.0 | 209 | 596,000 |
| quality 3, ahead | 8.4 | 10.0 | 3.4 | 5.3 | 240 | 595,000 |

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 0.96 ms | 8 ms |
| Traffic to one client | 15.1 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 1.6 / 3.5 / 2.5 s | 6 s each |
| Block placed: to me / to a friend, median | 15.1 / 10.3 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.02 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 59 / 5 of 60, the oldest 0.4 s old | 0 / the last 2 s |

The city holds people in the streets, a telephone, shops one can look into and an evening of its own since the last measurement, and costs the same. New in this table's shadow: what happens in the first second behind a door, which no average shows.
Time by which pictures of more than 24 ms were too long, in the first three seconds after the curtain, before and after the cure:

| | before | now |
| --- | --- | --- |
| Title to the city, a browser that was never here | 534 ms | about 300 ms |
| The same browser on its third visit | not measured | 0 |
| City to The Tuppenny | one picture of 250 ms | 0 |
| Back to the city | one picture of 134 ms | 0 |

Memory, measured for the first time. What the page lays on the graphics card, at 1600x900 and quality 2: 149 MB at the title, 373 MB in the city, 277 MB in The Tuppenny, 454 MB in The Chutes. The largest pieces are the pictures of the blocks (88 MB) and the light of the
world (90 MB in the city, 160 MB in the largest worlds). On a computer whose graphics chip has no memory of its own, the browser needs two to three gigabytes for one page in all, most of it in its process for graphics. Ten pages at once fill a machine with 32 GB.

**Firefox** (162, on the same laptop, 1280x720) draws what Edge draws, and a world, a race and the city run at 16.7 ms per picture. Only its start was slow: it cannot say whether a program is built, builds one after
the other while the page stands still, and got the first answer of the server behind nine hundred files. Eight starts by turns, with four other pages drawing on the same machine:

| | before | now |
| --- | --- | --- |
| The title stands after | 4.0, 4.1, 4.3 and 7.7 s | 1.2, 1.4, 1.4 and 2.4 s |
| PLAY to the city | 3.7 to 4.3 s, once 14 s | 3.2 to 4.4 s |

While the title stands there, and for some seconds in the city, Firefox still stops now and then for half a second, once for each larger program. That is its driver, and nothing in the page can change it.
Safari was not there to be tried.

The six journeys: Newcomer, Friends, Maker, Player, Seeker (the whole Hunt in 491 s) and Trouble run from beginning to end.

### 2026-12-25, judges, round 3: five strangers, after the last repairs

Five agents who had seen none of it, on a frozen copy from the afternoon of 25 December (commit 85362fa): somebody who only builds, three friends together, a newcomer with a keyboard, somebody with a phone and then a gamepad, somebody who only plays.
68 minutes, 1,046 steps. 48 findings, sorted by the director this time and not by an editor.

| Question | Round 0 | Round 1 | Round 2 | Round 3 | Judges | Why |
| --- | --- | --- | --- | --- | --- | --- |
| First impression | 8.75 | 9.1 | 8.9 | 9.2 | 1 | Title, name, mirror and the city lighting up take fifteen seconds. After the telephone the first minute goes slack. |
| Beauty of the city and the worlds | 8.5 | 8.9 | 8.4 | 9 | 1 | The terrace, and a street of one's own at midnight. The rain at night is too bright. |
| Trust | 6.7 | 8.5 | 8.5 | 9 | 1 | A lost line, a restart and F5 in the middle of a game cost nobody anything, each explained in one true sentence. One button looked ready and ignored the press. |
| Joy of building | 7.7 | 8.6 | 8.0 | 9 | 2 | Hold, draw, higher, hollow, let go: the same idea works with mouse, thumbs, gamepad and keys. |
| Company | 7.5 | 8.1 | 7.7 | 8.5 | 2 | A party takes one key on each side, and every door takes everybody along. Who plays in another world was not named. |
| Things to do | | 8.5 | 8.3 | 8.5 | 3 | Race, club and the great evening are praised most. In one ready game a stubborn player could stop everything, and the Pit paid two coins a minute. |
| Joy of moving | | 8.5 | 8.3 | 8.5 | 2 | Gliding and drifting. The camera is restless with one's back to a wall. |
| Interface | 7.9 | 8.3 | 8.0 | 8.3 | 3 | One strong hand throughout. An upright phone broke the word Resume, and one arrival gave three messages. |
| Clarity | 6.7 | 7.5 | 7.7 | 8.0 | 5 | One step at a time, help when it is needed. It loses points where one key has two meanings, and where two guides speak at once. |

Originality was not asked again. Honestly: with one to five judges for a question, a step of 0.3 may be chance. What speaks for a real step is that all nine went up at once, and that nobody gave less than 8. Nothing kept anybody from going on.
All findings but one were cured or answered afterwards, and nobody has scored that: see `docs/DIRECTOR.md`.
Not played by anybody, in any round: a real phone, a real gamepad, voice by ear, open doors with a second computer, a week of running.

### 2026-12-25, judges, round 2: ten others play it again

The same ten characters, played by agents who had seen none of it, on a frozen copy from the morning of 25 December (commit c27e17a), before the last repairs. 2.7 hours, 2,300 steps with real keys, mouse, touch and gamepad. 145 findings; an editor
played the doubtful ones again, refused 20 and cut the rest into 14 packages.

| Question | Round 0 | Round 1 | Round 2 | Lowest | Judges | Why |
| --- | --- | --- | --- | --- | --- | --- |
| First impression | 8.75 | 9.1 | 8.9 | 8.8 | 3 | Cabinet, mirror and the city lighting up are praised by all three. The minute after it is weaker: several signs compete, and the first door leads to a quiet bus. |
| Originality | 9 | 9.4 | 8.9 | 8.8 | 3 | Nobody recognised anything borrowed. Missing: something of one's own that people recognise in the street, and quiet worlds that show their idea at first sight. |
| Trust | 6.7 | 8.5 | 8.5 | 8 | 3 | Power cuts, moved folders and lost connections cost nobody anything. Held down by a host's button that always failed with an untrue reason, and "restarting" where the place had been closed. |
| Beauty of the city and the worlds | 8.5 | 8.9 | 8.4 | 8.2 | 3 | The square, the light and the night are splendid. Simple passers-by at arm's length, bare forecourts and several first views fall behind. |
| Things to do | | 8.5 | 8.3 | 8 | 5 | Five real things, all playable alone. The great evening could not be started by a host, and a held pedal still won a medal in the race. |
| Joy of moving | | 8.5 | 8.3 | 7.5 | 2 | Gliding and carts are a pleasure. Walls cost a cart too little, and people stand between camera and figure. |
| Interface | 7.9 | 8.3 | 8.0 | 7.5 | 5 | One strong hand throughout. An upright phone could not send a chat line, messages covered each other, the race card contradicted itself. |
| Joy of building | 7.7 | 8.6 | 8.0 | 7 | 3 | Big forms are very fast and work on every device. The first block floats on half-height ground, copies cannot be set into a wall, plants steal the aim. |
| Clarity | 6.7 | 7.5 | 7.7 | 7 | 8 | First steps, prompts and honest sentences carry people far. Points go where a pointer is wrong: typing in the atlas, the mark of a favour, the journal, windows that open by themselves. |
| Company | 7.5 | 8.1 | 7.7 | 7 | 3 | Parties, presents and playing together work. Friends arrive inside each other, a late friend reads "Just you here", and nobody is told that a real person has come. |

What this says, honestly: the platform is about where it was, not better. Two or three judges per question who had never seen it before differ by half a point among themselves, and these ten had more to play and looked closer, so a difference of 0.2 to 0.5
says little in either direction. Only clarity, the weakest question of round 1, went up. What had been asked for in round 1 was built (drivers of the house, dancers, people in the streets, one evening everybody wins together) and was liked, and the next
weakness came into view behind it: too many things speak at once, and several say something that is not true. Two complaints came from four judges each: the button of the evening, and the key that opens the last bolt and then throws one through the door.
Every finding that was not refused went into the last repairs, which nobody has scored: see `docs/DIRECTOR.md`.
Not played by anybody: a real phone, a real gamepad, voice by ear, open doors with a second computer, a week of running.

### 2026-12-24, judges, round 1: the whole platform played by ten

Ten agents, each in a part of its own: somebody who has long wished for such a place, two newcomers in one, a player, a seeker, three friends, a builder, an art director, somebody on a phone, a gamepad and a keyboard alone, one who breaks things, and a host. None of them had built anything.
They played a frozen copy for two hours with real keys, mouse, touch and gamepad, 2,200 steps. An editor played the doubtful complaints again, refused 15 and cut the rest into 14 packages: 100 findings, 21 must, 54 should, 25 could.

| Question | Round 0 | Now | Lowest | Judges | Why |
| --- | --- | --- | --- | --- | --- |
| Originality | 9 | 9.4 | 9.2 | 3 | Nobody recognised anything borrowed. Missing: a last word from Ida at the end, and a grey company that comes to the player early and visibly. |
| First impression | 8.75 | 9.1 | 9 | 3 | The strongest part. Held back by a big button cut off with huge text and by tiles that stay empty for a moment. |
| Beauty of the city and the worlds | 8.5 | 8.9 | 8.6 | 3 | Every place has its own idea and light. The second look finds bare shop rooms, empty foyers, coarse wall paintings and a fountain that looks like a fault. |
| Joy of building | 7.7 | 8.6 | 8 | 3 | The hand flows on a computer. Held back by a ghost block that clings to invisible boxes, a street lamp that swallows the wire, and a cramped bar on a phone held sideways. |
| Things to do | | 8.5 | 8.4 | 5 | Five complete and different things. In the race a held key wins silver and the loop can trap a cart for good. Race and club are empty when one is alone. |
| Joy of moving | | 8.5 | 8.5 | 2 | Gliding, the Drop and weightlessness are a delight. The carts lose weight because the wall steers for you. |
| Trust | 6.7 | 8.5 | 8.5 | 3 | Nothing built or bought was lost in any power cut. Held back by games that end without a word after a restart, and no way back for a host who forgot the password. |
| Interface | 7.9 | 8.3 | 8 | 5 | One handsome hand throughout. Loses points through keyboard keys named on a gamepad and hints on the crosshair of a phone. |
| Company | 7.5 | 8.1 | 8 | 3 | The party and building together are excellent. A friend who comes late says yes and still stands alone, and two people never feel like a crowd. |
| Clarity | 6.7 | 7.5 | 7 | 8 | Still the weakest. The first steps do not count what they ask for and point through walls, the atlas cannot answer "where is the race", several refusals and endings are silent. |

What they agreed on: with friends it is excellent, alone it is empty. No rivals at the start of a race, nobody on the dance floor, a city that never feels like thousands. Four of them would show it to somebody at once; the one with
the long wish named three things to call people over for (the name in the sky, Ida's room, the gate raised by two) and one thing to do next: make the race a real contest, with drivers of the house when friends are missing.
The worst single finding: whoever falls off in the loop of the Unwinding Mile is put back upside down, again and again, until they give up.
Not played by anybody: a real phone, a real gamepad, voice by ear, open doors with a second computer, a week of running.

### 2026-12-24, before the ten judges, measured by the director on a quiet machine

Since the last line 130 findings of the readers were cured, six hundred sentences changed, and the light of the windows follows the hour. Nothing became slower:

| Overglass, 1600x900 | median ms | 95th percentile | draw calls | triangles |
| --- | --- | --- | --- | --- |
| quality 1, ahead | 7.4 | 9.4 | 232 | 528,000 |
| quality 2, ahead | 8.3 | 11.3 | 347 | 941,000 (one of the pictures in which the whole shadow map is drawn anew) |
| quality 2, left / behind / right / above | 10.0 / 7.9 / 9.3 / 5.9 | 11.0 / 8.6 / 10.3 / 6.5 | 91 to 209 | 213,000 to 585,000 |
| quality 3, ahead | 7.4 | 8.2 | 238 | 593,000 |

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 0.77 ms | 8 ms |
| Traffic to one client | 15.4 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 1.5 / 3.7 / 2.3 s | 6 s each |
| Block placed: to me / to a friend, median | 14.6 / 4.1 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.03 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 60 / 4 of 59, the oldest 0.4 s old | 0 / the last 2 s |

### 2026-12-24, after "Start", measured by the director on a quiet machine

In turns with the copy of wave 3, four times each, median:

| | wave 3 | now |
| --- | --- | --- |
| Double-click to the title | 3.1 s | **1.4 s** |
| PRESS START to the open city, without the pauses for typing | 4.6 s | **3.4 s** |
| Files asked for on a second visit | 951 | 2 |

The clock of the old copy stopped when the code believed that somebody stands in the city; the new one stops when the curtain is open. So the second line is a little better than it looks.
What made the difference: the server names every file at once, the shaders are built side by side while the title stands, and the title no longer waits for the modules.
The first report claimed a gain into the city that nobody could have seen: only the clock had moved. The agent who filmed both versions found that out and cured it. Since then: a number about something visible counts when somebody has looked at it.

The view over the city (quality 2, ahead) takes 6.9 ms, 11.2 at the 95th percentile. When everything that rests is drawn into the shadow map anew, every few seconds, that one picture holds 349 draw calls and 944,000 triangles,
five percent over the budget for triangles, and still takes less than 13 ms.

### 2026-12-24, after wave 3 (21 modules), measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 9.7 | 11.2 | 3.9 | 6.5 | 231 | 521,000 |
| quality 2, ahead | 9.6 | 11.1 | 4.1 | 6.3 | 240 | 591,000 |
| quality 2, left | 11.4 | 12.5 | 3.0 | 6.7 | 169 | 373,000 |
| quality 2, behind | 8.8 | 10.1 | 2.6 | 5.0 | 91 | 204,000 |
| quality 2, right | 10.6 | 11.7 | 2.7 | 6.9 | 129 | 326,000 |
| quality 2, above | 7.4 | 9.1 | 3.7 | 4.7 | 209 | 575,000 |
| quality 3, ahead | 8.6 | 10.0 | 4.7 | 5.6 | 241 | 596,000 |

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 1.11 ms | 8 ms |
| Traffic to one client | 14.9 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 4.7 / **6.8** / 2.6 s | 6 s each |
| Block placed: to me / to a friend, median | 14.7 / 16.4 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.05 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 60 / 5 of 60, the oldest 0.4 s old | 0 / the last 2 s |

Draw calls fell again, from 383 to 240, with a city that holds far more. **The way into the city is over its target.** To tell our own fault from a slow day of the computer, wave 2 was measured again in turns with today: it needs 3.1 to 3.6 s to the
title and 5.4 to 6.7 s into the city now, instead of 2.6 and 3.9 s last night. So the machine is about a third slower today, and we have made the title 1.4 s and the way into the city about one second slower ourselves. The profile names three causes:
shader programs built one after the other, pictures for shelves made in the middle of the arrival, and 851 files that arrive in a long chain. That is a package of its own now ("Start").

All six journeys of section B run from beginning to end in hidden browsers with real keys: Newcomer 8 of 8 steps, Friends 6, Maker 6, Player 9, Seeker 8 (the whole Hunt in 444 s), Trouble 6. They found eighteen mistakes on the way, all repaired.

### 2026-12-24, after wave 2 (16 modules), measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 6.8 | 8.6 | 3.0 | 4.6 | 356 | 370,000 |
| quality 2, ahead | 6.1 | 6.9 | 2.7 | 4.0 | 383 | 435,000 |
| quality 2, left | 8.0 | 9.1 | 2.0 | 5.3 | 152 | 214,000 |
| quality 2, behind | 6.6 | 7.6 | 1.8 | 4.4 | 88 | 103,000 |
| quality 2, right | 7.6 | 8.6 | 1.9 | 5.0 | 125 | 186,000 |
| quality 2, above | 5.1 | 5.9 | 3.0 | 3.3 | 350 | 449,000 |
| quality 3, ahead | 6.7 | 7.3 | 3.1 | 4.4 | 393 | 440,000 |

| Measure | Result | Target |
| --- | --- | --- |
| Server tick, 40 bots, 95th percentile | 0.59 ms | 8 ms |
| Traffic to one client | 14.6 kB/s | 60 kB/s |
| To the title / PRESS START to the city / into a new world | 2.6 / 3.9 / 2.5 s | 6 s each |
| Block placed: to me / to a friend, median | 14.9 / 13.3 ms | 50 / 150 ms |
| Page memory after ten world changes | 1.02 times | 1.3 times |
| Blocks lost: server stopped / killed | 0 of 60 / 5 of 59, the oldest 0.5 s old | 0 / the last 2 s |

All targets of section A are met for the first time. Against wave 1 the view over the city takes less than half the time (13.1 to 6.1 ms) with less than half the draw calls (891 to 383); the tick is four times faster with ten bots more.
Not in the table: every second frame draws the shadow map as well and then reaches about 527 calls (measured by L08), which is above the budget of 450.
This time the integrator had reported the same numbers (5.2 to 8.2 ms); the lesson of wave 1, measure on a quiet machine, has been learned.

### 2026-12-24, judges, round 0: wave 1 played by six agents that had built nothing

Newcomer, builder, two friends, art director, interface critic, and one who breaks things. Real keys and mouse on a frozen copy, about a thousand steps, two and a half hours. An editor played the complaints again,
merged them and refused 13. Race, arena, arcade, club, Hunt and townsfolk did not exist yet, so "Things to do" and "Joy of moving" were not asked.

| Question | Average | Lowest | Judges | Why |
| --- | --- | --- | --- | --- |
| First impression | 8.75 | 8.5 | 2 | The cabinet, the mirror room and the first view of the coin carry it. The compass, guide box and marker lying over the marquees hold it down, and so does a first telescope view that shows only a flat close-up of the coin. |
| Clarity | 6.7 | 5.5 | 5 | People get stuck after the first blueprint (wrong tool, shelf holds the keyboard), when the guide sends them to a door that is not in their world, and when they want a friend to come and build. A returning player who presses PLAY becomes a stranger called 'name 2'. |
| Interface | 7.9 | 7.5 | 4 | One strong style on the desktop. Held down by a stray grey list behind every panel, unnamed tool icons, a chosen game hidden behind the menu, and hints that do not follow the device in use (phone, gamepad). |
| Joy of building | 7.7 | 7 | 3 | The box gesture, copies and wiring are excellent. The flow breaks where the hand is interrupted: the tool stays on Select after a blueprint, Ctrl+Z sinks a flying builder, Z gets caught at Blueprints, and undo is empty after a reconnect. The newcomer's 7 rests on only a few blocks placed by hand. |
| Beauty of the city and the worlds | 8.5 | 8 | 2 | The large picture is nearly always composed. At arm's length it loses: buried or unreadable shop signs, empty shops, a flat-lit Night Bus, and two skies that turn unlit lands black. |
| Company | 7.5 | 7.5 | 1 | Shared building and gestures are real togetherness, but a party is separated by the leader's own new world, a two-player game starts without the friend standing beside it, and the returning owner is not told who came. |
| Trust | 6.7 | 4.5 | 3 | Money, trades and reconnecting hold. Promises are broken where it hurts: an admin reads who reported them, blocks laid while offline vanish silently, and the screen after deleting an account says everything is still here. |
| Originality | 9 | 9 | 1 | The window-coin, the lit names and the coin ceremony are its own, and nothing borrowed was recognised. Ordinary streets and towers could still stand in any block game. |

What they agreed on: single steps are good, the gaps between them are not. People were lost right after a success (the first blueprint, the lit marquee), where two squads meet (inviting a friend to build took three
panels, two of which refused the owner), and where the game knew something and did not say it (blocks lost with the line, a new "Vera 2" for somebody who only forgot to sign in). The worst single finding was a broken
promise: "never told who reported them", while the person reported was the one who ran the place and read the name.
89 findings went into packages for twelve squads; twelve lessons from them are now in `docs/CONTRACT.md`.
Not played: the impatient and the clumsy newcomer, voice, a real phone, a real gamepad, a screen reader, more than two people. The next round begins there.

### 2026-12-23, after wave 1 (10 modules), measured by the director on a quiet machine

| Overglass, 1600x900 | median ms | 95th percentile | JavaScript | graphics chip | draw calls | triangles |
| --- | --- | --- | --- | --- | --- | --- |
| quality 1, ahead | 8.4 | 9.6 | 3.3 | 5.1 | 712 | 633,000 |
| quality 2, ahead | 13.1 | 14.4 | 6.6 | 8.3 | **891** | 820,000 |
| quality 2, left | 10.3 | 13.9 | 4.1 | 6.7 | **579** | 475,000 |
| quality 2, behind | 8.0 | 11.8 | 3.0 | 4.1 | 371 | 285,000 |
| quality 2, right | 10.7 | 12.3 | 3.6 | 7.4 | **488** | 423,000 |
| quality 2, above | 10.4 | 11.9 | 5.4 | 6.9 | **678** | 707,000 |
| quality 3, ahead | 14.7 | 16.7 | 8.0 | 11.0 | 977 | 874,000 |

Load to the title 3.4 s. Server with 30 bots: tick 2.3 ms at the 95th percentile, 10.9 kB/s to one client, round trip 0.75 ms, memory 139 MB.

The frame meets its target, the draw calls (bold) do not. The integrator of the wave had reported 10.3 ms for the same view, half an hour earlier: single runs differ by up to a quarter,
so a result counts only when it was measured on a quiet machine, and gains below ten percent count as none.
Tests: 733 of 733 in 173 s.
