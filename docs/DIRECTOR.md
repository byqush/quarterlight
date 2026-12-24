# Director's log

The organisation: one director, 20 leads (L01 to L20), 100 workers (W01.1 to W20.5). `docs/SQUADS.md` says who builds what.

## Order of work

| Step | Who | State |
| --- | --- | --- |
| Design council | 20 leads, 3 judges, then 3 blind final judges | done 2026-12-22, name and concept decided |
| Kernel | 11 leads and an integrator | done 2026-12-22: 30,000 lines, 184 tests, every Overglass view under 11 ms per frame |
| Wave 1, people and building | L04 Avatars, L05 Build, L06 Logic, L07 Worlds, L09 Accounts, L10 Social, L11 Economy, L18 Interface | done 2026-12-23: 10 modules, about 95,000 lines, 733 tests |
| Judges, round 0 | six agents that built nothing played a frozen copy of wave 1, an editor sorted their findings | done 2026-12-24: 89 findings for twelve squads, scores in `docs/BENCHMARKS.md` |
| Repairs after round 0 | twelve repairers with disjoint files, then a second agent checks each cure | starts when wave 2 is saved, runs beside wave 3 |
| Wave 2, depth | L01 World Engine, L02 Atmosphere, L03 Movement, L08 Realtime, L17 Sound and The Float, L20 Operations | |
| Wave 3, places and adventures | L12 Overglass, L13 The Hunt, L14 Racing, L15 The Breakers, L16 The Tuppenny, L19 Living World | |
| Journeys and judges, round 1 | independent agents, `docs/BENCHMARKS.md` | |
| Improvement rounds | the squads whose scores are lowest | |
| Final check | clean install, launcher, guide, results | |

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
