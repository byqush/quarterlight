# Director's log

The organisation: one director, 20 leads (L01 to L20), 100 workers (W01.1 to W20.5). `docs/SQUADS.md` says who builds what.

## Order of work

| Step | Who | State |
| --- | --- | --- |
| Design council | 20 leads, 3 judges, then 3 blind final judges | done 2026-12-22, name and concept decided |
| Kernel | 11 leads and an integrator | done 2026-12-22: 30,000 lines, 184 tests, every Overglass view under 11 ms per frame |
| Wave 1, people and building | L04 Avatars, L05 Build, L06 Logic, L07 Worlds, L09 Accounts, L10 Social, L11 Economy, L18 Interface | started 2026-12-22 |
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

## Wave 1 was interrupted (2026-12-23)

- Wave 1 was cut off once. 21 of 35 started agents had finished (all 8 plans; W18.1-4, W10.1-5, W04.1, W04.4, W09.1, W09.3). Not finished: W18.5, W04.2, W04.3, W04.5, W09.2, W09.4, W09.5, W11.1-5, W06.*, W05.*, W07.*, all lead integrations. Their half-written files are on disk.
