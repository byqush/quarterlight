// Looks whether Quarterlight can run here, and says in plain words what is wrong and the one thing to do about it. Changes nothing.
//   node tools/doctor.mjs [--port 2525] [--data data] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { addressesHere } from '../modules/ops/server/doors.js';
import { deskOf } from '../modules/ops/server/files.js';
import { addressOf } from '../modules/ops/shared/words.js';
import { ROOT, isMain, main } from './lib-args.mjs';
import { checkDisk, checkNode, checkParts, checkPort, checkWorlds, databaseOf, hasOwner, moment, networkKind, newestGoodCopy, otherLauncher, plain, reasonOf } from './lib-launch.mjs';

const SPEC = {
  port: ['port', 2525, 'the port to look at'],
  data: ['folder', path.join(ROOT, 'data'), 'where the worlds are kept'],
  json: ['flag', false, 'print the findings as JSON'],
};
const WORD = { good: 'good ', watch: 'watch', bad: 'BAD  ' };
const PAINT = { good: '\x1b[36m', watch: '\x1b[33m', bad: '\x1b[31m' };

const line = (title, state, text, fix = '') => ({ title, state, text, fix });

function checkSession(dataDir) {
  const l = otherLauncher(dataDir);
  if (!l) return line('Running', 'good', 'Not started right now.');
  const text = l.state === 'asking' ? 'Its window is waiting for an answer.' : l.state === 'starting' ? 'It is starting right now.' : `Running since ${moment(l.started)}, doors ${l.open ? 'open' : 'closed'}.`;
  const last = l.crashes?.at(-1);
  if (!last) return line('Running', l.state === 'asking' ? 'watch' : 'good', text, l.state === 'asking' ? 'Look at the Quarterlight window and answer it.' : '');
  return line('Running', 'watch', `${text} It crashed ${l.crashes.length === 1 ? 'once' : `${l.crashes.length} times`}, last ${moment(last.at)}: ${reasonOf(last.tail) || last.code}`, `The whole story is in ${deskOf(dataDir).log}`);
}

function checkCopies(dataDir, copies) {
  const newest = newestGoodCopy(dataDir, copies);
  if (!newest && !fs.existsSync(databaseOf(dataDir))) return line('Copies', 'good', 'None yet, and nothing to copy.');
  return newest ? line('Copies', 'good', `The newest good copy is from ${moment(newest.at)}.`) : line('Copies', 'watch', 'There is no copy of your worlds yet.', 'Play for a while: Quarterlight makes copies by itself while it runs.');
}

async function checkNetwork(port, owned) {
  const [found, kind] = await Promise.all([addressesHere(), networkKind()]);
  if (!found.length) return line('Friends', 'watch', 'This computer is not in a home network right now, so friends could not reach it. Playing alone works.', 'Connect it to your Wi-Fi or router.');
  if (kind === 'public') return line('Friends', 'watch', 'Windows treats this network as a public one, so its firewall will probably keep friends out.', 'If this is your home: Settings, Network & internet, the properties of your connection, "Private network".');
  return line('Friends', 'good', `With START-LAN.bat they would open ${addressOf(found[0], port)}${owned ? '' : ' as soon as somebody has made an account on this computer'}.`);
}

/** All findings. The steps that need the newer Node are left out when it is too old. */
export async function examine({ root = ROOT, port, data }) {
  const dataDir = path.resolve(data), at = otherLauncher(dataDir)?.port ?? port;            // when it runs, only the port it runs on matters
  const node = checkNode(), found = [node, checkParts(root), await checkPort(at, dataDir), checkDisk(dataDir, root)];
  if (node.state === 'good') {
    const copies = await import('../modules/ops/server/copies.js');
    found.push(checkWorlds(dataDir, copies), checkCopies(dataDir, copies));
  }
  const owned = await hasOwner(dataDir);
  if (owned) {
    const own = path.resolve(dataDir) === path.join(ROOT, 'data');             // whoever keeps the worlds elsewhere has to say so there, too
    found.push(line('Password', 'good', `Forgotten yours? Close Quarterlight, then type here: node tools/password.mjs${own ? '' : ` --data "${dataDir}"`}`));
  }
  found.push(checkSession(dataDir), await checkNetwork(at, owned));
  return found.map(({ title, state, text, fix }) => ({ title, state, text: plain(text), fix: plain(fix) }));
}

function report(found, colour) {
  const out = ['', '  QUARTERLIGHT, THE DOCTOR', ''];
  for (const f of found) {
    out.push(`  ${colour ? PAINT[f.state] : ''}${WORD[f.state]}${colour ? '\x1b[0m' : ''}  ${f.title.padEnd(9)} ${f.text}`);
    if (f.fix) out.push(`                    What to do: ${f.fix}`);
  }
  const bad = found.filter(f => f.state === 'bad').length, watch = found.filter(f => f.state === 'watch').length;
  out.push('', bad ? `  ${bad === 1 ? 'One thing keeps' : `${bad} things keep`} Quarterlight from starting. Begin at the top.` : watch ? '  It can run. One look at what is marked "watch" is worth it.' : '  Everything is fine. Double-click START.bat to play.', '');
  return out.join('\n');
}

if (isMain(import.meta.url)) {
  await main('Looks whether Quarterlight can run on this computer. Changes nothing.\n\n  node tools/doctor.mjs [options]', SPEC, async opts => {
    const found = await examine(opts);
    console.log(opts.json ? JSON.stringify(found, null, 2) : report(found, process.stdout.isTTY));
    return found.some(f => f.state === 'bad') ? 1 : 0;
  }, { words: false });
}
