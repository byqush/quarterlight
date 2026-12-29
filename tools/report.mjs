// How it stands: the targets of docs/BENCHMARKS.md against what was measured, and the six journeys with their times and pictures, on one page.
//
//   node tools/report.mjs                     writes .tmp/report/index.html, which opens from the disk and needs nothing else
//
// It reads docs/BENCHMARKS.md and tests/results/*.json and measures nothing itself. What was never measured is called that, a result that is older
// than three days, older than the code, or from a busy machine is marked. The worst comes first.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TMP, isMain, main, rel } from './lib-args.mjs';
import { OLD_DAYS, RESULTS, YARDSTICK, ageOf, compare, lastChange, readRuns, readTargets } from './lib-report.mjs';
import { load } from './journeys.mjs';

const SPEC = {
  results: ['text', null, 'read the results from this folder instead of tests/results'],
  out: ['text', null, 'write the page to this file instead of .tmp/report/index.html'],
};
const FONTS = [['Bungee', 400, 'bungee/files/bungee-latin-400-normal'], ['Barlow', 400, 'barlow/files/barlow-latin-400-normal'], ['Barlow', 600, 'barlow/files/barlow-latin-600-normal'], ['Barlow Condensed', 600, 'barlow-condensed/files/barlow-condensed-latin-600-normal']];

// ── words ───────────────────────────────────────────────────────────────
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const pad = n => String(n).padStart(2, '0');
const day = at => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const number = v => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const value = (v, unit) => `${number(v)}${unit ? ` ${unit}` : ''}`;
const secs = ms => `${(ms / 1000).toFixed(1)} s`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const STATE = { met: 'met', missed: 'missed', missing: 'not measured', unclear: 'unclear', passed: 'passed', failed: 'failed', absent: 'not there yet', unreached: 'not reached', incomplete: 'not complete', never: 'never played' };
const badge = state => `<span class="badge ${state}">${STATE[state]}</span>`;

/** What takes away from the worth of a result: [short, long]. */
function doubts(at, busy, why, { now, change }) {
  const age = ageOf(at, now, change), out = [];
  if (age.old) out.push(['old', `Older than ${OLD_DAYS} days.`]);
  if (age.changed) out.push(['older than the code', 'Files of the platform are newer than this measurement.']);
  if (busy) out.push(['busy machine', `${why ?? 'Other programs were at work'}. Times from a busy machine say less.`]);
  return out;
}
const flags = list => list.map(([short, long]) => `<span class="flag" title="${esc(long)}">${esc(short)}</span>`).join(' ');

// ── parts of the page ───────────────────────────────────────────────────
/** How much of the limit is used. The mark is the limit, so a glance tells how close it is. */
function meter(p) {
  if (!p.limit || p.value === null) return '';
  const share = Math.min(p.value / p.limit, 1.5) / 1.5 * 100;
  return `<span class="meter ${p.ok ? 'met' : 'missed'}" role="img" aria-label="${Math.round(p.value / p.limit * 100)}% of the limit"><i style="width:${share.toFixed(1)}%"></i></span>`;
}

function targetRow(row, when) {
  const parts = row.parts.length ? row.parts.map(p => (p.value === null
    ? `<div class="part"><b class="none">not measured</b> <span class="dim">${esc(p.label)}</span></div>`
    : `<div class="part"><b class="${p.ok ? '' : 'bad'}">${value(p.value, p.unit)}</b> <span class="dim">${esc(p.label)}${p.where ? `, ${esc(p.where)}` : ''}</span>${meter(p)}${p.newer ? `<span class="dim small">A newer run on a busy machine says ${value(p.newer.value, p.unit)} (${day(p.newer.at)}).</span>` : ''}</div>`)).join('') : `<div class="part"><b class="none">not measured</b></div>`;
  const dated = [...new Map(row.parts.filter(p => p.at).map(p => [p.at, p])).values()];
  return `<tr class="${row.state}"><td>${badge(row.state)}</td><td><b>${esc(row.measure)}</b>${row.note ? `<span class="dim small">${esc(row.note)}</span>` : ''}${row.why ? `<span class="small why">${esc(row.why)}</span>` : ''}</td><td class="target">${esc(row.target)}</td><td>${parts}</td><td class="when">${dated.map(p => `${day(p.at)} ${flags(doubts(p.at, p.busy, p.why, when))}`).join('<br>') || '<span class="dim">never</span>'}</td></tr>`;
}

/** A picture as part of the page. Null when the file is gone or belongs to a later run. */
function embed(picture, run) {
  try {
    const file = path.resolve(ROOT, picture.file), end = Date.parse(run.at) + run.ms + 600000, { mtimeMs } = fs.statSync(file);
    if (mtimeMs < Date.parse(run.at) || mtimeMs > end) return null;
    return `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}`;
  } catch { return null; }
}
function pictures(list, run) {
  const got = list.map(p => ({ ...p, src: embed(p, run) })), gone = got.filter(p => !p.src).length;
  if (!list.length) return '';
  return `<div class="shots"><div class="pictures">${got.filter(p => p.src).map(p => `<button class="picture" type="button"><img src="${p.src}" alt="${esc(p.label)}"><span>${esc(p.label)}</span></button>`).join('')}</div>${gone ? `<p class="dim small">${plural(gone, 'picture is', 'pictures are')} not on this computer any more. They live in .tmp and are taken anew with every run.</p>` : ''}</div>`;
}

function stepRow(s, run) {
  const marks = Object.entries(s.marks ?? {}).map(([name, ms]) => `<li><span class="dim">${esc(name)}</span> ${secs(ms)}</li>`).join('');
  return `<li class="step ${s.state}"><span class="dot"></span><span class="time">${s.state === 'passed' || s.state === 'failed' ? secs(s.ms) : ''}</span><div class="text"><div class="line"><b>${esc(s.title)}</b>${s.state === 'passed' ? '' : badge(s.state)}</div>${
    s.error ? `<p class="${s.state === 'failed' ? 'error' : 'dim'}">${esc(s.error)}</p>` : ''}${
    s.troubles?.length ? `<p class="error">Went wrong on the way: ${s.troubles.map(t => esc(t.split('\n')[0])).join('<br>')}</p>` : ''}${
    s.state === 'passed' && s.notes?.length ? `<p class="why">${s.notes.map(esc).join('<br>')}</p>` : ''}${
    s.proofs?.length ? `<ul class="proofs">${s.proofs.map(p => `<li>${esc(p[0].toUpperCase() + p.slice(1))}</li>`).join('')}</ul>` : ''}${marks ? `<ul class="marks">${marks}</ul>` : ''}</div>${pictures(s.pictures ?? [], run)}</li>`;
}

function journeyPart({ id, title, planned, run, earlier }, when) {
  if (!run) return `<section class="journey never" id="${esc(id)}"><header><h3>${esc(title)}</h3>${badge('never')}</header><p class="dim">No result is kept. <code>node tools/journeys.mjs ${esc(id)}</code> plays its ${plural(planned, 'step')}.</p></section>`;
  const passed = run.steps.filter(s => s.state === 'passed').length;
  return `<section class="journey ${run.state}" id="${esc(id)}"><header><h3>${esc(title)}</h3>${badge(run.state)}<span class="sum">${passed} of ${plural(run.steps.length, 'step')}, ${secs(run.ms)}</span><span class="when">${day(run.at)} ${flags(doubts(run.at, run.machine?.busy, run.machine?.why, when))}</span></header>${
    run.steps.length !== planned ? `<p class="why">This journey has ${plural(planned, 'step')} now. The result is of an earlier version with ${run.steps.length}.</p>` : ''}<ol class="steps">${run.steps.map(s => stepRow(s, run)).join('')}</ol>${
    earlier.length ? `<p class="dim small">Before that: ${earlier.slice(0, 4).map(e => `${day(e.at)} ${STATE[e.state]}, ${secs(e.ms)}`).join('; ')}.</p>` : ''}</section>`;
}

/** Everything that is not as it should be, the worst first: [{ kind: 'bad' | 'open', title, text, html? }]. */
export function misses(rows, journeys) {
  const bad = [], open = [];
  for (const { id, title, run } of journeys) {
    if (!run) { open.push({ title: `${title} was never played`, text: `node tools/journeys.mjs ${id}` }); continue; }
    for (const s of run.steps) {
      if (s.state === 'failed') bad.push({ title: `${title}: ${s.title}`, text: s.error, html: pictures((s.pictures ?? []).slice(-1), run), link: id });
      for (const t of s.troubles ?? []) bad.push({ title: `${title}: an error during "${s.title}"`, text: t.split('\n')[0], link: id });
    }
    const n = state => run.steps.filter(s => s.state === state);
    if (n('absent').length) open.push({ title: `${title}: ${plural(n('absent').length, 'step is', 'steps are')} not there yet`, text: n('absent').map(s => s.title).join(', '), link: id });
  }
  for (const r of rows) {
    const over = r.parts.filter(p => p.ok === false).map(p => `${value(p.value, p.unit)} ${p.label}${p.where ? ` (${p.where})` : ''}`).join(', ');
    if (r.state === 'missed') bad.push({ title: r.measure, text: `${over}. The target is ${r.target}.` });
    if (r.state === 'missing' || r.state === 'unclear') open.push({ title: r.measure, text: r.why });
  }
  return { bad, open };
}

const missItem = m => `<li><b>${m.link ? `<a href="#${esc(m.link)}">${esc(m.title)}</a>` : esc(m.title)}</b><p>${esc(m.text ?? '')}</p>${m.html ?? ''}</li>`;

const STYLE = `
:root{--ink:#0d1020;--panel:#151930;--dusk:#241a38;--line:#2c3150;--ember:#ff7a3d;--bulb:#ffd27a;--rose:#ff4f7b;--teal:#38d6c4;--sky:#6aa8ff;--paper:#f5ecdd;--ash:#aaa4b6}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--ink);color:var(--paper);font:400 17px/1.5 Barlow,"Segoe UI",sans-serif}
main,.top{max-width:1240px;margin:0 auto;padding:0 32px}
.top{padding-top:44px}.stripe{height:6px;background:linear-gradient(90deg,var(--ember) 0 25%,var(--bulb) 25% 50%,var(--rose) 50% 75%,var(--teal) 75%)}
.brand{font:400 15px Bungee,sans-serif;color:var(--bulb);letter-spacing:.06em}h1{font:400 46px/1.1 Bungee,sans-serif;margin:10px 0 14px;text-wrap:balance}
h2{font:400 25px Bungee,sans-serif;margin:56px 0 18px}h3{font:400 20px/1.2 Bungee,sans-serif;margin:0}
.marksmeaning{margin:8px 0 0;line-height:1.8;max-width:100ch}.dim{color:var(--ash)}.small{font-size:15px;display:block}.bad{color:var(--rose)}.none{color:var(--ash);font-weight:600}.why{color:var(--bulb)}
code{font:600 16px "Barlow Condensed",sans-serif;letter-spacing:.02em;color:var(--bulb)}a{color:inherit;text-decoration-color:var(--sky);text-underline-offset:3px}a:focus-visible,button:focus-visible{outline:3px solid var(--bulb);outline-offset:2px}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:28px}.tile{background:var(--panel);border-radius:3px;border-top:3px solid var(--teal);padding:16px 20px}
.tile b{display:block;font:400 34px/1.1 Bungee,sans-serif}.tile span{color:var(--ash)}.tile.bad-one{border-color:var(--rose);color:var(--paper)}.tile.open-one{border-color:var(--ash)}
.misses{list-style:none;padding:0;margin:0;display:grid;gap:10px}.misses li{background:var(--panel);border-left:4px solid var(--rose);border-radius:3px;padding:14px 20px}.misses.open li{border-color:var(--ash)}
.misses p{margin:3px 0 0;color:var(--ash);overflow-wrap:anywhere;white-space:pre-line}.misses b{font-weight:600;font-size:18px}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}th{font:600 15px "Barlow Condensed",sans-serif;letter-spacing:.05em;color:var(--ash);text-align:left;padding:0 16px 8px}
td{padding:15px 16px;vertical-align:top;border-top:1px solid var(--line)}tr.missed td{background:#26142b}td:first-child{white-space:nowrap;width:1%}td b{font-weight:600}.target{white-space:normal;max-width:210px}td .part{min-width:235px}
.part+.part{margin-top:12px}.part b{font-size:19px;font-variant-numeric:tabular-nums}.when{font-variant-numeric:tabular-nums;font-size:15px;color:var(--ash)}td.when{min-width:172px}
.badge{display:inline-block;font:600 15px/1 "Barlow Condensed",sans-serif;letter-spacing:.04em;padding:5px 9px;border-radius:3px;background:var(--line);color:var(--paper)}
.badge.met,.badge.passed{background:var(--teal);color:var(--ink)}.badge.missed,.badge.failed{background:var(--rose);color:var(--ink)}.badge.incomplete{background:var(--bulb);color:var(--ink)}
.flag{display:inline-block;border:1px solid #7a6540;color:var(--bulb);border-radius:3px;padding:0 7px;font:600 14px/1.55 "Barlow Condensed",sans-serif;letter-spacing:.02em;cursor:help;white-space:nowrap}
.meter{display:block;position:relative;height:6px;margin:6px 0 2px;background:var(--line);border-radius:3px;max-width:240px}.meter i{display:block;height:100%;border-radius:3px;background:var(--teal)}.meter.missed i{background:var(--rose)}
.meter::after{content:"";position:absolute;left:66.67%;top:-3px;height:12px;width:2px;background:var(--paper)}
.journey{background:var(--panel);border-radius:3px;border-top:3px solid var(--teal);padding:24px 28px;margin-bottom:22px}.journey.failed{border-color:var(--rose)}.journey.incomplete{border-color:var(--bulb)}.journey.never{border-color:var(--ash)}
.journey header{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;margin-bottom:12px}.sum{font-weight:600}.journey header .when{margin-left:auto}
.steps{list-style:none;margin:0;padding:0}.step{padding:16px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:22px 62px minmax(0,1fr) auto;gap:0 6px}.step .line{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}.shots{max-width:540px}.step .line b{font-weight:600;font-size:18px}
.dot{margin:9px 0 0 3px;width:11px;height:11px;border-radius:50%;background:var(--teal)}.failed .dot{background:var(--rose)}.absent .dot,.unreached .dot{background:none;border:2px solid var(--ash)}
.time{font-weight:600;font-variant-numeric:tabular-nums;font-size:18px}.step p{margin:4px 0;max-width:86ch;overflow-wrap:anywhere;white-space:pre-line}.step .error{color:#ff9cb4}
.proofs,.marks{margin:4px 0 0;padding:0;list-style:none;font-size:16px}.proofs li{color:var(--ash);padding-left:18px;position:relative;max-width:96ch}.proofs li::before{content:"";position:absolute;left:3px;top:.45em;width:5px;height:9px;border:solid var(--teal);border-width:0 2px 2px 0;transform:rotate(40deg)}.marks li{padding-left:18px}
.pictures{display:flex;flex-wrap:wrap;gap:12px}.misses .pictures{margin-top:12px}.picture{all:unset;cursor:zoom-in;width:264px;background:var(--dusk);border-radius:3px;overflow:hidden}.picture:focus-visible{outline:3px solid var(--bulb)}
.picture img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}.picture span{display:block;padding:6px 10px 8px;font-size:15px;color:var(--ash)}
dialog{border:0;padding:0;background:var(--ink);max-width:96vw;max-height:96vh;color:var(--paper)}dialog::backdrop{background:#05060ce6}dialog img{display:block;max-width:96vw;max-height:88vh}dialog p{margin:0;padding:10px 16px}
.intro{margin:-6px 0 18px}footer{color:var(--ash);font-size:15px;padding:36px 0 60px;max-width:90ch}
@media(max-width:820px){main,.top{padding-left:18px;padding-right:18px}h1{font-size:33px}.tiles{grid-template-columns:repeat(2,1fr)}.journey{padding:18px}.picture{width:100%}.journey header .when{margin-left:0}.step{grid-template-columns:22px 62px minmax(0,1fr)}.shots{grid-column:1/-1;margin-top:12px;max-width:none}
table,tbody,tr,td{display:block;width:100%}thead{display:none}tr{border-top:1px solid var(--line);padding:14px 0}td,td:first-child{border:0;padding:4px 12px;width:auto}.target::before{content:"Target: ";color:var(--ash)}.target{max-width:none}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}`;
const SCRIPT = `const box=document.querySelector('dialog');for(const b of document.querySelectorAll('.picture'))b.onclick=()=>{box.querySelector('img').src=b.querySelector('img').src;box.querySelector('img').alt=b.innerText;box.querySelector('p').textContent=b.innerText;box.showModal()};box.onclick=()=>box.close();`;

function fonts() {
  return FONTS.map(([name, weight, file]) => {
    try { return `@font-face{font-family:'${name}';font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'node_modules', '@fontsource', `${file}.woff2`)).toString('base64')}) format('woff2')}`; } catch { return ''; }       // without npm install the page takes a font of this computer
  }).join('');
}

/** The whole page. journeys: [{ id, title, planned, run or null, earlier }], bench: the newest run, when: { now, change } in ms. */
export function render({ rows, journeys, bench = null, when }) {
  const { bad, open } = misses(rows, journeys), count = state => rows.filter(r => r.state === state).length, complete = journeys.filter(j => j.run?.state === 'passed').length;
  const order = { missed: 0, unclear: 1, missing: 2, met: 3 }, sorted = [...rows].sort((a, b) => order[a.state] - order[b.state]);
  const doubtful = [...rows.flatMap(r => r.parts), ...journeys.map(j => j.run && { at: j.run.at, busy: j.run.machine?.busy })].filter(p => p?.at && doubts(p.at, p.busy, null, when).length).length;
  const tile = (n, of, text, kind = '') => `<div class="tile ${kind}"><b>${n}${of === null ? '' : ` of ${of}`}</b><span>${text}</span></div>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quarterlight: how it stands</title><style>${fonts()}${STYLE}</style></head><body><div class="stripe"></div>
<div class="top"><div class="brand">QUARTERLIGHT</div><h1>How it stands</h1><div class="dim">Written ${day(when.now)}. The newest file of the platform in this folder is from ${when.change ? day(when.change) : 'an unknown time'}.${doubtful ? ` ${plural(doubtful, 'value on this page is', 'values on this page are')} marked.` : ''}</div>${doubtful ? `<p class="dim marksmeaning">${flags([['busy machine', '']])} means that other programs were at work, so the times say less. ${flags([['older than the code', '']])} means that files of the platform are newer than the measurement: they were changed after it, or you have only fetched them since. ${flags([['old', '']])} means that the measurement is more than ${plural(OLD_DAYS, 'day')} old.</p>` : ''}
<div class="tiles">${tile(count('met'), rows.length, 'targets met', count('met') < rows.length ? 'open-one' : '')}${tile(count('missed'), null, count('missed') === 1 ? 'target missed' : 'targets missed', count('missed') ? 'bad-one' : '')}${tile(rows.length - count('met') - count('missed'), null, 'not measured', rows.length - count('met') - count('missed') ? 'open-one' : '')}${tile(complete, journeys.length, 'journeys complete', journeys.some(j => j.run?.state === 'failed') ? 'bad-one' : complete < journeys.length ? 'open-one' : '')}</div></div>
<main>${bad.length ? `<h2>What is wrong</h2><ul class="misses">${bad.map(missItem).join('')}</ul>` : ''}${open.length ? `<h2>What is missing</h2><ul class="misses open">${open.map(missItem).join('')}</ul>` : ''}${!bad.length && !open.length ? '<h2>Nothing is wrong and nothing is missing</h2>' : ''}
<h2>Targets</h2>${bench ? `<p class="dim intro">Last run ${day(bench.at)} on ${esc(bench.machine.cpu)}, ${bench.machine.memoryGb} GB, window ${bench.size?.join(' x ') ?? 'unknown'}. ${bench.machine.busy ? `The machine was busy: ${esc(bench.machine.why)}.` : 'The machine was quiet.'}${bench.wrong?.length ? ` Not measured in this run: ${esc(bench.wrong.join('; '))}.` : ''}</p>` : ''}${rows.length ? `<div class="scroll"><table><thead><tr><th></th><th>Measure</th><th>Target</th><th>Measured</th><th>When</th></tr></thead><tbody>${sorted.map(r => targetRow(r, when)).join('')}</tbody></table></div>` : '<p class="why">No table of targets was found in docs/BENCHMARKS.md, section A.</p>'}
<h2>Journeys</h2>${journeys.map(j => journeyPart(j, when)).join('')}
<footer>Targets from docs/BENCHMARKS.md, results from tests/results. The white mark on a bar is the limit. A step counts as passed only when the server confirmed it. New numbers: <code>node tools/bench.mjs</code> and <code>node tools/journeys.mjs</code>, then <code>node tools/report.mjs</code>.</footer></main>
<dialog><img alt=""><p></p></dialog><script>${SCRIPT}</script></body></html>`;
}

/** Reads everything that is kept and answers what render() wants. */
export async function gather(dir = RESULTS) {
  const runs = readRuns('bench', dir), rows = compare(readTargets(fs.readFileSync(YARDSTICK, 'utf8')), runs);
  const journeys = (await load()).map(j => { const [run = null, ...earlier] = readRuns(`journey-${j.id}`, dir); return { id: j.id, title: j.title, planned: j.steps.length, run, earlier }; });
  return { rows, journeys, bench: runs[0] ?? null, when: { now: Date.now(), change: lastChange() } };
}

if (isMain(import.meta.url)) {
  await main('node tools/report.mjs', SPEC, async opts => {
    const file = path.resolve(opts.out ?? path.join(TMP, 'report', 'index.html')), found = await gather(opts.results ? path.resolve(opts.results) : undefined), { bad, open } = misses(found.rows, found.journeys);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, render(found));
    for (const m of bad) console.log(`WRONG    ${m.title}: ${(m.text ?? '').split('\n')[0].slice(0, 160)}`);
    for (const m of open) console.log(`MISSING  ${m.title}: ${(m.text ?? '').slice(0, 160)}`);
    console.log(`\n${rel(file)}, ${(fs.statSync(file).size / 1048576).toFixed(1)} MB. Open it with a double click.`);
  }, { words: false });
}
