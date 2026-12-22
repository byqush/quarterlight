// Is this module healthy? First the house rules (nothing runs), then both sides are loaded for real:
// the server with a fresh world, and a hidden browser that walks into it.
import { main } from './lib-args.mjs';
import { metricsOf } from './lib-bots.mjs';
import { startServer } from './lib-server.mjs';
import { checkStatic, moduleIds, withRequired } from './lib-static.mjs';
import { play } from './play.mjs';

const SPEC = {
  all: ['flag', false, 'the kernel and every module (the same as naming none)'],
  static: ['flag', false, 'only the house rules, start nothing'],
  world: ['text', null, 'world to walk into (default: the hub)'],
};

function printStatic({ files, findings }) {
  const errors = findings.filter(f => !f.warn), warnings = findings.filter(f => f.warn);
  for (const f of errors) console.log(`  error    ${f.file}:${f.line}  ${f.text}`);
  for (const f of warnings) console.log(`  warning  ${f.file}:${f.line}  ${f.text}`);
  console.log(`rules     ${errors.length ? `${errors.length} errors` : 'ok'}${warnings.length ? `, ${warnings.length} warnings` : ''} in ${files} files`);
  return errors.length;
}

/** The module a complaint is about, or null for the kernel. Server lines and page errors carry it in different places. */
function ownerOf(text) {
  const m = /module "([\w-]+)" is switched off/.exec(text) ?? /^\[[^\]]*\] \[([\w-]+)\]/.exec(text) ?? /^\d\d:\d\d:\d\d\s+(\S+)/.exec(text);
  return m && moduleIds().includes(m[1]) ? m[1] : null;
}
/** Splits problems into those of the checked modules and those that belong to somebody else, who came along as part of the hub. */
function sort(problems, ids) {
  const foreign = problems.filter(p => { const owner = ownerOf(p); return owner !== null && !ids.includes(owner); });
  return { problems: problems.filter(p => !foreign.includes(p)), foreign };
}

const isComplaint = line => /^\S+\s+\S+\s+error\s/.test(line) || /^\s*(Uncaught|\w*Error:)/.test(line);

/** Loads the server alone and names the modules it had to switch off. */
async function loadServer(server, ids) {
  const complaints = server.lines.filter(isComplaint), running = new Map((await metricsOf(server.url)).modules.map(m => [m.id, m]));
  const off = ids.filter(id => !running.get(id)?.on).map(id => `module ${id} is not running: ${running.get(id)?.reason ?? 'the server did not find it'}`);
  return sort([...complaints, ...off], ids);
}

/** Loads the page and returns its problems; the server's complaints during the visit count too. */
async function loadBrowser(server, ids, world) {
  const before = new Set(server.lines), found = [];
  try {
    const note = await play({ server, world }, async ({ app, wait, loadMs, errors }) => {
      await wait(1500);                                                       // frames, timers and the first messages get their chance to fail
      const missing = await app((app, ids) => { const by = new Map(app.modules.all().map(m => [m.id, m])); return ids.filter(id => !by.has(id) || by.get(id).failed); }, ids);
      found.push(...errors.splice(0), ...missing.map(id => `module ${id} is not running in the browser`));
      return `on screen after ${(loadMs / 1000).toFixed(1)} s`;
    });
    return { note, ...sort([...found, ...server.lines.filter(l => !before.has(l) && isComplaint(l))], ids) };
  } catch (err) { return { problems: [err.message], foreign: [] }; }
}

function report(side, { problems, foreign }, note = '') {
  const print = (p, mark) => console.log(p.split('\n').map(l => `  ${mark}${l}`).join('\n'));
  for (const p of problems) print(p, '');
  for (const p of foreign) print(p, '(another module, not counted)  ');
  console.log(`${side}${problems.length ? `${problems.length} problem${problems.length > 1 ? 's' : ''}` : `ok${note ? `, ${note}` : ''}`}`);
  return problems.length;
}

await main('node tools/check.mjs race        (or several modules, or --all)', SPEC, async opts => {
  const named = opts.all || !opts._.length ? null : opts._;
  const only = named ? withRequired(named) : null, ids = only ?? moduleIds();
  console.log(named ? `Checking ${named.join(', ')}${only.length > named.length ? ` (loads ${only.join(', ')})` : ''}` : 'Checking everything');
  let bad = printStatic(await checkStatic({ modules: named }));
  if (!opts.static) {
    let server = null;
    try { server = await startServer({ only }); } catch (err) { bad += report('server    ', { problems: [err.message], foreign: [] }); }
    if (server) {
      try {
        bad += report('server    ', await loadServer(server, ids), `${ids.length} modules`);
        const visit = await loadBrowser(server, ids, opts.world);
        bad += report('browser   ', visit, visit.note);
      } finally { await server.stop(); }
    }
  }
  console.log(bad ? '\nNot healthy yet.' : '\nHealthy.');
  return bad ? 1 : 0;
});
