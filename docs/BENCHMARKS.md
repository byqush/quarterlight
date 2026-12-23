# How Quarterlight measures itself

The yardstick was written before the product, so the results cannot shape it. Results are added below by date, bad ones included.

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

Independent agents that did not build the thing play it and look at it. Same questions every round, 0 to 10, with the reasons written down. 5 is "an ordinary web demo", 8 is "I would send this to a friend", 10 is "best I have seen in a browser".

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
