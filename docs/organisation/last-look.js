export const meta = {
  name: 'quarterlight-last-look',
  description: 'Three agents who built none of it look at how the last five packages work together: an evening with a friend, a host who follows the README, a sceptical reader',
  phases: [{ title: 'Last look', detail: 'one evening for two, one host with a fresh copy, one reader of the whole change; nobody changes the project' }],
}

// args: { frozen: 'absolute path of a copy that nobody changes', commit: 'its commit', since: 'the commit the last jury played' }
const ROOT = args.frozen

const COMMON = `
You work in ${ROOT}, a frozen copy of the finished platform (commit ${args.commit}). Begin every Bash command with cd "${ROOT}". Quarterlight is a locally hosted, browser-based 3D multiplayer universe: people join, become someone, arrive in the city of Overglass, play, and above all build their own worlds together.
You built none of it. READ FIRST, quickly: README.md, docs/GUIDE.md, docs/CONTRACT.md (rules, budgets, and the lists of what judges and readers taught us), and the README.md of the modules you look at. docs/DIRECTOR.md, last section, says what changed in the last round.

WHY YOU ARE HERE
Since the last jury (commit ${args.since}) five packages of cures went in at the same time, each checked on its own by somebody else: ready games among friends (modules/logic, build), the Collectors and the Hunt (folk, hunt), arrivals, party and the coin (worlds, social, economy), race, flights and connection (race, motion, net), the Pit and the arcade (arena, arcade). The director changed the kernel, the first steps (shell) and the sky. All 2,537 tests are green and six played journeys are complete. What nobody has looked at is how the packages behave TOGETHER. The last journey found one such fault an hour ago: a question of the party was announced twice, its card was replaced by a twin, and the twin took no key for half a second. That one is cured. Look for its relatives: one key that two parts want in the same moment, one event that is told twice or by two voices, a card that covers another one that runs out, a state that one part sets and another never clears, coins paid twice or not at all, somebody who is left behind or stuck.

KNOWN, AND LEFT ON PURPOSE. Do not report these again:
the password card comes only in the city; the first arrival loses about 300 ms in pieces; 15 to 60 s until the first Collector comes; the hall of the Repair Shop draws up to 398 of 450 calls; V switches the atlas between sky and list, so a typed word that begins with V loses that letter; near Fen, E does not give up a race; Escape with a frame of Select in the hand opens the menu; somebody outside the party with a panel open only hears that a world is lit; after a crash people may be announced once more; when the asker at a machine for two leaves, the question goes without a word; "Show me the way" of the journal stays during a great evening; whoever has the card of the Pit first cannot answer a later question of the Ring or the Lot by key for up to 20 s; on an upright phone a hint may lie under Emotes and the buttons for a carried piece take three rows; a Raising or a moved piece may stand half a metre above half-height ground; a freed door rests 3 s; whoever starts a round while a friend elsewhere in a small world ignores the card waits up to eight seconds; the result card of a race stays eleven seconds for a pedal that is never let go of; the great evening takes four to five minutes alone.

HOW TO WORK HERE
Change nothing in the copy except files under .tmp/<your id>/ (scripts, pictures as .jpg). Never touch the original this copy was made from, or anything else outside this folder. Never run git commands that write, never npm install. Stop only processes you started, by their id. Never use a port below 9100. Never open a server to the network: no --lan, no START-LAN.bat, and no page or button that opens the doors ("Bring friends", the page Network): that is not for an agent to decide. No web pages, no downloads, nothing that costs money.
Play with node tools/drive.mjs: "node tools/drive.mjs open <your id> --as Ada --size 1280x720 --keep 30" starts a private server and a hidden browser, "node tools/drive.mjs <your id>" lists all commands (shot, sheet, press, key, click, walk, face, hold, wait, until, read, js, around, "join Bob", "Bob: ...", size, reload, server kill/start), "node tools/drive.mjs close <your id>" ends it. Use real keys and clicks for what a player does; js only to look, or to shorten a way that is not the point. Look at your pictures (Read tool). At most two browsers at once for each of you, and close them when you are done. On a machine this busy a picture can be slow: something that is only late by a second is no fault.
Write files with the Write tool, not through shell heredocs (they lose backslashes here).

WHAT COUNTS
Only what is really wrong, seen or proven by you: something that breaks, loses, lies, blocks, pays wrongly, contradicts itself, or that a player would curse. No wishes, no new features, no matters of taste, nothing you only suspect from reading: play it or write a small script against a real server (tools and tests show how) until you know. If you find nothing in a place, say that you looked and how. An honest "nothing" is worth more than a weak finding. Report in English, short and exact, at most 90 minutes of work.`

const FOUND = {
  type: 'object',
  properties: {
    did: { type: 'string', description: 'what you did, in order, in at most 200 words' },
    findings: { type: 'array', maxItems: 12, items: { type: 'object', properties: {
      title: { type: 'string', description: 'the fault in one sentence' },
      weight: { type: 'string', enum: ['breaks', 'wrong', 'annoys'], description: 'breaks: loses something, blocks somebody or pays wrongly. wrong: says or shows something untrue, or a key does not do what stands there. annoys: works, but a player would curse' },
      where: { type: 'string', description: 'file and line of the cause, or the place in the game when you do not know the cause' },
      again: { type: 'string', description: 'exact commands or steps that show it' },
      proof: { type: 'string', description: 'what you saw: words, numbers, path of a picture or script. How often of how many tries' },
      cure: { type: 'string', description: 'the smallest change that would remove the cause' },
    }, required: ['title', 'weight', 'where', 'again', 'proof', 'cure'] } },
    fine: { type: 'array', maxItems: 25, items: { type: 'string', description: 'what you tried hard and what holds' } },
    not: { type: 'array', maxItems: 10, items: { type: 'string', description: 'what you could not try, and why' } },
  },
  required: ['did', 'findings', 'fine', 'not'],
}

const people = [
  { id: 'eve', label: 'an evening for two', task: `YOUR ID: eve. You are two friends for one evening. Ada has played for some days (give her a past quickly: finish or send away the first steps, a race, some coins, a world of her own), Ben comes for the first time ever and does what the platform tells him.
Play the evening in one go, both on the screen all the time, and look at BOTH screens at every step (read and pictures), because the faults sit where two things happen to two people at once. Among it, in an order that comes naturally:
- Ada builds in her own world when Ben comes to the server for the first time. He is still in his first steps, his lesson about the grey hood and Ida's telephone while she asks him to come, invites him into her party, sends a friend request, gives him a present. What stands on his screen, what do Y and N answer, and is every card still answerable?
- They travel as a party into the city, a house world and her world; one says Stay; one is in the middle of building, a round, a race, a fight, a dialogue, a panel when the other moves on. Ada lights her world while Ben stands beside her, while he is in the city, while he races.
- Ada makes him a builder. Ben puts down a ready game; both play Hold the Lamp, Stray Sparks and a run in it. One undoes the game while the other plays it.
- A race: it is Ben's very first one and not Ada's. Who waits for whom, what does each card say, Y and N on the card, "Again" by both at once, one leaves in the middle.
- The Pit: Ben new, Ada not. Waves, plate, Continue, one falls, one leaves by the plate while the other stays, what each of them is paid (compare with the sums on the screen and in the history of coins).
- A machine for two in the arcade, tickets, coins.
- The bell for a raid and the great evening while one of them is somewhere else, in a race or in the lesson.
- F5, a cut connection (js or the tool's own way) and a restart of the server in the middle of three of these.
Keep a list of every message that came twice, contradicted another one or stayed after it had become untrue.` },
  { id: 'host', label: 'a host who follows the README', task: `YOUR ID: host. You are somebody who has got this folder from a friend, knows nothing about programming, and does exactly what README.md and docs/GUIDE.md say, word by word, on their own computer. You are the first person who ever opens it here, and will look after it for others.
Make a fresh copy for yourself: git clone of ${ROOT} into .tmp/host/My Quarterlight (a space in the name), with no node_modules. Start it like a double-click would (cmd.exe /d /c ".\\\\START.bat --port 9191 --no-open" with the folder as working directory; it asks once whether it may fetch its parts from registry.npmjs.org: answer Y, that download is allowed). Then open http://127.0.0.1:9191/ in a browser of your own (playwright-core with channel msedge, headless, as tools/ do it; tools/drive.mjs always starts a server of its own, so write a small script or look whether it can be pointed at a running one).
Do as the first account: name, mirror, city, the first steps, password and recovery code, the control room with every page that does not open doors, a world of your own, twenty blocks, light it, a copy by hand, "Close for tonight", start again, sign in again, everything still there? A second double-click while it runs. Another program on the port. Kill the server process in the middle of building: does the launcher bring it back, and what does the page say? The three ways back in when the password is forgotten. The five steps to a new version (docs/GUIDE.md): a second fresh clone, data moved over, everything still there, still the host? A second person in a second browser: not a host, can join your world, is sent out, comes back. Go through the table "Something is wrong". Try everything in the README and the guide that has a button, a key or a command, except what opens the doors to the network, and note every sentence that is not true, every step that is missing, every word a beginner would not understand.
At the end look at the size of data and at what is left running: nothing may be left after the window is closed. Close everything you started.` },
  { id: 'reader', label: 'a sceptical reader', task: `YOUR ID: reader. You are a sceptic who reads code and believes nothing. Read the whole change since the last jury: git diff ${args.since}..HEAD -- modules client server shared tools (about 1,450 new lines in 130 files, docs and tests apart; read the tests too where they claim something). For every changed place ask how it meets the other changed places and the old ones:
- Keys: list every input.action on Y, N, E, R, B, Q, X, the Pad buttons and Enter with its when() and priority, and look for moments in which two of them apply at once and the wrong one wins, or none does. tools/check.mjs knows only the crude cases.
- Messages and events: which handler answers the same server message or bus event twice, which one is still subscribed after the thing is over, which request has a side effect it should not have (the last fault was "social.party.get", which repeats every open card)?
- Server verbs that are new or changed (social.elsewhere, worlds.see, arrivals, the party's ride with the coin, joining a round from afar in a small world, "Continue" for several people, tickets by score, coins per wave, the pause of a stalled race, rests in the arcade): what does a page get that lies, repeats itself, sends it at the wrong moment, or belongs to somebody blocked, sent out or not invited into a private world? Can anybody be moved, named or paid against the rules of docs/CONTRACT.md and the README of the module?
- Time and clean-up: timers, onUpdate, listeners and marks that stay after leaving a world, after a lost connection, after the module is switched off; work per frame that grew.
- Money: every place that pays coins or tickets after the change; can one deed be paid twice, or the most a day can bring be passed?
Prove each suspicion with a small script or test against a real server in this copy (tests/ and modules/*/test show how to start one; node tools/test.mjs <file> runs a test), or drop it. Suspicions you refuted go into "fine", with one word how.` },
]

phase('Last look')
const found = await parallel(people.map(p => () => agent(`${p.task}\n${COMMON}`, { label: p.label, phase: 'Last look', schema: FOUND, effort: 'high' }).then(r => r && { id: p.id, ...r })))
return found.filter(Boolean)
