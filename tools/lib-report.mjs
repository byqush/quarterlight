// What was measured, on which machine, when, and whether the machine was quiet. Used by bench.mjs and journeys.mjs, which write
// tests/results/*.json, and by report.mjs, which reads them. Nothing in here guesses: a value that nobody measured stays missing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, TMP, sleep } from './lib-args.mjs';
import { alive } from './lib-lock.mjs';

export const RESULTS = path.join(ROOT, 'tests', 'results');
export const YARDSTICK = path.join(ROOT, 'docs', 'BENCHMARKS.md');
const KEEP = 12;                         // runs in one file, the newest first
export const BUSY_LOAD = 0.2;            // more than this share of the processor at work for others: the numbers are not worth much
export const OLD_DAYS = 3;
const DAY = 86400000;

// ── the machine ─────────────────────────────────────────────────────────
export const machine = () => ({ cpu: os.cpus()[0]?.model.trim() ?? 'unknown', cores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 2 ** 30), system: `${os.type()} ${os.release().split('.').slice(0, 2).join('.')}`, node: process.version });

const ticks = () => os.cpus().reduce((sum, { times: t }) => { const all = t.user + t.nice + t.sys + t.idle + t.irq; return [sum[0] + all, sum[1] + t.idle]; }, [0, 0]);
/** Browsers of other tools and agents that are drawing at this moment. */
function otherBrowsers() {
  const dir = path.join(TMP, 'locks');
  let n = 0;
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!/^browser-\d+\.lock$/.test(name)) continue;
    try { const pid = parseInt(fs.readFileSync(path.join(dir, name), 'utf8'), 10); if (pid && pid !== process.pid && alive(pid)) n++; } catch { /* given back a moment ago */ }
  }
  return n;
}
/** Listens for a moment while this process does nothing: { load: 0..1, browsers, busy, why }. */
export async function listen(ms = 1500) {
  const [a0, i0] = ticks();
  await sleep(ms);
  const [a1, i1] = ticks(), load = Math.round((1 - (i1 - i0) / Math.max(1, a1 - a0)) * 100) / 100;
  return judge({ load, browsers: otherBrowsers() });
}
export function judge({ load, browsers }) {
  const why = [load > BUSY_LOAD ? `${Math.round(load * 100)}% of the processor was at work for others` : null, browsers ? `${browsers} other ${browsers === 1 ? 'browser was' : 'browsers were'} drawing` : null].filter(Boolean);
  return { load, browsers, busy: why.length > 0, why: why.join(', ') || null };
}
/** The worse of two moments, before and after a run. */
export const worse = (a, b) => judge({ load: Math.max(a.load, b.load), browsers: Math.max(a.browsers, b.browsers) });

// ── results on the disk ─────────────────────────────────────────────────
export function readRuns(name, dir = RESULTS) {
  try { const { runs } = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')); return Array.isArray(runs) ? runs : []; } catch (err) { if (err.code === 'ENOENT') return []; throw new Error(`${name}.json cannot be read: ${err.message}`); }
}
/** Puts a run in front of the earlier ones. Written beside and renamed, so nobody ever reads half a file. */
export function saveRun(name, run, dir = RESULTS) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.json`), beside = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(beside, `${JSON.stringify({ runs: [run, ...readRuns(name, dir)].slice(0, KEEP) }, null, 1)}\n`);
  fs.renameSync(beside, file);
  return file;
}

// ── the targets of docs/BENCHMARKS.md ───────────────────────────────────
/** The rows of the table in section A, exactly as the director wrote them: [{ measure, target, limits: [number] }]. */
export function readTargets(text) {
  const part = /^## A\..*?$([\s\S]*?)^## /m.exec(`${text}\n## `)?.[1] ?? '', rows = [];
  for (const line of part.split('\n')) {
    const cells = line.split('|').map(c => c.trim());
    if (cells.length < 4 || !cells[1] || /^-+$/.test(cells[1]) || cells[1] === 'Measure') continue;
    rows.push({ measure: cells[1], target: cells[2], limits: [...cells[2].matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m => Number(m[0].replaceAll(',', ''))) });
  }
  return rows;
}

const worst = (run, quality, key) => {
  const list = Object.entries(run.frames ?? {}).filter(([name]) => name.startsWith(`q${quality} `)).map(([name, f]) => ({ value: f[key], where: name.slice(3) }));
  return list.length ? list.reduce((a, b) => (b.value > a.value ? b : a)) : null;
};
const plain = value => (Number.isFinite(value) ? { value } : null);
const tickOf = run => { const t = Object.entries(run.crowd?.timings ?? {}).filter(([name]) => /tick/.test(name)).map(([name, v]) => ({ value: v.p95, where: name })); return t.length ? t.reduce((a, b) => (b.value > a.value ? b : a)) : null; };
/** The target speaks of 40 people in one room. A smaller crowd says nothing about it. */
const crowded = fn => run => ((run.crowd?.bots ?? 0) >= 40 && run.crowd.connected >= 40 ? fn(run) : null);
const seconds = ms => (Number.isFinite(ms) ? { value: Math.round(ms / 100) / 10 } : null);

/**
 * How the rows of the table are answered: words the row must contain, and one reading for each number of its target, in the same order.
 * A reading takes one run of the bench and answers { value, where? }, or null when this run did not measure it.
 */
export const READINGS = [
  { row: /quality 2.*median/i, parts: [['median', 'ms', r => worst(r, 2, 'p50')], ['95th percentile', 'ms', r => worst(r, 2, 'p95')]], note: 'The slowest of five views.' },
  { row: /quality 3/i, parts: [['median', 'ms', r => worst(r, 3, 'p50')]], note: 'The slowest of five views.' },
  { row: /draw calls/i, parts: [['draw calls', '', r => worst(r, 2, 'calls')], ['triangles', '', r => worst(r, 2, 'triangles')]], note: 'The fullest of five views.' },
  { row: /title screen/i, parts: [['to the title', 's', r => seconds(r.start?.titleMs)]], note: 'From starting the server on existing data to the words PRESS START, with the start of the browser. The window of START.bat comes on top.' },
  { row: /press start to standing/i, parts: [['to standing', 's', r => seconds(r.start?.standMs)]], note: 'Without the time somebody takes to type a name and to choose a look: only the waiting before, between and after is counted.' },
  { row: /new world/i, parts: [['to standing in it', 's', r => seconds(r.start?.worldMs)]], note: 'From MAKE IT to standing on the ground.' },
  { row: /one block placed/i, parts: [['to me', 'ms', r => plain(r.block?.me?.p50)], ['to a friend', 'ms', r => plain(r.block?.friend?.p50)]], note: 'Median. From the order to the first picture that shows it, read from the pixels.' },
  { row: /server tick/i, parts: [['95th percentile', 'ms', crowded(tickOf)]], note: 'With 40 bots or more.' },
  { row: /traffic/i, parts: [['to one client', 'kB/s', crowded(r => plain(Math.round(r.crowd.inPerClient / 100) / 10))]], note: 'With 40 bots or more.' },
  { row: /memory of the page/i, parts: [['times the first', '×', r => plain(r.memory?.times)]], note: 'The same city before and after ten journeys, after tidying up.' },
  { row: /blocks lost/i, parts: [['stopped', 'blocks', r => plain(r.loss?.stopped?.lost), true], ['killed', 's', r => plain(r.loss?.killed?.lostSeconds), true]], note: 'Killed: the age of the oldest block that was gone.' },
];

/**
 * One row of the report for each target: { measure, target, note, state, parts: [{ label, unit, limit, value, where, ok, at, busy, why }] }.
 * state: 'met', 'missed', 'missing' (at least one number was never measured), 'unclear' (the table was changed and nobody told this file).
 * A quiet run is worth more than a newer one on a busy machine; the newer one is named beside it.
 */
export function compare(targets, runs) {
  return targets.map(({ measure, target, limits }) => {
    const reading = READINGS.find(r => r.row.test(measure)), row = { measure, target, note: reading?.note ?? null, parts: [] };
    if (!reading) return { ...row, state: 'missing', why: 'No tool measures this yet.' };
    if (limits.length !== reading.parts.length) return { ...row, state: 'unclear', why: 'The target was rewritten and tools/lib-report.mjs does not understand it any more.' };
    row.parts = reading.parts.map(([label, unit, read, reach = false], i) => {
      const found = runs.map(run => ({ run, got: read(run) })).filter(f => f.got && Number.isFinite(f.got.value)), best = found.find(f => !f.run.machine?.busy) ?? found[0], limit = limits[i];
      if (!best) return { label, unit, limit, value: null };
      const newer = found[0] !== best ? { value: found[0].got.value, at: found[0].run.at } : null, { value, where = null } = best.got;
      return { label, unit, limit, value, where, ok: reach ? value <= limit : value < limit, at: best.run.at, busy: !!best.run.machine?.busy, why: best.run.machine?.why ?? null, newer };
    });
    const missing = row.parts.some(p => p.value === null), missed = row.parts.some(p => p.ok === false);
    return { ...row, state: missed ? 'missed' : missing ? 'missing' : 'met', why: missing ? 'Not measured yet. node tools/bench.mjs does it.' : null };
  });
}

// ── age ─────────────────────────────────────────────────────────────────
/** The time of the newest file a player gets to feel. Results from before are results of another program. */
export function lastChange(root = ROOT) {
  let at = 0;
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'test' && e.name !== 'node_modules') walk(file); } else if (/\.(m?js|css|html)$/.test(e.name)) at = Math.max(at, fs.statSync(file).mtimeMs); } };
  for (const top of ['client', 'server', 'shared', 'modules']) if (fs.existsSync(path.join(root, top))) walk(path.join(root, top));
  return at;
}
/** { days, old, changed }: old after three days; changed: the platform is a newer one than the one that was measured. */
export function ageOf(at, now = Date.now(), change = 0) {
  const then = Date.parse(at), days = Math.floor((now - then) / DAY);
  return { days, old: now - then > OLD_DAYS * DAY, changed: change > then };
}
