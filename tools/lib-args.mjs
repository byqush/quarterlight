// Command line arguments for the tools: small, strict, and it answers --help by itself.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TMP = path.join(ROOT, '.tmp');

const kebab = s => s.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

const READ = {
  text: v => v,
  number: (v, key) => { const n = Number(v); if (v === '' || !Number.isFinite(n)) throw new Error(`--${key} needs a number, got "${v}"`); return n; },
  list: v => v.split(',').map(s => s.trim()).filter(Boolean),
  numbers: (v, key) => v.split(',').map(s => READ.number(s.trim(), key)),
  size: (v, key) => { const m = /^(\d+)x(\d+)$/i.exec(v); if (!m) throw new Error(`--${key} needs a size like 1600x900, got "${v}"`); return [+m[1], +m[2]]; },
};

/**
 * spec: { port: ['number', 9101, 'port to listen on'], quiet: ['flag', false, 'say less'] }.
 * Returns the options plus `_`, the words without a dash. A value may start with a minus sign: --at -4,10,3 works.
 */
export function parse(argv, spec) {
  const out = { _: [] };
  for (const key of Object.keys(spec)) out[key] = spec[key][1];
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (!word.startsWith('--')) { out._.push(word); continue; }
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

/** Runs a tool: handles --help and turns every failure into one readable message and exit code 1. */
export async function main(usage, spec, run) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) { console.log(help(usage, spec)); return; }
  try {
    const code = await run(parse(argv, spec));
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
