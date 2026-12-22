// Calm, readable log: one line per event with the time and the part that speaks.
//
//   21:04:11  race      warn  the start gate has no spawn point
//
// quiet hides info lines, dev adds debug lines and full stack traces.
import { inspect } from 'node:util';

const PAINT = { warn: '\x1b[33m', error: '\x1b[31m', debug: '\x1b[90m', dim: '\x1b[90m', off: '\x1b[0m' };
const BREAKS = /\s*[\r\n]+\s*/g;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g;       // names and messages of players must not steer the terminal

const pad = n => String(n).padStart(2, '0');
const clock = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

/** The first line of a stack that belongs to our own code, as "modules/race/server/index.js:41:7". */
export function whereOf(err) {
  for (const line of String(err?.stack ?? '').split('\n')) {
    const m = /((?:server|client|shared|modules|tools|tests)[\\/][^():]*:\d+(?::\d+)?)/.exec(line);
    if (m && !line.includes('node_modules')) return m[1].replaceAll('\\', '/');
  }
  return '';
}

function words(value, dev) {
  if (value instanceof Error) {
    if (dev) return value.stack ?? value.message;
    const at = whereOf(value);
    return at ? `${value.message} (${at})` : value.message;
  }
  return typeof value === 'string' ? value : inspect(value, { depth: 4, breakLength: Infinity, compact: true });
}

export function createLog({ quiet = false, dev = false } = {}) {
  const line = (stream, level, name, args) => {
    const paint = stream.isTTY ? PAINT : null;
    const time = clock(new Date()), who = name.padEnd(9), mark = level === 'info' ? '' : `${level}  `;
    // In dev a stack may span lines; everything else stays on one.
    const text = args.map(a => (dev && a instanceof Error ? words(a, true) : words(a, false).replace(BREAKS, ' | ').replace(CONTROL, ''))).join(' ');
    stream.write(paint
      ? `${paint.dim}${time}${paint.off}  ${who} ${level === 'info' ? '' : paint[level] + mark + paint.off}${text}\n`
      : `${time}  ${who} ${mark}${text}\n`);
  };
  const named = name => ({
    info: (...a) => { if (!quiet) line(process.stdout, 'info', name, a); },
    warn: (...a) => line(process.stderr, 'warn', name, a),
    error: (...a) => line(process.stderr, 'error', name, a),
    debug: (...a) => { if (dev) line(process.stdout, 'debug', name, a); },
    child: named,
  });
  return named('kernel');
}
