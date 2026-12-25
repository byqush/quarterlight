export const meta = {
  name: 'quarterlight-repairs',
  description: 'Cures what the last five strangers found, one agent per package, each checked by somebody else',
  phases: [
    { title: 'Repair', detail: 'one agent per package, each in its own files' },
    { title: 'Check', detail: 'somebody else plays and reads every cure and tries to break it' },
  ],
}

// args: { root: 'absolute path of this project', round, state, others, agreements, atOnce, chains: [{ id, steps: [{ id, kind: 'repair' | 'build', lead, title, module, files, note?, items?, brief?, done? }] }] }
const A = args
let free = A.atOnce || 10
const waiting = []
async function slot(work) {
  if (free > 0) free--; else await new Promise(go => waiting.push(go))
  try { return await work() } finally { const next = waiting.shift(); if (next) next(); else free++ }
}
const ROOT = A.root

const COMMON = `
You work in ${ROOT}. Quarterlight is a locally hosted, browser-based 3D multiplayer universe: people join, become someone, arrive in the city of Overglass and above all build their own worlds together.
READ FIRST: docs/CONTRACT.md (rules, tools, budgets, folders, and above all the four lists "What the judges taught us", "What the readers taught us", "What ten more judges taught us", "What the second jury taught us"), docs/BIBLE.md (voice and look: every word a player reads obeys it), types/kernel.d.ts (the API), and the README.md of the modules you work on. What the story says stands in docs/STORY.md: nothing you write may contradict it, and nothing about an answer of the Hunt may reach a browser before it is solved.
${A.state}

WHO ELSE WORKS NOW, IN THE SAME FOLDER
${A.others}

AGREED BETWEEN ALL OF YOU (fixed by the director)
${A.agreements}

HOW TO WORK HERE
Write only files you own; temporary files go under .tmp/<your id>/, pictures as .jpg. What you need from somebody else goes as one or two exact lines (file, old text, new text) into docs/requests/L00.md, in a section of your own at the end; the director puts it in. The file of your squad under docs/squads may be brought up to date as well: only the lines about what you changed, with the Edit tool. Never run git or npm install. Stop only processes you started. Never use a port below 9100, and never open a server to the network (no --lan, no START-LAN.bat, no page or button that opens the doors: that is not for an agent to decide).
Play with node tools/drive.mjs (step by step, real keys and mouse, touch or gamepad, the session stays open; "node tools/drive.mjs open <your id>", then "node tools/drive.mjs <your id>" lists the commands). At most three browsers draw at once on this machine, so a call may wait for its turn: close yours as soon as you do not need it, and test in Node what can be tested in Node. If something outside your files is broken for a moment because a colleague is saving, wait a minute and try again.
Write files with the Write or Edit tool, never through shell heredocs or sed (they lose backslashes here); run node --check on each file after writing it. Every save of a file under client/kernel, server/kernel or shared must leave the platform running: write the new version under .tmp first, check it, then replace the file in one step. No file over 700 lines. When you change what a house world is built from, raise the VERSION of that part by one, once, or running servers keep the old one.
Tests and comparisons: never compare whole players, rooms or worlds with assert.equal, take the few numbers you mean.`

const FIXED = {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'object', properties: {
      nr: { type: 'number' }, what: { type: 'string', description: 'the finding, short' }, result: { type: 'string', enum: ['cured', 'partly', 'refused', 'not mine'] },
      how: { type: 'string', description: 'what was changed and in which file, or why not' }, seen: { type: 'string', description: 'how you saw that it is cured: commands and what they showed, before and after' },
      test: { type: 'string', description: 'the test that fails without the cure (file and name), or why there is none' },
    }, required: ['nr', 'what', 'result', 'how', 'seen', 'test'] } },
    same: { type: 'array', maxItems: 8, items: { type: 'string', description: 'other places in your files where the same mistake sat, and other things you noticed and cured or could not cure' } },
    tests: { type: 'string', description: 'result of check.mjs and test.mjs for every folder you touched' },
    requests: { type: 'array', maxItems: 6, items: { type: 'string', description: 'what you wrote into docs/requests/L00.md, short' } },
  },
  required: ['items', 'same', 'tests', 'requests'],
}
const BUILT = {
  type: 'object',
  properties: {
    what: { type: 'string', description: 'what a player experiences now, in at most 150 words, honest' },
    done: { type: 'array', items: { type: 'object', properties: { point: { type: 'string' }, result: { type: 'string', enum: ['done', 'partly', 'left out'] }, seen: { type: 'string', description: 'how you saw it: commands, numbers, pictures' } }, required: ['point', 'result', 'seen'] } },
    decisions: { type: 'array', maxItems: 10, items: { type: 'string', description: 'what you decided and why, also what you tried and threw away' } },
    numbers: { type: 'array', maxItems: 12, items: { type: 'string', description: 'measured before and after: frame, server tick, draw calls, triangles, seconds, distances' } },
    facts: { type: 'array', maxItems: 20, items: { type: 'string', description: 'new facts for docs/STORY.md, one sentence each, with the file' } },
    tests: { type: 'string', description: 'result of check.mjs and test.mjs, and the names of the new tests' },
    requests: { type: 'array', maxItems: 8, items: { type: 'string', description: 'what you wrote into docs/requests/L00.md, short' } },
    weak: { type: 'array', maxItems: 6, items: { type: 'string', description: 'what you are not content with' } },
  },
  required: ['what', 'done', 'decisions', 'numbers', 'facts', 'tests', 'requests', 'weak'],
}
const CHECKED = {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'object', properties: { nr: { type: 'number' }, what: { type: 'string' }, verdict: { type: 'string', enum: ['cured', 'not cured', 'cured but', 'could not test'] }, seen: { type: 'string' } }, required: ['nr', 'what', 'verdict', 'seen'] } },
    repaired: { type: 'array', maxItems: 12, items: { type: 'string', description: 'what you put right yourself' } },
    worse: { type: 'array', maxItems: 6, items: { type: 'string', description: 'what the work made worse for somebody' } },
    tests: { type: 'string' },
  },
  required: ['items', 'repaired', 'worse', 'tests'],
}
const JUDGED = {
  type: 'object',
  properties: {
    would: { type: 'string', description: 'would you call somebody over to see it? One honest paragraph, as the player you were' },
    score: { type: 'number', description: '0 to 10. 8: I would send this to a friend. 10: best I have seen in a browser' },
    points: { type: 'array', items: { type: 'object', properties: { point: { type: 'string' }, verdict: { type: 'string', enum: ['holds', 'does not hold', 'holds but', 'could not test'] }, seen: { type: 'string' } }, required: ['point', 'verdict', 'seen'] } },
    repaired: { type: 'array', maxItems: 14, items: { type: 'string', description: 'what you put right or made better yourself' } },
    open: { type: 'array', maxItems: 8, items: { type: 'string', description: 'what is still wrong, worst first, with the file' } },
    worse: { type: 'array', maxItems: 6, items: { type: 'string', description: 'what it made worse elsewhere' } },
    tests: { type: 'string' },
  },
  required: ['would', 'score', 'points', 'repaired', 'open', 'worse', 'tests'],
}

const before = list => list.length ? `\nWHAT WAS DONE JUST BEFORE YOU IN THE SAME FILES (read the files as they are now, not as you may remember them)\n${JSON.stringify(list, null, 1).slice(0, 14000)}` : ''
const label = (p, what) => `${p.id} ${what}: ${p.title}`.slice(0, 62)

const repair = (p, past) => slot(() => agent(`YOUR ID: ${p.id}. You work for the squad ${p.lead} and repair "${p.title}". Five strangers have just played the finished platform for an hour each, and this is what is yours of what they found. It is the very last round of repairs: afterwards only the final tests are run, so nothing may be half done, and a cure that is larger than its fault is the wrong cure.
${COMMON}
YOU OWN: ${p.files}. Nothing else.${p.note ? `\nNOTE FROM THE DIRECTOR\n${p.note}` : ''}${before(past)}
THE FINDINGS (again: how to see it; judges and readers used a frozen copy of the platform, which still has the fault and stays as it is: ${A.frozen}. cause: where the finder believes it sits. cure: a proposal by somebody who had less time than you. script: a script or test that shows the fault, if there is one; it lies in the frozen copy, and a test of yours can grow out of it)
${JSON.stringify(p.items, null, 1)}

For each finding, "must" first: see it with your own eyes, find the cause (not the symptom), cure it in the way that serves the player best, and look again. Where a cause can come back, add a short test that fails without your change. Think one step further than the finding: where else in your files does the same mistake sit? Refuse what is wrong, with a reason. Keep what is good: do not redesign what nobody complained about, do not make anything slower, and never answer a finding with one more sentence when a clearer thing would do.
At the end: node tools/check.mjs ${p.module} and node tools/test.mjs ${p.module} (and the tests of every other folder you touched) are green, README.md and help pages are still true, your sessions are closed.`,
  { label: label(p, 'repairs'), phase: 'Repair', schema: FIXED, effort: 'high' }))

const checkRepair = (p, fixed) => slot(() => agent(`YOUR ID: ${p.id}c. You check the work of a repairer ("${p.id}, ${p.title}"). You did not write it: trust nothing that you have not seen in the running game.
${COMMON}
YOU MAY CHANGE ONLY: ${p.files}.${p.note ? `\nWHAT THE DIRECTOR HAD TOLD THE REPAIRER\n${p.note}` : ''}
THE FINDINGS
${JSON.stringify(p.items.map(({ nr, weight, what, again }) => ({ nr, weight, what, again })), null, 1)}
WHAT THE REPAIRER SAYS
${JSON.stringify(fixed, null, 1)}

Try every "must" and "should" again, as it was described (with node tools/drive.mjs what a player sees, with a script against a real server what only the server knows), and one step around it: does the cure hold with a second player, at 1280x720 and on a phone (390x844, touch), with the other modules loaded, after F5, when the connection breaks in the middle? Be an ordinary player for a while in what was changed: is anything harder, slower or ruder than before? Read the changed code for new mistakes: missing clean-up, trust in the client, work per frame, a test that passes also without the cure, words that break the voice or are not true. Put right yourself what you can; report the rest. At the end node tools/check.mjs ${p.module} and node tools/test.mjs ${p.module} (and the tests of every other folder that was touched) are green and your sessions are closed.`,
  { label: label(p, 'check'), phase: 'Check', schema: CHECKED, effort: 'high' }))

const build = (p, past) => slot(() => agent(`YOUR ID: ${p.id}. You work for the squad ${p.lead} and build "${p.title}". Ten judges who had not built the platform played it for hours. They loved it with friends and found it empty alone, and this is what they missed. It is the last thing that is built here: what you make is what people will see.
${COMMON}
YOU OWN: ${p.files}. Nothing else.${before(past)}
WHAT IS WANTED
${p.brief}

DONE MEANS (somebody else will check each of these as a player, and try to break it)
${p.done.map((d, i) => `${i + 1}. ${d}`).join('\n')}

Look first at how it is today in the running game, for some minutes, as a player. Then decide quickly, build the smallest version that is already fun, play it, and make it better until you would call somebody over to see it. The numbers in the text are proposals of somebody who has not tried them: change them when playing tells you to, and say so. New files get one comment on top that says what they are for; keep the code as calm and as short as its neighbours. Write tests for what the server decides and for every rule that would hurt when it breaks. Measure before and after on the same view.
At the end: node tools/check.mjs ${p.module} and node tools/test.mjs ${p.module} (and the tests of every other folder you touched) are green, the README.md of the module and the help pages tell the truth, your sessions are closed.`,
  { label: label(p, 'builds'), phase: 'Build', schema: BUILT, effort: 'high' }))

const checkBuild = (p, made) => slot(() => agent(`YOUR ID: ${p.id}c. Somebody has just built "${p.title}" (${p.id}). You did not build it. You are the first player and the last pair of eyes before other people see it: trust nothing that you have not seen in the running game.
${COMMON}
YOU MAY CHANGE ONLY: ${p.files}.
WHAT WAS WANTED
${p.brief}
DONE WAS TO MEAN
${p.done.map((d, i) => `${i + 1}. ${d}`).join('\n')}
WHAT THE BUILDER SAYS
${JSON.stringify(made, null, 1)}

First be a player who knows nothing about it, with node tools/drive.mjs: come upon it as anybody would, from the title on. Do you notice it, understand it without help, enjoy it, want it again? Only then look at the list. Play it alone, with a second player, at 1280x720, on a phone (390x844, touch), with reduced motion, after F5 and with a broken connection in the middle, and on a server that restarts. Then try to break it: leave at the worst moment, press everything twice, be two in one place, have the server refuse. Measure the frame and the server tick against the numbers of the builder. Read the code for work per frame, missing clean-up, trust in the client, and words that break the voice or are not true.
You have the same rights as the builder: where it is dull, unclear or ugly, make it better yourself, and look again. Take away what does not earn its place. Report honestly what is still weak. At the end node tools/check.mjs ${p.module} and node tools/test.mjs ${p.module} (and the tests of every other folder that was touched) are green and your sessions are closed.`,
  { label: label(p, 'check'), phase: 'Check', schema: JUDGED, effort: 'high' }))

const results = []
await parallel(A.chains.map(chain => async () => {
  const past = []
  for (const p of chain.steps) {
    const made = p.kind === 'build' ? await build(p, past) : await repair(p, past)
    if (!made) { log(`${p.id}: the agent did not come back; the next step in ${chain.id} goes on without it`); results.push({ id: p.id, title: p.title, made: null, check: null }); continue }
    const check = p.kind === 'build' ? await checkBuild(p, made) : await checkRepair(p, made)
    results.push({ id: p.id, lead: p.lead, kind: p.kind, title: p.title, made, check })
    past.push(p.kind === 'build'
      ? { id: p.id, title: p.title, what: made.what, decisions: made.decisions, repaired: check?.repaired, open: check?.open }
      : { id: p.id, title: p.title, cured: made.items.map(i => `${i.nr}: ${i.result}. ${i.how}`), repaired: check?.repaired, worse: check?.worse })
    log(`${p.id} is through: ${p.title}${p.kind === 'build' && check ? ` (${check.score} of 10)` : ''}`)
  }
}))
return { round: A.round, results }
