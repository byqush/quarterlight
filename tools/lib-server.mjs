// A private server as a child process: own port, own throw-away data folder, and it never outlives the tool that started it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TMP, rel } from './lib-args.mjs';
import { claimPort, isFree } from './lib-port.mjs';

export const SERVER_FILE = path.join(ROOT, 'server', 'main.js');
export const NODE_FLAGS = ['--disable-warning=ExperimentalWarning'];
const TAIL_LINES = 200, STOP_MS = 16000;           // the server gives itself 15 s to save everything

/** Every player arrives in the hub city, so a server with only some modules gets the hub as well. A misspelt module is an error, not an empty server. */
export function withHub(only) {
  if (!only?.length) return only;
  const exists = id => fs.existsSync(path.join(ROOT, 'modules', id, 'module.json'));
  for (const id of only) if (!exists(id)) throw new Error(`There is no module "${id}" (modules/${id}/module.json is missing)`);
  return exists('hub') ? [...new Set([...only, 'hub'])] : only;
}

/** An empty data folder for one run. */
export function freshData(name) {
  const dir = path.join(TMP, 'data', String(name));
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch {
    throw new Error(`The folder ${rel(dir)} is still in use. Is another server running on that port?`);
  }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function dropData(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* the next run on this port clears it */ }
}

/**
 * Starts server/main.js and waits for its READY line.
 * opts: port, host, only (list of modules, the hub comes along), data (folder to keep), dev, quiet, file (another entry file), onLine(line, isError), timeout.
 * Returns { url, port, dataDir, child, exited, lines, tail(n), stop({ back }) }. back: it is started again at once, and the pages say so.
 */
export async function startServer(opts = {}) {
  const { host = '127.0.0.1', only = null, data = null, dev = false, quiet = false, file = SERVER_FILE, onLine = null, timeout = 60000 } = opts;
  const modules = withHub(only);
  if (!fs.existsSync(file)) throw new Error(`${rel(file)} does not exist yet, so there is no server to start.`);
  let { port } = opts, release = () => {};
  if (port) {
    if (!await isFree(port, host)) throw new Error(`Port ${port} is already in use. Choose another one with --port.`);
  } else ({ port, release } = await claimPort());

  let dataDir;
  try { dataDir = data ? path.resolve(data) : freshData(port); } catch (err) { release(); throw err; }
  const args = [...NODE_FLAGS, file, '--port', String(port), '--host', host, '--data', dataDir, '--watch-parent'];
  if (modules?.length) args.push('--only', modules.join(','));
  if (dev) args.push('--dev');
  if (quiet) args.push('--quiet');

  // Windows ends the children of a killed process at once. A server whose data matters stands on its own instead:
  // it notices the closed stdin, saves, and leaves by itself.
  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: !!data });
  child.stdin.on('error', () => {});             // the server may be gone before the pipe is closed
  const lines = [];
  let ready;
  const up = new Promise(done => { ready = done; });
  const collect = (stream, isError) => {
    let rest = '';
    stream.setEncoding('utf8');
    const push = line => {
      if (!line.trim()) return;
      lines.push(line);
      if (lines.length > TAIL_LINES) lines.shift();
      const m = !isError && /^READY (\S+)/.exec(line);
      if (m) ready(m[1]);
      onLine?.(line, isError);
    };
    stream.on('data', text => { const parts = (rest + text).split(/\r?\n/); rest = parts.pop(); parts.forEach(push); });
    stream.on('end', () => push(rest));
  };
  collect(child.stdout, false);
  collect(child.stderr, true);

  const killNow = () => { try { child.kill('SIGKILL'); } catch { /* already gone */ } };
  if (!data) process.on('exit', killNow);
  const exited = new Promise(done => {
    child.once('error', err => { lines.push(err.message); done({ code: -1 }); });
    child.once('close', (code, signal) => done({ code: code ?? signal }));
  }).then(how => {
    process.off('exit', killNow);
    release();
    if (!data) dropData(dataDir);
    return how;
  });

  const tail = (n = 25) => lines.slice(-n).join('\n');
  let stopping = null;
  const stop = ({ back = false } = {}) => stopping ??= (async () => {
    child.stdin.end(back ? 'back\n' : '');       // --watch-parent: a closed stdin means "save and leave", the word before it that a new start follows
    const timer = setTimeout(killNow, STOP_MS);
    const how = await exited;
    clearTimeout(timer);
    return how;
  })();

  let timer;
  const first = await Promise.race([
    up.then(url => ({ url })),
    exited.then(how => ({ how })),
    new Promise(done => { timer = setTimeout(() => done({ late: true }), timeout); }),
  ]);
  clearTimeout(timer);
  if (first.how) throw new Error(`The server stopped while starting (exit ${first.how.code}).\n${tail() || '(it printed nothing)'}`);
  if (first.late) { killNow(); await exited; throw new Error(`The server was not ready after ${timeout / 1000} s.\n${tail() || '(it printed nothing)'}`); }
  return { url: first.url.replace(/\/$/, ''), port, dataDir, child, exited, lines, tail, stop };
}
