# The organisation

Quarterlight was made by an organisation of AI agents: one director, twenty leads (L01 to L20) and a hundred workers (W01.1 to W20.5), five under each lead. The director answers to the person this was made for, decides what is left open, and puts everything together.
A lead answers to the director, a worker to the lead.

| | Squad | Folder | Its five workers, .1 to .5 |
| --- | --- | --- | --- |
| [L01](../squads/L01.md) | World Engine | `modules/terrain` | Sculpting, the tool Ground, Long Country · The far view · The wave of light, First Light · Speed: draw calls, meshing, light, streaming · Materials and blocks |
| [L02](../squads/L02.md) | Atmosphere: the sky is the mood | `modules/atmos` | Skies and photo mode · Weather · Water · Spectacle and effects · The picture |
| [L03](../squads/L03.md) | Movement: moving is play in itself | `modules/motion` | Glider · On foot and on lines · Coin line and weight · Camera and controls · The Proving Stairs |
| [L04](../squads/L04.md) | Avatars: be anyone | `modules/avatars` | Wearables · Mirror room · Emotes · Faces · Dyes, gear, crowds |
| [L05](../squads/L05.md) | Build Tools | `modules/build` | Placing, the bar, sound and light · Selecting, copying, stamp, symmetry · The shelf, slots, eyedropper, things · Blueprints and the Raising · History, cursors, brush and earth |
| [L06](../squads/L06.md) | No-code logic: anyone can make a game | `modules/logic` | Engine and circuits · Wires and shelf · Triggers and answers · Movers · Games |
| [L07](../squads/L07.md) | Worlds | `modules/worlds` | World maker, guest book · Keeping a world · Atlas and page · Coin and chute · Six worlds |
| [L08](../squads/L08.md) | Realtime | `modules/net` | A hundred people · Lost and back · Hostile clients · Together · Load and numbers |
| [L09](../squads/L09.md) | Accounts and Safety | `modules/accounts` | Your name · Cards · Badges · Safety · Privacy |
| [L10](../squads/L10.md) | Social and Rows | `modules/social` | Chat · Friends · Parties and Rally · Rows · Letters and voice |
| [L11](../squads/L11.md) | Economy: things worth having | `modules/economy` | Bag · Stalls · Workbench · Dealing · Artifacts |
| [L12](../squads/L12.md) | Overglass | `modules/hub` | Streets · Doors and names · Voice and landmarks · Street life · Above and below |
| [L13](../squads/L13.md) | The Hunt | `modules/hunt` | Journal, High Board, the gift · Nerve · The Repair Shop, Memory · The Unfinished World, Craft · Traces, plaque, last cabinet |
| [L14](../squads/L14.md) | Racing | `modules/race` | Driving · The Mile and the land · Garage and city front · Race control · Builders' kit, HUD, sound |
| [L15](../squads/L15.md) | The Breakers | `modules/arena` | Rules, stakes, yard · Arms · The Pit · Ring and Lot · Bosses, kit |
| [L16](../squads/L16.md) | The Tuppenny | `modules/arcade` | Machines · Three games of the hand · Three games of the head · Tables, tickets, prizes, WRONG NUMBER · The hall, the front, the broken cabinet |
| [L17](../squads/L17.md) | Sound and The Float | `modules/club` | Sound · Music · The Float · Lanes · Instruments, busker, door |
| [L18](../squads/L18.md) | Interface: the shell | `modules/shell` | HUD · First steps · Moments and help · Comfort · Small screens and review |
| [L19](../squads/L19.md) | Living World | `modules/folk` | The street · The talk · Companions · Favours and small life · The Collectors |
| [L20](../squads/L20.md) | Operations | `modules/ops` | Launcher and doors · Copies and the tape · Control room · Handbook and quick tests · Journeys and report |

What each of them had to build stands in `docs/squads`, how the squads fit together in [SQUADS.md](../SQUADS.md), what happened day by day in [DIRECTOR.md](../DIRECTOR.md), and what the judges said in [BENCHMARKS.md](../BENCHMARKS.md).

## How it works

1. **A wave** ([wave.js](wave.js)). The lead plans, writes the skeleton and cuts the work into five packages with files of their own. Five workers build at the same time. The lead puts it together, plays it and repairs it. Afterwards somebody looks after the whole wave.
2. **A jury** ([jury.js](jury.js)). Strangers who built none of it play a frozen copy with real keys, each with a character of their own: the newcomer, the builder, three friends, the one with a telephone, the one who breaks things. They give scores with reasons. An editor plays the doubtful findings again and cuts the rest into packages.
3. **Readers** ([readers.js](readers.js)). They look in the code for what nobody sees while playing until it hurts. An opponent for each tries to refute every finding by trying it out. Only what survives is repaired.
4. **Repairs** ([repairs.js](repairs.js)). One repairer for each package, no two in the same files. Then somebody else checks every cure in the running game and may put it right. New things are built in the same way.
5. **A last look** ([last-look.js](last-look.js)). How do the packages work together that were each checked alone? This is the one of 25 December, as an example.

Between two steps the director reads every report, tries what was said, runs all tests and saves.

## How many it took

The hundred workers each had their turn in the three waves. With the leads, judges, readers, repairers and checkers it came to 473 agents in 27 runs. Two more read the director's own code.

| | What | Agents |
| --- | --- | --- |
| 22 Dec | Council: twenty leads propose name, world and rules, three judges score them | 23 |
| 22 Dec | Three judges who had seen nothing choose the name | 3 |
| 22 Dec | The kernel: eleven leads and somebody who puts it together | 12 |
| 23 Dec | Wave 1, people and building: eight squads. Some agents were cut off in the middle, and their work was taken up again | 65 |
| 24 Dec | Jury 0: six strangers and an editor | 7 |
| 24 Dec | Wave 2, depth: six squads | 43 |
| 24 Dec | Repairs after jury 0: fourteen, each checked by a second | 28 |
| 24 Dec | Wave 3, places and adventures: six squads | 43 |
| 24 Dec | The card for after the first ten minutes, and the first minute of building | 4 |
| 24 Dec | Twelve readers of the whole code, and an opponent for each | 24 |
| 24 Dec | Repairs from the readers, first part: eleven and eleven | 22 |
| 24 Dec | A faster start: three who build, one who measures | 4 |
| 24 Dec | Repairs from the readers, second part: three and three | 6 |
| 24 Dec | Every sentence, the story and the money read once as a whole | 16 |
| 24 Dec | A voice for the other side, and three old faults of the picture | 6 |
| 24 Dec | Jury 1: ten strangers and an editor | 11 |
| 25 Dec | "Alone is not empty": 28 steps, each with a second pair of eyes | 56 |
| 25 Dec | Six readers of the new code, and their opponents | 12 |
| 25 Dec | Jury 2, a start with ten at once: stopped, their pages filled the memory | 10 |
| 25 Dec | Jury 2: ten strangers and an editor | 11 |
| 25 Dec | Repairs from the readers: four and four | 8 |
| 25 Dec | Repairs after jury 2: fifteen and fifteen | 30 |
| 25 Dec | Jury 3: five strangers | 5 |
| 25 Dec | The last small repairs: five and five | 10 |
| 25 Dec | The last look: how the last packages work together | 3 |
| 29 Dec | Before it went public: four readers with different eyes, and their opponents | 8 |
| 29 Dec | The last look at what goes public: what is private, the change itself, a stranger | 3 |

## What we would do the same way again

- **Whoever built something does not judge it.** In the last round of repairs not one of the five packages was whole before somebody else had looked at it.
- **No two in one file.** Whoever needs something from another folder writes down the exact line and asks for it. Fourteen agents could work in one folder at the same time without a version of its own for each.
- **A finding needs a proof, a cure needs a test that fails without it.** Of the 120 findings of the first twelve readers the opponents confirmed 117 by trying them out and refuted one. Whoever knows that it will be tried looks twice.
- **Judges play a copy that stands still.** Otherwise they judge what is being repaired at that moment.
- **The machine is the limit, not the number of agents.** Three pages that draw at once are enough for a laptop. Everybody waits for a turn (`tools/lib-lock.mjs`).

## To call it together again

The five scripts are for the tool *Workflow* of Claude Code. Open the folder of Quarterlight there and say, for example: *Run a jury with docs/organisation/jury.js on a frozen copy of the current state.* What a script wants to know stands in its line `args`.
It costs a part of what your plan with Claude allows: the last round of repairs, ten agents for 85 minutes, used 2.4 million tokens. Nothing in Quarterlight itself needs an agent.
