// Command line arguments for the tools: small, strict, and it answers --help by itself.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TMP = path.join(ROOT, '.tmp');

const kebab = s => s.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

const READ = {
  text: v => v,
  // A folder in quotation marks that ends with a backslash arrives with the mark in its name, and with every word behind it: Windows reads \" as a letter.
  folder: (v, key) => {
    const [dir, ...rest] = v.split('"');
    if (rest.join('').trim()) throw new Error(`Leave out the backslash at the end of the folder: --${key} "${dir.replace(/\\+$/, '')}"`);
    if (!dir.trim()) throw new Error(`--${key} needs the name of a folder`);
    return dir;
  },
  number: (v, key) => { const n = Number(v); if (v === '' || !Number.isFinite(n)) throw new Error(`--${key} needs a number, got "${v}"`); return n; },
  port: (v, key) => { if (!/^\d{1,5}$/.test(v) || +v < 1 || +v > 65535) throw new Error(`--${key} needs a whole number from 1 to 65535, for example --${key} 2626, got "${v}"`); return +v; },
  list: v => v.split(',').map(s => s.trim()).filter(Boolean),
  numbers: (v, key) => v.split(',').map(s => READ.number(s.trim(), key)),
  size: (v, key) => { const m = /^(\d+)x(\d+)$/i.exec(v); if (!m) throw new Error(`--${key} needs a size like 1600x900, got "${v}"`); return [+m[1], +m[2]]; },
};

/** What people type to learn what they can type, the Windows way too. */
export const wantsHelp = argv => argv.some(word => /^(--help|-h|-\?|\/\?)$/i.test(word));

/** A word that belongs to no option, and what was probably meant: a number is a port, and what follows a folder is the rest of its name. */
function stray(argv, i, spec) {
  const word = argv[i], before = argv[i - 1] ?? '', cut = before.startsWith('--') ? before.indexOf('=') : -1;
  const [option, value] = cut > 0 ? [before.slice(0, cut), before.slice(cut + 1)] : [argv[i - 2] ?? '', before], end = argv.findIndex((w, at) => at > i && w.startsWith('--'));
  const meant = /^\d{4,5}$/.test(word) && spec.port ? `--port ${word}`
    : option.startsWith('--') && ['text', 'folder'].includes(spec[camel(option.slice(2))]?.[0]) ? `${option} "${[value, ...argv.slice(i, end < 0 ? undefined : end)].join(' ')}"` : '';
  throw new Error(`"${word}" belongs to no option. ${meant ? `Did you mean: ${meant}` : 'Try --help'}`);
}

/**
 * spec: { port: ['number', 9101, 'port to listen on'], quiet: ['flag', false, 'say less'] }.
 * Returns the options plus `_`, the words without a dash. A value may start with a minus sign: --at -4,10,3 works.
 * words: false for a tool that takes none: a word nobody reads is a mistake of whoever typed it, and they have to hear of it before anything starts.
 */
export function parse(argv, spec, { words = true } = {}) {
  const out = { _: [] };
  for (const key of Object.keys(spec)) out[key] = spec[key][1];
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (!word.startsWith('--')) { if (!words) stray(argv, i, spec); out._.push(word); continue; }
    const cut = word.indexOf('='), name = word.slice(2, cut < 0 ? undefined : cut), key = camel(name), rule = spec[key];
    if (!rule) throw new Error(`unknown option --${name}. Try --help`);
    if (rule[0] === 'flag') { out[key] = cut < 0 || word.slice(cut + 1) !== '0'; continue; }
    const value = cut < 0 ? argv[++i] : word.slice(cut + 1);
    if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
    out[key] = READ[rule[0]](value, name);
  }
  return out;
}

export function help(usage, spec) {
  const rows = Object.entries(spec).map(([key, [type, , text]]) => [`  --${kebab(key)}${type === 'flag' ? '' : ` <${type}>`}`, text]);
  const wide = Math.max(...rows.map(r => r[0].length)) + 2;
  return `${usage}\n\n${rows.map(([a, b]) => a.padEnd(wide) + b).join('\n')}\n`;
}

/** Node calls its SQLite an experiment at every start. START.bat hides that with a flag, but whoever types "node tools/..." has none, and it reads as if something were broken. */
function hideExperiment() {
  const warn = process.emitWarning;
  process.emitWarning = (warning, ...more) => { if (!/SQLite is an experimental/.test(String(warning?.message ?? warning))) warn.call(process, warning, ...more); };
}

/** Runs a tool: handles --help and turns every failure into one readable message and exit code 1. words: false when it takes options only, see parse(). */
export async function main(usage, spec, run, { words = true } = {}) {
  const argv = process.argv.slice(2);
  if (wantsHelp(argv)) { console.log(help(usage, spec)); return; }
  hideExperiment();
  try {
    const code = await run(parse(argv, spec, { words }));
    process.exitCode = code ?? 0;
  } catch (err) {
    console.error(`\n${err.message}`);
    if (process.env.QL_DEBUG) console.error(err.stack);
    process.exitCode = 1;
  }
}

/** True when the file was started from the command line and not imported. */
export const isMain = url => process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(url);
export const sleep = ms => new Promise(done => setTimeout(done, ms));
export const rel = file => path.relative(ROOT, file).replaceAll('\\', '/');
