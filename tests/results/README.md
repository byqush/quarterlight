# Results

What was measured, with date and machine. Written by tools only, never by hand. `node tools/report.mjs` turns it into one page,
`.tmp/report/index.html`, next to the targets of `docs/BENCHMARKS.md`.

| File | Written by | What |
| --- | --- | --- |
| `bench.json` | `node tools/bench.mjs` without `--name`, `--only` or another `--world` | machine numbers |
| `journey-<name>.json` | `node tools/journeys.mjs [names]` without `--only` or `--from` | one journey |

Every file is `{ "runs": [...] }`, the newest first, twelve at most. Every run has

- `at`: the date, in UTC
- `machine`: processor, memory, system, Node, and how quiet it was before and after the run. `busy: true` with `why` means: do not trust these times.

A journey has `state` (`passed`, `failed`, `incomplete`), `clean` (false when a page or the server reported an error on the way) and `steps`. A step is

| `state` | Meaning |
| --- | --- |
| `passed` | the server agreed; `proofs` says on what |
| `failed` | `error` says why, `pictures` and `notes` show what everybody saw |
| `absent` | not there yet: a service, a world, or the step itself is missing. Never counts as passed |
| `unreached` | an earlier step failed |

A bench run has `frames`, `start`, `block`, `memory`, `loss` and `crowd`. A part that could not be measured is not there, and `wrong` says why.
Pictures are not kept here. They live in `.tmp/journeys/<name>/` until the next run.
