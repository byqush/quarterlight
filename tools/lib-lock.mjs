// Machine-wide slots shared by all tools through small files in .tmp/locks. A slot belongs to a process:
// it is free again when that process is gone, or when it has stopped refreshing the file (its number was reused).
import fs from 'node:fs';
import path from 'node:path';
import { TMP, sleep } from './lib-args.mjs';

const DIR = path.join(TMP, 'locks');
const BEAT_MS = 5000, STALE_MS = 60000;
const held = new Map();       // file -> token
let counter = 0, heart = null;

const read = file => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
const ageOf = file => { try { return Date.now() - fs.statSync(file).mtimeMs; } catch { return 0; } };

export function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (err) { return err.code === 'EPERM'; }
}

function isStale(file, text) {
  if (ageOf(file) > STALE_MS) return true;
  const pid = parseInt(text, 10);
  return pid > 0 && !alive(pid);          // an empty file is one that is just being written
}

/** Moves the dead file away first, because two waiting processes may discover it at the same moment. */
function removeStale(file, text) {
  const grave = `${file}.${process.pid}.old`;
  try { fs.renameSync(file, grave); } catch { return; }
  if (read(grave) !== text) { try { fs.linkSync(grave, file); } catch { /* the slot has a new owner already */ } }
  fs.rmSync(grave, { force: true });
}

function beat() {
  const now = new Date();
  for (const file of held.keys()) { try { fs.utimesSync(file, now, now); } catch { /* removed from outside; release copes */ } }
}

function take(file) {
  const token = `${process.pid} ${++counter} ${process.argv[1] ?? 'node'}\n`;
  try { fs.writeFileSync(file, token, { flag: 'wx' }); } catch (err) { if (err.code === 'EEXIST' || err.code === 'EPERM' || err.code === 'EBUSY') return null; throw err; }
  held.set(file, token);
  if (!heart) { heart = setInterval(beat, BEAT_MS); heart.unref(); }
  return () => drop(file);
}

function drop(file) {
  const token = held.get(file);
  if (!token) return;
  held.delete(file);
  if (!held.size) { clearInterval(heart); heart = null; }
  if (read(file) === token) fs.rmSync(file, { force: true });
}
process.on('exit', () => { for (const file of [...held.keys()]) drop(file); });

/** Takes one slot named name-key if it is free. Returns the function that gives it back, or null. */
export function tryLock(name, key) {
  fs.mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${name}-${key}.lock`);
  const text = read(file);
  if (text !== null) { if (!isStale(file, text)) return null; removeStale(file, text); }
  return take(file);
}

/** Who waits stands in a line: a small file with the time of arrival. Only the first one tries, otherwise somebody waits for ever while others come and go. */
function lineOf(name) {
  let names;
  try { names = fs.readdirSync(DIR); } catch { return []; }
  return names.filter(f => f.startsWith(`${name}-wait-`)).sort().filter(f => {
    const file = path.join(DIR, f), text = read(file);
    if (text === null) return false;
    if (held.has(file) || !isStale(file, text)) return true;
    fs.rmSync(file, { force: true });
    return false;
  });
}

/** Waits for one of `count` slots. onWait is called once when all of them are taken or others came first. */
export async function lockOneOf(name, count, { timeout = 600000, onWait } = {}) {
  const until = Date.now() + timeout;
  const any = () => { for (let i = 0; i < count; i++) { const free = tryLock(name, i); if (free) return free; } return null; };
  if (!lineOf(name).length) { const free = any(); if (free) return free; }
  const number = `${name}-wait-${Date.now()}-${process.pid}-${counter}`, file = path.join(DIR, number);
  let leave = take(file);
  onWait?.();
  try {
    for (;;) {
      const line = lineOf(name);
      if (line[0] === number) { const free = any(); if (free) return free; }
      if (!line.includes(number)) leave = take(file) ?? leave;               // the computer slept, and somebody took us for dead
      if (Date.now() > until) throw new Error(`waited ${Math.round(timeout / 1000)} s for a free ${name}, but all ${count} stay in use. Owners are listed in .tmp/locks`);
      await sleep(200 + Math.random() * 200);
    }
  } finally { leave?.(); }
}
