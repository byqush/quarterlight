// What START.bat and START-LAN.bat do after they have found Node: look whether everything is there, start the server, keep it alive.
// Written for a person, not for a developer: every message says what is happening or what to do next, and nothing is fetched,
// brought back or moved to another port before that person has typed a letter. The parts are in lib-launch.mjs.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { addressesHere } from '../modules/ops/server/doors.js';
import { deskOf } from '../modules/ops/server/files.js';
import { addressOf } from '../modules/ops/shared/words.js';
import { ROOT, help, isMain, parse, wantsHelp } from './lib-args.mjs';
import { checkDisk, checkNode, checkParts, checkPort, checkWorlds, createSupervisor, databaseOf, elsewhere, hasOwner, lastOneSaved, missingWords, missingWorlds, networkKind, otherLauncher, otherWorlds, plain, terminalQr, whoAnswers } from './lib-launch.mjs';

export { lanAddresses } from '../modules/ops/server/files.js';

const SPEC = {
  port: ['port', 2525, 'another port, for example --port 2626'],
  data: ['folder', path.join(ROOT, 'data'), 'keep the worlds in this folder, for example --data D:\\worlds'],
  noOpen: ['flag', false, 'do not open the browser'],
  lan: ['flag', false, 'let everybody in your network in, as START-LAN.bat does'],
};
const USAGE = 'START.bat starts Quarterlight on this computer and opens it in the browser. A double-click is enough.\nIn a terminal you can add:';

export const say = (...lines) => console.log(lines.map(l => (l ? `  ${l}` : '')).join('\n'));
const stopWith = (...lines) => { throw Object.assign(new Error(lines.join('\n')), { friendly: true }); };
export const yes = text => /^y(es)?$/i.test(text.trim());
const no = text => /^no?$/i.test(text.trim());

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', windowsHide: true, detached: true });
  child.on('error', () => {});
  child.unref();
}

/** One typed line per question. What is typed while nobody asked counts for nothing, and a closed keyboard says no. */
export function createAsk() {
  let rl = null, waiting = null, closed = false;
  return {
    ask(question) {
      say(question);
      if (closed) return Promise.resolve('');
      if (!rl) {
        // terminal: false leaves Ctrl+C to the process; Windows still shows what is typed.
        rl = readline.createInterface({ input: process.stdin, terminal: false });
        rl.on('line', line => { waiting?.(line); waiting = null; });
        rl.on('close', () => { closed = true; waiting?.(''); waiting = null; });
      }
      return new Promise(done => { waiting = done; });
    },
    end() { rl?.close(); process.stdin.unref?.(); },
  };
}

function fetchParts() {
  const r = spawnSync('npm ci --omit=dev --ignore-scripts --no-fund --no-audit', { cwd: ROOT, stdio: 'inherit', shell: true });
  return r.status === 0;
}

const real = {
  root: ROOT, say, openBrowser, fetchParts,
  startServer: async opts => (await import('./lib-server.mjs')).startServer(opts),
  copies: () => import('../modules/ops/server/copies.js'),
  addresses: addressesHere, networkKind, otherWorlds,
  onReady() {},                          // for tests: gets { leave, boss }
};

const MEANING = [
  'You are opening the doors: everybody on the same network as this computer can join and play.',
  'That is meant for home. Do not do it on public Wi-Fi, in a cafe or a hotel.',
];

/** Address and code for friends, and what Windows may ask about. */
async function invite(deps, port) {
  const found = await deps.addresses();
  if (!found.length) {
    deps.say('', 'The doors are open, but this computer is not connected to a home network right now, so nobody can reach it.', 'Connect it to your Wi-Fi. The address then stands in the game: menu, Bring friends.');
    return;
  }
  deps.say('', 'THE DOORS ARE OPEN. Friends on the same network point a telephone camera at this code:', '', ...terminalQr(addressOf(found[0], port)), '', `or type this into a browser:  ${addressOf(found[0], port)}`);
  if (found.length > 1) deps.say('If that does not work, try:   ', ...found.slice(1).map(a => `                              ${addressOf(a, port)}`));
  deps.say('', 'Windows may ask whether Node.js may be reached from the network. Allow it for private networks,', 'otherwise friends cannot get in. I never change the firewall myself.');
  if (await deps.networkKind() === 'public') {
    deps.say('', 'Windows treats this network as a public one, so its firewall will probably keep friends out. If this is your home:',
      'Settings, Network & internet, the properties of your connection, and there "Private network".');
  }
}

/** Looks whether everything is there, and throws a sentence with one fix when it is not. */
async function prepare(opts, deps, ask) {
  const need = check => { if (check.state === 'bad') stopWith(check.text, check.fix); if (check.state === 'watch') deps.say(`${check.text} ${check.fix}`, ''); };
  need(checkNode());

  const parts = checkParts(deps.root);
  if (parts.missing) {
    deps.say(parts.text, 'They come once from the internet (registry.npmjs.org), into this folder only. It takes about a minute.');
    if (!yes(await ask('Type Y and press Enter to fetch them. Only Enter stops here.'))) stopWith('Nothing was fetched. Start again whenever you like.');
    if (!await deps.fetchParts() || checkParts(deps.root).state === 'bad') stopWith('That did not work. Check the internet connection and start again.');
    deps.say('');
  } else need(parts);
  need(checkDisk(opts.data, deps.root));
}

async function choosePort(opts, deps, ask) {
  const check = await checkPort(opts.port);
  if (check.state !== 'bad') return opts.port;
  if (!check.other) stopWith(check.text, check.fix);
  deps.say(check.text);
  if (!yes(await ask(`Type Y and press Enter to use port ${check.other} this time. Only Enter stops here, so that you can close the other program.`))) stopWith('Nothing was started.', check.fix);
  return check.other;
}

/** The worlds are not where they belong, but a copy of them is there. Whoever has just put it back by hand must not find an empty city instead. */
async function findWorlds(opts, deps, ask, copies) {
  const found = missingWorlds(opts.data, copies);
  if (!found) return;
  deps.say(missingWords(opts.data, found).text);
  const typed = await ask(found.ok ? 'Type Y and press Enter to go on with that copy. Type N for a new city without it. Only Enter stops here.' : 'Type N and press Enter for a new city. Only Enter stops here.');
  if (no(typed)) { deps.say(''); return; }
  if (!found.ok || !yes(typed)) stopWith('Nothing was started and nothing was changed.');
  let done;
  try { done = copies.swapIn(opts.data, found.laid ? copies.takeIn(opts.data, found.file) : found.file); } catch (err) { done = { ok: false, text: `${found.file} cannot be read right now: ${plain(err.message)}` }; }
  if (!done.ok) stopWith(done.text, 'Close every program that uses that file, then start again.');
  deps.say(done.text, '');
}

/** Quarterlight runs already: nothing starts twice, the browser opens again. */
async function joinRunning(opts, deps, port, open) {
  const home = `http://127.0.0.1:${port}/`;
  deps.say(`Quarterlight is running already. ${opts.noOpen ? 'Play here: ' : 'Opening '}${home}`);
  if (open) await invite(deps, port);
  else if (opts.lan) deps.say('', 'Its doors are closed, only this computer can play. To let friends in: menu, Bring friends.', 'Or close the other Quarterlight window and start this file again.');
  if (!opts.noOpen) deps.openBrowser(home);
}

/** Everything a double-click does. Returns when Quarterlight has ended; throws a sentence when it could not do its work. */
export async function launch(argv, given = {}) {
  const deps = { ...real, ...given };
  if (wantsHelp(argv)) { deps.say('', ...help(USAGE, SPEC).split('\n')); return; }
  const opts = parse(argv, SPEC, { words: false }), keyboard = given.ask ? { ask: given.ask, end() {} } : createAsk(), { ask } = keyboard;
  opts.data = path.resolve(opts.data);
  try {
    await prepare(opts, deps, ask);

    const other = otherLauncher(opts.data);
    if (other) {
      if (other.state === 'asking') stopWith('Another Quarterlight window is waiting for an answer. Look there first.');
      if (await whoAnswers(other.port) === 'ours') { await joinRunning(opts, deps, other.port, other.open); return; }
      deps.say('Quarterlight is starting in another window. It opens the browser by itself.');
      return;
    }
    if (!await lastOneSaved(opts.data, deps.say)) stopWith('The last session does not come to an end. Restart the computer, then start again. Your worlds are saved.');
    if (await whoAnswers(opts.port) === 'ours') {
      // After a move or an update the old folder may still be running. Its worlds look the same, so nobody would notice that they go on building in the old place.
      const others = await deps.otherWorlds(opts.port, opts.data);
      if (others) { const { text, fix } = elsewhere(opts.port, others); stopWith(text, fix); }
      await joinRunning(opts, deps, opts.port, false);
      return;
    }

    const port = await choosePort(opts, deps, ask), copies = await deps.copies(), home = `http://127.0.0.1:${port}/`;
    const boss = createSupervisor({ dataDir: opts.data, port, copies, startServer: deps.startServer, say: deps.say, ask, timing: deps.timing, onUp });
    if (!await boss.claim()) { boss.release(); deps.say('Quarterlight is starting in another window. It opens the browser by itself.'); return; }

    const leave = () => { deps.say('Saving the worlds ...'); if (!boss.leave() && !given.startServer) { boss.release(); process.exit(0); } };
    const signals = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
    for (const signal of signals) process.on(signal, leave);
    deps.onReady({ leave, boss });

    async function onUp({ open, first, why }) {
      if (first) deps.say('', 'QUARTERLIGHT IS RUNNING. You\'ve got next.', '', `Play here:  ${home}`);
      if (first && opts.lan && !open) {
        deps.say('', 'The doors are still closed, because nobody runs this place yet. The first account made on this computer does. That should be you:',
          '  1. In the browser choose "Create an account" and give yourself a name and a password.', '  2. The doors then open by themselves, and the address for your friends appears here.');
      }
      if (first && !opts.noOpen) deps.openBrowser(home);
      if (open && (first || why === 'network' || why === 'owner')) await invite(deps, port).catch(() => {});
      if (first) deps.say('', 'Leave this window open while you play. To stop, close it. Every world is saved.', '');
    }

    try {
      await findWorlds(opts, deps, ask, copies);
      const worlds = checkWorlds(opts.data, copies);
      if (worlds.state === 'bad' && !await boss.offer([worlds.text])) stopWith('Nothing was started and nothing was changed.');
      const owned = opts.lan && await hasOwner(opts.data);
      if (opts.lan) deps.say(...MEANING, '');
      if (!boss.running) deps.say(existsSync(databaseOf(opts.data)) ? `Starting with your worlds in ${opts.data} ...` : 'Starting. The first time, the city has to be built, which takes a little longer ...');
      const end = await boss.run({ open: owned, want: opts.lan });
      if (end.text === 'stopped') stopWith('Quarterlight has stopped. Your worlds are saved up to that moment. Start it again to go on.');
      if (!end.ok) stopWith(`Quarterlight could not start: ${plain(end.text)}`, `The last messages are in ${deskOf(opts.data).log}`);
      deps.say('Goodbye.');
    } finally {
      for (const signal of signals) process.off(signal, leave);
      boss.release();
    }
  } finally { keyboard.end(); }
}

if (isMain(import.meta.url)) {
  launch(process.argv.slice(2)).then(() => process.exit(0), err => {
    console.log(`\n  ${err.message.replaceAll('\n', '\n  ')}\n`);
    process.exitCode = 1;
    setTimeout(() => process.exit(1), 100);
  });
}
