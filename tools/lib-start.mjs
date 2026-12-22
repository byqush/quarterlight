// What START.bat and START-LAN.bat do after they have found Node. Written for a person, not for a developer:
// every message says what is happening or what to do next.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT, parse } from './lib-args.mjs';
import { startServer } from './lib-server.mjs';

const SPEC = {
  lan: ['flag', false, 'let other computers on the network in'],
  port: ['number', 2525, 'port'],
  data: ['text', path.join(ROOT, 'data'), 'where the worlds are kept'],
  noOpen: ['flag', false, 'do not open the browser'],
};
const NEEDED = [22, 13];
const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback/i;

const say = (...lines) => console.log(lines.map(l => (l ? `  ${l}` : '')).join('\n'));
const stopWith = text => { throw Object.assign(new Error(text), { friendly: true }); };

function checkNode() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < NEEDED[0] || (major === NEEDED[0] && minor < NEEDED[1])) {
    stopWith(`Your Node.js is version ${process.versions.node}, Quarterlight needs ${NEEDED.join('.')} or newer. Install the current one from https://nodejs.org and start again.`);
  }
}

function installOnce() {
  const { dependencies } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  if (Object.keys(dependencies).every(name => fs.existsSync(path.join(ROOT, 'node_modules', name)))) return;
  say('First start: fetching the parts Quarterlight is built from.', 'This needs the internet once and takes about a minute.', '');
  const r = spawnSync('npm install --no-fund --no-audit', { cwd: ROOT, stdio: 'inherit', shell: true });
  if (r.status !== 0) stopWith('That did not work. Check the internet connection and start again.');
  say('');
}

/** The server that answers on this port: 'ours', 'other' or null. */
function whoAnswers(port) {
  return new Promise(done => {
    const req = http.get({ host: '127.0.0.1', port, path: '/healthz', agent: false, timeout: 2000 }, res => {
      let text = '';
      res.on('data', d => { text += d; });
      res.on('end', () => done(/"name"\s*:\s*"Quarterlight"/.test(text) ? 'ours' : 'other'));
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'SILENT' })));
    req.on('error', err => done(err.code === 'ECONNREFUSED' ? null : 'other'));
  });
}

/** Addresses of this computer that others in the same house can reach. */
export function lanAddresses(all = os.networkInterfaces()) {
  return Object.entries(all).filter(([name]) => !VIRTUAL.test(name)).flatMap(([, list]) => list)
    .filter(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => a.address);
}

function openBrowser(url) {
  const child = spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true, detached: true });
  child.on('error', () => {});
  child.unref();
}

function welcome(url, opts) {
  say('', 'QUARTERLIGHT IS RUNNING. You\'ve got next.', '', `Play here:  ${url}`);
  if (opts.lan) {
    const found = lanAddresses();
    if (found.length) say('', 'Friends on the same network open:', ...found.map(a => `            http://${a}:${opts.port}/`));
    else say('', 'This computer is not connected to a home network right now, so nobody else can reach it.');
    say('', 'What that means: everybody on your network can now join, so use this at home and not on public Wi-Fi.',
      'If Windows asks about the firewall, allow private networks. Create your own account first: the first one runs this server.');
  }
  say('', 'Leave this window open while you play. To stop, close it. Every world is saved.', '');
}

async function start() {
  const opts = parse(process.argv.slice(2), SPEC), home = `http://127.0.0.1:${opts.port}/`;
  checkNode();
  installOnce();

  const other = await whoAnswers(opts.port);
  if (other === 'ours') {
    if (opts.lan) stopWith('Quarterlight is already running. Close its window first, then start this one again.');
    say(`Quarterlight is already running. Opening ${home}`);
    if (!opts.noOpen) openBrowser(home);
    return;
  }
  if (other) stopWith(`Another program is using port ${opts.port}. Close it, or run this file from a terminal with --port 2626.`);

  say('Starting. The first time, the city has to be built, which takes a little longer ...');
  const server = await startServer({
    port: opts.port, host: opts.lan ? '0.0.0.0' : '127.0.0.1', data: opts.data, quiet: true, timeout: 300000,
    onLine: (line, isError) => { if (isError) console.log(line); },
  });
  let leaving = false;
  const leave = () => { if (!leaving) { leaving = true; say('Saving the worlds ...'); server.stop(); } };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(signal, leave);
  welcome(home, opts);
  if (!opts.noOpen) openBrowser(home);
  const { code } = await server.exited;
  if (!leaving) stopWith(`Quarterlight stopped unexpectedly (${code}). Your worlds are saved up to that moment. Start it again to go on.`);
  say('Goodbye.');
}

if (process.argv[1] === import.meta.filename) {
  start().catch(err => {
    console.log(`\n  ${err.message.replaceAll('\n', '\n  ')}\n`);
    process.exitCode = 1;
  });
}
