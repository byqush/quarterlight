// Plays the six journeys of docs/BENCHMARKS.md like a person: a real browser, real keys, and an empty database for each of them.
//
//   node tools/journeys.mjs                       all six
//   node tools/journeys.mjs newcomer trouble      only these
//   node tools/journeys.mjs --list                what they are
//
// A journey is a file in tools/journeys/: export default { id, title, steps: [{ id, title, needs?, tolerate?, seconds?, todo?, run(j) }] }.
//   run(j)     plays the step. j is the stage of tools/journeys/kit.mjs. It must prove itself with j.expect(what, () => truth)
//   needs      services ('race') or worlds ('world:chutes') that must exist
//   todo       instead of run: what has to be known before anybody can write this step
//   tolerate   a RegExp for errors of the page that the step provokes on purpose
//
// What becomes of a step: passed (the server agreed), FAILED, not there yet (a part of the platform or of the step is missing, which is
// neither passed nor hidden), not reached (an earlier step failed). The tool ends with 1 when a step failed or a page reported an error.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, TMP, isMain, main, rel } from './lib-args.mjs';
import { openStage } from './journeys/kit.mjs';
import { listen, machine, saveRun, worse } from './lib-report.mjs';
import { filesUnder } from './lib-static.mjs';

const SPEC = {
  only: ['list', null, 'load only these modules; such a run is not kept as a result'],
  size: ['size', [1280, 720], 'size of the window'],
  quality: ['number', 2, 'graphics quality 0 to 3'],
  port: ['number', null, 'port of the private server (default: a free one)'],
  from: ['text', null, 'play the journeys in this folder instead; not kept as a result'],
  results: ['text', null, 'write the results into this folder instead of tests/results'],
  list: ['flag', false, 'list the journeys and their steps, play nothing'],
};
const HOME = path.join(ROOT, 'tools', 'journeys'), ORDER = ['newcomer', 'friends', 'maker', 'player', 'seeker', 'trouble'];
const STEP_SECONDS = 150;
export const WORDS = { passed: 'ok', failed: 'FAILED', absent: 'not there yet', unreached: 'not reached' };

/** All journeys of a folder, or the named ones. */
export async function load(names = [], folder = HOME) {
  const there = fs.readdirSync(folder).filter(f => f.endsWith('.mjs') && f !== 'kit.mjs').map(f => f.slice(0, -4));
  for (const name of names) if (!there.includes(name)) throw new Error(`There is no journey "${name}". There are: ${there.join(' ')}`);
  const wanted = names.length ? names : there.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)), out = [];
  for (const name of wanted) {
    const journey = (await import(pathToFileURL(path.join(folder, `${name}.mjs`)).href)).default;
    if (!journey?.id || !journey.title || !journey.steps?.length) throw new Error(`${name}.mjs is not a journey: it needs an id, a title and steps`);
    for (const s of journey.steps) if (!s.id || !s.title || !s.run === !s.todo) throw new Error(`${name}.mjs, step "${s.id ?? s.title}": it needs an id, a title, and either run or todo`);
    out.push(journey);
  }
  return out;
}

/** The names of `needs` that this platform does not offer. A service is there when a running module provides it in its code. */
async function lacking(needs, stage) {
  if (!needs?.length) return [];
  let running = null;
  const isThere = async need => {
    if (need.startsWith('world:')) return !!stage.truth.world(need.slice(6));
    running ??= (await stage.server.modules()).filter(m => m.on).map(m => m.id);
    const provides = new RegExp(`\\.provide\\(\\s*['"\`]${need}['"\`]`);
    return running.some(id => filesUnder(ROOT, `modules/${id}`).some(f => /^modules\/[^/]+\/(server|client)\/.*\.js$/.test(f) && provides.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))));
  };
  const out = [];
  for (const need of needs) if (!await isThere(need)) out.push(need);
  return out;
}

const named = need => (need.startsWith('world:') ? `the world "${need.slice(6)}"` : `the service "${need}"`);
const short = err => err.message.split('\n    at ')[0].slice(0, 1200);

function limit(seconds, work) {
  let timer;
  return Promise.race([work, new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`This step did not end within ${seconds} s.`)), seconds * 1000); })]).finally(() => clearTimeout(timer));
}

/** Plays one step and answers what is kept of it: { id, title, state, ms, proofs, marks, notes, pictures, troubles, error? }. */
async function playStep(step, stage) {
  const out = { id: step.id, title: step.title, state: 'passed', ms: 0, proofs: [], marks: {}, notes: [], pictures: [], troubles: [] };
  const missing = await lacking(step.needs, stage);
  if (missing.length || step.todo) {
    out.state = 'absent';
    out.error = [missing.length ? `Missing: ${missing.map(named).join(', ')}.` : null, step.todo ?? null].filter(Boolean).join(' ');
    return out;
  }
  stage.proof = text => out.proofs.push(text);
  stage.mark = (name, ms) => { out.marks[name] = ms; };
  stage.note = text => out.notes.push(text);
  stage.pictured = (file, label) => out.pictures.push({ file, label });
  const from = performance.now(), before = stage.server.troubles().length;
  try {
    await limit(step.seconds ?? STEP_SECONDS, step.run(stage));
    out.ms = Math.round(performance.now() - from);
    if (!out.proofs.length) throw new Error('This step proved nothing: it never asked the server. A pressed button is not a result.');
  } catch (err) {
    out.ms = Math.round(performance.now() - from);
    out.state = 'failed';
    out.error = short(err);
    if (process.env.QL_DEBUG) console.error(err.stack);
  }
  // Pictures are taken after the clock was stopped, and a page that is gone is no second failure.
  const people = [...stage.people.values()];
  if (out.state === 'failed') {
    for (const p of people) {
      await stage.picture(p, `${step.id} FAILED`).catch(() => {});
      const lines = await p.screen().catch(err => [`(the page did not answer: ${short(err)})`]);
      out.notes.push(`${p.name} saw: ${lines.slice(0, 40).join(' | ').slice(0, 1500) || '(no words on the screen)'}`);        // an empty screen is a finding too
    }
  } else if (!out.pictures.length && people.length) await stage.picture(people[0], step.id).catch(() => {});
  const add = text => { if (!step.tolerate?.test(text) && !out.troubles.includes(text)) out.troubles.push(text); };
  for (const { who, text } of stage.errors()) add(`${who}: ${text.slice(0, 600)}`);
  for (const line of stage.server.troubles().slice(before)) add(`server: ${line.slice(0, 600)}`);
  return out;
}

/** Plays a journey on an open stage. say(step) is called after each step. */
export async function play(journey, stage, say = () => {}) {
  const steps = [];
  let failed = false;
  for (const step of journey.steps) {
    const got = failed ? { id: step.id, title: step.title, state: 'unreached', ms: 0, proofs: [], marks: {}, notes: [], pictures: [], troubles: [] } : await playStep(step, stage);
    failed ||= got.state === 'failed';
    steps.push(got);
    say(got);
  }
  const has = state => steps.some(s => s.state === state);
  return {
    id: journey.id, title: journey.title, state: has('failed') ? 'failed' : has('absent') ? 'incomplete' : 'passed',
    clean: steps.every(s => !s.troubles.length), ms: steps.reduce((n, s) => n + s.ms, 0), steps,
  };
}

const secs = ms => `${(ms / 1000).toFixed(1)} s`;
function tell(s) {
  console.log(`  ${WORDS[s.state].padEnd(14)}${s.title.padEnd(44)}${s.state === 'absent' || s.state === 'unreached' ? '' : secs(s.ms).padStart(8)}`);
  for (const p of s.proofs) console.log(`${' '.repeat(16)}server: ${p}`);
  for (const [name, ms] of Object.entries(s.marks)) console.log(`${' '.repeat(16)}${name}: ${secs(ms)}`);
  if (s.error) console.log(`${' '.repeat(16)}${s.error.replaceAll('\n', `\n${' '.repeat(16)}`)}`);
  for (const n of s.notes) console.log(`${' '.repeat(16)}${s.state === 'failed' ? '' : 'note: '}${n}`);
  for (const t of s.troubles) console.log(`${' '.repeat(16)}WENT WRONG ON THE WAY: ${t.split('\n')[0]}`);
  if (s.state === 'failed' && s.pictures.length) console.log(`${' '.repeat(16)}${s.pictures.map(p => p.file).join('  ')}`);
}

async function run(opts) {
  const folder = opts.from ? path.resolve(opts.from) : HOME, journeys = await load(opts._, folder);
  if (opts.list) { for (const j of journeys) console.log(`${j.id}: ${j.title}\n${j.steps.map(s => `  ${s.title}${s.needs ? `  (needs ${s.needs.join(', ')})` : ''}${s.todo ? '  (not written yet)' : ''}`).join('\n')}`); return 0; }
  const keep = opts.results ? path.resolve(opts.results) : opts.only || opts.from ? null : undefined, ends = [];
  let open = null;
  const leave = () => { void (open?.close() ?? Promise.resolve()).finally(() => process.exit(130)); };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.once(signal, leave);
  for (const journey of journeys) {
    console.log(`\n${journey.title}`);
    const before = await listen(), at = new Date().toISOString();
    let result, page = null;
    try {
      // The pictures of a kept result stay until the next kept one: a try must not paint over them.
      const folder = keep === null ? path.join(TMP, 'journeys', `try-${journey.id}`) : keep ? path.join(keep, 'pictures', journey.id) : path.join(TMP, 'journeys', journey.id);
      open = await openStage({ id: journey.id, only: opts.only, size: opts.size, quality: opts.quality, port: opts.port, folder });
      result = await play(journey, open, tell);
      page = await open.sheet().catch(() => null);
    } finally { await open?.close(); open = null; }
    const quiet = worse(before, await listen());
    result = { at, machine: { ...machine(), ...quiet }, size: opts.size, quality: opts.quality, only: opts.only, ...result };
    if (keep !== null) saveRun(`journey-${journey.id}`, result, keep);
    ends.push(result);
    const count = state => result.steps.filter(s => s.state === state).length, parts = [`${count('passed')} of ${result.steps.length} steps passed`];
    for (const [state, words] of [['failed', 'failed'], ['absent', 'not there yet'], ['unreached', 'not reached']]) if (count(state)) parts.push(`${count(state)} ${words}`);
    console.log(`  ${{ passed: 'COMPLETE', failed: 'FAILED', incomplete: 'NOT COMPLETE' }[result.state]}: ${parts.join(', ')}, ${secs(result.ms)}${result.clean ? '' : '. Something went wrong on the way'}${quiet.busy ? `. The machine was busy: ${quiet.why}` : ''}`);
    if (page) console.log(`  Pictures: ${page.split('  (')[0]}`);
  }
  const n = state => ends.filter(e => e.state === state).length, bad = ends.some(e => e.state === 'failed' || !e.clean);
  console.log(`\n${n('passed')} of ${ends.length} journeys complete${n('failed') ? `, ${n('failed')} failed` : ''}${n('incomplete') ? `, ${n('incomplete')} not complete because parts are not there yet` : ''}.${keep === null ? ' This run is not kept.' : ` Kept in ${rel(keep ?? path.join(ROOT, 'tests', 'results'))}. The page: node tools/report.mjs`}`);
  return bad ? 1 : 0;
}

if (isMain(import.meta.url)) await main('node tools/journeys.mjs [newcomer friends maker player seeker trouble]', SPEC, run);
