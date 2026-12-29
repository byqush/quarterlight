# Director's log

The organisation: one director, 20 leads (L01 to L20), 100 workers (W01.1 to W20.5). `docs/SQUADS.md` says who builds what.

## Order of work

| Step | Who | State |
| --- | --- | --- |
| Design council | 20 leads, 3 judges, then 3 blind final judges | done 2026-12-22, name and concept decided |
| Kernel | 11 leads and an integrator | done 2026-12-22: 30,000 lines, 184 tests, every Overglass view under 11 ms per frame |
| Wave 1, people and building | L04 Avatars, L05 Build, L06 Logic, L07 Worlds, L09 Accounts, L10 Social, L11 Economy, L18 Interface | done 2026-12-23: 10 modules, about 95,000 lines, 733 tests |
| Judges, round 0 | six agents that built nothing played a frozen copy of wave 1, an editor sorted their findings | done 2026-12-24: 89 findings for twelve squads, scores in `docs/BENCHMARKS.md` |
| Repairs after round 0 | fourteen repairers with disjoint files, then a second agent checks each cure | done 2026-12-24: 107 of 118 points cured, 10 in part, commit da79d5a |
| Wave 2, depth | L01 World Engine, L02 Atmosphere, L03 Movement, L08 Realtime, L17 Sound and The Float, L20 Operations | done 2026-12-24: 16 modules, about 138,000 lines, 1,237 tests, the city view in 6 ms |
| Wave 3, places and adventures | L12 Overglass, L13 The Hunt, L14 Racing, L15 The Breakers, L16 The Tuppenny, L19 Living World | done 2026-12-24: 21 modules, 1,745 tests, all six journeys run through |
| Tonight and building | L18 the card for after the first ten minutes, L05 the first minute of building; each played by a second agent | done 2026-12-24, commit 16074f4 |
| Start faster | three builders, one who measures old and new in turns | done 2026-12-24: the title in 1.4 s instead of 3.1, a second visit asks for 2 files instead of 951 |
| Readers | twelve readers go through the code, an opponent tries to refute each finding | done 2026-12-24: 119 findings held, all but two cured, each proof run again by somebody else |
| Judges, round 1 | ten strangers play a frozen copy, an editor sorts | done 2026-12-24: 100 findings, scores in `docs/BENCHMARKS.md` |
| Alone is not empty | L14, L17, L19, L12, L05, L11 and others: nine new things, and the repairs from round 1; each step checked by a second agent | done 2026-12-25, 2,300 tests |
| Readers of the new code | six readers, six opponents | done 2026-12-25: 28 findings, all held, all cured |
| Judges, round 2, and the last repairs | ten strangers and an editor; fifteen repairers with disjoint files and fifteen checkers | done 2026-12-25: 121 points cured, 2,477 tests in 254 files, all six journeys complete |
| Judges, round 3, and a small last round | five strangers on the finished state, a sceptic for the last server code; five repairers and five checkers | done 2026-12-25: all nine questions went up, 47 of 48 findings and three faults of the server cured |
| The last look | a host who knows only the guide, an evening for two, a reader of everything new | done 2026-12-25: twelve findings, all cured |
| Final check | clean install, launcher, guide, results | done 2026-12-25: 2,557 tests in 269 files, all six journeys, all targets of `docs/BENCHMARKS.md` |
| Before it went public | four readers with different eyes, an opponent for each | done 2026-12-29: one hole closed, everybody named whose work the code follows, a way in for strangers, 2,559 tests in 269 files |

This log names many files in `.tmp`. They were working copies, pictures and reports, and are gone. The scripts that called the agents together stand in [organisation](organisation/README.md) in a form that can be used again.

Each wave: a lead plans and writes the skeleton, five workers build in parallel on disjoint files, the lead integrates and polishes, a wave integrator checks everything together,
the director looks at it and saves a version in git.

## Points carried forward from the kernel

- Overglass draws up to 826 calls in one view (budget 450) although the frame takes only 8 ms: L12 merges doors, marquees and signs.
- Server tick with 30 bots: 3.8 ms at the 95th percentile, budget 4: L08.
- A connection that dies silently (no close) must be noticed by the browser: L08.
- Change of password, deletion of an account, closing sockets at logout: L09.
- Compressed files for guests on a slow wireless network: L20.
- The four dark doors in the ring are free for featured worlds: L07 and L12.

## Wave 1 was interrupted and resumed (2026-12-23)

- Wave 1 was cut off once. 21 agents had finished: all 8 plans, W18.1 to W18.4, W10.1 to W10.5, W04.1, W04.4, W09.1, W09.3. Their work was reused, and 14 half-done packages went on.
- The settings of wave 2 lie ready in `.tmp/wave2-args.json`.

## Wave 1, result (2026-12-23)

- The resumed run took two hours and ten minutes for 36 agents.
- Checked by the director: `check --all` healthy (726 files, 10 modules), `npm test` 733 of 733 in 173 s, the pictures in `.tmp/wave1/`.
- The integrator closed a hole through which any guest could have stopped the server (a json field nested 20,000 deep).
- Two things the director saw in the pictures: bright worlds (snow, dunes at noon) are washed out and flat; a figure between camera and player fills a third of the picture. Both went to L02 and L03.
- Still open: up to 892 draw calls in one city view (budget 450) although the frame takes only 10 ms. Chunks go to L01, props and shadows to L12 and L02.
- Not tried by anybody: a real gamepad, a real phone, voice between two microphones, sound by ear.

## Wave 2 and the judges (started 2026-12-23)

- Wave 2: script `.tmp/wave.js`, arguments `.tmp/wave2-args.json`.
- Six judges who built nothing (newcomer, builder, two friends, art director, interface critic, one who breaks things) and an editor who checks and sorts their findings: script `.tmp/judges.js`,
  playing a frozen copy of commit `cf67849` in `.tmp/frozen/w1`. The wave-1 squads repair what they find while wave 2 is still building.
- New tool `tools/drive.mjs`: an open session for step by step play with real input. It replaced "write a script, run everything from the start, look at ten pictures" and cut the weight of pictures to a tenth.
- Seen by the director while playing: the camera stands exactly behind the head and hides whoever one talks to (L03); one GL warning at the title (L02).

## Judges, round 0: what was decided from it (2026-12-24)

- The findings and the packages lie in `.tmp/judges0/result.json`; `.tmp/make-repairs0.mjs` turns them into the arguments of `.tmp/repairs.js`, `.tmp/make-wave3.mjs` does the same for wave 3.
- The lessons went into the contract ("What the judges taught us"), so that the next squads do not repeat them.
- **"Come and build with me" becomes one service.** Inviting, parties, builder rights and the request to build were four systems of three squads with different words. `worlds` now decides who may bring whom
  (`bring`, `call`, `host`, `askToBuild`), the others only ask it. One word for the right: builder. "Wright" stays a title.
- **Who looks after the place:** the first account made on the host computer itself, told in that moment. Nobody ever sees or settles a report about themselves.
- **Lost line:** short breaks change nothing; while the sign stands nobody builds; what was placed before is kept and sent again; what cannot be kept is counted and said.
- **After the first ten minutes** there was a hole: the guide ended with the lit marquee. After wave 3 a card called "Tonight" follows it: nine fields, one for each part of the city and one without a label.
- The repairs wait until wave 2 is saved: its integrator may edit every file, and two people curing the same file cure nothing.

## Wave 2, result (2026-12-24)

- 43 agents, none lost, three hours and twenty-five minutes.
- What a player has now: a view of 450 m, light that spreads from lamp to lamp (First Light), twelve skies to paint, weather, water to swim in, photo mode, glider, coin line, a timed course (The Proving Stairs), The Float with the Drop,
  a rhythm game for two (the lanes), record player and step sequencer for the own world, copies of a full world, reconnecting to the same spot, a control room with copies, rewind and network page, and START.bat that brings a fallen server back.
- Checked by the director: benchmark on a quiet machine (docs/BENCHMARKS.md), `check --all`, the whole test run, voice between two hidden browsers with simulated microphones (heard near, fading, silent beyond 24 m).
- The open ends of the six reports went into the packages of the repairers (now fourteen: L02 and L20 joined) and into the notes for wave 3; the rest stands in docs/requests.
- Repairs and wave 3 run side by side. The file .tmp/repairs0.running says that the repairers are still at work; the integrator of wave 3 leaves the kernel alone until it is gone.
- Not tried by anybody yet: START-LAN.bat (opening a computer to the network is not for an agent to decide), a second real computer, a real gamepad, a real phone, sound by ear.

## Wave 3 and the repairs (started 2026-12-24, from commit dffe35b)

- Wave 3: script `.tmp/wave3-run.js` (carries its arguments). Repairs: script `.tmp/repairs0-run.js`, at most eight agents at once.
- When the repairs are done: look at them, commit, then delete `.tmp/repairs0.running`.

### Repairs, result (2026-12-24)

- 28 agents, 4.1 hours, no failure. Every cure was played again by a second agent, who found and repaired about forty new mistakes of the first.
- Left open: the course Hollow crashed a page once and nobody could make it happen again in 30 finishes and 16 whole flights, over which the memory of the page and of the graphics card did not grow;
  (cured since: the size of brush, earth and things on a gamepad, and the windows that burned at noon) three.js alone takes 2.6 of the 4.2 ms of JavaScript per frame in the city.
- The director put in what only he may write: shirts no longer look out through open jackets (0 of 640 pairs, 289 before), types and contract, a fair line for whoever waits for a browser, `boom` on the camera for modules,
  a prop whose prompt depends on its data, a countdown that can be taken back, hints that end with their situation. The done requests are gone from `docs/requests`.

### Beside the integration of wave 3 (started 2026-12-24, from commit 9ea4139)

- "Tonight" (L18, `modules/shell`) and the loose ends of building (L05, `modules/build`): script `.tmp/tonight.js`, no arguments. While it runs, `.tmp/tonight.running` stands there and the integrator of wave 3
  leaves the two modules alone (`docs/requests/L00.md`). When it is done: look, commit, delete the marker and L00.md.
- Then: benchmark on a quiet machine, frozen copy, judges round 1 (`.tmp/judges1.js`), the second improvement round.

### Tonight and building, result (2026-12-24)

- The card has nine fields, one for each part of the city and one that nobody explains. The checker earned a full card by playing: 100 coins, badge and wearable, once and only once, also after F5 and a killed server. Twelve repairs on the way.
- Building: the first block hangs ahead and one click places it, four sentences lead to the first house with a door, fences and shelves click on, a gamepad sizes brush, earth and things.
- The director added: guide, hints and card are silent in the three worlds of the trials.

## Wave 3, result (2026-12-24)

- 43 agents, 6.8 hours, none lost. The integrator played all six journeys through and repaired eighteen mistakes they brought to light (a wave of the Pit that could hang for ever, damage numbers that filled the screen, hints that outlived their situation).
- Seen by the director in the pictures: at the start of a race the compass and the strip of the first steps lie over the sign of the track, the sign SMALL CHANGE outshines its own letters, the red arc of a hit lies over the card of the wave. For the next repairs.
- Measured by the director: everything within budget except the way into the city (6.8 s, allowed 6). See docs/BENCHMARKS.md for the causes. A package of its own cures them before the judges come.
- Two single server ticks of 133 and 140 ms were seen once in The Breakers on an overloaded machine and could not be repeated.

## Start faster, and the readers (started 2026-12-24, from commit 329cb24)

- "Start": script `.tmp/start.js`. Three builders (files, shaders, what can wait), then one who measures wave 2, wave 3 and now in turns.
- Readers: script `.tmp/readers.js`. Twelve readers and an opponent for each, all in the frozen copy `.tmp/frozen/w3a`; nobody of them changes the platform. What they confirm goes into the packages of the next repairs.
- Then: a new frozen copy with the faster start, ten judges (`.tmp/judges1.js` with `.tmp/judges1-args.json`; the tenth plays somebody who has long wished for such a place), and one round of repairs from both lists.

### The readers, result (2026-12-24), and the repairs from it (started from commit 9176d86)

- 24 agents, 41 minutes. 120 findings, 119 held: 117 because the opponent tried them out on a real server or in a page, 2 by reading. 7 severe, 58 bad, 54 small. The ten mistakes that came back most often stand in `docs/CONTRACT.md`, "What the readers taught us".
- The worst: a failed whisper comes back addressed to everybody; a double click at the swap board buys a second offer nobody chose; "Take back" of a ready-made game deletes what friends built there since; anybody can wear the exact name of another
  with an invisible character in it; when the database cannot be written for four seconds, one person who closes the page stops the server, and what was built meanwhile is thrown away a minute after the last one leaves.
- Repairs, first part: script `.tmp/repairs1-run.js` (carries its arguments), eleven packages with disjoint files, 104 findings, at most eight agents at once; a second agent runs every proof again.
- Second part, when "Start" is done and committed: what lies in client/kernel, modules/worlds, http and title (findings 1 to 12, 18, 101 to 104 of `.tmp/readers/short.txt`).
- Order: first these repairs, then the ten judges on the repaired copy, then one round of repairs from what they find.

### Repairs of the readers, first part, result (2026-12-24, commits e39dfee, d6aac2d, 7eb187e)

- 22 agents, 2.1 hours, no failure. 104 findings: all cured but two, which were refused with good reason (that the address of a private world is taken cannot be hidden; the handbook says so instead of promising the contrary).
  Every proof was run again by a second agent, who tried to get around the cures and repaired many further points.
- Small things that stay: guests cannot fight for coins (they are told beforehand); only whoever removed a cornerstone can bring it back, and not after a restart; somebody else at the same address can make a fresh sign-in wait up to 60 s.

### Start faster, result (2026-12-24, commit f5523a2)

- From the stopped server to the title 1.4 s instead of 3.1, PRESS START to the open city 3.4 s instead of 4.6 by a clock that used to stop too early, a second visit asks for 2 files instead of 951. Measured again by the director in four turns with the old copy.
- The fourth agent, who measured, saw that the gain into the city was only on the clock and not in the picture, and cured that. Without somebody who looks, a wrong number would have been reported.
- Left out: a compile cache for the server (10 of 400 ms on a quiet machine).
- Found on the way: three things of the arena took anything for wires, and one that was no list stopped all machines of a world. The rule is strict now, and a test asks every gadget of every module (commit 729bece).

### Repairs of the readers, second part, and the words (started 2026-12-24, from commit 729bece)

- Repairs: script `.tmp/repairs2-run.js` (carries its arguments): K1 keys, line, sound and what happens when the server cannot save; K2 the picture on every computer; K3 modules/worlds, the file server, the title.
- Words, story and money: script `.tmp/words.js`, no arguments. Six editors read every sentence of nineteen modules (the four of the repairs left out), one reader compares the story over all modules and writes `docs/STORY.md`,
  an accountant holds what is earned against what things cost, and an opponent checks them. No browser, because K2 measures pictures.
- Then: commit, benchmark, frozen copy `.tmp/frozen/w3`, ten judges (`.tmp/judges1-run.js`), one round of repairs, final verification.

### Repairs of the readers, second part, result (2026-12-24)

- 6 agents, 67 minutes, no failure. 26 points: 24 cured, two in part. The second pair of eyes got through seven cures and mended them: blocks at both ends of a wide world were lost together, the worst picture was remembered for good
  when somebody left in the middle of an attempt, a dozen rockets still made the sky pulse with "Flashing light" switched off.
- Blocks somebody builds while the server cannot save are kept by the page and put back after a crash: 12 of 12, before 0 of 12. With one line of the director it holds for things as well.

### Words, story and money, result (2026-12-24)

- 16 agents, 71 minutes, no failure. About 10,600 texts read, some 600 changed, about 40 of them because they were not true. Six editors, six checkers; the checkers changed another 110.
- `docs/STORY.md` holds 129 facts with their files. Eleven contradictions were found and cured. What was missing, by the judgement of the reader: an opponent who speaks. That is a package of its own now (`.tmp/story2.js`).
- Money: the best paid evening paid 25 times what an evening of building pays, now about 5 times. A builder has a rare thing on the third evening. The opponent refused three of fifteen proposals, changed nine, and found a hole the accountant
  had overlooked: a ring of new names that befriend each other. Six ways to print coins were tried out, four are closed, two are limited.
- The director decided: heart, never like; ask to come, never call; and made five tests independent of a busy computer.

### Voices and sight, result (2026-12-24)

- Script `.tmp/story2.js`: 6 agents, 4.1 hours, no failure.
- Sterling Grist speaks: seven letters in a tray beside the bell of the Amalgam office. Which one lies on top depends on what has just happened. Eleven neighbours remember one small thing Ida did, Ansel noted a kettle in the minute the sun stopped,
  and Fen has a reason to be on the Mile every night. A sixth agent read all of it against `docs/STORY.md` (167 facts now) and mended five lines.
- 106 sentences and panels were looked at in windows of 1280x720, 390x844 and 844x390: 67 did not fit, were cut off, left too early or lay on a button, and are cured. The tip about the start of a race stands for five seconds instead of one and a half, and phones get it too.
- Three old faults of the picture: windows are dark by day in every world but the city, where it is always dusk; thin bright lines on far steps are gone (beyond the shadow map everything lay in the sun); the crash in the course Hollow could not be found in 16 flights.
- Found on the way: a failed comparison in a test can take 95 GB of memory, because Node writes out both sides in full and a player hangs together with the whole server.
  `tools/lib-assert.mjs` ends that: whatever is large is told in a few lines, with the place where the two sides part.
- 1,988 tests in 206 files.

### Ten judges, started 2026-12-24

- Script `.tmp/judges1.js` with `.tmp/judges1-args.json` (run script `.tmp/judges1-run.js`), on the copy `.tmp/frozen/w3` of commit `9bcb0be`.
- Somebody who has long wished for such a place, a newcomer (two of them), a player, a seeker, three friends, a builder, an art director, somebody without a mouse, one who breaks things, and the host. Then an editor plays the doubtful findings again and cuts packages.

### Ten judges, result (2026-12-24)

- 11 agents, 2.1 hours, no failure, 2,236 steps. Scores and reasons in `docs/BENCHMARKS.md`. 100 findings in 14 packages, 15 refused.
- Every question that was asked in round 0 has a better answer now. Lowest again: clarity, 7.5. Best: originality, 9.4.
- The agent who played the one with the long wish would show it to somebody, and names one thing to do next: make the race a real contest, with drivers of the house when friends are missing.
- Decided by the director about the eight larger wishes: all but one are built. Drivers in the race, bends worth learning, dancers in the club, people on the terrace and passers-by with a face, a grey one can see and a first visit that is about the
  own door, one evening everybody wins together (it grants the wish of Odile Wick), one present a day that costs nothing and is worth nothing in coins, building with two thumbs, a warmer Repair Shop and last world.
  The eighth (somebody walks the first ten minutes as a stranger after every change) is what the last jury is for.
- Coins between guests stay forbidden. A present has no price, cannot be sold, traded or passed on, so ten invented names gain nothing by it.

### Alone is not empty: repairs and the last things that are built (started 2026-12-24, from commit 782d799)

- Script `.tmp/round4.js` with `.tmp/round4-args.mjs` (run script `.tmp/round4-run.js`, carries its arguments). 21 lines of work side by side, 28 steps, each followed by a second pair of eyes; at most 11 agents at once.
- Nobody shares a file with anybody who works at the same moment. In the race, the building, the Hunt, the city and the raid one step follows the other in the same files.

### Alone is not empty, result (2026-12-25)

- 56 agents, 9.5 hours, no failure, 7,768 steps. Of 100 findings, more than half were cured as handed in; the rest held only after the second pair of eyes had mended them. Without the checkers a right click on a bush would have dug a hole in
  the ground behind it, a couple in the club would have danced past each other, and the first visit of the Collectors would have sent somebody to the wrong door.
- Nine things are new, each scored by somebody who had not built it: drivers of the house in the race 8.7, building with two thumbs 8.6, people in the streets 8.6, the hall of the Repair Shop and the last world 8.5, one present a day 8.4,
  the regulars of The Float 8.4, the grey one can see and a first visit 8.3, the evening of every lamp 8.3, bends worth learning 7.5.
- The evening of every lamp was won alone in four of four scripted runs (from the first dark lamp to the last line 247 to 286 seconds) and with three players; with 41 people at the Great Meter a frame took 16.8 ms at the 95th percentile. The server
  may crash in any act.
- The director went through the first ten minutes as a stranger afterwards and cured what only shows when everything runs together:
  - The telephone on the terrace had no sign until one stood in front of it, and whoever stood still read their first sentence after 25 seconds. Now it is there after 8, says that a telephone is ringing and which keys walk there.
  - The first letter of a name typed quickly was lost while the glass was still coming closer.
  - Badges earned at the door lay over the first look at the city. They wait until somebody has walked a little.
  - A new badge jumped in front of the result of a race, and anything that waited half a minute lay on top of it. Signs have one line now, and whoever is being read keeps the place.
  - The question whether to keep a name covered the sunset at the end of the Hunt.
  - A door in the ring kept its hood after a restart although another world had moved in behind it.
  - On an upright phone the button that leaves the race lay beside the driving stick.
- The guide says where to go now, and what happens in the city without being asked for.
- Not changed, although somebody asked: the celebration of the last cabinet comes first and the quiet sunset after it; Sable Quill stays as fast as she is.
- Known and left as they are: the hall of the Repair Shop draws up to 398 of 450 calls, so there is no room for more in it; the cables of the great evening are what one knows from a normal visit; whoever crashes in its minute of light loses the
  rest of that minute; how many people a real crowd needs at the Great Meter is a guess; the hidden way on Small Change is hard on weak drivers.
- The first second in the city stuttered: pictures of 35 to 200 ms, 534 ms of standing page together on the first arrival, and one picture of 134 to 250 ms at every door. Traces of the graphics process named three causes, and all three are cured:
  - Things that join the world after the curtain brought shaders nobody had ordered, and three.js waited for each. A guard leaves such a thing out of the picture until its shader is built (`client/kernel/engine-programs.js`).
  - The first picture of a world sent all of it to the graphics card at once. The first three pictures are drawn behind the curtain now, and it opens when the card has caught up (`engine._rehearse`). It stays closed 0.2 to 0.4 s longer for that.
  - The great wheels of the city ordered their shader only when they were cut. They order it while the title stands.
  Every arrival but the very first runs without one long picture now. The first one still loses about 300 ms, in pieces of 35 to 100: the browser builds its own programs for the interface then, and keeps them on the disk. The third visit of the same browser ran without a single long picture.
- A test of the engine that failed every second time had been right: the shader for the shadow of two-sided things was missing among the samples, and was built in the middle of drawing.
- The six journeys found one more: since this round the crosshair decides what is used and not the direction of the eyes, and the test tool still turned the eyes to a thing. It puts the crosshair on it now, as a person does (`face` in `tools/drive.mjs`).
- 2,300 tests in 239 files, all six journeys complete, and the numbers of a quiet machine in `docs/BENCHMARKS.md`.

### The last jury and the readers of the new code (started 2026-12-25, from commit c27e17a)

- On the copy `.tmp/frozen/w4`. Jury: `.tmp/judges2-run.js` (script `.tmp/judges1.js`, arguments `.tmp/judges2-args.json`; a first start with ten at once was stopped after eight minutes: their pages filled the memory of the machine, now five play at a time): the same ten characters as in round 1, played by agents who have seen none of it, then an editor.
- Readers: `.tmp/readers4.js`: six read everything that was written or changed since commit 782d799, and an opponent for each tries to refute every finding by trying it out.
- Afterwards one last round of repairs with `.tmp/round5.js`, then the final checks. Nothing new is built any more.

### Readers of the new code, result, and the first half of the repairs (2026-12-25, commits cd04003 to 16c68cb)

- Twelve agents, six who read and six who tried to refute. 28 findings, every one of them confirmed by trying it out; eight of them bad. The worst: the host's button for the evening never worked, because it asked for a service under a name nobody
  provides; going back to a copy gave a stolen account back to the thief; a yes to a party could bring two people together who had blocked each other.
- 16 are cured by four squads (townsfolk, operations, company, race), each checked by somebody else, with a test that fails without the cure. The other twelve wait for the second half, because they lie in files the jury has findings for as well.
- Going back to a copy keeps the passwords and sessions of today now, not those of the copy. What cannot be carried over is said before the host presses the button.
- Firefox was tried for the first time. It played everything from the title to a race. Its title stood after 4.0, 4.1, 4.3 and 7.7 s, because it builds one shader at a time while the page stands still; now it asks for only what the title shows and needs
  1.2, 1.4, 1.4 and 2.4 s, measured by turns on the same machine (`docs/BENCHMARKS.md`).
- The director cured what the jury found in the kernel while it was still playing. A guest who is allowed to build stays in the picture instead of loading the world again. A friend beside the camera stays a person, and strangers thin out. Neon names can
  be read. Notices on a phone hang below the sign. Arrows and page keys read a page of text. The round buttons of a cart keep their places. A closed place says that it is closed, not that it restarts. "Sign in" opens the form. Among letters a 1 is a letter.

### The second jury, result, and the last round (started 2026-12-25, from commit 92ee3c3)

- Eleven agents, 2.7 hours, 145 findings. The scores and what they mean are in `docs/BENCHMARKS.md`: the platform is about where round 1 left it. What was asked for then is built and liked; behind it the next weakness came into view, too many things
  speaking at once, and several of them saying something that is not true.
- The editor cut the findings into 14 packages and refused 20. The director cut them again so that no two squads touch the same file: `.tmp/round5b-args.mjs`, script `.tmp/round5b-run.js`: 15 packages, each repaired by one agent and
  checked by another, eight at a time. The sixteenth, the kernel, the director did alone and had it read by a sceptic.
- Decided on the way:
  - One voice at a time. Eight files each had their own list of what a player may not be disturbed in. The kernel answers that now in one word (`app.ui.occupied()`), and a module that takes the hands of a player says so (`app.ui.occupies()`).
  - Nothing opens a window by itself. The journal, the question about the name and the password, the first word to a new host: each is a small card first, or a line.
  - A freed door rests for three seconds, so that the key that opens its last bolt does not throw one through it.
  - In a race a pedal held down is not enough for a medal, and points stay points: what somebody else does may not take them away.
  - A real person who comes in is worth one line and a mark on the compass, whatever else is going on in the city.
  - Clubs, races and favours name the kind of their marks, so that a mark says what it is before one gets there.
- The first start of the round filled the memory again (eight squads, each with a server and a browser). The tools for playing look now whether the machine has room for one more page before they open it, and say so when it has none.

### The last round, result (2026-12-25, commits e491f02 to b99af81)

- 30 agents, 3.2 hours, no failure. 121 findings were worked on and looked at a second time by somebody who had not cured them: 98 held as handed in, 23 only after the checker had mended them. On the way the checkers repaired 88 more things. What they
  found shows why nobody checks their own work: a cure for badges had taken honest work away from whoever flattens ground first; "Bob has left" was said at every F5 of Bob; an invitation that ran out said the game had begun when it had not; the first
  goal of three arcade games was still out of reach for clumsy hands.
- What an evening notices most:
  - What a host says to everybody hangs on a sign with their name, and the place can be closed for the night with a warning.
  - Friends stand beside each other. One yes to somebody in a party brings there and into the party. The page Here says who is in other worlds.
  - A freed door rests for three seconds, and the key that opens the last bolt throws nobody through it.
  - In a race a held pedal is third and gets no medal. The result card says one thing, and speaks of Fen when somebody stopped for her.
  - The first block sits on the ground, a copy goes into a wall, a flower no longer catches the block, and a ready game is one step back.
  - The atlas answers a word. A world of one's own has a picture with its marquee burning, and a celebration that broke off is told again.
  - Behind the arrival pad there is a garden. People without a name wear clothes that go together, play at the machines and step aside.
- The director put in what the squads asked of each other, and beside that:
  - The menu has five groups with names one can remember: Go, Yours, Create, People, System. It follows while it is open, for example when somebody has just become the host.
  - Invitations stand for twenty seconds everywhere, and none disappears without a word.
  - The settings of a world follow when it changes hands. A spectator reads whose points stand on the ticket. On a narrow phone titles are whole.
- A sceptic read the kernel of the last two days and found seven faults, all cured with a test. One of them: a name with a 1 in it could be read as somebody else's.
- Slow steps of the server that one squad had seen in The Breakers came from the crowded machine: alone no step took more than 4.2 ms.
- Refused or left: a bank of machines nobody plays at in The Tuppenny when five real people are there; the half-metre kerb of the ring stays a step; violet stays the colour of the forecourt of The Chutes at dusk.

### The third jury, a sceptic, and the last small round (started 2026-12-25, from commit 85362fa)

- Five strangers, 68 minutes, 48 findings, sorted by the director. The scores are in `docs/BENCHMARKS.md`: all nine questions went up, and nobody gave less than 8. What they found was no longer that something is missing, but that two things speak at
  once or one key means two things.
- What they taught the platform stands in `docs/CONTRACT.md`, "What the last jury taught us". The short form: while a sentence asks for something, the key does that; a place says what it is worth; one event is one message; nothing covers an offer that runs out.
- Eleven findings the director cured alone, because they lie in the kernel and in the first steps. The others went to five squads with files of their own, each checked by somebody else (`.tmp/round6-run.js`): ready games among friends;
  the Collectors and the Hunt; friends and the coin; the race, the flights and the connection; the Pit and the arcade.
- Ten agents, 85 minutes, no failure. Again no package was whole before somebody else had looked at it. Two cures helped only half: the mark in the shaft was right, but a simulated pilot who follows nothing else fell twelve times, and flies through at the
  first try now that it stands where the wind is widest; the Pit went easy on a newcomer on the very first visit only, and the first defeat put three machines in front of them again. Two cures had made something else worse: an offer covered Mute, Block and Report
  on a phone, and a bell rung during a lesson brought every voice back at once. All four are mended.
- What an evening notices most:
  - At a door under a hood the key turns to the meter instead of carrying one off, and no raid begins in the middle of a newcomer's lesson.
  - A swipe back on a phone goes back one page of the menu. Before, it threw the whole game away.
  - In a race nobody waits for whoever has driven here before, so a place says something. The card can be closed with a key, and the same race is one key away for as long as one sits in the cart.
  - The Pit pays four coins for every wave cleared, whatever happens after, and a newcomer meets the first machines one by one.
  - Up to five people in a world are all asked when somebody starts a game there, and Hold the Lamp throws out whoever only blocks it.
  - Whoever comes to the server is named once to everybody in other worlds, and the party goes along when somebody lights a world.
- A sceptic read the server code of the last days, ran 25 simulated evenings with 111,000 messages and tried to cheat. Nobody was locked out, paid twice or robbed. Three real faults, all cured with a test that fails without the cure:
  - An honest race with a line that stood still for three seconds in the middle counted as a forged one: no time, no medal, no coins. The silence shows only in the first report after it, but it belongs to every gate in the queue.
  - Whoever came down into the Pit in the last second of a wave with a plate could lose all of what they earned after it instead of half.
  - A changed page could play the arcade in slow motion, as long as it spoke only every two seconds. A rest is known now by going on where it stopped, and a run has eight of them.
- Left on purpose: Escape with a frame of Select in the hand opens the menu. The browser takes that key to free the mouse, so the hold is gone anyway; the right mouse button and Ctrl+D put the frame away.

### The last look (2026-12-25, from commit 0f7624b)

- Three agents looked at the finished state once more, each in a way nobody had before (`docs/organisation/last-look.js`, 40 minutes): a host who knows only the README and the guide and does everything in them, down to five killed servers, a lost computer and a
  held database; an evening for two on two live pages with every line on both screens written down; and a reader of everything that had changed in the last two days. Twelve findings, all reproduced, none about something that is missing.
- What they confirmed: nothing was lost in any fall, copy, rewind or new version; presents, races, stakes and the Pit pay once; friends, parties and calls find each other from the first mirror on.
- All twelve are cured, each with a test that fails without the cure:
  - *Party.* Whoever sets out for another world while the card of a journey runs stays there. A fight and a running game keep people as a race does: `core.busy` answers for all four in one place. Whoever is writing gets twenty seconds instead of six.
  - *The card that cannot wait* lay on MAKE IT. Counted in all 51 panels at five sizes, the lower right is the worst place there is: the main button of nine panels. It stands at the lower left now, on a phone at the top, also over a dialog, and messages make room for it.
  - *The coin.* A rider is taken along however late the owner reaches the city, and the name goes up once more for them.
  - *A yes from a cart* leaves the cart behind. Before, the cart pulled its driver back and the round threw them out.
  - *The Pit* pays quietly when somebody has gone, and says one thing instead of two.
  - *A raid* does not speak into the lesson that is still running, and *praise* is said once instead of standing over the next voice.
  - *A copy put back by hand* may have any name. Windows hides `.db`, so the guide itself led to `quarterlight.db.db` and to an empty new city without a word. The launcher sees such a file now, asks, and goes on with it; the guide has no renaming in it any more.
  - *Whoever is newer than the copy* reads to which moment everything went back, on the open page and at the sign-in, instead of "your session is over" and "wrong password".
  - *The window* says when worlds cannot be saved and when they are saved again. A folder one may not write in is found by trying, not by asking Windows, which says yes.
  - *The page People* follows when somebody has just been let build.
- Refused: nothing.

### Before it went public (2026-12-29)

- Four readers looked at everything a stranger gets to see, each with eyes of their own: what is private, what belongs to others, what can be misused, and what somebody from GitHub meets first. An opponent checked each of them. 53 findings, one of them refuted,
  and 18 more from the opponents; many say the same thing.
- The worst: any web page could send a browser to the address `?auto=` with another name, and the guest who was signed in there was gone for good. Whoever is signed in stays who they are now, and a test that fails without the cure says so.
- Four pieces of code follow what others have published: how a QR code is drawn, how loud the ear finds a sound, how edges are smoothed, and random numbers in shaders. `docs/CREDITS.md` names them with their licences. Six lines after a source whose
  licence is unclear were written anew, and what came too near to a film, a book or a game has another name or another sound.
- The README says how to get Quarterlight, what Windows may say to a file from the internet, what nobody has tried, and that this is made for a network at home. `SECURITY.md` says where to tell a hole.
- The launcher fetches exactly what `package-lock.json` names, without what only the tests need, and runs no scripts of packages.
- One test of the parties failed once in the full run: it emptied a mailbox before the letter had come, which happens on a busy computer. It waits for the letter now.
- Three more looked at the finished version: 22 findings, most of them about words in the README and the guide. All of them were put right.

## What is left, and what nobody could try

Not tried by anybody, so nobody can say that it works:

- A human being. Everybody who built, played and judged this was an agent in a browser: they measure what a person does, but whether an evening is fun only people can say.
- `START-LAN.bat` and everything else that opens the doors. Opening a computer to the network is not for an agent to decide. The server, the addresses, the code and the countdown behind it are tested with doors that only pretend to open.
- A second real computer, a real phone, a Mac, Safari, a real gamepad, two real microphones, and sound by ear. Phone and gamepad were played in a browser that behaves like one.
- A week of running, a disk that is really full, and more than eight in one place who all play. Forty simulated ones that walk and build are fine.

Known, and left as it is:

- The browser: a tab needs two to three gigabytes. The hall of the Repair Shop draws up to 398 of 450 calls. The very first arrival loses about 300 milliseconds in pieces, and Firefox stops now and then for half a second when a new material appears.
- Alone: up to a minute goes by before the first Collector, and a great evening takes four to five minutes.
- Upright phone: a hint can lie under Emotes, a piece that is being carried has three rows of buttons, and "Again" stays large in the cart.
- Race and flight: near Fen E does not give the race up. The race card stays eleven seconds for a pedal that is never let go. A flight on The Proving Stairs does not hold a party back. A forged run that starts like a cart and keeps the boost speed still counts.
- Games: in a fight the first answer can take up to twenty seconds of the keys from the next question. The question at a machine for two leaves without a word. Best lists of games with a goal began anew once.
- Building: a piece can float half a metre above ground that is half a block high. Escape with a frame of Select in the hand opens the menu, because the browser takes that key.
- After a crash people may be announced once more, and whoever leaves a hood hanging holds back the raids that come by themselves for up to eight minutes.
