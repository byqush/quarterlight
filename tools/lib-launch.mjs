// What the launcher (lib-start.mjs) and the doctor (doctor.mjs) are made of: the checks, and the supervisor that keeps the server alive.
// Nothing here asks on its own: whoever calls brings say(), ask() and startServer, so the tests can bring others.
// No import of node:sqlite at the top: an old Node has to get far enough to read the sentence that it is too old.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { BEAT_MS, deskOf, launcherOf, readJson, takeWish, writeJson } from '../modules/ops/server/files.js';
import { qr } from '../modules/ops/shared/qr.js';
import { bytes } from '../modules/ops/shared/words.js';
import { isFree } from './lib-port.mjs';

export const NODE_NEEDED = [22, 16];
const NODE_PAGE = 'https://nodejs.org';
const DISK_BAD = 200 * 1024 * 1024, DISK_LOW = 1024 * 1024 * 1024;
const OTHER_PORTS = [2626, 2727, 2828, 2929, 3030, 3131];
const LOG_LIMIT = 200 * 1000;
const WISH_MS = 1000, STALE_WISH_MS = 60000;
const CRASH_WINDOW_MS = 5 * 60000, CRASH_LIMIT = 3, CRASHES_KEPT = 20;
const HELD_MS = 10000;                   // between two starts while the file with the worlds is held or the disk is full
const OWNER_MS = 60000;                  // so long the server may take to warn people before the doors open for their first owner
const SAVING_MS = 16000;                 // the server gives itself 15 s to save everything
const TELL_MS = 3000;                    // a file that is held for less than this is a hiccup, and the window says nothing about it
/** What stands in the way of saving, and what helps. */
const HURDLE = {
  full: ['the disk is full', 'Empty the recycle bin or delete something large.'],
  locked: ['another program is using the file with the worlds', 'Close that program, a backup or a viewer perhaps.'],
};

const wait = ms => new Promise(done => setTimeout(done, ms));
/** Names and log lines come from outside: they must not steer the terminal. */
export const plain = text => String(text ?? '').replace(/\x1b\[[0-9;]*m/g, '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim();
const alive = pid => { try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; } };

// ── the checks ──────────────────────────────────────────────────────────────
// Each answers { title, state: 'good' | 'watch' | 'bad', text, fix }. There is one fix, and it is the one that helps most people.
const good = (title, text) => ({ title, state: 'good', text, fix: '' });
const watch = (title, text, fix) => ({ title, state: 'watch', text, fix });
const bad = (title, text, fix, more = {}) => ({ title, state: 'bad', text, fix, ...more });

export function checkNode(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number), [wantMajor, wantMinor] = NODE_NEEDED;
  if (major > wantMajor || (major === wantMajor && minor >= wantMinor)) return good('Node.js', `Version ${version}.`);
  return bad('Node.js', `Node.js on this computer is version ${version}. Quarterlight needs ${NODE_NEEDED.join('.')} or newer.`, `Install the current version from ${NODE_PAGE}, then start again.`);
}

export function checkParts(root) {
  let wanted;
  try { wanted = Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).dependencies ?? {}); } catch {
    return bad('Parts', 'The file package.json is missing or damaged, so this folder is not complete.', 'Unpack or copy the whole Quarterlight folder again. Keep your folder "data": your worlds are in it.');
  }
  const missing = wanted.filter(name => !fs.existsSync(path.join(root, 'node_modules', name, 'package.json')));
  if (!missing.length) return good('Parts', `All ${wanted.length} parts are here.`);
  return bad('Parts', missing.length === wanted.length ? 'The parts Quarterlight is built from are not here yet.' : `Some parts are missing: ${missing.join(', ')}.`,
    'Start Quarterlight and answer Y: it fetches them once from the internet.', { missing });
}

/** Who answers on this port: 'ours', 'other' or null. */
export function whoAnswers(port, timeout = 2000) {
  return new Promise(done => {
    const req = http.get({ host: '127.0.0.1', port, path: '/healthz', agent: false, timeout }, res => {
      let text = '';
      res.on('data', d => { if (text.length < 4096) text += d; });
      res.on('end', () => done(/"name"\s*:\s*"Quarterlight"/.test(text) ? 'ours' : 'other'));
      res.on('error', () => done('other'));
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'SILENT' })));
    req.on('error', err => done(err.code === 'ECONNREFUSED' ? null : 'other'));
  });
}

/** The answer of a small program of Windows, or '' when there is none. Only used for looking, never for changing. */
const askWindows = (file, args, timeout = 4000) => new Promise(done => {
  if (process.platform !== 'win32') { done(''); return; }
  execFile(file, args, { timeout, windowsHide: true }, (err, out) => done(err ? '' : String(out)));
});

/** The number of the program that listens on a port, or 0. */
async function pidOn(port) {
  const line = (await askWindows('netstat', ['-ano', '-p', 'tcp'])).split(/\r?\n/).map(l => l.trim().split(/\s+/)).find(c => c[1]?.endsWith(`:${port}`) && /:0$/.test(c[2] ?? ''));
  return Number(line?.at(-1)) || 0;
}

/** The name of the program that listens on a port, or ''. */
export async function programOn(port) {
  const pid = await pidOn(port);
  if (!pid) return '';
  return /^"([^"]+)"/.exec(await askWindows('tasklist', ['/fi', `PID eq ${pid}`, '/fo', 'csv', '/nh']))?.[1] ?? '';
}

/** The folder in a command line of server/main.js, or ''. */
export function dataIn(command) {
  const [, quoted, bare] = /\s--data(?:\s+|=)(?:"([^"]+)"|(\S+))/.exec(command) ?? [], dir = quoted ?? bare ?? '';
  return path.isAbsolute(dir) ? dir : '';
}
const samePlace = (a, b) => {
  const [x, y] = [a, b].map(dir => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } });
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
};
/**
 * For a port on which a Quarterlight answers: null when it has the worlds of dataDir, otherwise { dir }, its folder, '' when that cannot be read.
 * The server does not tell its folder, and one of an older version never will. So we read how it was started: in base64, because Windows bends the
 * umlauts of a path. Started by hand it may name no folder; then our own database shows whether somebody has it open.
 */
export async function otherWorlds(port, dataDir) {
  const pid = await pidOn(port);
  const line = pid ? await askWindows('powershell', ['-NoProfile', '-NonInteractive', '-Command',
    `[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine))`], 9000) : '';
  const dir = dataIn(Buffer.from(line.trim(), 'base64').toString('utf8'));
  if (dir) return samePlace(dir, dataDir) ? null : { dir };
  return fs.existsSync(`${databaseOf(dataDir)}-wal`) ? null : { dir };
}
export const elsewhere = (port, { dir }) => bad('Port', `Another Quarterlight is running on port ${port}${dir ? `. Its worlds are in ${dir}` : ', with other worlds'}.`, 'Close its window, then start this one again.');

export async function otherPort(taken) {
  for (const port of OTHER_PORTS) if (port !== taken && await isFree(port)) return port;
  return null;
}

/** running: this server answers there itself, which is fine, as long as it has the worlds of dataDir. */
export async function checkPort(port, dataDir = null) {
  const who = await whoAnswers(port), others = who === 'ours' && dataDir ? await otherWorlds(port, dataDir) : null;
  if (others) return elsewhere(port, others);
  if (who === 'ours') return { ...good('Port', `Quarterlight is running on port ${port} right now.`), running: true };
  if (!who && await isFree(port)) return good('Port', `Port ${port} is free.`);
  const name = await programOn(port), other = await otherPort(port);
  return bad('Port', `Port ${port} is used by ${name ? `another program (${name})` : 'another program'}.`,
    other ? `Close that program, or use another port: .\\START.bat --port ${other}` : 'Close that program, then start again.', { other });
}

/** Only trying shows it: Windows answers yes for a folder whose rights say no. */
function mayWrite(dir) {
  const probe = path.join(dir, `quarterlight-${process.pid}.try`);
  try { fs.mkdirSync(probe); fs.rmdirSync(probe); return true; } catch { return false; }
}
/** root: the folder of Quarterlight. Whoever keeps the worlds somewhere else need not move it. */
export function checkDisk(dir, root = null) {
  const full = path.resolve(dir), { root: drive } = path.parse(full), own = root !== null && !/^\.\.|:|^\\/.test(path.relative(root, full));
  let at = full;
  while (!fs.existsSync(at) && path.dirname(at) !== at) at = path.dirname(at);        // the folder may not exist before the first start
  if (!fs.existsSync(at)) {
    return bad('Disk', /^\w:/.test(drive) ? `There is no drive ${drive.slice(0, 2)}.` : `${drive} cannot be reached.`, 'Connect it and start again, or name another folder after --data.');
  }
  if (!fs.statSync(at).isDirectory()) return bad('Disk', `${at} is a file, not a folder.`, 'Name a folder after --data.');
  let free = null;
  try { const s = fs.statfsSync(at); free = s.bavail * s.bsize; } catch { /* the drive has gone this moment */ }
  if (free !== null && free < DISK_BAD) return bad('Disk', `Only ${bytes(free)} are free on this disk. Worlds could not be saved.`, 'Empty the recycle bin or delete something large, then start again.');
  if (free === null || !mayWrite(at)) {
    return bad('Disk', `Nothing can be saved in ${at}.`, own ? 'Move the Quarterlight folder to a place where you may write, such as your own user folder.' : 'Name another folder after --data, one where you may write.');
  }
  if (free < DISK_LOW) return watch('Disk', `Only ${bytes(free)} are free on this disk.`, 'Make some room soon: worlds and their copies grow.');
  return good('Disk', `${bytes(free)} free.`);
}

export const databaseOf = dataDir => path.join(dataDir, 'quarterlight.db');

const sizeOf = file => { try { return fs.statSync(file).size; } catch { return 0; } };

/**
 * The file with the worlds is missing, but something that looks like them is there: a new city beside it, built without a word, would look as if everything were lost.
 * laid: a file in the folder that was put back by hand and has another name. Windows hides ".db", so it is easily called quarterlight.db.db. Otherwise the newest good copy.
 * -> { file, at, laid, ok, text } or null
 */
export function missingWorlds(dataDir, copies) {
  if (fs.existsSync(databaseOf(dataDir))) return null;
  const laid = [];
  try {
    for (const { name: file } of fs.readdirSync(dataDir, { withFileTypes: true }).filter(e => e.isFile() && /\.db$|^quarterlight$/i.test(e.name))) {
      const { ok, text, damaged } = copies.checkDatabase(path.join(dataDir, file));
      if (ok || damaged) laid.push({ file, at: fs.statSync(path.join(dataDir, file)).mtimeMs, laid: true, ok, text: plain(text).replace(/^This copy/, 'It') });          // anything else is some other database
    }
  } catch { /* there is no such folder yet, or it was taken away while we looked */ }
  const newest = laid.filter(f => f.ok).sort((a, b) => b.at - a.at)[0], copy = newest ? null : newestGoodCopy(dataDir, copies);
  return newest ?? (copy ? { file: copy.file, at: copy.at, laid: false, ok: true, text: '' } : laid[0] ?? null);
}
/** The same in words: { text, fix } */
export const missingWords = (dataDir, m) => ({
  text: !m.ok ? `There are no worlds in ${dataDir} yet. ${m.file} lies there, but it cannot be used. ${m.text}`
    : m.laid ? `There are no worlds in ${dataDir} yet, but a copy of them lies there: ${m.file}, from ${moment(m.at)}.`
      : `The file with your worlds is not in ${dataDir} any more, but copies of it are. The newest good one is from ${moment(m.at)}.`,
  fix: m.ok ? 'Start Quarterlight: it asks whether to go on with that copy.' : 'Put another copy there, or start Quarterlight for a new city.',
});

export function checkWorlds(dataDir, copies) {
  const file = databaseOf(dataDir), missing = missingWorlds(dataDir, copies);
  if (missing) { const { text, fix } = missingWords(dataDir, missing); return watch('Worlds', text, fix); }
  if (!fs.existsSync(file)) return good('Worlds', 'None yet. The first start builds the city.');
  const r = copies.checkDatabase(file);
  if (r.ok) return good('Worlds', `The file with all worlds is whole (${bytes(sizeOf(file) + sizeOf(`${file}-wal`))}).`);
  // Somebody else is reading or writing it: that says nothing against the worlds, and the start waits for its end by itself.
  if (heldBy(r.text)) return watch('Worlds', `Another program is using the file with all worlds (${file}).`, 'Close that program, a backup or a viewer perhaps.');
  const why = plain(r.text).replace(/^This copy/, 'That file');          // the words were made for a copy
  return bad('Worlds', `The file with all worlds (${file}) cannot be used. ${why}`.trim(), 'Start Quarterlight: it offers you the newest good copy.');
}

/** Does somebody run this place? An account alone is not enough: one that was made over the network belongs to a player like all others.
 * Only reads, and never fails: when in doubt the answer is no, and the doors stay closed. */
export async function hasOwner(dataDir) {
  const file = databaseOf(dataDir);
  let db = null;
  try {
    if (!fs.existsSync(file)) return false;
    const { DatabaseSync } = await import('node:sqlite'), { pathToFileURL } = await import('node:url');
    const at = pathToFileURL(file);
    if (!fs.existsSync(`${file}-wal`)) at.search = '?immutable=1';                   // nobody has it open: leave no traces beside it either
    db = new DatabaseSync(at, { readOnly: true });
    return !!db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get();
  } catch { return false; } finally { try { db?.close(); } catch { /* it was never open */ } }
}

/** 'public', 'private' or '' when Windows does not say: on a public network its firewall keeps friends out. */
export async function networkKind() {
  const out = await askWindows('powershell', ['-NoProfile', '-NonInteractive', '-Command', '(Get-NetConnectionProfile | Where-Object IPv4Connectivity -ne Disconnected).NetworkCategory'], 9000);
  return /public/i.test(out) ? 'public' : /private|domain/i.test(out) ? 'private' : '';
}

// ── things to look at ───────────────────────────────────────────────────────
/** A QR code for the terminal: always dark on white whatever the colours of the window are, two modules per character. */
export function terminalQr(text) {
  const { size, dark } = qr(text), rows = [], edge = 4;
  for (let y = -edge; y < size + edge; y += 2) {
    let row = '';
    for (let x = -edge; x < size + edge; x++) {
      const a = dark(x, y), b = y + 1 < size + edge && dark(x, y + 1);
      row += a && b ? '█' : a ? '▀' : b ? '▄' : ' ';
    }
    rows.push(`\x1b[38;2;0;0;0;48;2;255;255;255m${row}\x1b[0m`);
  }
  return rows;
}

/** The last warnings and errors in <data>/ops/log.txt, never more than LOG_LIMIT. */
export function openLog(file, limit = LOG_LIMIT) {
  let size = 0;
  try { size = fs.statSync(file).size; } catch { /* there is none yet */ }
  return line => {
    const now = new Date(), stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const words = plain(line).slice(0, 2000), text = `${stamp} ${/^\d\d:\d\d:\d\d /.test(words) ? '' : `${now.toTimeString().slice(0, 8)}  `}${words}\n`;      // the server says the time itself, the launcher does not
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, text);
      size += Buffer.byteLength(text);
      if (size <= limit) return;
      const all = fs.readFileSync(file), half = all.subarray(all.length - Math.floor(limit / 2)), rest = half.subarray(half.indexOf(10) + 1);
      fs.writeFileSync(file, rest);
      size = rest.length;
    } catch { /* a full disk must not take the server down with it */ }
  };
}

/** The last line of the output that sounds like something went wrong, or ''. */
export function reasonOf(tail) {
  const lines = String(tail ?? '').split('\n').map(plain).filter(Boolean);
  const line = lines.findLast(l => /could not start|not ready after|already in use|\w*error\b/i.test(l)) ?? '';
  return line.replace(/^\d\d:\d\d:\d\d\s+\S+\s+(warn|error)?\s*/, '').replace(/^Quarterlight could not start: /, '').slice(0, 300);
}

/** What a running server says when it ends by an error. Every other line about a held file is one it lived on with, and says nothing about its end. */
const LAST_WORDS = /outside of any handler/;
/** Reasons that pass by themselves and say nothing against the worlds: 'locked', 'full', or '' for every other one. */
export const heldBy = reason => (/database (table )?is locked/i.test(reason) ? 'locked' : /disk is full|ENOSPC|no space left/i.test(reason) ? 'full' : '');

/** "today at 21:40", "3 January at 18:00" */
export function moment(at, now = Date.now()) {
  const d = new Date(at), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date(now).toDateString()) return `today at ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })} at ${time}`;
}

/** The newest copy that is whole. One that was put aside by a restore comes last: it may be the very state that did not work. */
export function newestGoodCopy(dataDir, copies) {
  const all = copies.listCopies(dataDir), { copies: dir } = deskOf(dataDir);
  return [...all.filter(c => c.kind !== 'before'), ...all.filter(c => c.kind === 'before')].find(c => copies.checkDatabase(path.join(dir, c.file)).ok) ?? null;
}

const nameOf = copy => `the copy from ${moment(copy.at)}${copy.label ? ` ("${plain(copy.label)}")` : ''}`;

// ── who holds these worlds ──────────────────────────────────────────────────
/** The launcher that already looks after this data folder, or null. */
export function otherLauncher(dataDir) {
  const l = launcherOf(dataDir);
  return l && l.pid !== process.pid && alive(l.pid) ? l : null;
}

/** After a window was closed by force its server may still be saving. Waits for it; false when it does not come to an end. */
export async function lastOneSaved(dataDir, say, limit = SAVING_MS) {
  const old = readJson(deskOf(dataDir).launcher);
  if (!old?.server || alive(old.pid) || Date.now() - old.at > 60000 || !alive(old.server)) return true;
  say('The last session is still saving its worlds. One moment ...');
  for (const end = Date.now() + limit; Date.now() < end;) { await wait(200); if (!alive(old.server)) return true; }
  return false;
}

// ── the supervisor ──────────────────────────────────────────────────────────
/**
 * Keeps one server alive and does what it asks for through <data>/ops/.
 * o: dataDir, port, startServer (lib-server.mjs), copies (modules/ops/server/copies.js), say(...lines), ask(question) -> line that was typed,
 *    onUp({ open, first, why }) whenever people can play, timing { wish, beat, owner, held }.
 * claim() -> false when another launcher was faster. run({ open, want }) -> { ok, text }: want opens the doors as soon as somebody has an account.
 * The server reads `want` in launcher.json, counts down in the game and sends the wish (modules/ops/server/doors.js). Only if it does not, we open by ourselves.
 */
export function createSupervisor(o) {
  const { dataDir, port, startServer, copies, say, ask, onUp = () => {}, timing = {} } = o;
  const desk = deskOf(dataDir), log = openLog(desk.log), started = Date.now(), crashes = [];
  let server = null, gone = null, open = false, want = false, leaving = false, wake = () => {}, state = 'starting', beat = null, left, held = '', lost = '', telling = 0, told = false;
  const unsaved = new Set();             // the names of worlds that cannot be saved right now
  const leave$ = new Promise(done => { left = done; });

  function write() {
    try { writeJson(desk.launcher, { v: 1, pid: process.pid, at: Date.now(), started, open, want, port, crashes, state, server: server?.child?.pid ?? null }); } catch { /* the next beat tries again */ }
  }
  const nap = ms => new Promise(done => { const t = setTimeout(done, ms); wake = () => { clearTimeout(t); done(); }; });
  const answer = question => (leaving ? Promise.resolve('') : Promise.race([ask(question), leave$.then(() => '')]));

  /** The server tells its players. Whoever only sees the window has to hear of it as well: closing it now would lose what was built since. */
  function saving(line) {
    const [, name, works] = /(?:error|warn)\s+(.+?) (?:could not be saved, trying again|(is saved again), after)/.exec(plain(line)) ?? [];
    if (!name) return;
    if (!works) {
      unsaved.add(name);
      telling ||= setTimeout(() => {
        const [why, fix] = HURDLE[heldBy(line)] ?? ['the server cannot write', `The last messages are in ${desk.log}`];
        told = true;
        say('', `The worlds cannot be saved right now: ${why}.`, fix, 'Leave this window open until it says that they are saved again. What was built since is only in the memory of the server.');
      }, timing.tell ?? TELL_MS);
    } else if (unsaved.delete(name) && !unsaved.size) {
      if (told) say('', 'The worlds are saved again, with everything that was built meanwhile.');
      calm();
    }
  }
  function calm() { clearTimeout(telling); telling = 0; told = false; unsaved.clear(); }
  /** A line the server wrote about something that went wrong. */
  function heard(line) {
    log(line);
    saving(line);
    if (!server && /could not be saved before the end:/.test(line)) lost = line;                       // server is empty: it is just being stopped, and this was its last try
  }
  /** Starts the server. When that fails, `gone` says why and the answer is false. */
  async function bring(wide) {
    open = wide; state = 'starting'; gone = null;
    write();
    try {
      const s = await startServer({ port, host: wide ? '0.0.0.0' : '127.0.0.1', data: dataDir, quiet: true, timeout: 300000, onLine: (line, isError) => { if (isError) heard(line); } });
      server = s;
      s.exited.then(({ code }) => { if (server !== s) return; server = null; gone = { code, tail: s.tail(12) }; wake(); });
      state = 'running';
      write();
      return true;
    } catch (err) {
      gone = { code: 'start', tail: err.message };
      log(err.message);
      return false;
    }
  }
  /** back: it is started again at once. Otherwise the pages say that the place has been closed. */
  async function halt(back = false) {
    const s = server;
    server = null;                       // from here on its end is wanted
    lost = '';
    calm();
    if (s) await s.stop({ back });
    gone = null;
    if (!lost) return;
    const why = HURDLE[heldBy(lost)]?.[0] ?? `the last messages are in ${desk.log}`;
    say('', `Not everything could be saved: ${why}.`, 'What was built since the last save is lost, unless a page that is still open can send it again.');
  }
  /** The worlds are fine, only nobody can write to them right now. Says once what to do and waits a moment before the next start. */
  async function holdOn(why) {
    if (held !== why) {
      say('', `Quarterlight cannot run: ${HURDLE[why][0]}.`, HURDLE[why][1], 'Nothing is wrong with your worlds. I try again every ten seconds.');
    }
    held = why;
    await nap(timing.held ?? HELD_MS);
  }

  /** Puts a copy in place and starts it. When it does not start, the state from before comes back. The server stands still when this is called. */
  async function goBack(file, wide) {
    const past = readJson(desk.past), swapped = copies.swapIn(dataDir, file);
    if (!swapped.ok) { await bring(wide); return { ok: false, text: plain(swapped.text) }; }
    if (await bring(wide)) return { ok: true, text: plain(swapped.text) || 'The copy is in place.' };
    const why = reasonOf(gone.tail) || 'it gives no reason';
    if (!swapped.kept) return { ok: false, text: `The copy is in place, but Quarterlight does not start with it: ${why}` };
    const undone = copies.swapIn(dataDir, swapped.kept);
    if (!undone.ok) return { ok: false, text: `That copy does not start, and the state from before could not be put back: ${plain(undone.text)} It is kept as ${swapped.kept} in ${desk.copies}.` };
    try { if (past) writeJson(desk.past, past); else fs.rmSync(desk.past, { force: true }); } catch { /* a sentence at the sign-in too many */ }
    await bring(wide);
    return { ok: false, text: `That copy does not start (${why}). Everything is as it was before.` };
  }

  async function grant(wish) {
    const who = plain(wish.by) || 'Somebody', was = open;
    let done;
    if (wish.do === 'close') {           // as if the window had been closed: run() saves, stops and starts nothing again
      say('', `${who} closes Quarterlight for tonight. Saving the worlds ...`);
      leaving = true;
      left();
      return;
    }
    say('', { restart: `${who} asked for a restart. Saving the worlds ...`, network: `${who} wants to ${wish.open ? 'open' : 'close'} the doors. Saving the worlds ...`, restore: `${who} wants to go back to an earlier copy. Saving the worlds ...` }[wish.do]);
    await halt(true);
    if (wish.do === 'restart') done = { ok: await bring(was), text: 'Quarterlight was restarted.' };
    else if (wish.do === 'restore') done = await goBack(wish.file, was);
    else if (wish.open && !await hasOwner(dataDir)) { done = { ok: false, text: 'The doors stay closed: nobody runs this place yet. Create an account on this computer first.' }; await bring(false); }
    else if (await bring(wish.open)) done = { ok: true, text: wish.open ? 'The doors are open. Friends on your network can join.' : 'The doors are closed. Only this computer can play.' };
    else { done = { ok: false, text: `That did not work: ${reasonOf(gone.tail) || 'the server did not start'}. The doors are as they were before.` }; await bring(was); }
    if (gone && done.ok === false && wish.do === 'restart') done.text = `Quarterlight did not start again: ${reasonOf(gone.tail) || 'it gives no reason'}`;
    try { writeJson(desk.outcome, { id: wish.id, do: wish.do, ok: done.ok, text: done.text, at: Date.now() }); } catch (err) { log(err.message); }
    say(done.text);
    if (server && !leaving) onUp({ open, first: false, why: wish.do });
  }

  /** After the third crash, or when the worlds are damaged. True when the server runs again. */
  async function offer(reason) {
    state = 'asking';
    write();
    say(...reason);
    const copy = newestGoodCopy(dataDir, copies);
    if (!copy) { say('There is no copy to go back to. Your worlds are untouched. The last messages are in', desk.log); return false; }
    say('', `You can go back to ${nameOf(copy)}. What you have now is kept as a copy too.`,
      'Passwords stay as they are now. Only when the file with the worlds is damaged, or somebody has laid an older copy in by hand, may those of that time count again.');
    if ((await answer('Type R and press Enter to go back. Only Enter leaves everything as it is.')).trim().toLowerCase() !== 'r' || leaving) return false;
    crashes.length = 0;
    const r = await goBack(copy.file, open);
    say('', r.text);
    return !!server;                     // also when the old state is back: it gets its three chances again
  }

  /** The server fell over: once more, or, after the third time in five minutes, an honest stop. */
  async function recover() {
    calm();
    const { code, tail } = gone, reason = reasonOf(tail), passing = code === 'start' || LAST_WORDS.test(reason) ? heldBy(reason) : '';
    if (passing) {                       // no fall: it would count against worlds that are whole, and three of them would end the evening
      log(`Quarterlight waits (${code}): ${reason}`);
      await holdOn(passing);
      if (!leaving && await bring(open)) { held = ''; say('It is back. Everybody stands where they stood.'); }
      return true;
    }
    held = '';
    crashes.push({ at: Date.now(), code, tail: tail.slice(-2000) });
    if (crashes.length > CRASHES_KEPT) crashes.shift();
    write();
    log(`Quarterlight stopped unexpectedly (${code})${reason ? `: ${reason}` : ''}`);
    if (crashes.filter(c => Date.now() - c.at < CRASH_WINDOW_MS).length >= CRASH_LIMIT) {
      return offer(['', `Quarterlight crashed ${CRASH_LIMIT} times in five minutes, so I stop starting it again.`, reason ? `The last thing it said: ${reason}` : `It said nothing about why (${code}).`]);
    }
    say('', code === 'start' ? 'Quarterlight did not start.' : `Quarterlight crashed (${code}).`, ...(reason ? [`The last thing it said: ${reason}`] : []), 'Starting it again ...');
    if (code === 'start') await nap(1000);
    const from = Date.now();
    if (want && await hasOwner(dataDir)) { want = false; open = true; }                  // it goes dark anyway, so nobody has to wait twice
    if (!leaving && await bring(open)) say(`It is back after ${Math.max(1, Math.round((Date.now() - from) / 1000))} s. Everybody stands where they stood.`);
    return true;
  }

  return {
    get open() { return open; },
    get crashes() { return crashes; },
    get running() { return !!server; },
    /** Takes the data folder, unless another launcher does so at the same moment. */
    async claim() {
      fs.mkdirSync(desk.dir, { recursive: true });
      write();
      await wait(120);
      if (readJson(desk.launcher)?.pid !== process.pid) return false;
      beat = setInterval(write, timing.beat ?? BEAT_MS);
      takeWish(dataDir);                 // a wish of an earlier evening is no wish of today
      return true;
    },
    offer,
    async run({ open: wide = false, want: later = false } = {}) {
      let first = true, failed = null, ownerAt = 0;
      want = later && !wide;
      try {
        while (!server && !leaving && !await bring(wide)) {
          const reason = reasonOf(gone.tail), passing = heldBy(reason);
          if (!passing) { failed = reason || 'it gives no reason.'; break; }
          await holdOn(passing);
        }
        held = '';
        while (!failed && !leaving) {
          if (gone) { if (!await recover()) { failed = leaving ? null : 'stopped'; break; } continue; }
          if (first) { first = false; onUp({ open, first: true, why: 'start' }); }
          await nap(timing.wish ?? WISH_MS);
          if (gone || leaving) continue;
          const wish = takeWish(dataDir);
          if (wish) {
            if (wish.do === 'network') { want = false; write(); }
            if (wish.do === 'network' && wish.open === open) say('', `The doors stay ${open ? 'open' : 'closed'}, as ${plain(wish.by) || 'somebody'} wants it.`);
            else if (Date.now() - wish.at < STALE_WISH_MS) await grant(wish);
            continue;
          }
          if (want && !open && await hasOwner(dataDir)) {
            ownerAt ||= Date.now();
            if (Date.now() - ownerAt < (timing.owner ?? OWNER_MS)) continue;
            want = false;
            say('', 'Somebody runs this server now. Opening the doors: the game pauses for a few seconds.');
            await halt(true);
            if (await bring(true)) onUp({ open, first: false, why: 'owner' });
          }
        }
        return { ok: !failed, text: failed };
      } finally {
        await halt();
        clearInterval(beat);
        fs.rmSync(desk.launcher, { force: true });
      }
    },
    /** Gives the folder back when run() was never reached. */
    release() { clearInterval(beat); if (readJson(desk.launcher)?.pid === process.pid) fs.rmSync(desk.launcher, { force: true }); },
    /** Saves and ends. False when the server was only just starting: then there is nothing to wait for. */
    leave() { leaving = true; left(); wake(); return state !== 'starting'; },
  };
}
