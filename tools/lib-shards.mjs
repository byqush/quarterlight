// How tools/test.mjs gets through all tests in about the time of the longest one.
//
// Most tests wait for a world that lives in real time, so many of them fit side by side. The longest files go first, by the times remembered from
// earlier runs in .tmp/tests/times.json. A file that alone would take longer than everything else is split: some of its tests get a process of
// their own, and one process runs "everything except those". So a test that nobody has heard of yet can never be left out.
//
// Tests of one file may build on each other. When a split file fails, it runs again in one piece, and only that result counts.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from 'node:test';
import { ROOT, TMP, rel } from './lib-args.mjs';
import { TIMED_LATER } from './lib-calm.mjs';
import { NODE_FLAGS } from './lib-server.mjs';

const GUARD = new URL('./lib-assert.mjs', import.meta.url).href;       // a comparison that fails must not take the computer with it

export const MEMORY = path.join(TMP, 'tests', 'times.json');
const WORTH_MS = 15000;             // a shorter file is never split: every part has to start a server of its own
const UNKNOWN_MS = 20000;           // what a file is expected to take before its first run
const MOST_PARTS = 6;
const BROWSER_FILES = 3;            // more browsers than that are not allowed on this machine, the others would only wait for a place
const BUSY = 0.92, KEEP_GOING = 4;  // with the processor this full only so many files run at once
const LOOK_MS = 500;
const WHOLE = 'the file as a whole';
const QUIET_MS = 30000;             // a file that says nothing for this much longer than one test may take will never end by itself

const readText = file => { try { return fs.readFileSync(path.resolve(ROOT, file), 'utf8'); } catch { return ''; } };
export const hashOf = file => createHash('sha1').update(readText(file)).digest('hex').slice(0, 12);
export const isTest = f => /\.test\.m?js$/.test(f);
const usesBrowser = file => /\bplay\.mjs|\bopenBrowser\b|\bstagePlay\b/.test(readText(file));

// ── what earlier runs have shown ──────────────────────────────────────────

/** { files: { <file>: { hash, setup, units: { <test name>: ms }, whole? } } }. whole: the hash of a file whose tests need each other. */
export function readMemory(file = MEMORY) {
  try { const m = JSON.parse(fs.readFileSync(file, 'utf8')); return m?.files ? m : { files: {} }; } catch { return { files: {} }; }
}

/** Several runs may end at the same moment: read again, change only our files, and put the new list into place in one step. */
export function remember(changes, file = MEMORY) {
  const now = readMemory(file), own = `${file}.${process.pid}`;
  Object.assign(now.files, changes);
  for (const name of Object.keys(now.files)) if (!fs.existsSync(path.resolve(ROOT, name))) delete now.files[name];
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(own, JSON.stringify(now, null, 1));
    fs.renameSync(own, file);
  } catch { fs.rmSync(own, { force: true }); }                              // only a memory: the next run is a little slower
}

// ── who runs what ─────────────────────────────────────────────────────────

const sum = list => list.reduce((a, b) => a + b, 0);
export const costOf = known => (known ? known.setup + sum(Object.values(known.units)) : UNKNOWN_MS);

/** Shares [[name, ms]] among n parts so that the longest is as short as possible: the longest first, always to the part that has the least. */
export function share(units, n) {
  const parts = Array.from({ length: n }, () => ({ names: [], ms: 0 }));
  for (const [name, ms] of [...units].sort((a, b) => b[1] - a[1])) {
    const least = parts.reduce((a, b) => (b.ms < a.ms ? b : a));
    least.names.push(name);
    least.ms += ms;
  }
  return parts.filter(p => p.names.length);
}

/** The processes for these files, the longest first: { file, cost, only?: [names], skip?: [names] }. One part of a split file always has `skip`. */
export function plan(files, memory, { jobs = 4, split = true } = {}) {
  const known = files.map(file => ({ file, m: memory.files[file] ?? null })), longest = m => m.setup + Math.max(0, ...Object.values(m.units));
  const target = Math.max(WORTH_MS, sum(known.map(k => costOf(k.m))) / jobs, ...known.filter(k => k.m).map(k => longest(k.m)));
  const list = known.flatMap(({ file, m }) => {
    const whole = [{ file, cost: costOf(m) }];
    if (!split || !m || costOf(m) <= target * 1.05 || Object.keys(m.units).length < 2 || m.whole === hashOf(file)) return whole;
    const units = Object.entries(m.units);
    let parts = [];
    for (let n = 2; n <= Math.min(MOST_PARTS, units.length); n++) {
      parts = share(units, n);
      if (m.setup + Math.max(...parts.map(p => p.ms)) <= target) break;
    }
    const rest = parts.reduce((a, b) => (b.names.length > a.names.length ? b : a)), own = parts.filter(p => p !== rest);
    return [...own.map(p => ({ file, cost: m.setup + p.ms, only: p.names })), { file, cost: m.setup + rest.ms, skip: own.flatMap(p => p.names) }];
  });
  return list.sort((a, b) => b.cost - a.cost);
}

// ── one process ───────────────────────────────────────────────────────────

const exact = name => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`);
const reason = err => { const e = err?.cause ?? err; return String(e?.stack ?? e?.message ?? e).split('\n').filter(l => !l.includes('node:internal')).slice(0, 14).join('\n'); };

/**
 * Runs one file, or some tests of it, in a process of its own. Never rejects because of a test.
 * Returns { file, ms, tests: [{ path, name, ms, state: 'passed' | 'failed' | 'skipped' | 'later', line, text, unit }], output }.
 */
export function runFile({ file, only, skip }, { timeout = 180, grep = null, onPass = null } = {}) {
  return new Promise((done, fail) => {
    const stop = new AbortController();
    let quiet = null, stuck = false;
    const heard = () => { clearTimeout(quiet); quiet = setTimeout(() => { stuck = true; stop.abort(); }, timeout * 1000 + QUIET_MS); };
    const full = path.resolve(ROOT, file), out = { file, ms: 0, tests: [], output: [] }, started = performance.now(), above = [], suites = new Set();
    const stream = run({
      files: [full], concurrency: 1, timeout: timeout * 1000, execArgv: [...NODE_FLAGS, '--import', GUARD], signal: stop.signal,
      ...((only || grep) && { testNamePatterns: only ? only.map(exact) : [new RegExp(grep)] }), ...(skip?.length && { testSkipPatterns: skip.map(exact) }),
    });
    const isFile = d => d.nesting === 0 && !!d.name && isTest(d.name) && path.resolve(ROOT, d.name) === full;      // a process that broke is reported like a test
    const add = (d, state, more) => {
      const names = isFile(d) ? [WHOLE] : [...above.slice(0, d.nesting), d.name];
      if (stuck && names[0] === WHOLE) return;                                                                      // told once, below
      out.tests.push({ path: names, name: names.at(-1), ms: d.details.duration_ms ?? 0, state, line: d.file && path.resolve(d.file) === full ? d.line : null, nesting: d.nesting, ...more });
    };
    for (const type of ['test:start', 'test:pass', 'test:fail', 'test:stdout', 'test:stderr']) stream.on(type, heard);
    heard();
    stream.on('test:start', d => { above[d.nesting] = d.name; });
    stream.on('test:pass', d => {
      if (isFile(d)) return;
      if (d.details.type === 'suite') { suites.add([...above.slice(0, d.nesting), d.name].join('\n')); return; }
      add(d, d.skip === undefined ? 'passed' : d.skip === TIMED_LATER ? 'later' : 'skipped');
      if (d.skip === undefined) onPass?.(d);
    });
    stream.on('test:fail', d => {
      if (d.details.type === 'suite') suites.add([...above.slice(0, d.nesting), d.name].join('\n'));
      if (d.details.error?.failureType === 'subtestsFailed') return;                                              // its children have been reported already
      add(d, 'failed', { text: reason(d.details.error) });
    });
    for (const type of ['test:stderr', 'test:stdout']) stream.on(type, d => out.output.push(d.message));
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      clearTimeout(quiet);
      if (stuck) out.tests.push({ path: [WHOLE], name: WHOLE, ms: 0, state: 'failed', line: null, nesting: 0, text: 'It did not end. A test left something running, a server or a program for example, or it waits for something that never comes.' });
      out.ms = performance.now() - started;
      // A unit can be asked for by name: it stands at the top or in a suite, and no other test of the file has its name.
      const count = new Map();
      for (const t of out.tests) count.set(t.name, (count.get(t.name) ?? 0) + 1);
      for (const t of out.tests) t.unit = t.name !== WHOLE && count.get(t.name) === 1 && t.path.slice(0, -1).every((_, i) => suites.has(t.path.slice(0, i + 1).join('\n')));
      done(out);
    };
    stream.on('error', err => { if (stuck) end(); else { clearTimeout(quiet); fail(err); } });
    stream.on('end', end);
    stream.resume();
  });
}

// ── how busy the computer is ──────────────────────────────────────────────

function loadMeter() {
  const read = () => os.cpus().reduce((a, { times: t }) => { const all = t.user + t.nice + t.sys + t.idle + t.irq; return [a[0] + all - t.idle, a[1] + all]; }, [0, 0]);
  const first = read(), part = (a, b) => (b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0);
  let last = first, now = 0;
  const timer = setInterval(() => { const next = read(); now = now * 0.4 + part(last, next) * 0.6; last = next; }, LOOK_MS);
  return { get now() { return now; }, stop() { clearInterval(timer); return part(first, read()); } };
}

// ── everything together ───────────────────────────────────────────────────

const failedOf = parts => parts.flatMap(p => p.tests.filter(t => t.state === 'failed'));

/**
 * Runs files side by side, then the timed tests one after the other. opts: jobs, timeout, grep, split, memory (file), onPass(d), onProgress(done, all).
 * Returns { files: Map(file -> { tests, output, ms, parts, notes }), busy: 0..1, most: processes at once, alone: number of timed tests }.
 */
export async function runAll(files, { jobs = 12, timeout = 180, grep = null, split = true, memory = MEMORY, onPass, onProgress } = {}) {
  process.setMaxListeners(0);                                               // every process under test adds a few of its own
  const known = readMemory(memory), queue = plan(files, known, { jobs, split: split && !grep }), browser = new Set(files.filter(usesBrowser)), meter = loadMeter();
  const parts = new Map(files.map(f => [f, []])), open = new Map(), notes = new Map(files.map(f => [f, []])), whole = new Map(), hashes = new Map(files.map(f => [f, hashOf(f)]));
  for (const job of queue) open.set(job.file, (open.get(job.file) ?? 0) + 1);
  let running = 0, browsers = 0, most = 0, done = 0;

  /** All parts of a split file are back: did every test have its turn, and did all of them do well? */
  function settle(file) {
    const list = parts.get(file), seen = new Set(list.flatMap(p => p.tests.map(t => t.name)));
    const lost = list.flatMap(p => p.only ?? []).filter(name => !seen.has(name)), bad = failedOf(list);
    if (list.length > 1 && (lost.length || bad.length)) {
      whole.set(file, { lost, bad });
      parts.set(file, []);
      open.set(file, 1);
      queue.unshift({ file, cost: Infinity });
      return;
    }
    done++;
    const first = whole.get(file);
    if (first && !failedOf(list).length) {
      for (const t of first.bad) notes.get(file).push(`"${t.name}" failed in a process of its own and passed with the whole file. It needs the tests before it, or it cannot be relied on.\n${t.text.split('\n')[0]}`);
      if (first.bad.length) notes.get(file).push('This file stays in one piece until it changes.');
    }
  }

  process.env.QL_TIMED = 'later';
  await new Promise((finished, broken) => {
    const timer = setInterval(() => next(), LOOK_MS);
    const end = (fn, value) => { clearInterval(timer); fn(value); };
    function next() {
      while (running < jobs && queue.length) {
        if (running >= KEEP_GOING && meter.now > BUSY) return;
        const at = queue.findIndex(j => browsers < BROWSER_FILES || !browser.has(j.file));
        if (at < 0) return;
        const [job] = queue.splice(at, 1), heavy = browser.has(job.file);
        most = Math.max(most, ++running);
        if (heavy) browsers++;
        runFile(job, { timeout, grep, onPass }).then(out => {
          running--;
          if (heavy) browsers--;
          parts.get(job.file).push({ ...out, only: job.only });
          open.set(job.file, open.get(job.file) - 1);
          if (!open.get(job.file)) settle(job.file);
          onProgress?.(done, files.length);
          if (!running && !queue.length) end(finished); else next();
        }, err => end(broken, err));
      }
    }
    if (queue.length) next(); else end(finished);
  });

  delete process.env.QL_TIMED;
  let alone = 0;
  for (const file of files) {
    const names = [...new Set(parts.get(file).flatMap(p => p.tests.filter(t => t.state === 'later').map(t => t.name)))];
    if (!names.length) continue;
    alone += names.length;
    const out = await runFile({ file, only: names }, { timeout, onPass }), seen = new Set(out.tests.map(t => t.name));
    for (const p of parts.get(file)) p.tests = p.tests.filter(t => t.state !== 'later');
    for (const name of names) if (!seen.has(name)) out.tests.push({ path: [name], name, ms: 0, state: 'failed', line: null, text: 'It should have run alone at the end, but it never started.' });
    parts.get(file).push({ ...out, timed: true });
  }

  const result = new Map(files.map(file => {
    const list = parts.get(file), main = list.filter(p => !p.timed);
    return [file, { tests: list.flatMap(p => p.tests), output: list.flatMap(p => p.output), ms: Math.max(0, ...main.map(p => p.ms)), parts: main.length, notes: notes.get(file) }];
  }));
  if (!grep) learn(files, parts, known, hashes, whole, memory);
  return { files: result, busy: meter.stop(), most, alone };
}

/** Keeps how long every test took, half of it from before, so that one bad day does not upset the plan. */
function learn(files, parts, known, hashes, whole, memory) {
  const changes = {};
  for (const file of files) {
    const list = parts.get(file).filter(p => !p.timed), old = known.files[file];
    if (!list.length || failedOf(list).some(t => t.name === WHOLE)) continue;
    const units = {};
    let setup = 0;
    for (const p of list) {
      const own = p.tests.filter(t => t.unit && (t.state === 'passed' || t.state === 'failed'));
      for (const t of own) units[t.name] = Math.round(old?.units[t.name] === undefined ? t.ms : (t.ms + old.units[t.name]) / 2);
      setup = Math.max(setup, p.ms - sum(own.map(t => t.ms)));
    }
    const hash = hashes.get(file), together = whole.get(file)?.bad.length && !failedOf(list).length ? hash : old?.whole === hash ? hash : null;
    changes[file] = { hash, setup: Math.round(setup), units, ...(together && { whole: together }) };
  }
  remember(changes, memory);
}

/** Every test that had its turn, as "file > suite > name", sorted: what two runs have to agree on. */
export const namesOf = files => [...files].flatMap(([file, f]) => f.tests.map(t => `${rel(path.resolve(ROOT, file))} > ${t.path.join(' > ')}`)).sort();
