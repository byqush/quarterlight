# hub

Overglass, the city in which everybody arrives: system world `overglass`, 384 x 160 x 384 blocks, always dusk.

`server/worlds.js` is the plan, `server/city/` the parts: `ground` (the Glass, promenade, ring street, avenues), `coin`, `machine` (the hollow below, reached by the tunnel at the foot of the terrace), `lookout` (the terrace where people arrive), `halls` (the big houses and the market), `facades` (ring street and avenues), `towers` (skyline), `plaza` (doorways and marks), `frame` (a building in its own coordinates, and the plan of taken ground). Raise `version` in `server/worlds.js` after a change, or running servers keep the old city.

The street level is y = 40, the terrace y = 56, the centre of the Glass 192 / 192. The coin shows its face to the terrace, in the east.

**Doorways.** `server/ring.js` asks the service `worlds` (`featured`) which worlds stand behind the twelve doors, and without that module takes the brightest public ones of players and the starter worlds. A world keeps its door while it is among the brightest. Doors without a world stay dark.

**Marks.** All marks of `docs/SQUADS.md`. Their data is `{ w, h, d, yaw }`: free space, and the yaw of a prop that faces visitors. `folk-*` are named after the place, not the person: `lamplighter`, `flower-seller`, `map-seller`, `ferryman`, `clockmaker`, `night-nurse`, `pigeon-keeper`, `tailor`, `noodle-cook`, `old-champion`, `newspaper-boy`, `violin-maker`, `signwriter`, `mechanic`. The middle of each hall is marked too: `arcade`, `club`, `arena`, `race`, `repair-shop`, `market`; also `glass` and `underglass`. `*-door` marks stand in front of a curtain at the back of the hall. `board` is the lower middle of a slate 24 x 10 m; the name IDA is chalked on it in blocks, a prop in front of the wall covers it.

**Props**: `hub:gear`, `hub:piston`. **Blocks**: 800 to 817. Services, events, keys: none.

Test: `node --test "modules/hub/test/*.test.js"`, `node tools/check.mjs hub`, `node tools/shot.mjs --only core,hub --world overglass --out .tmp/x.png`.
