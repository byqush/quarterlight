// Runs the tests: everything, or only what is named.
//   node tools/test.mjs                     tests/ and the test folder of every module
//   node tools/test.mjs race hub            the tests of two modules
//   node tools/test.mjs tests/net.test.js   one file; "net" alone finds it too
import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';
import { ROOT, main, rel } from './lib-args.mjs';
import { NODE_FLAGS } from './lib-server.mjs';
import { filesUnder, moduleIds } from './lib-static.mjs';

const SPEC = {
  jobs: ['number', 4, 'test files that run at the same time'],
  grep: ['text', null, 'run only tests whose name matches this regular expression'],
  timeout: ['number', 180, 'seconds before one test counts as stuck'],
  verbose: ['flag', false, 'list every single test'],
};
const isTest = f => /\.test\.m?js$/.test(f);
const testsOf = id => filesUnder(ROOT, `modules/${id}/test`).filter(isTest);

function find(names) {
  if (!names.length) return [...filesUnder(ROOT, 'tests').filter(isTest), ...moduleIds().flatMap(testsOf)];
  return [...new Set(names.flatMap(name => {
    const direct = path.resolve(name);
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return [rel(direct)];
    if (moduleIds().includes(name)) {
      const own = testsOf(name);
      if (!own.length) throw new Error(`Module ${name} has no tests in modules/${name}/test`);
      return own;
    }
    const file = `tests/${name}.test.js`;
    if (fs.existsSync(path.join(ROOT, file))) return [file];
    throw new Error(`"${name}" is neither a module, nor a test file, nor the name of one in tests/`);
  }))];
}

const reason = err => { const e = err?.cause ?? err; return String(e?.stack ?? e?.message ?? e).split('\n').filter(l => !l.includes('node:internal')).slice(0, 14).join('\n'); };
const indent = (text, by) => text.split('\n').map(l => by + l).join('\n');

function execute(files, opts) {
  return new Promise((done, fail) => {
    const per = new Map(files.map(f => [f, { passed: 0, failed: [], skipped: 0, ms: 0, output: [] }]));
    const stream = run({
      files: files.map(f => path.join(ROOT, f)), concurrency: opts.jobs, timeout: opts.timeout * 1000, execArgv: NODE_FLAGS,
      ...(opts.grep && { testNamePatterns: [new RegExp(opts.grep)] }),
    });
    const of = d => per.get(d.file && rel(d.file)) ?? per.get(d.name && rel(path.resolve(ROOT, d.name)));
    const isFile = d => d.nesting === 0 && d.name && isTest(d.name);         // the process itself is reported like a test
    stream.on('test:pass', d => {
      const f = of(d);
      if (!f || d.details.type === 'suite' || isFile(d)) return;
      if (d.skip !== undefined) f.skipped++; else f.passed++;
      if (opts.verbose) console.log(`  ok    ${d.name}  ${Math.round(d.details.duration_ms)} ms`);
    });
    stream.on('test:fail', d => {
      const f = of(d);
      if (!f) return;
      if (d.details.error?.failureType === 'subtestsFailed') return;          // its children have been reported already
      f.failed.push({ name: isFile(d) ? 'the file as a whole' : d.name, line: isFile(d) ? null : d.line, text: reason(d.details.error) });
    });
    stream.on('test:summary', d => { const f = of(d); if (f) f.ms = d.duration_ms; });
    for (const type of ['test:stderr', 'test:stdout']) stream.on(type, d => of(d)?.output.push(d.message));
    stream.on('error', fail);
    stream.on('end', () => done(per));
    stream.resume();
  });
}

await main('node tools/test.mjs [module or file ...]', SPEC, async opts => {
  const files = find(opts._);
  if (!files.length) throw new Error('There are no tests yet');
  const started = Date.now(), per = await execute(files, opts);
  let passed = 0, failed = 0, skipped = 0;
  for (const [file, f] of per) {
    passed += f.passed; failed += f.failed.length; skipped += f.skipped;
    const count = f.passed + f.failed.length;
    console.log(`${f.failed.length ? 'FAIL' : count ? 'ok  ' : 'none'}  ${file}  ${count} tests, ${(f.ms / 1000).toFixed(1)} s`);
    for (const t of f.failed) console.log(`\n    ${t.name}${t.line ? ` (line ${t.line})` : ''}\n${indent(t.text, '      ')}\n`);
    if (f.failed.length && f.output.length) console.log(`    what the file printed:\n${indent(f.output.join('').trim().split('\n').slice(-25).join('\n'), '      ')}\n`);
  }
  console.log(`\n${failed ? `${failed} failed, ` : ''}${passed} passed${skipped ? `, ${skipped} skipped` : ''}, ${files.length} files, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return failed || (!passed && !skipped) ? 1 : 0;
});
