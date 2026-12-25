// The small files through which the launcher (tools/lib-start.mjs, its own process) and the server talk to each other, in <data>/ops/.
// Both sides import this file, so it uses only Node and no kernel. Frozen while the workers build: ask the lead.
//
//   launcher.json   written by the launcher every BEAT_MS: { v, pid, at, started, open, want, port, crashes: [{ at, code, tail }] }
//                   want: the doors shall open as soon as this server has an owner
//   wish.json       written by the server, read and deleted by the launcher: { id, do: 'restart' | 'network' | 'restore' | 'close', open?, file?, by, at }
//   outcome.json    written by the launcher when a wish is done: { id, do, ok, text, at }. Not after 'close': nobody is left to read it
//   past.json       written when a copy was put in place (copies.js): { to: the moment of the copy, at }. Whoever came later than that is not known any more
//   log.txt         the last warnings and errors of the server, kept by the launcher
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WISHES } from '../shared/ids.js';

export const BEAT_MS = 2000;
const FRESH_MS = 9000;                   // a launcher that has not written for this long is gone
const VIRTUAL = /vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback/i;
export const COPY_NAME = /^[a-z0-9][a-z0-9-]{0,70}\.db$/;            // the only names a copy may have: never a path

export const deskOf = dataDir => {
  const dir = path.join(dataDir, 'ops');
  return { dir, launcher: path.join(dir, 'launcher.json'), wish: path.join(dir, 'wish.json'), outcome: path.join(dir, 'outcome.json'), past: path.join(dir, 'past.json'), log: path.join(dir, 'log.txt'), copies: path.join(dataDir, 'backups') };
};

/** The object in a file, or null when there is none or it cannot be read. */
export function readJson(file) {
  try { const v = JSON.parse(fs.readFileSync(file, 'utf8')); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

/** The other side sees the old file or the new one, never half of it. */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const half = `${file}.${process.pid}.new`;
  fs.writeFileSync(half, JSON.stringify(value));
  for (let i = 0; ; i++) {
    try { fs.renameSync(half, file); return; } catch (err) {              // Windows refuses for the moment in which somebody reads it
      if (i === 20) { fs.rmSync(half, { force: true }); throw err; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
}

/** What the launcher wrote, when it is still there. */
export function launcherOf(dataDir) {
  const l = readJson(deskOf(dataDir).launcher);
  return l && Date.now() - l.at < FRESH_MS ? l : null;
}

/** For the launcher: takes the wish away and returns it, or null. A wish that makes no sense is dropped. */
export function takeWish(dataDir) {
  const { wish: file } = deskOf(dataDir), w = readJson(file);
  if (!w) return null;
  fs.rmSync(file, { force: true });
  if (!WISHES.includes(w.do) || (w.do === 'restore' && !COPY_NAME.test(w.file ?? '')) || (w.do === 'network' && typeof w.open !== 'boolean')) return null;
  return w;
}

/** Addresses of this computer that others in the same house can reach. */
export function lanAddresses(all = os.networkInterfaces()) {
  return Object.entries(all).filter(([name]) => !VIRTUAL.test(name)).flatMap(([, list]) => list)
    .filter(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => a.address);
}
