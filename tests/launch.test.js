// The launcher and the doctor: what a double-click does. The real program runs on 127.0.0.1 only; everything about open doors
// uses a fake startServer and looks at the host it was given, because listening on 0.0.0.0 makes Windows ask the person at this computer.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, test } from 'node:test';
import { deskOf, launcherOf, readJson, writeJson } from '../modules/ops/server/files.js';
import { ROOT, TMP, sleep } from '../tools/lib-args.mjs';
import { isFree } from '../tools/lib-port.mjs';
import { examine } from '../tools/doctor.mjs';
import { swapIn, takeIn, checkDatabase, listCopies } from '../modules/ops/server/copies.js';
import { checkDisk, checkNode, checkParts, checkPort, checkWorlds, dataIn, hasOwner, missingWorlds, newestGoodCopy, openLog, otherWorlds, plain, reasonOf, terminalQr, whoAnswers } from '../tools/lib-launch.mjs';
import { startServer } from '../tools/lib-server.mjs';
import { launch } from '../tools/lib-start.mjs';
import { freshPassword, renew } from '../tools/password.mjs';

// Others test on this computer too, so only ports that are free right now are used, from a different place in every run.
const free = [];
for (let i = 0, at = process.pid % 100; i < 100 && free.length < 40; i++) { const port = 9200 + (at + i) % 100; if (await isFree(port)) free.push(port); }
const HOME = path.join(TMP, 'W20.1', `t${process.pid}`);
const folder = name => { const dir = path.join(HOME, name); fs.mkdirSync(dir, { recursive: true }); return dir; };
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function until(fn, ms, what) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(25)) { const v = await fn(); if (v) return v; }
  throw new Error(`waited ${ms} ms for ${what}`);
}
/** A database with only what the launcher looks at. */
function people(dir, ...roles) {
  const db = new DatabaseSync(path.join(dir, 'quarterlight.db'));
  db.exec('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS users (role TEXT NOT NULL)');
  for (const role of roles) db.prepare('INSERT INTO users VALUES (?)').run(role);
  db.close();
}
after(() => fs.rmSync(HOME, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

// ── a launcher without a server ─────────────────────────────────────────────
/** Runs launch() with everything faked that would touch the outside. refuse(opts) -> text makes a start fail. */
function stage(name, { lan = false, copies = {}, refuse = () => null, answers = [], lastWords = '', tail = '21:04:11  kernel    error  a loose cable', bare = false, ...more } = {}) {
  const dir = folder(name), port = free.shift(), hosts = [], stops = [], said = [], asked = [], opened = [];
  let current = null, handle = null, speak = null;
  if (copies.listCopies && !bare && !fs.existsSync(path.join(dir, 'quarterlight.db'))) people(dir);          // whoever has copies has worlds
  const s = {
    dir, port, hosts, stops, said, asked, opened,
    text: () => said.join('\n'),
    get server() { return current; },
    async startServer(opts) {
      hosts.push(opts.host);
      speak = opts.onLine;
      const no = refuse(opts, hosts.length);
      if (no) throw new Error(no);
      let end;
      const exited = new Promise(done => { end = done; });
      current = { child: { pid: 4000000 + hosts.length }, exited, tail: () => tail, stop: how => { stops.push(how); if (lastWords) opts.onLine(lastWords, true); end({ code: 0 }); return exited; }, crash: () => end({ code: 7 }) };
      return current;
    },
    hears: line => speak(line, true),
    wish: w => writeJson(deskOf(dir).wish, { id: `w${Math.random()}`, by: 'Ann', at: Date.now(), ...w }),
    outcome: () => readJson(deskOf(dir).outcome),
    leave: () => handle.leave(),
  };
  s.done = launch([...(lan ? ['--lan'] : []), '--port', String(port), '--data', dir], {
    say: (...lines) => said.push(...lines), openBrowser: url => opened.push(url), startServer: s.startServer,
    ask: question => { asked.push(question); const a = answers.shift(); return a === undefined ? new Promise(() => {}) : Promise.resolve(a); },
    copies: async () => ({ listCopies: () => [], checkDatabase: () => ({ ok: true, text: '' }), swapIn: () => ({ ok: false, text: 'no', kept: null }), ...copies }),
    addresses: async () => ['192.168.1.20', '10.0.0.4'], networkKind: async () => 'private', timing: { wish: 20, beat: 100, owner: 200, held: 20, tell: 150 },
    onReady: h => { handle = h; }, ...more,
  }).then(() => null, err => err);
  return s;
}

describe('the checks', () => {
  test('Node.js: too old, just enough, new', () => {
    assert.equal(checkNode('22.15.1').state, 'bad');
    assert.match(checkNode('18.20.0').fix, /nodejs\.org/);
    for (const v of ['22.16.0', '24.13.1', '23.0.0']) assert.equal(checkNode(v).state, 'good', v);
  });
  test('parts: here, missing, and a folder that is not complete', () => {
    assert.equal(checkParts(ROOT).state, 'good');
    const dir = folder('parts');
    assert.match(checkParts(dir).text, /not complete/);
    fs.writeFileSync(path.join(dir, 'package.json'), '{"dependencies":{"ws":"1","three":"1"}}');
    assert.deepEqual(checkParts(dir).missing, ['ws', 'three']);
    fs.mkdirSync(path.join(dir, 'node_modules', 'ws'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'node_modules', 'ws', 'package.json'), '{}');
    assert.match(checkParts(dir).text, /Some parts are missing: three\./);
  });
  test('disk: a folder that does not exist yet is judged by its parent', () => {
    assert.equal(checkDisk(path.join(HOME, 'not', 'yet')).state, 'good');
    assert.equal(fs.existsSync(path.join(HOME, 'not')), false);
  });
  test('disk: a missing drive and a file are called what they are, and nobody is told to move Quarterlight', { skip: process.platform !== 'win32' }, () => {
    const letter = [...'QXYZWVUT'].find(l => !fs.existsSync(`${l}:\\`)), gone = checkDisk(`${letter}:\\worlds`, ROOT), file = path.join(folder('disk'), 'worlds.txt');
    assert.equal(gone.text, `There is no drive ${letter}:.`);
    assert.doesNotMatch(gone.fix, /Move/);
    fs.writeFileSync(file, '');
    assert.match(checkDisk(file, ROOT).text, /is a file, not a folder/);
  });
  test('disk: a folder where one may not write is found by trying, and nothing stays behind', { skip: process.platform !== 'win32' }, () => {
    const dir = folder('shut'), who = '*S-1-1-0', icacls = (...args) => spawnSync('icacls', [dir, ...args], { windowsHide: true });
    assert.equal(checkDisk(dir, ROOT).state, 'good');
    assert.deepEqual(fs.readdirSync(dir), []);
    icacls('/deny', `${who}:(AD,WD)`);
    try {
      const no = checkDisk(path.join(dir, 'worlds'), ROOT);
      assert.equal(no.state, 'bad', 'Windows says yes when it is only asked');
      assert.equal(no.text, `Nothing can be saved in ${dir}.`);
      assert.match(no.fix, /Move the Quarterlight folder/);
      assert.match(checkDisk(path.join(dir, 'worlds'), 'C:\\elsewhere').fix, /--data, one where you may write/);
    } finally { icacls('/remove:d', who); }
  });
  test('port: free, taken by a stranger, taken by Quarterlight', async () => {
    let body = 'hello';
    const other = http.createServer((q, a) => a.end(body)), port = free.shift();
    assert.equal((await checkPort(port)).state, 'good');
    await new Promise(done => other.listen(port, '127.0.0.1', done));
    try {
      const taken = await checkPort(port);
      assert.equal(taken.state, 'bad');
      assert.match(taken.text, new RegExp(`Port ${port} is used by another program`));
      if (process.platform === 'win32') assert.match(taken.text, /node\.exe/);
      assert.ok(taken.other && taken.other !== port);
      body = '{"ok":true,"name":"Quarterlight"}';
      assert.equal(await whoAnswers(port), 'ours');
      const mine = folder('mine');
      assert.deepEqual(await otherWorlds(port, mine), { dir: '' }, 'it names no folder, and nobody has our worlds open');
      assert.equal((await checkPort(port, mine)).state, 'bad');
      fs.writeFileSync(path.join(mine, 'quarterlight.db-wal'), '');
      assert.equal(await otherWorlds(port, mine), null, 'somebody has them open');
    } finally { other.closeAllConnections(); other.close(); }
  });
  test('the folder of a server is read from how it was started', { skip: process.platform !== 'win32' }, () => {
    assert.equal(dataIn('node server/main.js --port 1 --data C:\\w\\data --watch-parent'), 'C:\\w\\data');
    assert.equal(dataIn('"C:\\Program Files\\node.exe" main.js --data "D:\\my wörlds" --quiet'), 'D:\\my wörlds');
    for (const none of ['', 'node server/main.js', 'node server/main.js --data data']) assert.equal(dataIn(none), '', none);
  });
  test('an owner is an admin, not a guest and not any account, and looking leaves no files behind', async () => {
    const dir = folder('owner');
    assert.equal(await hasOwner(dir), false);
    people(dir, 'guest', 'guest');
    assert.equal(await hasOwner(dir), false);
    people(dir, 'user');
    assert.equal(await hasOwner(dir), false, 'an account made over the network runs nothing');
    people(dir, 'admin');
    assert.equal(await hasOwner(dir), true);
    assert.deepEqual(fs.readdirSync(dir), ['quarterlight.db']);
    fs.writeFileSync(path.join(dir, 'quarterlight.db'), 'this is no database');
    assert.equal(await hasOwner(dir), false, 'in doubt the doors stay closed');
  });
  test('the log is kept small and cannot steer the terminal', () => {
    const file = path.join(folder('log'), 'log.txt'), write = openLog(file, 2000);
    for (let i = 0; i < 100; i++) write(`line ${i} \x1b[31mred\x1b[0m`);
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.length <= 2000, String(text.length));
    assert.match(text, /line 99 red\n$/);
    assert.match(text, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d  line \d+/);
    assert.equal(plain('a\x1b[2Jb\nc'), 'a [2Jb c');
    assert.equal(reasonOf('21:04:11  kernel    warn  dust\n21:04:12  race      error  a loose cable\n21:04:13  kernel    warn  more dust'), 'a loose cable');
    assert.equal(reasonOf('READY http://127.0.0.1:9210/'), '');
  });
  test('the code in the terminal is dark on white with a quiet edge', () => {
    const rows = terminalQr('http://192.168.1.20:2525/').map(r => { assert.match(r, /^\x1b\[38;2;0;0;0;48;2;255;255;255m/); return r.replace(/\x1b\[[\d;]*m/g, ''); });
    assert.equal(new Set(rows.map(r => r.length)).size, 1);
    assert.ok(rows[0].length <= 60);
    assert.equal(rows[0].trim() + rows[1].trim(), '', 'four modules above');
    assert.match(rows[2], /^ {4}█▀▀▀▀▀█ /, 'the corner mark');
  });
});

describe('open doors', () => {
  test('without an account START-LAN starts closed, and opens once somebody has one', async () => {
    const s = stage('lan-new', { lan: true });
    await until(() => s.opened.length, 5000, 'the browser');
    await sleep(120);
    assert.deepEqual(s.hosts, ['127.0.0.1']);
    assert.match(s.text(), /everybody on the same network[\s\S]*public Wi-Fi/);
    assert.match(s.text(), /still closed[\s\S]*Create an account/);
    assert.doesNotMatch(s.text(), /THE DOORS ARE OPEN/);
    people(s.dir, 'guest');
    await sleep(120);
    assert.deepEqual(s.hosts, ['127.0.0.1'], 'a guest is no owner');
    people(s.dir, 'user');
    await sleep(120);
    assert.deepEqual(s.hosts, ['127.0.0.1'], 'and neither is an account that runs nothing');
    people(s.dir, 'admin');
    await until(() => /THE DOORS ARE OPEN/.test(s.text()), 5000, 'the doors');
    assert.deepEqual(s.hosts, ['127.0.0.1', '0.0.0.0']);
    assert.match(s.text(), new RegExp(`http://192\\.168\\.1\\.20:${s.port}/`));
    assert.match(s.text(), /never change the firewall/);
    assert.equal(launcherOf(s.dir).open, true);
    assert.equal(s.opened.length, 1, 'the browser opens once');
    s.leave();
    assert.equal(await s.done, null);
    assert.equal(launcherOf(s.dir), null);
  });
  test('with an account it opens at once, START.bat never does, and nothing is remembered', async () => {
    const dir = folder('lan-owned');
    people(dir, 'admin');
    for (const [lan, host] of [[true, '0.0.0.0'], [false, '127.0.0.1']]) {
      const s = stage('lan-owned', { lan });
      await until(() => s.opened.length, 5000, 'the browser');
      await sleep(80);
      assert.deepEqual(s.hosts, [host]);
      s.leave();
      await s.done;
    }
  });
});

describe('the first owner', () => {
  test('while the server still warns people nothing happens, and an owner who takes it back keeps closed doors', async () => {
    const s = stage('lan-back', { lan: true });
    await until(() => s.opened.length, 5000, 'the browser');
    await until(() => launcherOf(s.dir)?.want, 3000, 'the word for the server');
    people(s.dir, 'admin');
    await sleep(100);
    assert.deepEqual(s.hosts, ['127.0.0.1'], 'the server has its time to count down');
    s.wish({ do: 'network', open: false });
    await sleep(500);
    assert.deepEqual(s.hosts, ['127.0.0.1'], 'neither a restart nor open doors');
    assert.equal(launcherOf(s.dir).want, false);
    assert.match(s.text(), /doors stay closed, as Ann wants it/);
    s.leave();
    await s.done;
  });
});

describe('wishes', () => {
  test('restart and network are carried out and leave an outcome', async () => {
    people(folder('wishes'), 'admin');
    writeJson(deskOf(folder('wishes')).wish, { id: 'old', do: 'network', open: true, by: 'Ann', at: Date.now() });
    const s = stage('wishes');
    await until(() => s.opened.length, 5000, 'the start');
    await sleep(80);
    assert.deepEqual(s.hosts, ['127.0.0.1'], 'a wish of an earlier evening is dropped');
    s.wish({ do: 'restart' });
    assert.equal((await until(s.outcome, 3000, 'the outcome')).ok, true);
    s.wish({ do: 'network', open: true });
    await until(() => s.outcome().do === 'network', 3000, 'the open doors');
    s.wish({ do: 'network', open: false });
    await until(() => /doors are closed/.test(s.outcome().text), 3000, 'the closed doors');
    assert.deepEqual(s.hosts, ['127.0.0.1', '127.0.0.1', '0.0.0.0', '127.0.0.1']);
    s.leave();
    await s.done;
  });
  test('closed for tonight: the pages hear no "back", nothing starts again, and the window ends well', async () => {
    const s = stage('wish-close');
    await until(() => s.opened.length, 5000, 'the start');
    s.wish({ do: 'close' });
    const end = await Promise.race([s.done, sleep(5000).then(() => 'it still runs')]);
    if (end) { s.leave(); await s.done; }
    assert.equal(end, null);
    assert.deepEqual(s.stops, [{ back: false }]);
    assert.deepEqual(s.hosts, ['127.0.0.1']);
    assert.match(s.text(), /Ann closes Quarterlight for tonight/);
    assert.equal(s.outcome(), null, 'nobody is left to read one');
    assert.equal(launcherOf(s.dir), null);
  });
  test('the doors stay closed for a wish when nobody has an account', async () => {
    const s = stage('wish-guest');
    await until(() => s.opened.length, 5000, 'the start');
    s.wish({ do: 'network', open: true });
    const o = await until(s.outcome, 3000, 'the outcome');
    assert.equal(o.ok, false);
    assert.match(o.text, /nobody runs this place/);
    assert.ok(s.hosts.every(h => h === '127.0.0.1'));
    s.leave();
    await s.done;
  });
  test('a copy that starts stays; one that does not start makes way for the state from before', async () => {
    let state = 'now';
    const swaps = [], copies = { swapIn: (dir, file) => { swaps.push(file); const kept = `before-${state}.db`; state = file === 'before-now.db' ? 'now' : file.slice(0, -3); return { ok: true, text: `Back at ${file}.`, kept }; } };
    const s = stage('restore', { copies, refuse: () => (state === 'broken' ? 'The server stopped while starting (exit 1).\nQuarterlight could not start: no such table: users' : null) });
    await until(() => s.opened.length, 5000, 'the start');
    s.wish({ do: 'restore', file: 'broken.db' });
    const bad = await until(s.outcome, 3000, 'the outcome');
    assert.equal(bad.ok, false);
    assert.match(bad.text, /does not start \(no such table: users\)\. Everything is as it was before/);
    assert.deepEqual(swaps, ['broken.db', 'before-now.db']);
    assert.equal(state, 'now');
    await until(() => launcherOf(s.dir)?.state === 'running', 3000, 'the old state');
    s.wish({ do: 'restore', file: 'fine.db' });
    await until(() => s.outcome().ok, 3000, 'the good copy');
    assert.equal(state, 'fine');
    s.leave();
    await s.done;
  });
});

describe('a copy that somebody has put back by hand', () => {
  const real = { listCopies, checkDatabase, swapIn, takeIn };
  /** As much of a Quarterlight as the checks ask for. */
  function worlds(file, name) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec('CREATE TABLE migrations (id TEXT); CREATE TABLE users (id TEXT, name TEXT, pass TEXT, role TEXT); CREATE TABLE worlds (id TEXT)');
    db.prepare("INSERT INTO users VALUES ('u1', ?, 'x', 'admin')").run(name);
    db.close();
  }
  const host = dir => { const db = new DatabaseSync(path.join(dir, 'quarterlight.db'), { readOnly: true }); try { return db.prepare('SELECT name FROM users').get().name; } finally { db.close(); } };

  test('it has another name than it should: no new city is built without a word, and a Y goes on with it', async () => {
    for (const [i, name] of ['quarterlight.db.db', 'hand-20261225-174811.db', 'my worlds - Copy.db', 'quarterlight'].entries()) {
      const at = `laid-${i}`, dir = folder(at);
      worlds(path.join(dir, name), 'Marlow');
      fs.writeFileSync(path.join(dir, 'quarterlight.db-wal'), 'what an older one has left behind');
      assert.match(checkWorlds(dir, real).text, new RegExp(`a copy of them lies there: ${name.replaceAll('.', '\\.')}, from today`), 'the doctor sees it as well');
      const s = stage(at, { copies: real, bare: true, answers: ['y'] });
      await until(() => s.opened.length, 5000, 'the start');
      assert.match(s.asked[0], /Type Y[\s\S]*Type N for a new city/);
      assert.equal(host(dir), 'Marlow');
      assert.match(s.text(), /Starting with your worlds/);
      assert.deepEqual(fs.readdirSync(dir).sort(), ['backups', 'ops', 'quarterlight.db'], 'it stands among the copies, under a name they may have');
      assert.equal(listCopies(dir).length, 1);
      assert.ok(readJson(deskOf(dir).past).to > Date.now() - 60000);
      s.leave();
      await s.done;
    }
  });
  test('Enter alone changes nothing, N is a new city, and after that nobody asks again', async () => {
    const dir = folder('laid-no'), file = path.join(dir, 'quarterlight.db.db');
    worlds(file, 'Marlow');
    const stops = stage('laid-no', { copies: real, bare: true, answers: [''] });
    assert.match((await stops.done).message, /Nothing was started and nothing was changed/);
    assert.deepEqual([stops.hosts, fs.existsSync(file), fs.existsSync(path.join(dir, 'quarterlight.db'))], [[], true, false]);
    const fresh = stage('laid-no', { copies: real, bare: true, answers: ['N'] });
    await until(() => fresh.opened.length, 5000, 'the new city');
    assert.match(fresh.text(), /the city has to be built/);
    assert.equal(fs.existsSync(file), true, 'it stays where it was laid');
    fresh.leave();
    await fresh.done;
    worlds(path.join(dir, 'quarterlight.db'), 'Nina');
    assert.equal(missingWorlds(dir, real), null);
  });
  test('the file with the worlds is gone: the newest good copy is offered. A torn one is called torn, and other files are nobody\'s business', async () => {
    const dir = folder('lost');
    worlds(path.join(dir, 'backups', 'daily-20261224-180000.db'), 'Marlow');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'hello');
    const other = new DatabaseSync(path.join(dir, 'music.db'));
    other.exec('CREATE TABLE songs (id TEXT)');
    other.close();
    const s = stage('lost', { copies: real, bare: true, answers: ['y'] });
    await until(() => s.opened.length, 5000, 'the start');
    assert.match(s.text(), /not in .* any more, but copies of it are/);
    assert.equal(host(dir), 'Marlow');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['backups', 'music.db', 'notes.txt', 'ops', 'quarterlight.db']);
    s.leave();
    await s.done;
    const torn = folder('torn');
    worlds(path.join(torn, 'whole.db'), 'Marlow');
    fs.writeFileSync(path.join(torn, 'quarterlight.db.db'), fs.readFileSync(path.join(torn, 'whole.db')).subarray(0, 5000));
    fs.rmSync(path.join(torn, 'whole.db'));
    const t = stage('torn', { copies: real, bare: true, answers: ['y'] });
    assert.match((await t.done).message, /Nothing was started/, 'a Y says nothing here: there is nothing to go on with');
    assert.match(t.text(), /lies there, but it cannot be used\. It is damaged/);
    assert.equal(checkWorlds(folder('empty'), real).text, 'None yet. The first start builds the city.');
  });
});

describe('falling over', () => {
  const copy = { file: 'daily-1.db', at: Date.now() - 3600000, kind: 'daily', label: '', bytes: 1 };
  async function fall(s, times) {
    for (let i = 0; i < times; i++) { const n = s.hosts.length; await until(() => launcherOf(s.dir)?.state === 'running' && launcherOf(s.dir).crashes.length === i, 3000, 'the server'); s.server.crash(); if (i < times - 1) await until(() => s.hosts.length > n, 3000, 'the restart'); }
  }
  test('the third time it stops, says why, and an Enter alone brings nothing back', async () => {
    const swaps = [], s = stage('fall-enter', { answers: [''], copies: { listCopies: () => [copy], swapIn: (d, f) => { swaps.push(f); return { ok: true, text: '', kept: null }; } } });
    await fall(s, 3);
    const err = await s.done;
    assert.match(err.message, /has stopped/);
    assert.equal(s.hosts.length, 3);
    assert.match(s.text(), /crashed 3 times in five minutes/);
    assert.match(s.text(), /a loose cable/);
    assert.match(s.asked[0], /Type R/);
    assert.deepEqual(swaps, []);
    assert.match(fs.readFileSync(deskOf(s.dir).log, 'utf8'), /stopped unexpectedly \(7\)/);
    assert.equal(launcherOf(s.dir), null);
  });
  test('a typed R goes back to the newest copy that is whole', async () => {
    const swaps = [], list = [{ ...copy, file: 'torn.db' }, copy, { ...copy, file: 'before-1.db', kind: 'before', at: Date.now() }];
    const copies = { listCopies: () => list, checkDatabase: f => ({ ok: !f.endsWith('torn.db'), text: '' }), swapIn: (d, f) => { swaps.push(f); return { ok: true, text: '', kept: 'before-2.db' }; } };
    assert.equal(newestGoodCopy('x', copies).file, 'daily-1.db');
    const s = stage('fall-r', { answers: ['r'], copies });
    await fall(s, 3);
    await until(() => s.hosts.length === 4, 3000, 'the copy');
    assert.deepEqual(swaps, ['daily-1.db']);
    s.leave();
    assert.equal(await s.done, null);
  });
  const no = why => `The server stopped while starting (exit 1).\nQuarterlight could not start: ${why}`;
  test('a held file or a full disk is no fall: it waits, says once what to do, and offers no copy', async () => {
    const copies = { listCopies: () => [copy] }, reasons = { 1: 'database is locked', 2: 'database is locked', 4: 'database or disk is full', 5: 'database or disk is full', 6: 'database or disk is full', 7: 'database or disk is full' };
    const s = stage('held', { copies, refuse: (o, n) => (reasons[n] ? no(reasons[n]) : null) });
    await until(() => s.opened.length, 5000, 'the start after the lock');
    assert.equal(s.hosts.length, 3);
    assert.equal(s.text().match(/another program is using the file/g).length, 1);
    s.server.crash();
    await until(() => s.hosts.length === 8 && launcherOf(s.dir)?.state === 'running', 5000, 'the server after the disk had room again');
    assert.equal(s.text().match(/disk is full/g).length, 1);
    assert.equal(launcherOf(s.dir).crashes.length, 1, 'only the real fall counts');
    assert.deepEqual(s.asked, []);
    s.leave();
    assert.equal(await s.done, null);
  });
  test('a server that lived on with a held file and then fell for another reason has fallen', async () => {
    const s = stage('stale', { tail: "21:04:11  kernel    error  Yard could not be saved, trying again every second: database is locked (server/kernel/db.js:81:15)", answers: [''] });
    await fall(s, 3);
    assert.match((await s.done).message, /has stopped/);
    assert.doesNotMatch(s.text(), /another program is using the file/);
    const own = stage('own', { tail: '21:04:11  kernel    error  outside of any handler: database is locked (server/kernel/db.js:81:15)' });
    await until(() => own.opened.length, 5000, 'the start');
    own.server.crash();
    await until(() => own.hosts.length === 2 && launcherOf(own.dir)?.state === 'running', 3000, 'the next start');
    assert.equal(launcherOf(own.dir).crashes.length, 0);
    assert.match(own.text(), /another program is using the file/);
    own.leave();
    await own.done;
  });
  test('while it runs the window says that nothing can be saved, once, and that it works again; a hiccup is no news', async () => {
    const s = stage('unsaved'), bad = (name, why = 'database is locked') => s.hears(`21:04:11  kernel    error  ${name} could not be saved, trying again every second: ${why} (server/kernel/db.js:81:15)`), fine = name => s.hears(`21:04:13  kernel    warn  ${name} is saved again, after 2 s`);
    await until(() => s.opened.length, 5000, 'the start');
    bad('Yard'); fine('Yard');
    await sleep(250);
    assert.doesNotMatch(s.text(), /cannot be saved|saved again/, 'a virus scanner that looked in for a moment');
    bad('Yard'); bad('Warn error Quay');
    await until(() => /cannot be saved right now: another program is using the file[\s\S]*Close that program[\s\S]*Leave this window open/.test(s.text()), 2000, 'the warning');
    bad('Yard'); fine('Yard');
    await sleep(250);
    assert.doesNotMatch(s.text(), /saved again, with/, 'one world still waits');
    fine('Warn error Quay');
    assert.match(s.text(), /The worlds are saved again, with everything/);
    assert.equal(s.text().match(/cannot be saved right now/g).length, 1);
    s.leave();
    assert.equal(await s.done, null);
  });
  test('another reason still ends the first start at once', async () => {
    const s = stage('no-start', { refuse: () => no('no such table: users') });
    assert.match((await s.done).message, /could not start: no such table: users/);
    assert.equal(s.hosts.length, 1);
  });
  test('worlds that another program reads are not called damaged', () => {
    const dir = folder('read');
    people(dir, 'admin');
    assert.equal(checkWorlds(dir, { checkDatabase: () => ({ ok: false, text: 'This copy cannot be opened: database is locked.' }) }).state, 'watch');
    assert.equal(checkWorlds(dir, { checkDatabase: () => ({ ok: false, text: 'This copy is damaged.' }) }).state, 'bad');
  });
  test('the window does not call saved what was not', async () => {
    for (const [name, lastWords, said] of [['lost', '21:04:11  kernel    error  Yard could not be saved before the end: database or disk is full (server/kernel/db.js:56:39)', true], ['kept', '21:04:11  kernel    warn  a loose cable', false]]) {
      const s = stage(name, { lastWords });
      await until(() => s.opened.length, 5000, 'the start');
      s.leave();
      await s.done;
      assert.equal(/Not everything could be saved: the disk is full/.test(s.text()), said);
    }
  });
  test('damaged worlds are not started: a copy is offered first', async () => {
    const dir = folder('damaged');
    fs.writeFileSync(path.join(dir, 'quarterlight.db'), 'rubbish');
    const s = stage('damaged', { answers: [''], copies: { listCopies: () => [copy], checkDatabase: f => ({ ok: !f.endsWith('quarterlight.db'), text: 'It is torn.' }) } });
    assert.match((await s.done).message, /nothing was changed/);
    assert.deepEqual(s.hosts, []);
    assert.equal(fs.readFileSync(path.join(dir, 'quarterlight.db'), 'utf8'), 'rubbish');
  });
});

describe('nothing without a yes', () => {
  test('--help lists what can be typed, and a word nobody reads starts nothing', async () => {
    for (const word of ['--help', '-h', '/?']) {
      const said = [];
      await launch(['--lan', word], { say: (...lines) => said.push(...lines), startServer: () => assert.fail('it started') });
      assert.match(said.join('\n'), /--port[\s\S]*--data[\s\S]*--no-open/, word);
    }
    await assert.rejects(launch(['2626'], { startServer: () => assert.fail('it started') }), /Did you mean: --port 2626/);
  });
  test('missing parts are fetched only after a typed Y', async () => {
    const root = folder('no-parts');
    fs.writeFileSync(path.join(root, 'package.json'), '{"dependencies":{"ws":"1"}}');
    let fetched = 0;
    const fetchParts = () => { fetched++; fs.mkdirSync(path.join(root, 'node_modules', 'ws'), { recursive: true }); fs.writeFileSync(path.join(root, 'node_modules', 'ws', 'package.json'), '{}'); return true; };
    const no = stage('parts-no', { root, fetchParts, answers: [''] });
    assert.match((await no.done).message, /Nothing was fetched/);
    assert.equal(fetched, 0);
    const ok = stage('parts-yes', { root, fetchParts, answers: ['y'] });
    await until(() => ok.opened.length, 5000, 'the start');
    assert.equal(fetched, 1);
    ok.leave();
    await ok.done;
  });
  test('another port only after a typed Y', async () => {
    const other = http.createServer((q, a) => a.end('hello')), port = free[0];          // the one the next launcher gets
    await new Promise(done => other.listen(port, '127.0.0.1', done));
    try {
      const s = stage('port-no', { answers: ['n'] });
      assert.match((await s.done).message, /Nothing was started/);
      assert.match(s.asked[0], /Type Y .* to use port \d+/);
      assert.deepEqual(s.hosts, []);
    } finally { other.closeAllConnections(); other.close(); }
  });
});

describe('a forgotten password', () => {
  /** Runs the tool with these answers; a question more than that ends it like a closed keyboard. */
  async function ask(dir, ...answers) {
    const said = [], done = await renew(dir, { say: (...lines) => said.push(...lines), ask: question => { said.push(question); return Promise.resolve(answers.shift() ?? ''); } }).catch(err => err.message);
    return { done, text: said.join('\n') };
  }
  test('whoever runs the place gets a new one, once, after a typed Y and only while the server is stopped', async () => {
    const dir = folder('forgotten'), old = 'a test password';
    assert.match((await ask(path.join(dir, 'none'), 'Ann', 'y')).done, /no worlds in/);
    let s = await startServer({ data: dir, only: ['core', 'accounts'], quiet: true });
    const post = (way, name, password) => fetch(`${s.url}/api/${way}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password }) }).then(r => r.status);
    try {
      for (const name of ['Ann', 'Bob']) assert.equal(await post('signup', name, old), 200);
      const running = await ask(dir, 'Ann', 'y');
      assert.match(running.done, /still running/);
      assert.doesNotMatch(running.text, /The new password of/);
      await s.stop();

      const no = await ask(dir, 'Nobody', 'ann', '');
      assert.match(no.text, /Ann \(runs this place\), Bob[\s\S]*written like that[\s\S]*Ann gets a new password[\s\S]*Nothing was changed/);
      assert.equal(no.done, false);
      const { done, text } = await ask(dir, ' ANN ', 'y'), fresh = /The new password of Ann: +(\S+)/.exec(text)?.[1];
      assert.equal(done, true, String(done));
      assert.equal(text.split(fresh).length, 2, 'it is shown once');
      s = await startServer({ data: dir, only: ['core', 'accounts'], quiet: true });
      assert.deepEqual([await post('login', 'Ann', fresh), await post('login', 'Ann', old), await post('login', 'Bob', old)], [200, 401, 200]);
    } finally { await s.stop(); }
  });
  test('while its window is open it asks nothing', async () => {
    const dir = folder('window'), child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { windowsHide: true });
    try {
      writeJson(deskOf(dir).launcher, { v: 1, pid: child.pid, at: Date.now(), started: Date.now(), state: 'running', port: 1, crashes: [] });
      const { done, text } = await ask(dir, 'Ann', 'y');
      assert.match(done, /Close its window first/);
      assert.equal(text, '');
    } finally { child.kill(); }
  });
  test('a password can be read, typed and not guessed', () => {
    const many = Array.from({ length: 200 }, freshPassword);
    assert.ok(many.every(p => /^([bdfgklmnprstvz][aeiou]){2}(-([bdfgklmnprstvz][aeiou]){2}){3}$/.test(p)));
    assert.equal(new Set(many).size, many.length);
  });
});

// ── the real thing ──────────────────────────────────────────────────────────
describe('the real program', () => {
  const dir = path.join(HOME, 'real'), port = free.shift(), args = ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools', 'lib-start.mjs'), '--port', String(port), '--data', dir, '--no-open'];
  let boss = null, out = '';
  const healthy = () => whoAnswers(port, 500).then(w => w === 'ours');
  before(async () => {
    boss = spawn(process.execPath, args, { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    for (const s of [boss.stdout, boss.stderr]) s.setEncoding('utf8').on('data', t => { out += t; });
    await until(() => /IS RUNNING/.test(out) || boss.exitCode !== null, 90000, 'the first start');
    assert.equal(boss.exitCode, null, out);
  });
  after(async () => {
    const pid = readJson(deskOf(dir).launcher)?.server;
    if (boss?.exitCode === null) boss.kill();
    if (pid) await until(() => !alive(pid), 20000, 'the end of the server');
  });

  test('a second start says that it runs already', () => {
    const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /running already/);
  });
  test('started from another folder it does not lead into these worlds, and names them', async () => {
    const elsewhere = path.join(HOME, 'moved'), r = spawnSync(process.execPath, [...args.slice(0, -3), '--data', elsewhere, '--no-open'], { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /running already/);
    assert.match(r.stdout, /Close its window/);
    if (process.platform === 'win32') assert.ok(r.stdout.includes(dir), r.stdout);
    assert.equal(fs.existsSync(elsewhere), false);
    assert.equal(await otherWorlds(port, dir), null, 'its own folder is no other one');
  });
  test('the doctor sees it and changes nothing', async () => {
    const found = await examine({ port, data: dir }), of = title => found.find(f => f.title === title);
    assert.equal(of('Port').state, 'good');
    assert.match(of('Running').text, /doors closed/);
    assert.ok(found.every(f => f.state !== 'bad'), JSON.stringify(found));
    const empty = path.join(HOME, 'nothing-here');
    await examine({ port: free.shift(), data: empty });
    assert.equal(fs.existsSync(empty), false);
  });
  test('a restart wish comes back with an outcome', async () => {
    const old = launcherOf(dir).server;
    writeJson(deskOf(dir).wish, { id: 'w1', do: 'restart', by: 'Ann', at: Date.now() });
    assert.equal((await until(() => readJson(deskOf(dir).outcome), 20000, 'the outcome')).ok, true);
    assert.ok(await healthy());
    assert.notEqual(launcherOf(dir).server, old);
  });
  test('closed for tonight, the whole program ends well and nothing answers any more', async () => {
    const { server } = launcherOf(dir);
    writeJson(deskOf(dir).wish, { id: 'w2', do: 'close', by: 'Ann', at: Date.now() });
    await until(() => boss.exitCode !== null, 20000, 'the end');
    assert.equal(boss.exitCode, 0, 'START.bat closes its window');
    assert.match(out, /Ann closes Quarterlight for tonight[\s\S]*Goodbye/);
    assert.deepEqual([alive(server), await whoAnswers(port, 500), fs.existsSync(path.join(dir, 'quarterlight.db-wal'))], [false, null, false]);
    await open();
  });
  test('killed, it answers again within five seconds; the third time it stops with a reason and an offer', async () => {
    for (let i = 1; i <= 3; i++) {
      const pid = await until(() => { const l = launcherOf(dir); return l?.state === 'running' && l.crashes.length === i - 1 && l.server; }, 10000, 'the server');
      const from = Date.now();
      process.kill(pid);                 // the server this test started itself
      if (i === 3) break;
      await until(() => { const l = launcherOf(dir); return l?.state === 'running' && l.server !== pid && healthy(); }, 15000, 'the restart');
      assert.ok(Date.now() - from < 5000, `it took ${Date.now() - from} ms`);
    }
    await until(() => /3 times in five minutes/.test(out), 5000, 'the stop');
    if (/Type R/.test(out)) boss.stdin.write('\n');
    await until(() => boss.exitCode !== null, 8000, 'the end');
    assert.equal(boss.exitCode, 1);
    assert.match(out, /go back to the copy|There is no copy to go back to/);
    assert.equal(await whoAnswers(port, 500), null);
  });
  async function open() {
    out = '';
    boss = spawn(process.execPath, args, { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    boss.stdout.setEncoding('utf8').on('data', t => { out += t; });
    await until(() => /IS RUNNING/.test(out), 30000, 'the start');
  }
  /** Closes the window, if there is one, and waits until the server has saved and left. */
  async function shut() {
    if (boss.exitCode !== null || boss.signalCode !== null) return;
    const { server } = readJson(deskOf(dir).launcher);
    boss.kill();
    await until(() => !alive(server), 16000, 'the server to save and leave');
  }
  /** Ann has an account, and everything is written down. */
  async function withAnn() {
    await shut();
    await open();
    const r = await fetch(`http://127.0.0.1:${port}/api/signup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ann', password: 'a test password' }) });
    assert.equal(r.status, 200, await r.text());
    await shut();
  }
  test('closing the window saves the worlds', async () => {
    await withAnn();
    assert.equal(fs.existsSync(path.join(dir, 'quarterlight.db-wal')), false, 'closed cleanly');
    assert.equal(await hasOwner(dir), true);
  });
  test('going back to a real copy, and back again from one that does not start', async () => {
    if (await hasOwner(dir)) await shut(); else await withAnn();               // a file that a server still writes to is no copy, and this test may run alone
    const live = path.join(dir, 'quarterlight.db'), { copies, outcome, wish } = deskOf(dir);
    const make = (name, sql) => { fs.mkdirSync(copies, { recursive: true }); fs.copyFileSync(live, path.join(copies, name)); const db = new DatabaseSync(path.join(copies, name)); db.exec(`PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = OFF; ${sql}`); db.close(); };
    make('hand-broken.db', 'DROP TABLE server_info');                          // whole, but no server starts with it
    make('hand-early.db', 'DELETE FROM sessions; DELETE FROM users');          // from before Ann had her account
    fs.rmSync(outcome, { force: true });
    await open();
    const go = file => { writeJson(wish, { id: file, do: 'restore', file, by: 'Ann', at: Date.now() }); return until(() => { const o = readJson(outcome); return o?.id === file && o; }, 40000, file); };

    const bad = await go('hand-broken.db');
    assert.equal(bad.ok, false, bad.text);
    assert.match(bad.text, /does not start .*Everything is as it was before/);
    assert.ok(await healthy());
    assert.equal(await hasOwner(dir), true, 'Ann is still there');

    const fine = await go('hand-early.db');
    assert.equal(fine.ok, true, fine.text);
    assert.ok(await healthy());
    assert.equal(await hasOwner(dir), false, 'the state from before Ann');
    assert.ok(fs.readdirSync(copies).some(f => /^before-.*\.db$/.test(f)), 'what was there is kept');
  });
});
