export const meta = {
  name: 'quarterlight-judges-round',
  description: 'Independent judges play a frozen copy like strangers, score it and list what is wrong; an editor verifies and sorts the findings into work packages',
  phases: [
    { title: 'Play', detail: 'judges who built nothing play with real keys and mouse' },
    { title: 'Sort', detail: 'an editor reproduces doubtful findings, merges them and cuts packages per squad' },
  ],
}

// args: { round: 0, frozen: 'absolute path of the copy', exists: 'what can be judged', judges?: ['newcomer', ...], before?: 'scores and findings of the last round', packagesFor?: 'who may be given work now' }
const A = args
const F = A.frozen, B = F.replace(/^([A-Z]):/, (_, d) => `/${d.toLowerCase()}`)

const COMMON = id => `
You are an independent judge. You have not built this product and you owe nobody a kind word: your reputation depends on being right and on being useful. The makers want the truth, not encouragement, and vague praise is worthless to them.
THE PRODUCT: Quarterlight, a 3D multiplayer universe in the browser, run on one's own computer. People join with a name, become someone in a mirror room, arrive in the city of Overglass and above all build their own worlds, alone or together.
WHAT EXISTS AND CAN BE JUDGED: ${A.exists}
WHERE: a frozen copy in ${F} (in Bash: ${B}). Work only there, never in another folder. Do not change its source files; your own notes and pictures go to ${F}/.tmp/${id}/. Never run git or npm install, never open the server to the network (no --lan, no START-LAN.bat), never use a port below 9100, stop only what you started.
HOW TO PLAY: node tools/drive.mjs, run from that folder. "node tools/drive.mjs open ${id}" shows the title screen of a fresh private server, "node tools/drive.mjs ${id}" lists the commands. Only real keys, mouse, touch and gamepad reach the game. It keeps the session open between two calls and tells you what appeared on the screen, what sounded (the page itself is mute), what went wrong and where you stand. Put five to fifteen commands into one call. Look at the pictures through "sheet" (one page with all pictures since the last one) with the Read tool: a judge who has not looked cannot judge. Use "js" only to look up what a person could see anyway. Other agents play on this machine at the same time, so a call may wait a moment for its turn: do not count that against the product, and measure smoothness ("fps") several times before you blame it. Close your sessions at the end.
A player has no source code. Do not read any before you have finished playing and written down your verdict (the README and the guide are for players and hosts, you may read those). The game's own help (F1) is allowed. Afterwards you may look into the code to name the cause of a finding (file and line), if that is quick.
SCALE 0 to 10: 5 is an ordinary web demo, 8 is "I would send this to a friend", 10 is "the best I have seen in a browser". Be strict and use the whole scale. Give the reason for each number: what exactly would make it one point better?
A FINDING says where, what happened, what a person would have expected, how to see it again (the exact commands), and the smallest change that would cure it. Report only what you saw yourself. Severity: "blocker" (a normal player is stuck, loses something or sees it break), "bad" (many will notice and mind), "annoying", "polish". Fifteen good findings beat forty thin ones; do not report the same cause twice.`

const Q = {
  first: 'First impression: title and arrival', beauty: 'Beauty of the city and the worlds', moving: 'Joy of moving', building: 'Joy of building', things: 'Things to do: race, fight, arcade, club, hunt',
  company: 'Company: does it feel shared and alive', clarity: 'Clarity: could a newcomer manage without help', face: 'Interface: legible, consistent, handsome',
  own: 'Originality: a universe of its own, with the spirit of the great stories about virtual worlds and nothing copied from them', trust: 'Trust: safe, robust, honest',
}
const JUDGES = {
  dreamer: {
    title: 'somebody with a long wish', asks: [Q.first, Q.things, Q.building, Q.company, Q.own],
    task: `You play somebody who has long wished for such a place: a universe on one's own computer that people can join and in which they build worlds of their own, with the feeling of the great stories about virtual worlds and nothing copied from them. How it was made does not interest you. It is evening, and you see it for the first time.
Play one whole evening, about ninety minutes of game time: come in, become somebody, look at the city, follow whatever draws you, then build a world of your own until it is lit, then have a friend join ("join Ben") and do things together.
Then hold it against what such a story promises, one by one, and say for each when it arrived and how strongly, or that it did not: a universe that takes your breath away when you first step in; being whoever you want to be; the feeling that thousands could be here; a mystery left behind by its maker that one wants to solve before the others; the great race; the great fight; the dance without gravity; machines and vehicles one is proud of; coins and things worth having; friends one has never met in person; the grey company that wants to own it all, and beating it together; and above all a world of one's own that others visit.
Which three promises are kept so well that you would call somebody over to look? Which one is missing or thin, and what is the ONE thing you would have them add or deepen next? Would you be proud to show it, and in which order would you show it to a friend in five minutes?`,
  },
  newcomer: {
    title: 'the newcomer', asks: [Q.first, Q.clarity, Q.things, Q.company],
    task: `You play two people, one after the other, each in a fresh session. First an impatient one, seventeen years old: clicks and types fast, skips every text, wants to have fun within two minutes, and closes the tab at the first boring half minute (write down when that would have been, then go on). Then a careful one, sixty years old, on a small laptop (--size 1280x720, large text): reads everything, clicks twice on everything, types a very long name, then one in Arabic or Chinese letters, presses Escape at every stage and F5 in the middle of arriving, of making a world and of lighting it.
Play each for as long as a real first evening would last, alone, without a goal given by anybody: about twenty minutes of game time. What does the place offer you by itself? After every success: is there a next thing you want to do? Does the city feel alive although nobody else is there? Note every moment in which you do not know what to do, every word you do not understand, every key pressed in vain.`,
  },
  player: {
    title: 'the player', asks: [Q.things, Q.moving, Q.clarity, Q.face],
    task: `You have played games for twenty years and you know at once whether something feels right. Find by yourself, from the arrival pad and by looking around, everything there is to play: the race, the arena, the arcade hall, the club, the climbing course, whatever else you meet. Play each seriously, several times, with keyboard and mouse: at least three races, five waves of machines and a duel, every cabinet of the arcade three times, a full flight of the course, one Drop in the club. Judge the feel: weight, speed, camera, the answer to every hit and every mistake, the difficulty after five tries, the reason to try again, sounds and light at the right moment, the way back after a defeat. Is the score honest? Is there anything you would play again tomorrow, and what is the best and the worst of all? How long does it take from the pavement to playing? What do you get for it, and what can you do with that?`,
  },
  seeker: {
    title: 'the seeker', asks: [Q.things, Q.own, Q.beauty, Q.clarity],
    task: `You love mysteries and escape rooms. There is a Hunt in this universe: somebody called Ida Arkwright has vanished, and she has left trials. Follow it from the first trace to its end, as far as you can, using only what the game shows you. Never look into files under a folder named "server", into tests or documents: that would ruin the only thing you are here for. Keep a diary: what you saw, what you believed, what you tried, how long each step took, when you were stuck and what got you out. Is each riddle fair, solvable by watching and thinking? Is every answer of the game to a wrong try helpful? Do the places have one strong idea each? Do you want to know who Ida was? If you are really stuck for more than fifteen minutes of play, say so honestly, note what a hint would have to say, and go on elsewhere. The last piece can only be given by somebody else: try it with a second person ("join Ben"), and also find out what somebody does who is alone.`,
  },
  friends: {
    title: 'the three friends', asks: [Q.company, Q.things, Q.clarity, Q.trust],
    task: `You are three people on three screens (open the session with one player, then "join Ben" and "join Cat"; play all three, honestly, each with what they see on their own screen). It is an evening among friends: meet, get into a party, let one of you make a world and bring the others there to build together, play one of the ready games, then go out: a race, waves in the arena, a game in the arcade while the others watch, the club. Every time ask: how many steps does it take until all three are in the same thing? Does somebody ever stand outside and wait without knowing why? One of you comes twenty minutes late, one loses the network for a while, one goes away and comes back the next day (close and open the session with the same data): what do they find? Ask a stranger for help in the city, wrong somebody and make it up again. Give a present. Which moment will you talk about tomorrow, and which one was embarrassing for the product?`,
  },
  builder: {
    title: 'the builder', asks: [Q.building, Q.beauty, Q.face, Q.clarity],
    task: `You have spent years in the best block-building games. Build one thing you would be proud of, by hand, in about an hour of game time: a small street corner with two houses, an arcade on the ground floor with a door that opens, a sign, stairs, a roof garden, lamps, a lamp post that is switched by a button, and a little game in it that a friend could play and win. Use everything the tools offer: shapes, box and line, copy, mirror, symmetry, blueprints, the ground tool, things, wires, plants. Then invite a friend ("join Ben") who builds with you, and let them play your game. Count the clicks for the common things. Say after each quarter of an hour whether the hand still flows, and what interrupted it. Look at your work from the air, from the street, at night and in the rain. What would make you stay up until two at night, and what makes you stop?`,
  },
  art: {
    title: 'the art director', asks: [Q.beauty, Q.first, Q.face, Q.own],
    task: `You have led the art of several stylised 3D games. Look at everything as a photographer would: the title, the arrival, the city at street level in at least ten places and at arm's length from shops, signs, doors and people, from roofs and from below, every world of the house (open the atlas with M), the race track, the arena, the arcade hall, the club, the places of the Hunt, fresh worlds from the lands of the world maker under three skies each, the panels, the lettering. For each: composition, focal point, colour, light and shade, scale against a person, emptiness, repetition, seams, flicker, things that float or cut into each other, readability of signs. Does every place have an idea of its own, and does it still belong to one universe? Take pictures at 1600x900 and compare them side by side on sheets. Rank all places from best to worst. Name the three images that would sell this product, and the three that must never be shown. Say precisely how to repair the weak ones: which light, which colour, which shape, where.`,
  },
  pocket: {
    title: 'the one with a phone and a gamepad', asks: [Q.face, Q.clarity, Q.moving, Q.building],
    task: `You never touch a mouse. First on a phone, lying and upright (--touch --size 844x390, then 390x844): join, dress, walk through the city, talk to somebody, make a world, build a small wall with a window, light the marquee, play one cabinet, drive one race, visit the club. Then with a gamepad on a television (--pad): the same, plus a wave in the arena. Whole tasks, not single taps. Look for: controls hidden under others or under the thumbs, targets too small for a finger, signs that name a key you do not have, things that need a button nobody shows, text cut off, a keyboard that covers what you type, a focus that is lost, dead ends, a camera that fights you. Then half an hour with the keyboard alone, without a mouse. "read" shows covered and tiny controls. Say for each device: could you spend an evening like this?`,
  },
  breaker: {
    title: 'the one who breaks things', asks: [Q.trust, Q.clarity],
    task: `You find what breaks in real life. Two halves. First what ordinary people do: the same account in two tabs; F5 and closing the page during a journey, in the middle of a race, a fight, a cabinet, a trade, while a blueprint is being raised; the server killed like in a power cut while two people build, restarted, gone for a minute; the network gone for 3, 20 and 60 seconds in each of those places; hundred chat lines; texts with 5,000 characters; a forgotten password; deleting an account that owns worlds; quick double clicks on everything that costs something; fifteen changes of world in a row (does the page grow? does it get slower?). Then what a clever fourteen-year-old with the browser console does ("js" and hand-written messages): send in a score never played, win a race without driving, hurt somebody in the city, give oneself coins, walk through walls, open somebody else's private world, build where building is not allowed, read answers of the Hunt, flood the chat, imitate somebody's name. After each: did it work, is anything lost, is it said honestly, and can a person go on without help?`,
  },
  host: {
    title: 'the host', asks: [Q.trust, Q.clarity, Q.face],
    task: `You play somebody who wants to run this for friends on a computer of their own and has never programmed. Begin with README.md and START.bat of the copy, as somebody who has just unpacked the folder: read them, start the thing the way they say (in a hidden window; the copy uses a port of its own if you set it as the guide explains, never 2525), and judge every word on the way until you play. What happens when Node is missing or too old, the port is taken, the folder lies on a path with spaces, the thing is started twice, the window is closed in the middle? Then think of friends in the house. Do NOT open this computer to the network, by no way: not with START-LAN.bat, not with --lan, not with the page Network, not with a button of "Bring friends" that opens the doors. That is not for an agent to decide. Judge what can be read without it: the text of START-LAN.bat, README and guide, the page "Bring friends" while the doors are closed, the questions it asks before it opens them; list the rest under "untested". Then a week of running it: look after the place from inside the game (Front desk, admin console), get rid of a troublemaker, bring back a world somebody has ruined, make a copy of everything and put it back, move the whole thing to another folder, update. Read the guide in docs/GUIDE.md against what really happens. What would make you give up, and what would make you proud to show it to friends?`,
  },
}

const VERDICT = {
  type: 'object',
  properties: {
    story: { type: 'string', description: 'what you did and how it felt, in order, at most 250 words' },
    scores: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, score: { type: 'number' }, why: { type: 'string', description: 'the reason, and what would make it one point better' } }, required: ['question', 'score', 'why'] } },
    timings: { type: 'array', maxItems: 12, items: { type: 'object', properties: { step: { type: 'string' }, seconds: { type: 'number' }, note: { type: 'string' } }, required: ['step', 'seconds', 'note'] } },
    findings: { type: 'array', maxItems: 18, items: { type: 'object', properties: {
      severity: { type: 'string', enum: ['blocker', 'bad', 'annoying', 'polish'] }, where: { type: 'string' }, what: { type: 'string', description: 'what happened and what a person would have expected' },
      again: { type: 'string', description: 'how to see it again' }, cure: { type: 'string', description: 'the smallest change that cures it, with file and line if known' }, picture: { type: 'string', description: 'absolute path, or empty' },
    }, required: ['severity', 'where', 'what', 'again', 'cure', 'picture'] } },
    best: { type: 'array', maxItems: 5, items: { type: 'string', description: 'what must not be lost' } },
    untested: { type: 'array', maxItems: 6, items: { type: 'string' } },
  },
  required: ['story', 'scores', 'timings', 'findings', 'best', 'untested'],
}

phase('Play')
const chosen = A.judges || Object.keys(JUDGES)
// Every judge keeps a whole world open, and a friend's or two: more than a few at once and the memory of the machine is gone.
let free = A.atOnce || 5
const waiting = []
async function slot(work) {
  if (free > 0) free--; else await new Promise(go => waiting.push(go))
  try { return await work() } finally { const next = waiting.shift(); if (next) next(); else free++ }
}
const verdicts = (await parallel(chosen.map((id, i) => () => slot(() => {
  const j = JUDGES[id]
  return agent(`${COMMON(id)}

YOU ARE ${j.title.toUpperCase()}.
${j.task}
Your questions to score, word for word: ${j.asks.map(q => `"${q}"`).join('; ')}.${A.before ? `\n\nWhat was found last time (check whether it is really cured, but trust your own eyes first):\n${A.before}` : ''}`,
    { label: `Judge ${i + 1}: ${j.title}`, phase: 'Play', schema: VERDICT, effort: 'high' }).then(v => v && ({ judge: id, ...v }))
})))).filter(Boolean)
log(`${verdicts.length} of ${chosen.length} judges have reported, ${verdicts.reduce((n, v) => n + v.findings.length, 0)} findings`)

phase('Sort')
const SORTED = {
  type: 'object',
  properties: {
    scores: { type: 'array', items: { type: 'object', properties: { question: { type: 'string' }, average: { type: 'number' }, lowest: { type: 'number' }, reason: { type: 'string', description: 'what holds it down, in one or two sentences' } }, required: ['question', 'average', 'lowest', 'reason'] } },
    packages: { type: 'array', maxItems: 14, items: { type: 'object', properties: {
      lead: { type: 'string', description: 'the squad that owns the files, L01 to L20' }, title: { type: 'string' },
      items: { type: 'array', items: { type: 'object', properties: { weight: { type: 'string', enum: ['must', 'should', 'could'] }, what: { type: 'string' }, again: { type: 'string' }, cause: { type: 'string', description: 'file and line if found, otherwise empty' }, cure: { type: 'string' }, checked: { type: 'string', enum: ['reproduced', 'read in the code', 'taken from the judge'] } }, required: ['weight', 'what', 'again', 'cause', 'cure', 'checked'] } },
    }, required: ['lead', 'title', 'items'] } },
    refused: { type: 'array', maxItems: 20, items: { type: 'string', description: 'finding, and why it is wrong, a matter of the test tool, or not worth it' } },
    bigger: { type: 'array', maxItems: 8, items: { type: 'string', description: 'something no single repair cures: a wish or a weakness of the whole, for the director' } },
  },
  required: ['scores', 'packages', 'refused', 'bigger'],
}
const sorted = await agent(`You are the editor of a panel of judges. They played a product called Quarterlight in a frozen copy at ${F} (in Bash: ${B}). Your job: turn their reports into work that can be handed out.
1. Read all findings. Merge what has the same cause.
2. Test what is severe, surprising or contradicted by another judge: play it again with node tools/drive.mjs from the frozen copy ("node tools/drive.mjs open editor", then "node tools/drive.mjs editor" lists the commands), or read the code. Refuse what is wrong, what comes from the test tool or from a busy computer, and what is only taste, and say why. Find the cause in the code (file and line) for as many as you can: that saves the repairer most of the time.
3. Cut packages, one per squad that owns the files (docs/CONTRACT.md in the copy lists who owns what; modules/<id>/module.json names the squad). ${A.packagesFor || ''} Give each item a weight: "must" (people get stuck, lose something, or the first ten minutes suffer), "should", "could". Say the cure precisely, in terms of what the player sees.
4. Keep the big things that no repair cures for "bigger".
Do not change source files, never run git, close your sessions at the end. Notes go to ${F}/.tmp/editor/.

THE REPORTS
${JSON.stringify(verdicts, null, 1)}`,
  { label: 'Editor', phase: 'Sort', schema: SORTED, effort: 'high' })

return { round: A.round, verdicts, sorted }
