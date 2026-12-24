// A second copy of the platform to work on kernel files without anybody noticing, and the way back in one step.
//
//   node modules/net/test/tree.mjs W08.1                                       a fresh copy in .tmp/W08.1/tree
//   node .tmp/W08.1/tree/tools/drive.mjs open w08-1 --as Ann                   every tool of the copy runs the copy
//   node --test ".tmp/W08.1/tree/tests/server-rooms.test.js"
//   node modules/net/test/tree.mjs W08.1 put server/kernel/room-snap.js        checks the syntax, then replaces the real files at once
//
// "put" refuses when the real file has changed since the copy was made: then somebody else wrote it, and their work must not be lost.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../../../tools/lib-args.mjs';

const PARTS = ['server', 'client', 'shared', 'tools', 'tests', 'modules', 'types', 'package.json'];
const LINKS = ['node_modules', '.tmp/locks'];         // the locks are shared, so ports and browsers are counted for the whole machine
const [id, verb = 'make', ...files] = process.argv.slice(2);

function stop(text) { console.error(text); process.exit(1); }
if (!/^[LW]\d\d(\.\d)?$/.test(id ?? '')) stop('Say who you are: node modules/net/test/tree.mjs W08.1 [put file ...]');
const tree = path.join(ROOT, '.tmp', id, 'tree'), base = path.join(ROOT, '.tmp', id, 'base');
const same = (a, b) => fs.existsSync(a) === fs.existsSync(b) && (!fs.existsSync(a) || fs.readFileSync(a).equals(fs.readFileSync(b)));

function make() {
  fs.mkdirSync(tree, { recursive: true });
  for (const dir of [tree, base]) for (const part of PARTS) fs.rmSync(path.join(dir, part), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  for (const part of PARTS) fs.cpSync(path.join(ROOT, part), path.join(tree, part), { recursive: true });
  for (const part of ['server', 'client', 'shared']) fs.cpSync(path.join(ROOT, part), path.join(base, part), { recursive: true });      // how it was, to notice foreign changes
  for (const link of LINKS) {
    const at = path.join(tree, link);
    fs.mkdirSync(path.join(ROOT, link), { recursive: true });
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (!fs.existsSync(at)) fs.symlinkSync(path.join(ROOT, link), at, 'junction');
  }
  console.log(`The copy is ready: ${path.relative(ROOT, tree).replaceAll('\\', '/')}`);
}

function put() {
  if (!files.length) stop('Which files? For example: put server/kernel/room-snap.js');
  const list = files.map(f => path.relative(ROOT, path.resolve(ROOT, f)).replaceAll('\\', '/'));
  for (const file of list) {
    const from = path.join(tree, file);
    if (file.startsWith('..') || !fs.existsSync(from)) stop(`${file} is not in the copy.`);
    if (/^(server|client|shared)\//.test(file) && !same(path.join(ROOT, file), path.join(base, file)) && !same(path.join(ROOT, file), from)) stop(`${file} was changed outside your copy. Compare the two, bring both changes together in the copy, then copy the real file over ${path.relative(ROOT, path.join(base, file))} and try again.`);
    if (/\.m?js$/.test(file)) {
      const r = spawnSync(process.execPath, ['--check', from], { encoding: 'utf8' });
      if (r.status !== 0) stop(r.stderr);
    }
  }
  // First everything next to its place, then one quick rename after the other.
  for (const file of list) { fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true }); fs.copyFileSync(path.join(tree, file), path.join(ROOT, `${file}.${id}.new`)); }
  for (const file of list) {
    fs.renameSync(path.join(ROOT, `${file}.${id}.new`), path.join(ROOT, file));
    fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
    fs.copyFileSync(path.join(tree, file), path.join(base, file));
  }
  console.log(`In place: ${list.join(', ')}`);
}

if (verb === 'make') make(); else if (verb === 'put') put(); else stop(`There is no "${verb}". It is: tree.mjs ${id}   or   tree.mjs ${id} put <files>`);
