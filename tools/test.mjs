// Runs the tests: everything, or only what is named.
//   node tools/test.mjs                     tests/, the test folder of every module, and tests that lie beside the kernel
//   node tools/test.mjs race hub            the tests of two modules
//   node tools/test.mjs tests/page.test.js  one file; "page" alone finds it too
//
// Files run side by side, the longest first, and very long ones in several parts (lib-shards.mjs). Tests written with timed() from testkit.mjs
// measure time: they wait until everything else has finished, and then run one by one.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, main, rel } from './lib-args.mjs';
import { hashOf, isTest, namesOf, runAll } from './lib-shards.mjs';
import { filesUnder, moduleIds } from './lib-static.mjs';

const SPEC = {
  jobs: ['number', 12, 'test files that run at the same time; fewer while the processor is full'],
  grep: ['text', null, 'run only tests whose name matches this regular expression'],
  timeout: ['number', 180, 'seconds before one test counts as stuck'],
  verbose: ['flag', false, 'list every single test'],
  whole: ['flag', false, 'never split a file'],
  names: ['text', null, 'write the names of all tests that ran into this file'],
  memory: ['text', undefined, 'where the times of earlier runs are kept'],
};
const besideKernel = () => ['client', 'server', 'shared'].flatMap(dir => filesUnder(ROOT, dir)).filter(isTest);
const testsOf = id => filesUnder(ROOT, `modules/${id}/test`).filter(isTest);

function find(names) {
  if (!names.length) return [...filesUnder(ROOT, 'tests').filter(isTest), ...besideKernel(), ...moduleIds().flatMap(testsOf)];
  return [...new Set(names.flatMap(name => {
    const direct = path.resolve(name);
    if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return [rel(direct)];
    if (moduleIds().includes(name)) {
      const own = testsOf(name);
      if (!own.length) throw new Error(`Module ${name} has no tests in modules/${name}/test`);
      return own;
    }
    if (['client', 'server', 'shared'].includes(name)) return filesUnder(ROOT, name).filter(isTest);
    const file = `tests/${name}.test.js`;
    if (fs.existsSync(path.join(ROOT, file))) return [file];
    throw new Error(`"${name}" is neither a module, nor a test file, nor the name of one in tests/`);
  }))];
}

const indent = (text, by) => text.split('\n').map(l => by + l).join('\n');
const seconds = ms => `${(ms / 1000).toFixed(1)} s`;

/** Somebody who watches wants to see that it goes on. A log file does not. */
const progress = process.stdout.isTTY ? (done, all) => process.stdout.write(done < all ? `\r  ${done} of ${all} files ` : `\r${' '.repeat(30)}\r`) : null;

function report(file, f) {
  const of = state => f.tests.filter(t => t.state === state), failed = of('failed'), count = of('passed').length + failed.length;
  console.log(`${failed.length ? 'FAIL' : count ? 'ok  ' : 'none'}  ${file}  ${count} tests, ${seconds(f.ms)}${f.parts > 1 ? ` in ${f.parts} parts` : ''}`);
  for (const t of failed) console.log(`\n    ${t.name}${t.line ? ` (line ${t.line})` : ''}\n${indent(t.text, '      ')}\n`);
  for (const note of f.notes) console.log(indent(note, '    note: '));
  if (failed.length && f.output.length) console.log(`    what the file printed:\n${indent(f.output.join('').trim().split('\n').slice(-25).join('\n'), '      ')}\n`);
  return { passed: of('passed').length, failed: failed.length, skipped: of('skipped').length };
}

await main('node tools/test.mjs [module or file ...]', SPEC, async opts => {
  const files = find(opts._);
  if (!files.length) throw new Error('There are no tests yet');
  if (opts.jobs < 1) throw new Error('--jobs needs at least 1');
  const started = Date.now(), before = opts.names && Object.fromEntries(files.map(f => [f, hashOf(f)]));
  const all = await runAll(files, {
    jobs: Math.floor(opts.jobs), timeout: opts.timeout, grep: opts.grep, split: !opts.whole, memory: opts.memory && path.resolve(opts.memory),
    onPass: opts.verbose ? d => console.log(`  ok    ${d.name}  ${Math.round(d.details.duration_ms)} ms`) : null, onProgress: progress,
  });
  let passed = 0, failed = 0, skipped = 0;
  for (const [file, f] of all.files) { const n = report(file, f); passed += n.passed; failed += n.failed; skipped += n.skipped; }
  if (opts.names) fs.writeFileSync(path.resolve(opts.names), JSON.stringify({ files: before, names: namesOf(all.files) }, null, 1));
  console.log(`\n${failed ? `${failed} failed, ` : ''}${passed} passed${skipped ? `, ${skipped} skipped` : ''}, ${files.length} files, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  if (files.length > 1) console.log(`up to ${all.most} at once${all.alone ? `, ${all.alone} timed alone at the end` : ''}; this computer was ${Math.round(all.busy * 100)} % busy, with everything else that runs on it`);
  return failed || (!passed && !skipped) ? 1 : 0;
});
