export const meta = {
  name: 'quarterlight-wave',
  description: 'A wave of squads: each lead plans, five workers build in parallel, the lead integrates; then the whole wave is assembled',
  phases: [
    { title: 'Plan', detail: 'each lead designs the squad part and writes the skeleton' },
    { title: 'Build', detail: 'five workers per lead, disjoint files' },
    { title: 'Integrate', detail: 'each lead reviews, repairs and polishes' },
    { title: 'Wave check', detail: 'all squads together, kernel requests, performance' },
  ],
}

// args: { root: 'absolute path of this project', wave: 1, squads: ['L01', ...], workerModel?: 'sonnet', workerEffort?: 'high', leadEffort?: 'high', notes?: { L01: '...' }, state?: 'what exists' }
const TITLES = {
  L01: 'World Engine', L02: 'Atmosphere', L03: 'Movement', L04: 'Avatars', L05: 'Build Tools', L06: 'Logic', L07: 'Worlds', L08: 'Realtime', L09: 'Accounts and Safety', L10: 'Social and Rows',
  L11: 'Economy', L12: 'Overglass', L13: 'The Hunt', L14: 'Racing', L15: 'The Breakers', L16: 'The Tuppenny', L17: 'Sound and The Float', L18: 'Interface', L19: 'Living World', L20: 'Operations',
}
const MODULE = {
  L01: 'terrain', L02: 'atmos', L03: 'motion', L04: 'avatars', L05: 'build', L06: 'logic', L07: 'worlds', L08: 'net', L09: 'accounts', L10: 'social', L11: 'economy', L12: 'hub', L13: 'hunt', L14: 'race',
  L15: 'arena', L16: 'arcade', L17: 'club', L18: 'shell', L19: 'folk', L20: 'ops',
}
const ROOT = args.root

const COMMON = `
You work in ${ROOT}. Quarterlight is a locally hosted, browser-based 3D multiplayer universe: people join, become someone, arrive in the city of Overglass and above all build their own worlds together. The kernel exists and runs.
THE LAW, read it completely before anything else: docs/BIBLE.md (story, look, voice, originality), docs/CONTRACT.md (rules, tools, budgets, numbers, folders), docs/SQUADS.md (all squads, services, events, marks), types/kernel.d.ts (the API). modules/core is a good example of a module. Where the documents leave a question open, read the real kernel code.
Around fourteen agents work in this same folder at the same moment. Write only files you own (temporary files go under .tmp/<your id>/). Never run git or npm install. Stop only processes you started. Use ports 9200 to 9999, never the ones the contract forbids.
Everybody shares one computer: keep test runs short, never leave a server or browser running, never loop a benchmark. Write files with the Write tool, never through shell heredocs (they lose backslashes here); run node --check on each file right after writing it, because a broken file switches the whole module off for your colleagues.
If the kernel has a bug or lacks something you need: write it, with the smallest change that would fix it, to docs/requests/<your id>.md, and work around it.
QUALITY BAR: a finished product a stranger would enjoy tonight, not a demo. Real behaviour, real feedback (sight, sound, words), sensible errors, clean-up, no placeholders, no TODO, no invented statistics or fake players. Verify by running and by looking at your screenshots with the Read tool; be your own harshest critic about looks: composition, contrast, scale against a 1.8 m person, legible text.
`

const PLAN = {
  type: 'object',
  properties: {
    design: { type: 'string', description: 'the design in at most 150 words' },
    briefs: {
      type: 'array', minItems: 5, maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'W01.1 and so on' }, title: { type: 'string' },
          files: { type: 'array', items: { type: 'string' }, description: 'every file this worker owns, relative to the project root, disjoint from the others' },
          brief: { type: 'string', description: 'self-contained, 150 to 300 words: what the player experiences, exports with signatures, messages and events, edge cases, what the screenshots must show' },
          acceptance: { type: 'array', items: { type: 'string' }, maxItems: 7 },
        },
        required: ['id', 'title', 'files', 'brief', 'acceptance'],
      },
    },
  },
  required: ['design', 'briefs'],
}
const WORK = {
  type: 'object',
  properties: {
    built: { type: 'string', description: 'what exists now, max 100 words' },
    verified: { type: 'array', maxItems: 8, items: { type: 'string', description: 'what was run or looked at, and the result' } },
    open: { type: 'array', maxItems: 6, items: { type: 'string', description: 'known defects, missing pieces, things the lead must decide or wire up' } },
  },
  required: ['built', 'verified', 'open'],
}
const SQUAD = {
  type: 'object',
  properties: {
    delivered: { type: 'array', maxItems: 12, items: { type: 'string', description: 'a thing a player can do now, verified by running it' } },
    broken: { type: 'array', maxItems: 8, items: { type: 'string' } },
    kernelRequests: { type: 'array', maxItems: 6, items: { type: 'string' } },
    needsFromOthers: { type: 'array', maxItems: 6, items: { type: 'string', description: 'Lxx: what' } },
    screenshots: { type: 'array', maxItems: 6, items: { type: 'string', description: 'absolute path: what it shows' } },
    cost: { type: 'string', description: 'measured frame and tick cost of this squad part' },
  },
  required: ['delivered', 'broken', 'kernelRequests', 'needsFromOthers', 'screenshots', 'cost'],
}

const A = args
const leadEffort = A.leadEffort || 'high', workerEffort = A.workerEffort || 'high'
const workerOpts = A.workerModel ? { model: A.workerModel, effort: workerEffort } : { effort: workerEffort }
const state = A.state ? `\nSTATE OF THE PROJECT NOW\n${A.state}\n` : ''

const squads = await pipeline(A.squads,
  // 1. the lead plans and writes the skeleton
  id => agent(`You are ${id}, lead of the squad "${TITLES[id]}". You have five workers, ${id.replace('L', 'W')}.1 to ${id.replace('L', 'W')}.5. They start right after you, all at once, and cannot talk to each other. Your job now is to make that work.
${COMMON}${state}${A.notes?.[id] ? `\nNOTE FROM THE DIRECTOR\n${A.notes[id]}\n` : ''}
Your mission is your paragraph in docs/SQUADS.md; the numbered parts there are your five packages (adjust the cut only if it helps). Your old council proposal in .tmp/council/${id}.json has useful detail, but its names and lore are outdated: the bible wins. Your module id is "${MODULE[id]}" (folder modules/${MODULE[id]}/), plus the kernel files the contract lists for you. Look at what already exists there first; build on it.
Do this:
1. Design the part as a player will live it, then as data, messages and files. Few ideas, done completely, beat many half done.
2. Write the skeleton: module.json, shared/index.js, server/index.js, client/index.js (and server/worlds.js if you have templates). They import one or more entry files per worker, which already exist as small working stubs with the agreed export names, so the module loads from the first minute and no worker ever edits an index file. Write completely, yourself, what several workers need: ids, message names, schemas, constants, small helpers, one CSS file per worker.
3. Run node tools/check.mjs ${MODULE[id]} until it passes with the stubs.
4. Write docs/squads/${id}.md, one to two pages: design, file list with owners, data flow, messages, events, services, look, and how the parts meet.
Then return the five briefs. Each must stand alone and be finishable by one strong engineer in one sitting (roughly 300 to 900 lines), with disjoint files. Kernel files you own may be given to exactly one worker each; every save of a kernel file must leave the platform running (write the new version under .tmp first, test it, then replace the file in one step).`,
    { label: `${id} plans`, phase: 'Plan', schema: PLAN, effort: leadEffort }),

  // 2. five workers build in parallel
  (plan, id) => {
    if (!plan) throw new Error(`${id} has no plan`)
    return parallel(plan.briefs.map((b, i) => () => {
      const wid = `${id.replace('L', 'W')}.${i + 1}`
      return agent(`You are ${wid}, "${b.title}", a worker in the squad "${TITLES[id]}" led by ${id}. Four colleagues build the other parts of the squad right now, next to you.
${COMMON}${state}
Your lead's plan is docs/squads/${id}.md: read it. The module is modules/${MODULE[id]}/.
YOU OWN ONLY THESE FILES: ${b.files.join(', ')}
YOUR BRIEF
${b.brief}
ACCEPTANCE
${b.acceptance.map(x => `- ${x}`).join('\n')}

Work like this: read, look at the neighbouring code you will call, build, test for real (Node tests with tools/testkit.mjs in modules/${MODULE[id]}/test/${wid.replace('.', '-').toLowerCase()}.test.js; browser runs with tools/play.mjs or tools/shot.mjs using --only core,${MODULE[id]} and whatever else you need), look at the result, improve it until you are proud of it, and finish with node tools/check.mjs ${MODULE[id]}. Your entry files exist as stubs with fixed export names: keep the names. Do not edit index files; if something must be wired up there, say so under "open".`,
        { label: `${wid} ${b.title}`.slice(0, 60), phase: 'Build', schema: WORK, ...workerOpts }).then(r => r && ({ id: wid, title: b.title, ...r }))
    })).then(reports => ({ plan, reports: reports.filter(Boolean) }))
  },

  // 3. the lead integrates
  (built, id) => agent(`You are ${id}, lead of the squad "${TITLES[id]}". Your five workers have finished. You now own every file of your squad (modules/${MODULE[id]}/ and the kernel files the contract lists for you).
${COMMON}${state}
Your plan: docs/squads/${id}.md. The workers' reports:
${JSON.stringify(built.reports, null, 1)}
${built.reports.length < 5 ? `Only ${built.reports.length} of 5 workers reported: check the missing part yourself and finish it.` : ''}
Turn five parts into one thing people love:
1. Read all of their code critically: wrong logic, trust in the client, missing clean-up when a world or panel closes, work per frame, duplicated helpers, text that breaks the voice of the bible, user text put into HTML. Fix what you find.
2. Play it as a stranger would, from arriving to finishing the main flow, in a hidden browser, with a second player where people meet. Look at the screenshots. Fix and polish: feedback, sound, wording, layout at 1600x900 and 1280x720, empty states, errors.
3. Measure its cost per frame and per tick against the budgets and bring it down if needed.
4. Everything green: node tools/check.mjs ${MODULE[id]} and node tools/test.mjs ${MODULE[id]}.
5. modules/${MODULE[id]}/README.md (what it does, services, events, keys, tests) and one or more in-game help pages through reg.kind('help') with { id, title, group, body }.
Be honest in the report: "delivered" only holds what you saw working.`,
    { label: `${id} integrates`, phase: 'Integrate', schema: SQUAD, effort: leadEffort }).then(r => r && ({ id, title: TITLES[id], ...r })),
)
const done = squads.filter(Boolean)
log(`Wave ${A.wave}: ${done.length} of ${A.squads.length} squads integrated`)
const lost = A.squads.filter(id => !done.some(d => d.id === id))
if (lost.length) log(`Squads without a final report: ${lost.join(', ')}`)

phase('Wave check')
const WAVE = {
  type: 'object',
  properties: {
    works: { type: 'array', maxItems: 20, items: { type: 'string' } },
    broken: { type: 'array', maxItems: 15, items: { type: 'string' } },
    fixed: { type: 'array', maxItems: 25, items: { type: 'string' } },
    kernel: { type: 'array', maxItems: 15, items: { type: 'string', description: 'kernel requests: done, or refused with reason' } },
    numbers: { type: 'string', description: 'bench results: frame time per quality, draw calls, triangles, load time, server tick, bytes per client' },
    tests: { type: 'string', description: 'number of tests and result, check result' },
    screenshots: { type: 'array', maxItems: 8, items: { type: 'string', description: 'absolute path: what it shows' } },
  },
  required: ['works', 'broken', 'fixed', 'kernel', 'numbers', 'tests', 'screenshots'],
}
const check = await agent(`You are the integrator of wave ${A.wave}. All squads of this wave have gone home; you may now edit EVERY file.
${COMMON}${state}
Squad reports:
${JSON.stringify(done.map(d => ({ id: d.id, title: d.title, broken: d.broken, kernelRequests: d.kernelRequests, needsFromOthers: d.needsFromOthers, cost: d.cost })), null, 1)}
${lost.length ? `These squads ended without a report; make sure their modules load and do nothing broken: ${lost.join(', ')}` : ''}
1. node tools/check.mjs --all and npm test (all modules at once). Fix every failure at its cause.
2. Go through docs/requests/*.md: carry out the sensible kernel requests carefully (keep types/kernel.d.ts and docs/CONTRACT.md true), then remove the finished entries.
3. Start the complete platform with all modules and play through it with two players in hidden browsers: title, first arrival, Overglass, making a world, building, everything this wave added. Hunt for clashes between squads: overlapping interface, two things on one key, sounds on top of each other, events nobody hears, services with wrong signatures, console errors, warnings in the server log.
4. node tools/bench.mjs. If quality 2 in Overglass is above 16.6 ms per frame or a server tick above 4 ms, find the largest costs and fix them.
5. Take final screenshots into .tmp/wave${A.wave}/ and judge them against the bible; fix what looks wrong.
Do not run git. Report honestly.`,
  { label: `Wave ${A.wave} integrator`, phase: 'Wave check', schema: WAVE, effort: leadEffort })

return { squads: done, lost, check }
