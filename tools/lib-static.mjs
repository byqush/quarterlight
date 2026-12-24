// The house rules that can be checked without running anything. Every rule returns findings: { file, line, text, warn? }.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { isBuiltin } from 'node:module';
import { ROOT } from './lib-args.mjs';
import { scan, expression, generateBodies, texts } from './lib-source.mjs';

export const MAX_LINES = 700;
const SOURCE = /\.(js|mjs)$/, COUNTED = /\.(js|mjs|css|html|bat)$/;
const TOP = ['server', 'client', 'shared', 'modules', 'tools', 'tests'];

const slash = p => p.replaceAll('\\', '/');

/** All files under a folder of the project, as paths from its root. */
export function filesUnder(root, dir) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && !e.parentPath.includes('node_modules'))
    .map(e => slash(path.relative(root, path.join(e.parentPath, e.name)))).sort();
}

/** Which rules apply to a file follows from where it lives. */
export function placeOf(file) {
  const p = file.split('/');
  if (p[0] === 'modules') return { area: 'module', id: p[1], side: ['shared', 'client', 'server', 'test'].includes(p[2]) ? p[2] : 'other' };
  return { area: p[0], id: null, side: p[0] === 'tests' || file.endsWith('.test.js') ? 'test' : p[0] };      // a test may lie beside the kernel
}

// ── syntax and imports ─────────────────────────────────────────────────────

/** Parses every file in one worker. Returns { file: { imports: [specifier] } | { error } }. */
function parseAll(root, files) {
  const code = `
    const { parentPort, workerData } = require('node:worker_threads');
    const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
    const out = {};
    for (const file of workerData.files) {
      try {
        const m = new vm.SourceTextModule(fs.readFileSync(path.join(workerData.root, file), 'utf8'), { identifier: file });
        out[file] = { imports: m.moduleRequests.map(r => r.specifier) };
      } catch (err) { out[file] = { error: err.message }; }
    }
    parentPort.postMessage(out);`;
  return new Promise((done, fail) => {
    const w = new Worker(code, { eval: true, workerData: { root, files }, execArgv: ['--experimental-vm-modules', '--disable-warning=ExperimentalWarning'] });
    w.once('message', done);
    w.once('error', fail);
  });
}

/** The line of a syntax error: only the command line parser tells it. */
function lineOfError(root, file) {
  const r = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  return +(/:(\d+)\r?\n/.exec(r.stderr)?.[1] ?? 1);
}

function dynamicImports(s) {
  const found = [], re = /\bimport\(\s*(['"`])/g;
  for (let m; (m = re.exec(s.code));) {
    const from = m.index + m[0].length, end = s.code.indexOf(m[1], from), text = s.source.slice(from, end);
    if (!text.includes('${')) found.push(text);
  }
  return found;
}

const lineOfImport = (s, spec) => { const i = s.source.search(new RegExp(`['"\`]${spec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"\`]`)); return i < 0 ? 1 : s.lineOf(i); };

/** Null when the import is fine, otherwise the sentence that says what is wrong with it. */
export function judgeImport(root, file, spec) {
  const here = placeOf(file), side = here.side, inNode = ['server', 'tools', 'test'].includes(side) || here.area === 'tools';
  if (isBuiltin(spec)) return inNode ? null : `"${spec}" exists only in Node, not in ${side}/ files`;
  if (spec === 'three' || spec.startsWith('three/addons/')) {
    if (side !== 'client' && !inNode) return `shared files must run without three.js, they cannot import "${spec}"`;
    if (side === 'server') return `the server has no graphics, it cannot import "${spec}"`;
    if (spec !== 'three' && !fs.existsSync(path.join(root, 'node_modules/three/examples/jsm', spec.slice(13)))) return `three.js has no addon "${spec}"`;
    return null;
  }
  if (!/^[./]/.test(spec)) {
    if (spec === 'ws' && inNode) return null;
    if (spec === 'playwright-core' && (here.area === 'tools' || side === 'test')) return null;
    return `package "${spec}" is not available here`;
  }
  if (spec.startsWith('/') && inNode) return `Node cannot follow "${spec}", use a relative path`;
  const target = spec.startsWith('/') ? spec.slice(1) : slash(path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)));
  if (target.startsWith('vendor/')) return side === 'client' ? null : `"${spec}" is only reachable from the browser`;
  if (target.startsWith('..')) return `"${spec}" leaves the project`;
  if (!fs.existsSync(path.join(root, target))) return `"${spec}" does not exist`;
  if (side === 'test' || here.area === 'tools') return null;
  const there = placeOf(target);
  if (there.area === 'shared') return null;
  if (here.area === 'module') {
    if (there.area !== 'module') return `"${spec}" is kernel code. Modules use the app or kernel object they receive`;
    if (there.id !== here.id) return `"${spec}" belongs to module ${there.id}. Talk to it through services, events or registries`;
  } else if (there.area === 'module') return `"${spec}" ties the kernel to one module`;
  if (there.side !== side && there.side !== 'shared') return `${side}/ files cannot import from ${there.side}/ ("${spec}")`;
  return null;
}

// ── rules about the text ───────────────────────────────────────────────────

const CLOCKS = /\bMath\s*\.\s*random\b|\bDate\s*\.\s*now\b|\bnew\s+Date\s*\(\s*\)|\bcrypto\s*\.\s*\w+/g;

function impure(s, from, to, why) {
  return [...s.code.slice(from, to).matchAll(CLOCKS)].map(m => ({
    line: s.lineOf(from + m.index), text: `${m[0].replace(/\s+/g, '')} ${why}: the same seed must give the same world. Use w.rng or w.noise`,
  }));
}

const MARKUP = /\.\s*(innerHTML|outerHTML)\s*\+?=(?!=)|\.\s*(insertAdjacentHTML|write|writeln)\s*\(/g;

function markup(s) {
  const found = [];
  for (const m of s.code.matchAll(MARKUP)) {
    const name = m[1] ?? m[2];
    if (/^write/.test(name) && !/\bdocument\s*$/.test(s.code.slice(0, m.index))) continue;
    let from = m.index + m[0].length;
    if (name === 'insertAdjacentHTML') from = s.code.indexOf(',', from) + 1;
    const value = expression(s, from), line = s.lineOf(m.index);
    if (value.includes('${') || /[^+]\+(?!\+)/.test(value)) found.push({ line, text: `${name} with values pasted into it lets players inject code. Build elements with ui.h and text nodes` });
    else if (!/^\s*(['"`])\s*\1\s*$/.test(value)) found.push({ line, warn: true, text: `${name} is set from a variable. Make sure no player text can reach it` });
  }
  return found;
}

const FOREIGN = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'location', 'HTMLElement', 'requestAnimationFrame', 'process', 'require', 'Buffer', '__dirname', '__filename', 'setImmediate'];
const FOREIGN_USE = new RegExp(`(?<![\\w$.])(${FOREIGN.join('|')})(?![\\w$]|\\s*:(?!:))`, 'g');

function foreign(s) {
  const found = [], seen = new Set();
  for (const m of s.code.matchAll(FOREIGN_USE)) {
    const name = m[1];
    if (seen.has(name)) continue;
    seen.add(name);
    // The word may simply be the name of a variable, a parameter or a method of this file.
    if (new RegExp(`\\b(?:const|let|var|function|class)\\s+(?:[\\w$,\\s]*,\\s*)?${name}\\b|[(,]\\s*${name}\\s*(?:[,)=][^=])|\\b${name}\\s*(?:\\([^)]*\\)\\s*\\{|=>)`).test(s.code)) continue;
    found.push({ line: s.lineOf(m.index), text: `${name} does not exist on both sides. Shared files use neither the page nor Node` });
  }
  return found;
}

// What is printed on a key. A letter alone counts only after a word like "press"; "PRESS A KEY" and "hit A Wall" are about no key called A.
const NAMED = 'Space ?[Bb]ar|Space|SPACE|Shift|SHIFT|Ctrl|CTRL|Control(?! [Rr]oom)|AltGr|Alt|ALT|Escape|ESCAPE|Esc|ESC|Enter|ENTER|Tab|TAB|Backspace|F1[0-2]|F[1-9]|WASD|W[ ,]+A[ ,]+S[ ,]+D|[Aa]rrow [Kk]eys?';
const MOUSE = '(?:left|right|middle|other|second) (?:mouse )?button', MODIFIER = '(?:Ctrl|Shift|Alt|Cmd)';
const AFTER = "(?![\\w'])", KEYS = `(?:(?:${NAMED}|${MOUSE}|A(?! [A-Z])|[B-Z])${AFTER}|[1-9] to [1-9]${AFTER})`;
const KEY_NAMES = new RegExp([
  `\\b(?:[Pp]ress|PRESS|[Hh]old|HOLD|[Hh]it|HIT|[Tt]ap|TAP|[Kk]eys?|KEY)(?:es|ing|s)?(?: (?:down|the|and hold|again|button|key))*[ "(]+${KEYS}`,
  `\\b(?:the|The) (?:(?:${NAMED})${AFTER}|[A-Z](?= key\\b))`,
  `\\b${MODIFIER} ?\\+ ?(?:(?:${NAMED})(?! ?\\+)|[A-Z0-9]|click|wheel)${AFTER}`,
  `\\b${MODIFIER} and (?:the|a) (?:wheel|click)\\b`,
  `\\((?!Esc)(?:${NAMED})\\)`,                                               // Esc is the one key nobody can change
  '\\b(?:left|right|middle|other) mouse button\\b|\\b(?:left|right|middle)[- ]click\\b',
  `(?:^|[.,?!:] |\\\\n)(?:Enter|Space|Escape|Esc|Tab|[B-HJ-Z]) (?:does|takes|puts|sends|changes)\\b`,
].join('|'));

/** A key that somebody has changed, a gamepad or a phone makes a sentence with a printed key wrong. */
function keyNames(s) {
  const forReaders = at => /aria-keyshortcuts['"]?\s*[:=,]\s*['"]$/.test(s.source.slice(Math.max(0, at - 40), at));       // there the printed name is the rule
  return texts(s).filter(({ at }) => !forReaders(at)).map(({ at, text }) => ({ at, m: KEY_NAMES.exec(text) })).filter(f => f.m).map(({ at, m }) => ({
    line: s.lineOf(at + m.index), warn: true, text: `"${m[0]}" names a key. It is wrong for a changed key, a gamepad and a phone: take app.input.glyph('<action>'), in help pages and hints [[<action>]]`,
  }));
}

function manifest(root, file, ids) {
  const id = file.split('/')[1], found = [], say = text => found.push({ file, line: 1, text });
  let m;
  try { m = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); } catch (err) { return [{ file, line: 1, text: `is not valid JSON: ${err.message}` }]; }
  if (m.id !== id) say(`"id" must be "${id}", the name of the folder`);
  if (typeof m.title !== 'string' || !m.title) say('"title" is missing');
  if (m.requires !== undefined && !Array.isArray(m.requires)) say('"requires" must be a list of module ids');
  else for (const need of m.requires ?? []) if (!ids.has(need)) say(`requires "${need}", which does not exist`);
  return found;
}

// ── all of it ──────────────────────────────────────────────────────────────

export const moduleIds = (root = ROOT) => fs.existsSync(path.join(root, 'modules'))
  ? fs.readdirSync(path.join(root, 'modules'), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort() : [];

/** modules: a list of ids, or null for the whole project. Returns { files, findings }. */
export async function checkStatic({ root = ROOT, modules = null } = {}) {
  const ids = new Set(moduleIds(root)), findings = [];
  const files = (modules ? modules.map(id => `modules/${id}`) : TOP).flatMap(dir => filesUnder(root, dir));
  if (!modules) for (const f of ['START.bat', 'START-LAN.bat']) if (fs.existsSync(path.join(root, f))) files.push(f);
  for (const id of modules ?? ids) if (!files.includes(`modules/${id}/module.json`)) findings.push({ file: `modules/${id}/module.json`, line: 1, text: 'is missing, so the platform does not see this module' });

  const sources = files.filter(f => SOURCE.test(f)), parsed = await parseAll(root, sources), scans = new Map();
  for (const file of files) {
    if (file.endsWith('/module.json')) findings.push(...manifest(root, file, ids));
    if (!COUNTED.test(file)) continue;
    const s = scan(fs.readFileSync(path.join(root, file), 'utf8'));
    if (s.lines > MAX_LINES) findings.push({ file, line: MAX_LINES, text: `has ${s.lines} lines, the limit is ${MAX_LINES}. Split it by meaning` });
    if (SOURCE.test(file)) scans.set(file, s);
  }

  const inWorker = new Set();                         // everything a server/worlds.js pulls in runs in the generator thread
  const follow = file => {
    if (inWorker.has(file) || !parsed[file]?.imports) return;
    inWorker.add(file);
    for (const spec of parsed[file].imports) if (spec.startsWith('.')) follow(path.posix.join(path.posix.dirname(file), spec));
  };
  sources.filter(f => /^modules\/[^/]+\/server\/worlds\.js$/.test(f)).forEach(follow);

  for (const [file, s] of scans) {
    const add = list => findings.push(...list.map(f => ({ file, ...f })));
    const { error, imports } = parsed[file], place = placeOf(file);
    if (error) { add([{ line: lineOfError(root, file), text: `syntax error: ${error}` }]); continue; }
    for (const spec of new Set([...imports, ...dynamicImports(s)])) {
      const text = judgeImport(root, file, spec);
      if (text) add([{ line: lineOfImport(s, spec), text }]);
    }
    if (place.side === 'test' || place.area === 'tools') continue;
    if (place.side === 'client') add(markup(s));
    add(keyNames(s));
    if (place.side === 'shared') add(foreign(s));
    if (inWorker.has(file)) add(impure(s, 0, s.code.length, 'is used while a world is generated'));
    else if (place.side !== 'client') for (const b of generateBodies(s)) add(impure(s, b.from, b.to, 'is used in a generate function'));
  }
  return { files: files.length, findings };
}

/** Every module needed by the given ones, themselves included. */
export function withRequired(ids, root = ROOT) {
  const all = new Set();
  const add = id => {
    if (all.has(id)) return;
    const file = path.join(root, 'modules', id, 'module.json');
    if (!fs.existsSync(file)) throw new Error(`There is no module "${id}" (modules/${id}/module.json is missing)`);
    all.add(id);
    let requires = [];
    try { requires = JSON.parse(fs.readFileSync(file, 'utf8')).requires ?? []; } catch { /* reported by the static check */ }
    for (const need of requires) if (fs.existsSync(path.join(root, 'modules', need, 'module.json'))) add(need);
  };
  ids.forEach(add);
  return [...all];
}
