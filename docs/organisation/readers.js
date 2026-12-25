export const meta = {
  name: 'quarterlight-readers',
  description: 'Twelve readers go through the code of the whole platform for what nobody sees while playing until it hurts; an opponent for each tries to refute every finding by trying it out',
  phases: [
    { title: 'Read', detail: 'one kind of risk and one part of the code each' },
    { title: 'Refute', detail: 'every finding is tried out by somebody who wants it to be wrong' },
  ],
}

// args: { frozen: 'absolute path of a copy that nobody changes' }
const COPY = args.frozen
const COMMON = id => `
Quarterlight is a locally hosted, browser-based 3D multiplayer universe: people join by name, arrive in the city of Overglass, build their own worlds together, and play a race, an arena, an arcade, a club and a mystery called the Hunt. Node 24, plain ES modules, ws, node:sqlite, three.js. The server decides everything that is worth something.
WHERE: a frozen copy in ${COPY}. Nobody changes it, and neither do you: no source file is edited, no git, no npm install. Your own scripts and notes go to ${COPY}/.tmp/${id}/ (write them with the Write tool, heredocs lose backslashes here).
START WITH docs/CONTRACT.md (the rules, "What the judges taught us"), types/kernel.d.ts (the API) and the README.md of the modules you read. docs/squads/*.md say what a squad meant to build.
HOW TO TRY SOMETHING OUT: small Node scripts and tests with tools/testkit.mjs (it starts a real server with real clients on a free port; see how modules/*/test/*.test.js use it, "node tools/test.mjs <file>" runs one file), or node tools/drive.mjs from that folder ("node tools/drive.mjs open ${id}", then "node tools/drive.mjs ${id}" lists the commands), a hidden browser with real keys.
Three browsers draw at once on this machine at most, so use one only where nothing else proves it. Never use a port below 9100, never open a server to the network (no --lan), stop only what you started.`

const FINDINGS = {
  type: 'object',
  properties: {
    read: { type: 'string', description: 'what you read completely, what only in part, what not at all' },
    findings: { type: 'array', maxItems: 14, items: { type: 'object', properties: {
      title: { type: 'string' }, severity: { type: 'string', enum: ['severe', 'bad', 'small'], description: 'severe: something of value is lost, doubled, leaked or the server stops; bad: a player is stuck or misled; small: the rest' },
      file: { type: 'string', description: 'path from the root of the project, with line' }, scenario: { type: 'string', description: 'who does what, in which order, and what comes out wrong' },
      proof: { type: 'string', description: 'how you know: the lines that lead there, or what a script of yours showed' }, cure: { type: 'string', description: 'the smallest change that cures the cause' },
    }, required: ['title', 'severity', 'file', 'scenario', 'proof', 'cure'] } },
    good: { type: 'string', description: 'what you looked for and found done right, at most 100 words' },
  },
  required: ['read', 'findings', 'good'],
}
const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: { type: 'array', items: { type: 'object', properties: {
      title: { type: 'string', description: 'the title of the finding, word for word' }, verdict: { type: 'string', enum: ['confirmed by trying it', 'confirmed by reading', 'refuted', 'cannot tell'] },
      severity: { type: 'string', enum: ['severe', 'bad', 'small'] }, module: { type: 'string', description: 'the folder that holds the cause, for example modules/economy or server/kernel' },
      file: { type: 'string', description: 'with line' }, why: { type: 'string', description: 'what you did and what came out' }, cure: { type: 'string', description: 'the cure you would give, corrected where the reader was wrong' },
      test: { type: 'string', description: 'path of the script or test that shows it, or empty' },
    }, required: ['title', 'verdict', 'severity', 'module', 'file', 'why', 'cure', 'test'] } },
    found: { type: 'array', maxItems: 6, items: { type: 'object', properties: { title: { type: 'string' }, severity: { type: 'string', enum: ['severe', 'bad', 'small'] }, module: { type: 'string' }, file: { type: 'string' }, why: { type: 'string' }, cure: { type: 'string' } }, required: ['title', 'severity', 'module', 'file', 'why', 'cure'] },
      description: 'what you came across yourself while trying, and tried out' },
  },
  required: ['verdicts', 'found'],
}

const READERS = [
  { id: 'R1', title: 'Money', where: 'server/kernel/wallet.js, inventory.js, kv.js, scores.js, db.js; modules/economy (server and shared, the client of trade and shop); then every place in any module that pays, charges, gives or takes something (search for the wallet, tickets, inventory, badges, claims)',
    ask: `Can coins, tickets, things, badges, wearables or quarters be doubled, lost, or got without earning them? Think of two requests at the same moment, the same request twice, a trade in which one side leaves, a shop whose owner takes the thing away while somebody buys it, a server that is killed between two writes, an account that is deleted in the middle, negative and huge numbers, a daily limit around midnight and with a clock that is set back, rewards that every module pays once ("paid", "claimed") and what happens when two of the same person's tabs earn them together, a guest who becomes an account.` },
  { id: 'R2', title: 'Doors and rights', where: 'server/kernel (worlds*.js, rooms*.js, room*.js, builder.js), modules/worlds/server, modules/build/server, modules/terrain/server, modules/logic/server (who may wire and start), modules/core/server, modules/net/server (copies of a full world), modules/social/server (party)',
    ask: `Who gets in where they may not, and who changes what they may not? Private worlds: do their name, picture, visitors, chat, position of players, snapshots, blueprints or search results leak to strangers? Rights to build that are taken away while somebody builds; every single way that changes a world (blocks, things, wires, earth, blueprints, rewind, music, tracks, shops): does the server ask for the right each time? Copies of a full world: which one is the true one, can work done in a copy vanish? Bans, kicks, invitations, the owner who is away, worlds that are deleted while people stand in them.` },
  { id: 'R3', title: 'People and their secrets', where: 'server/kernel/http.js, users*.js, net.js; modules/accounts (server, client), modules/social/server, modules/ops/server; and every place in any client that puts text of another player into the page',
    ask: `Passwords, recovery codes, sessions, cookies, attempts to guess them, taking over a name; what a request without or with another person's session may do; what the server tells about people to those who should not know (blocked, reported, invisible, offline, address, device). Text of players: names, chat, letters, signs, world descriptions, guest books, shop labels, drawings: can any of it become markup, style, a link, a broken layout, or break the screen of others (length, direction marks, control characters)? Reports, mutes, bans: do they hold after a reconnect, in another world, by letter, by voice? What can a clever fourteen-year-old with the console do to others?` },
  { id: 'R4', title: 'Saving and the line', where: 'server/kernel (db.js, room-save.js, room-stream.js, room-snap.js, room-edits.js, net.js, index.js, modules.js, generator*.js), client/kernel (net.js, travel.js, voxels*.js where they meet the server), modules/net, modules/ops, tools/lib-start.mjs, lib-launch.mjs, START.bat',
    ask: `When is work lost? The server is killed, stopped, restarted, the disk is full, the file is locked by a copy program or a virus scanner, a backup runs while somebody builds, a copy is brought back while people are inside, a new version opens old data. Order of messages: what if an answer arrives after the player has left, two reconnects cross, a world is entered twice, edits arrive while the room is being unloaded? Things that grow without end: maps, timers, listeners, files, rows, log. A single bad message or a slow client: does it hold up everybody else? What stops the server altogether?` },
  { id: 'R5', title: 'Race and arena', where: 'modules/race and modules/arena: server and shared completely, then the client',
    ask: `Rounds that never end or never begin, players who are left outside, results that are wrong or can be invented, prizes for nothing. Somebody leaves, reconnects, falls, dies, changes the world, opens a menu, or is thrown out in every state of a round; two rounds at once; one player against nobody; a tie; the last one; bosses; a lift that nobody ends. Numbers that depend on the speed of the computer. What one player's slow line does to the others.` },
  { id: 'R6', title: 'Arcade and games of one\'s own', where: 'modules/arcade and modules/logic: server and shared completely, then the client',
    ask: `Can a score be sent that was never played (how does the server check a run, and where are the gaps)? Queues at a machine, matches for two, somebody who leaves in the middle, a cabinet that stays broken. In worlds of one's own: circuits that run wild, loops, a thousand gates, timers that go on after the world is empty, boards and doors that end in a state nobody can leave, kits placed over each other, a game that two people start together, what a visitor may press, what happens to a running game when the owner changes the wires.` },
  { id: 'R7', title: 'The Hunt, the people of the city, and the city', where: 'modules/hunt, modules/folk, modules/hub, modules/core: server and shared completely, then the clients of hunt and folk',
    ask: `Can the Hunt get stuck for one player, for a group or for the whole server for ever? Every trial with somebody who leaves, comes back, comes late, has already won; the fourth quarter that can only be given (given twice, given and taken back, to somebody who has it, by somebody who then deletes the account); the finale played by two at once; the order of the winners. Do answers or places of hidden things reach the browser before they should? Favours that cannot be finished, that pay twice, a raid that never ends or meets nobody, companions that are lost, crowds that grow. The tram and moving things with people on them.` },
  { id: 'R8', title: 'The heart of the browser', where: 'client/kernel completely (without the tests)',
    ask: `What grows with every change of world (listeners, timers, textures, geometries, programs, sound nodes, DOM)? What is left running when a world is left in the middle of something? Errors that end the picture for ever: one exception in a callback, a lost graphics context, a page that was asleep for an hour, a window made very small, zoom of the browser, a second screen with another density, a tab in the background. Keys that stay pressed, a mouse that stays caught, focus that is lost, input that reaches two receivers. Work or garbage in every frame that is not needed. Sums that go wrong far away from the origin or after days of uptime.` },
  { id: 'R9', title: 'Panels and people in the browser', where: 'the clients of modules/shell, avatars, accounts, social, ops, economy',
    ask: `Panels that show something old, forget what was typed, send twice, or stay open where they make no sense; errors of the server that nobody shows or that are shown as code; lists with thousand entries; what happens when an answer comes after the panel was closed or the world was left; handlers that are added again each time; keyboard, gamepad and screen reader (roles, names, focus); numbers, dates and plurals; the first and the last element, the empty list. Voice: microphones that stay open, people who hear each other although they should not.` },
  { id: 'R10', title: 'Building in the browser', where: 'the clients and shared parts of modules/build, logic, worlds, terrain, and server/kernel/room-edits.js, props.js',
    ask: `Is anything a player built ever lost, doubled or changed without their will? Undo and redo after a friend changed the same place, after a refusal by the server, after a change of world, a reconnect, a rewind; blueprints larger than what is loaded, turned and mirrored blocks, blocks at the edge and at the top of the world, things on blocks that vanish, wires to things that are gone; what the browser believes and what the server knows: do they ever part, and does it heal by itself? Limits: how much at once, and what is said when it is too much?` },
  { id: 'R11', title: 'Moving, sound, weather, city', where: 'the clients and shared parts of modules/motion, club, atmos, net, hub, and shared/physics.js, client/kernel/player*.js, camera*.js',
    ask: `Places and moments in which a body is stuck, falls for ever, hangs in the air, is thrown out of the world or is pulled back again and again by the server (what do the two sides compute differently?). Movement modes that are not left cleanly (seat, swim, glide, ride, fly, chute, held). Things that move with people on them. The camera in narrow places. Sound: nodes that are never freed, loops that go on in the next world, two pieces of music at once. Weather and light: values out of range, jumps at midnight. Work in every frame that is not needed on a small laptop.` },
  { id: 'R12', title: 'Every word', where: 'all texts a player can read, in all modules and the kernel (labels, hints, messages of the server, help pages, signs, dialogues of the people of the city, tapes of Ida), README.md, docs/GUIDE.md, START.bat',
    ask: `Collect the texts with a script of your own, then read them all as a careful editor who has docs/BIBLE.md beside them. What is no longer true (compare numbers, keys, names of places, prices, times and ways with the code)? Where are two names for one thing, or one name for two? What is unclear, too long for the moment in which it is read, out of voice, unkind, unintentionally funny, wrong English? Is a key written into a sentence instead of asking for the sign of the device in use? Does anything remind of an existing film, game, book or brand by name, figure, place or quotation (that would be severe)?
Do a favour to the repairer: give the exact old and the exact new sentence. For this list "bad" means misleading, "small" means it reads badly.` },
]

const results = await pipeline(READERS,
  r => agent(`You are reader ${r.id}, "${r.title}". You read code that others have written, to find what goes wrong before a player does. You have no stake in it.
${COMMON(r.id)}

YOUR PART OF THE CODE: ${r.where}.
YOUR QUESTIONS: ${r.ask}

Read whole files, not excerpts, beginning where the most is at stake; follow a value from where it comes in to where it is written down. Tests, styles and pictures can be left out. When something looks wrong, follow it to the end: is it caught somewhere else, does the kernel forbid it? Where a small script can decide it, decide it.
A finding is something that happens to a real person in a real situation, with the lines that prove it. No matters of style, no "could be more robust", nothing you have not followed to its end. Ten that are true are worth more than thirty that might be. If a part is clean, say so: that is a result as well.`,
  { label: `${r.id}: ${r.title}`, phase: 'Read', schema: FINDINGS, effort: 'high' }),

  (got, r) => got && (got.findings.length === 0 ? { id: r.id, title: r.title, ...got, verdicts: [], found: [] } : agent(`You are the opponent of reader ${r.id}, "${r.title}". The reader claims that the following is wrong with this code. Your job is to refute it: assume the reader has overlooked something, and look for it.
${COMMON(`${r.id}x`)}

THE CLAIMS
${JSON.stringify(got.findings, null, 1)}

For each claim: read the code around it yourself, also what comes before and after (guards in the kernel, limits, a check on the other side), then try it out: a script against a real server where the server is concerned, a hidden browser where only the page can show it. "confirmed by trying it" is what you should aim for with everything severe or bad; "confirmed by reading" only where trying is out of proportion; if it does not happen, "refuted", and say what prevents it; if you cannot decide, "cannot tell".
Correct the severity and the cure where the reader is wrong: the smallest change that cures the cause and breaks nothing else. Keep the scripts that show a fault: the repairer will turn them into tests. What you come across yourself while trying, put into "found", but only if you have tried it.`,
    { label: `${r.id}x: tries to refute ${r.title}`, phase: 'Refute', schema: VERDICTS, effort: 'high' })
    .then(v => ({ id: r.id, title: r.title, ...got, verdicts: v?.verdicts ?? null, found: v?.found ?? [] }), err => ({ id: r.id, title: r.title, ...got, verdicts: null, found: [], error: String(err?.message ?? err) }))),
)
const all = results.filter(Boolean)
log(`${all.reduce((n, r) => n + r.findings.length, 0)} findings, ${all.reduce((n, r) => n + (r.verdicts ?? []).filter(v => v.verdict.startsWith('confirmed')).length, 0)} confirmed, ${all.reduce((n, r) => n + r.found.length, 0)} more found while trying`)
return { readers: all }
