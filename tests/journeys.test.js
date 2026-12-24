// A journey that says "passed" is believed by everybody, so what is tested here is mostly how it says no: a step without a proof, a step that
// breaks, a part that does not exist yet, a value nobody measured. One test runs the real tool in a real browser.
import test, { after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { ROOT, TMP } from '../tools/lib-args.mjs';
import { load, play } from '../tools/journeys.mjs';
import { READINGS, YARDSTICK, ageOf, compare, judge, readRuns, readTargets, saveRun, worse } from '../tools/lib-report.mjs';
import { misses, render } from '../tools/report.mjs';

const WORK = path.join(TMP, `journeys-test-${process.pid}`);
const write = (file, text) => { const full = path.join(WORK, file); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); return full; };
after(() => fs.rmSync(WORK, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

/** Runs a tool like a person would and answers { code, text }. */
async function tool(...args) {
  const { NODE_TEST_CONTEXT, ...env } = process.env, child = spawn(process.execPath, args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let text = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', d => { text += d; });
  const [code] = await once(child, 'close');
  return { code, text };
}

/** As much of a stage as the runner needs, without a browser. */
function emptyStage({ worlds = [], errors = [], lines = [] } = {}) {
  const stage = {
    people: new Map(), truth: { world: slug => worlds.includes(slug) || null }, errors: () => errors.splice(0), picture: async () => {},
    server: { modules: async () => [{ id: 'accounts', on: true }], troubles: () => lines },
    expect: async (what, ask) => { if (!await ask()) throw new Error(`The server does not agree: ${what}`); stage.proof(what); return true; },
  };
  return stage;
}
const journey = (...steps) => ({ id: 'test', title: 'Test', steps: steps.map((s, i) => ({ id: `s${i}`, title: `Step ${i}`, ...s })) });
const good = { run: j => j.expect('it is so', () => true) };
const states = result => result.steps.map(s => s.state);

describe('what becomes of a step', () => {
  test('passed only with a word of the server', async () => {
    const r = await play(journey(good, { run: async () => { /* presses a button and is happy */ } }), emptyStage());
    assert.deepEqual(states(r), ['passed', 'failed']);
    assert.match(r.steps[1].error, /proved nothing/);
    assert.deepEqual(r.steps[0].proofs, ['it is so']);
    assert.equal(r.state, 'failed');
  });

  test('after a failure the rest is not reached, and never played', async () => {
    let played = false;
    const r = await play(journey(good, { run: j => j.expect('the block is saved', () => false) }, { run: () => { played = true; } }, { needs: ['nobody-provides-this'], run() {} }), emptyStage());
    assert.deepEqual(states(r), ['passed', 'failed', 'unreached', 'unreached']);
    assert.equal(played, false);
    assert.match(r.steps[1].error, /does not agree: the block is saved/);
  });

  test('a missing service or world is "not there yet": the journey goes on and is not complete', async () => {
    const r = await play(journey({ needs: ['nobody-provides-this'], run() { throw new Error('played anyway'); } }, { needs: ['accounts', 'world:chutes'], run() {} }, { todo: 'Nobody knows how.' }, good), emptyStage());
    assert.deepEqual(states(r), ['absent', 'absent', 'absent', 'passed']);
    assert.equal(r.state, 'incomplete');
    assert.match(r.steps[0].error, /the service "nobody-provides-this"/);
    assert.equal(r.steps[1].error, 'Missing: the world "chutes".', 'the service accounts exists and must not be named');
    assert.match(r.steps[2].error, /Nobody knows how/);
    assert.equal((await play(journey({ needs: ['accounts', 'world:chutes'], ...good }), emptyStage({ worlds: ['chutes'] }))).state, 'passed');
  });

  test('a step that hangs is ended', async () => {
    const r = await play(journey({ seconds: 0.2, run: () => new Promise(() => {}) }), emptyStage());
    assert.match(r.steps[0].error, /did not end within 0.2 s/);
  });

  test('an error of a page is not swallowed, unless the step provokes it', async () => {
    const with_ = (step, text) => play(journey({ ...good, ...step }), emptyStage({ errors: [{ who: 'Ann', text }] }));
    const loud = await with_({}, 'uncaught TypeError: x is not a function');
    assert.equal(loud.state, 'passed');
    assert.equal(loud.clean, false);
    assert.match(loud.steps[0].troubles[0], /^Ann: uncaught TypeError/);
    assert.equal((await with_({ tolerate: /status of 401/ }, 'error: status of 401')).clean, true);
  });
});

test('the six journeys can be loaded, and every step has either something to play or a reason', async () => {
  const all = await load();
  assert.deepEqual(all.map(j => j.id), ['newcomer', 'friends', 'maker', 'player', 'seeker', 'trouble']);
  for (const j of all) assert.equal(new Set(j.steps.map(s => s.id)).size, j.steps.length, `two steps of ${j.id} have the same id`);
  await assert.rejects(load(['newcommer']), /no journey "newcommer". There are: .*newcomer/);
});

describe('targets and measured values', () => {
  const targets = readTargets(fs.readFileSync(YARDSTICK, 'utf8'));
  const quiet = judge({ load: 0.05, browsers: 0 }), busy = judge({ load: 0.6, browsers: 2 });
  const run = (at, machine, more) => ({ at, machine, ...more });
  const rowOf = (runs, words) => compare(targets, runs).find(r => words.test(r.measure));

  test('every row of the yardstick has a reading with as many numbers as its target', () => {
    assert.ok(targets.length >= 11);
    for (const row of compare(targets, [])) assert.equal(row.state, 'missing', `${row.measure}: ${row.why}`);
    assert.equal(READINGS.length, targets.length);
  });

  test('nothing measured stays nothing', () => {
    const row = rowOf([run('2026-12-20T10:00:00Z', quiet, { block: { me: { p50: 20 } } })], /one block placed/i);
    assert.equal(row.state, 'missing');
    assert.deepEqual(row.parts.map(p => p.value), [20, null]);
  });

  test('met, missed, and a limit that may be reached', () => {
    const loss = (stopped, killed) => rowOf([run('2026-12-20T10:00:00Z', quiet, { loss: { stopped: { lost: stopped }, killed: { lostSeconds: killed } } })], /blocks lost/i).state;
    assert.equal(loss(0, 2), 'met');
    assert.equal(loss(1, 0), 'missed');
    assert.equal(loss(0, 2.1), 'missed');
  });

  test('the slowest view counts, and a small crowd says nothing about 40 bots', () => {
    const frames = { 'q2 ahead': { p50: 12, p95: 15 }, 'q2 above': { p50: 18, p95: 20 }, 'q3 ahead': { p50: 99 } }, row = rowOf([run('2026-12-20T10:00:00Z', quiet, { frames })], /quality 2.*median/i);
    assert.equal(row.state, 'missed');
    assert.equal(row.parts[0].where, 'above');
    const crowd = bots => rowOf([run('2026-12-20T10:00:00Z', quiet, { crowd: { bots, connected: bots, inPerClient: 1000, timings: { 'room tick': { p95: 3 } } } })], /server tick/i).state;
    assert.equal(crowd(30), 'missing');
    assert.equal(crowd(40), 'met');
  });

  test('a quiet run is worth more than a newer one on a busy machine, which is named', () => {
    const start = ms => ({ start: { titleMs: ms } }), row = rowOf([run('2026-12-21T10:00:00Z', busy, start(9000)), run('2026-12-20T10:00:00Z', quiet, start(4000))], /title screen/i);
    assert.equal(row.parts[0].value, 4);
    assert.equal(row.parts[0].newer.value, 9);
    const only = rowOf([run('2026-12-21T10:00:00Z', busy, start(9000))], /title screen/i);
    assert.equal(only.parts[0].busy, true);
    assert.equal(worse(quiet, busy).busy, true);
  });

  test('old and outdated are told apart', () => {
    const now = Date.parse('2026-12-23T12:00:00Z');
    assert.deepEqual(ageOf('2026-12-22T12:00:00Z', now, now - 3 * 86400000), { days: 1, old: false, changed: false });
    assert.deepEqual(ageOf('2026-12-18T12:00:00Z', now, now), { days: 5, old: true, changed: true });
  });

  test('results are kept newest first, and a broken file is named instead of overwritten', () => {
    const dir = path.join(WORK, 'kept');
    for (let i = 0; i < 14; i++) saveRun('x', { i }, dir);
    assert.deepEqual([readRuns('x', dir).length, readRuns('x', dir)[0].i], [12, 13]);
    write('kept/y.json', '{ half');
    assert.throws(() => saveRun('y', {}, dir), /y\.json cannot be read/);
    assert.deepEqual(readRuns('never', dir), []);
  });
});

test('the page names what is missing and old, and shows text as text', () => {
  const at = '2026-12-10T10:00:00.000Z', step = { id: 'a', title: 'Places <b>a block</b>', state: 'failed', ms: 1200, proofs: [], marks: {}, notes: [], pictures: [{ file: '.tmp/journeys/none/gone.jpg', label: 'gone' }], troubles: [], error: 'it did not <script>alert(1)</script>' };
  const journeys = [{ id: 'newcomer', title: '1. Newcomer', planned: 1, run: { at, ms: 1200, state: 'failed', steps: [step], machine: judge({ load: 0.9, browsers: 1 }) }, earlier: [] }, { id: 'seeker', title: '5. Seeker', planned: 8, run: null, earlier: [] }];
  const rows = compare(readTargets(fs.readFileSync(YARDSTICK, 'utf8')), []), html = render({ rows, journeys, when: { now: Date.parse('2026-12-23T10:00:00Z'), change: 0 } });
  for (const words of ['not measured', 'never played', 'busy machine', '>old<', '1 picture is not on this computer any more', 'it did not &lt;script&gt;']) assert.ok(html.includes(words), `the page does not say "${words}"`);
  assert.ok(!html.includes('<script>alert') && !html.includes('<b>a block'));
  assert.ok(!/(src|href)="(?!data:|#)/.test(html), 'the page asks for something outside itself');
  const { bad, open } = misses(rows, journeys);
  assert.equal(bad[0].title, '1. Newcomer: Places <b>a block</b>');
  assert.equal(open.length, rows.length + 1);
});

test('a broken step makes the real tool end with 1, with a picture and an honest result', { timeout: 900000 }, async () => {
  const folder = path.dirname(write('steps/broken.mjs', `export default { id: 'broken-${process.pid}', title: 'Broken on purpose', steps: [
    { id: 'in', title: 'Comes in', async run(j) { this.ann = await j.person('Ann', { as: true }); await this.ann.arrives(); await j.expect('Ann is known', () => j.truth.user('Ann')); } },
    { id: 'later', title: 'Something of wave 9', needs: ['nobody-provides-this'], run() {} },
    { id: 'lie', title: 'Claims a second user', run: j => j.expect('there is somebody called Nobody', () => j.truth.user('Nobody'), { within: 500 }) },
    { id: 'after', title: 'What comes after', run() {} },
  ] };\n`)), results = path.join(WORK, 'results');
  const { code, text } = await tool('tools/journeys.mjs', 'broken', '--from', folder, '--only', 'core', '--results', results);
  assert.equal(code, 1, text);
  const [run] = readRuns(`journey-broken-${process.pid}`, results);
  assert.deepEqual(run.steps.map(s => s.state), ['passed', 'absent', 'failed', 'unreached'], text);
  assert.ok(Date.parse(run.at) && run.machine.cpu, 'the result carries its date and its machine');
  assert.ok(fs.existsSync(path.join(ROOT, run.steps[2].pictures[0].file)), 'the failure has a picture');
  assert.ok(run.steps[2].notes[0].startsWith('Ann saw: '));
  assert.match(text, /FAILED: 1 of 4 steps passed, 1 failed, 1 not there yet, 1 not reached/);
  assert.ok(!fs.readdirSync(path.join(TMP, 'data')).some(d => d.startsWith(`journey-broken-${process.pid}`)), 'the database of the run is gone');
});
