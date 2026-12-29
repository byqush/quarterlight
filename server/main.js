// Starts Quarterlight:  node server/main.js [--port 2525] [--host 127.0.0.1] [--data data] [--only core,race] [--open] [--quiet] [--dev]
// Prints "READY http://127.0.0.1:<port>/" when people can join, and saves everything before it stops.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createKernel } from './kernel/index.js';
import { NAME, PORT } from '../shared/constants.js';

const STOP_LIMIT_MS = 15000;
const HELP = `${NAME}

  --port <number>       port to listen on, 0 for any free one (default ${PORT})
  --host <address>      127.0.0.1 for this computer only (default), 0.0.0.0 to let your network in
  --data <folder>       where worlds and accounts are saved (default data)
  --only <a,b>          run only these modules and what they require
  --open                open the browser when ready
  --quiet               show only warnings and errors
  --dev                 show debug lines and full stack traces, and let everybody arrive anywhere in a world: for tests, not for friends
  --watch-parent        stop when the standard input closes (used by the tools; the word "back" before that says that a new start follows)
`;

function readFlags() {
  try {
    const { values } = parseArgs({
      options: {
        port: { type: 'string', default: String(PORT) }, host: { type: 'string', default: '127.0.0.1' }, data: { type: 'string', default: 'data' }, only: { type: 'string' },
        open: { type: 'boolean' }, quiet: { type: 'boolean' }, dev: { type: 'boolean' }, 'watch-parent': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
      },
    });
    const port = Number(values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`"${values.port}" is not a port number.`);
    return { ...values, port, only: values.only?.split(',').map(s => s.trim()).filter(Boolean) };
  } catch (err) {
    process.stderr.write(`${err.message}\n\n${HELP}`);
    process.exit(2);
  }
}

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => {});           // the address is printed anyway
  child.unref();
}

// Whoever read our output may be gone. That must not keep the server from saving when it stops.
for (const out of [process.stdout, process.stderr]) out.on('error', () => {});

const flags = readFlags();
if (flags.help) { process.stdout.write(HELP); process.exit(0); }

let kernel = null, stopping = false, lastWord = '';
/** back: somebody starts us again at once. After a fault the launcher does, when there is one. */
async function stop(code, back = code !== 0 && !!flags['watch-parent']) {
  if (stopping) process.exit(1);         // asked twice: leave now
  stopping = true;
  setTimeout(() => process.exit(1), STOP_LIMIT_MS).unref();
  if (kernel) { kernel.log.info('saving and closing'); await kernel.close({ back }); }
  process.exit(code);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, () => stop(0));
if (flags['watch-parent']) process.stdin.on('data', text => { lastWord = `${lastWord}${text}`.slice(-20); }).on('end', () => stop(0, /\bback\b/.test(lastWord))).on('error', () => stop(0));

/** An error nobody caught. When it comes from a module, that module gets the blame and the platform keeps running. */
function uncaught(err, fatal) {
  if (!kernel?.modules) { process.stderr.write(`${err?.stack ?? err}\n`); if (fatal) void stop(1); return; }
  const owner = /[\\/]modules[\\/]([a-z][a-z0-9-]*)[\\/]/.exec(String(err?.stack ?? ''))?.[1] ?? null;
  kernel.modules._fail(owner, err instanceof Error ? err : new Error(String(err)), 'outside of any handler');
  if (fatal && !owner) void stop(1);
}
process.on('uncaughtException', err => uncaught(err, true));
process.on('unhandledRejection', err => uncaught(err, false));

try {
  kernel = await createKernel({ port: flags.port, host: flags.host, dataDir: resolve(flags.data), only: flags.only, quiet: flags.quiet, dev: flags.dev });
  const url = `http://127.0.0.1:${kernel.config.port}/`;
  process.stdout.write(`READY ${url}\n`);
  if (flags.open) openBrowser(url);
} catch (err) {
  process.stderr.write(`${NAME} could not start: ${flags.dev ? err.stack : err.message}\n`);
  process.exit(1);
}
